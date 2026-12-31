import {el,button} from './engine/dom.js';
import {registry} from './catalog.js';
import {createStore} from './engine/store.js';
import {mountDesktop} from './engine/shell.js';
import {mountRecovery} from './engine/recovery-view.js';
import {desktopAvailable} from './engine/session.js';
import {DURABLE_KEY,VOLATILE_KEY,compatibleBuild} from './account/record-keys.js';
import {mountEntry,mountAccountMenu,request} from './account/entry-view.js';
import {connectPopup} from './account/popup-view.js';
const mount=document.getElementById('mount');
const surface=document.documentElement.dataset.mode;
let cleanEpoch=null,navigating=false,disposeView=()=>{},disposeShell=()=>{},unsubscribe=()=>{};
let popup=null;
function viewUnavailable(){
 if(navigating)return;
 navigating=true;cleanEpoch=null;
 mount.replaceChildren();
 for(const cleanup of [unsubscribe,disposeView,disposeShell])try{cleanup()}catch{}
 const title=el('h1',{text:'Desktop unavailable',tabindex:'-1'});
 const retry=button('Try again',()=>location.reload(),{className:'btn entry-primary',text:'Try again'});
 const full=surface==='popup'?el('a',{href:'desktop.html',target:'_blank',rel:'noopener',text:'Open full desktop'}):null;
 mount.replaceChildren(el('section',{class:'entry-screen auth-entry'},el('div',{class:'entry-card'},
  el('div',{class:'entry-body'},title,el('p',{role:'status',text:'This view lost its connection. Your workspace is hidden.'}),retry,full))));
 title.focus({preventScroll:true});
}
function reload(){
 if(navigating)return;navigating=true;cleanEpoch=null;
 unsubscribe();disposeView();disposeShell();mount.replaceChildren();location.reload();
}
// Retire a hidden account tab while the owning worker can still accept
// this document's close. Never leave an interactive view behind the cover.
// A visible tab gets a new document and the normal, verified boot path.
function retireHiddenTab(){
 if(surface!=='full'||!document.hidden||navigating||!cleanEpoch)return;
 const workspaceEpoch=cleanEpoch;
 navigating=true;cleanEpoch=null;
 const notice=el('p',{role:'status',text:'Checking your session…'});
 mount.replaceChildren(notice);
 unsubscribe();disposeView();disposeShell();
 unsubscribe=disposeView=disposeShell=()=>{};
 // A missing reply is not permission to restore. A boot still has to
 // pass the worker's interruption, selection and session checks.
 const closed=request('closeView',{workspaceEpoch}).catch(()=>null);
 let returning=false;
 async function resume(){
  if(document.hidden||returning)return;
  returning=true;
  let timer;
  await Promise.race([closed,new Promise(resolve=>{timer=setTimeout(resolve,3000)})]);
  clearTimeout(timer);
  if(document.hidden){returning=false;return}
  location.reload();
 }
 document.addEventListener('visibilitychange',resume);
 window.addEventListener('pageshow',resume);
 void resume();
}
function stopDisplayed(op,send){
 cleanEpoch=null;
 // Remove the rendered desktop immediately. Never boot a remembered
 // session merely because the worker did not acknowledge the click.
 mount.replaceChildren();
 for(const cleanup of [unsubscribe,disposeView,disposeShell]){
  try{cleanup()}catch{/* Cleanup must not prevent a lock or sign-out. */}
 }
 unsubscribe=disposeView=disposeShell=()=>{};
 const title=el('h1',{tabindex:'-1'}),detail=el('p',{role:'status'});
 const again=button('Try again',attempt,{className:'btn entry-primary'});
 const review=button('Review current session',reload,{className:'btn auth-secondary'});
 mount.replaceChildren(el('section',{class:'entry-screen auth-entry'},el('div',{class:'entry-card'},
  el('div',{class:'entry-body'},title,detail,el('div',{class:'auth-actions'},again,review)))));
 async function attempt(){
  again.hidden=review.hidden=true;
  title.textContent=op==='lock'?'Locking desktop…':'Signing out…';
  detail.textContent='';title.focus({preventScroll:true});
  let result;
  try{result=await send()}catch{/* Keep the workspace hidden. */}
  if(navigating)return;
  if(result?.ok||['storage-interrupted','revocation-pending','session-lost'].includes(result?.notice)){
   reload();return;
  }
  title.textContent=op==='lock'?'Lock unconfirmed':'Sign-out unconfirmed';
  const changed=result?.notice==='state-changed';
  detail.textContent=changed?'The session changed. Review it before trying again.':
   'This view is hidden. Try again before leaving this device.';
  again.hidden=changed;review.hidden=!changed;
 }
 void attempt();
}
function showUpdate(){
 const title=el('h1',{text:'Check the desktop update',tabindex:'-1'});
 const detail=el('p',{role:'status',text:'This view couldn’t confirm the background version. Try again. If this continues, close the desktop views and reload Superior MI Desktop on your browser’s Extensions page. Keep it installed.'});
 const retry=button('Try again',reload,{className:'btn entry-primary',text:'Try again'});
 mount.replaceChildren(el('section',{class:'entry-screen auth-entry','aria-label':'Desktop update'},
  el('div',{class:'entry-card'},el('div',{class:'entry-body'},title,detail,el('div',{class:'auth-actions'},retry)))));
 title.focus({preventScroll:true});
}
mountEntry(mount,{surface,starting:true});
// No workspace boot, automatic renewal or account command before the check.
if(!await compatibleBuild(chrome.runtime))showUpdate();
else try{
 if(surface==='popup'&&!(await chrome.tabs.getCurrent()))popup=connectPopup(chrome,viewUnavailable);
 const store=await createStore(popup?.api??chrome,registry,localStorage,{onInvalidated:reload,accountInvalidationKeys:{local:[DURABLE_KEY],session:[VOLATILE_KEY]}});
 unsubscribe=()=>store.dispose();
 const r=await request('status').catch(()=>null);
 if(!navigating){
  const ready=desktopAvailable(store.get().session);
  if(!ready||r?.busy||store.workspaceMode()==='account'&&r?.status!=='signed-in'){
   const epoch=store.workspaceEpoch();
   store.dispose();popup?.discard();
   disposeView=mountEntry(mount,{surface,epoch,desktopReady:ready,onReady:reload});
  }else{
   mount.replaceChildren();
   disposeShell=mountDesktop(mount,registry,store,surface,{managedEntry:true});
   const off=store.subscribe(state=>{if(!desktopAvailable(state.session))reload();});
   unsubscribe=()=>{off();store.dispose()};
   if(store.workspaceMode()==='account')cleanEpoch=store.workspaceEpoch();
   disposeView=mountAccountMenu(mount.querySelector('.brandbar'),{surface,store,onTransition:reload,onStop:stopDisplayed});
   if(cleanEpoch&&surface==='full'){
    document.addEventListener('visibilitychange',retireHiddenTab);
    retireHiddenTab();
   }
  }
 }else store.dispose();
}catch(error){
 if(!navigating){
  popup?.discard();
  cleanEpoch=null;
  unsubscribe();disposeShell();
  const repairable=error.workspace?.mode==='local'&&['storage-damaged','storage-unsupported'].includes(error.code);
  disposeView=mountEntry(mount,{surface,epoch:error.workspace?.epoch??null,bootError:error.code??'view-unavailable',onUnavailable:viewUnavailable,onReady:reload,
   onRepair:repairable?()=>{disposeView();void mountRecovery(mount,chrome);}:null});
 }
}
window.addEventListener('pagehide',event=>{
 document.removeEventListener('visibilitychange',retireHiddenTab);
 // Only a normal dismissal can acknowledge a clean exit. Silence, a
 // cached page or a failed message leaves the worker's lock intact.
 if(cleanEpoch&&!event.persisted){
  if(popup)popup.close(cleanEpoch);
  else void request('closeView',{workspaceEpoch:cleanEpoch}).catch(()=>{});
 }
 unsubscribe();disposeView();disposeShell();
},{once:true});
