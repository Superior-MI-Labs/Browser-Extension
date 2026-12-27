import {registry} from './catalog.js';
import {createStore} from './engine/store.js';
import {mountDesktop} from './engine/shell.js';
import {mountRecovery} from './engine/recovery-view.js';
import {mountWorkspaceGate} from './engine/workspace-gate.js';
import {el,button} from './engine/dom.js';
const mount=document.getElementById('mount');
const surface=document.documentElement.dataset.mode;
const full=surface==='full';
const request=op=>chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op});
const messages={'gateway-pending':'Staging account service is not activated yet. Local access is available.',idle:'',working:'Waiting for account verification…',verified:'Account verified.',unavailable:'Account verification unavailable. No account workspace opened.',busy:'An account check is already running.',cancelled:'Account check cancelled. Close the provider window if it is still open.', 'open-full':'Open the full desktop to manage your account.'};
function accountControls(where,{locked=false}={}){
 if(!where)return;
 const status=el('p',{role:'status',class:'entry-status','aria-live':'polite'});
 const actions=el('div',{class:'toolbar wrap'});
 const group=el('section',{'aria-label':'Superior MI account controls'},actions,status);
 const control=(text,op)=>button(text,async()=>{
  if(!full){window.open(chrome.runtime.getURL('desktop.html'),'_blank','noopener');return;}
  status.textContent='Working…';
  try{const r=await request(op);status.textContent=messages[r?.notice]??'Account service unavailable.';await refresh();}
  catch{status.textContent='Account service unavailable.';}
 },{className:'btn',text});
 const signIn=control('Sign in / switch account','signIn'),recheck=control('Verify existing session','recheck'),
 cancel=control('Cancel account check','cancel'),signOut=control('Sign out','signOut'),local=control('Open local workspace','useLocal');
 if(!full)actions.append(control('Manage account in full desktop','status'));
 else actions.append(signIn,recheck,cancel,signOut,local);
 let sequence=0;
 async function refresh(){
  const n=++sequence;
  try{
   const r=await request('status');if(n!==sequence||!group.isConnected)return;
   if(!r?.ok)throw Error();
   signIn.disabled=r.busy;recheck.hidden=r.status!=='verification-required'||!locked;recheck.disabled=r.busy;
   cancel.hidden=!r.busy;signOut.hidden=r.busy||r.status!=='signed-in';local.hidden=!locked&&r.status!=='signed-in';
   status.textContent=r.busy?messages.working:messages[r.notice]??'';
  }catch{if(n===sequence){status.textContent='Account service unavailable.';signIn.disabled=true;recheck.hidden=true;signOut.hidden=true;cancel.hidden=true;local.hidden=!locked;}}
 }
 where.append(group);
 // Updates are advisory only; every action and every workspace read is
 // authorized independently by the worker. No credential enters the view.
 const changed=message=>{if(message?.channel==='smi.personal-account.changed')void refresh();};
 chrome.runtime.onMessage.addListener(changed);window.addEventListener('focus',refresh);
 window.addEventListener('pagehide',()=>{chrome.runtime.onMessage.removeListener(changed);window.removeEventListener('focus',refresh);},{once:true});
 void refresh();
}
try{
 const store=await createStore(chrome,registry,localStorage,{onInvalidated:()=>{mount.replaceChildren();location.reload();}});
 const dispose=mountDesktop(mount,registry,store,surface);
 // The shell and app catalog are unchanged. Attach account controls to the
 // existing entry, desktop and pause surfaces only for this staging package.
 const row=mount.querySelector('.entry-choice');
 if(row){row.querySelector('.entry-choice-copy p').textContent='Sign in to a separate account workspace (staging).';row.querySelector('.entry-unavailable')?.remove();accountControls(row.querySelector('.entry-choice-copy'));}
 const header=mount.querySelector('.brandbar');
 if(header){
  const account=button('Account controls',()=>{panel.hidden=!panel.hidden;},{className:'chrome-action',text:'Account'});
  const panel=el('section',{class:'launcher','aria-label':'Account Center',hidden:true,style:'position:absolute;top:30px;bottom:auto;right:4px;left:auto;z-index:9999;max-width:95%;padding:8px;'});
  accountControls(panel);header.append(account);header.append(panel);
 }
 accountControls(mount.querySelector('.privacy-curtain'));
 window.addEventListener('pagehide',e=>{if(!e.persisted)dispose();},{once:true});
}catch(error){
 if(['workspace-locked','workspace-unavailable','workspace-changed'].includes(error?.code)){
  mountWorkspaceGate(mount,chrome,error);
  // Use the dedicated worker account lane, never the storage-only fallback.
  mount.querySelector('button[aria-label="Open local workspace"]')?.remove();
  accountControls(mount.querySelector('.recovery-screen'),{locked:true});
 }else await mountRecovery(mount,chrome);
}
