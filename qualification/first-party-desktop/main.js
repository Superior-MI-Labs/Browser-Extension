import {registry} from './catalog.js';
import {createStore} from './engine/store.js';
import {mountDesktop} from './engine/shell.js';
import {mountRecovery} from './engine/recovery-view.js';
import {mountWorkspaceGate} from './engine/workspace-gate.js';
import {el,button} from './engine/dom.js';
const mount=document.getElementById('mount');
const surface=document.documentElement.dataset.mode;
const full=surface==='full';
const request=(op,fields={})=>chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op,...fields});
const messages={'confirm-account':'Confirm the verified account to open its desktop. If this is not the account you want, choose Cancel.',invalid:'This verification is no longer current. Please sign in again.','already-signed-in':'This account is already signed in.','account-mismatch':'Account verification was not accepted. No account workspace was opened.',denied:'Sign-in was not accepted. Choose an account and try again.',timeout:'The sign-in tab timed out. Try again.','gateway-pending':'Staging account service is not activated yet. Local access is available.',idle:'',working:'Waiting for account verification…',verified:'Signed in. Your account workspace is ready.', 'verification-required':'The workspace is locked. Verify the session again.', 'remember-failed':'Signed in, but the browser could not save the restoration preference.', 'same-account':'The provider returned your previous account. No switch was completed; sign in again to open a verified workspace.', 'restore-mismatch':'The provider returned a different account. Your remembered workspace was not opened.', 'restore-unavailable':'Session verification was unavailable. Retry verification or sign in again.',unavailable:'Account verification unavailable. No account workspace opened.',busy:'An account check is already running.',cancelled:'Account check cancelled. Close the sign-in tab if it is still open.', 'open-full':'Open the full desktop to manage your account.','revocation-pending':'Signed out locally. Server revocation has not been confirmed. Retry before signing in again.','permission-required':'Account access permission is unavailable.'};
function accountControls(where,{locked=false,lockedMode=null,onStatus=()=>{}}={}){
 if(!where)return;
 const status=el('p',{role:'status',class:'entry-status','aria-live':'polite'});
 const actions=el('div',{class:'toolbar wrap'});
 const remember=el('input',{type:'checkbox',id:'remember-'+crypto.randomUUID()});
 const rememberRow=el('label',{class:'account-remember'},remember,el('span',{text:'Remember this browser (up to 7 days)'}));
 const labelText=el('p',{class:'entry-status'});
 const group=el('section',{'aria-label':'Superior MI account controls'},labelText,rememberRow,actions,status);
 let confirmationId=null;
 const control=(text,op)=>button(text,async()=>{
  if(!full){window.open(chrome.runtime.getURL('desktop.html'),'_blank','noopener');return;}
  status.textContent='Working…';
  try{
   const r=await request(op,op==='signIn'?{remember:remember.checked}:op==='confirm'?{confirmationId}:{});
   status.textContent=messages[r?.notice]??'Account service unavailable.';
   await refresh();
  }catch{status.textContent='Account service unavailable.';}
 },{className:'btn',text});
 const signIn=control('Sign in','signIn'),confirm=control('Continue with verified account','confirm'),recheck=control('Verify existing session','recheck'),
 retry=control('Retry server sign-out','retryRevocation'),cancel=control('Cancel','cancel'),signOut=control('Sign out','signOut'),lock=control('Lock desktop','lock'),local=control('Open local workspace','useLocal');
 rememberRow.hidden=!full;
 for(const c of [confirm,recheck,retry,cancel,signOut,lock,local])c.hidden=true;
 signIn.disabled=true;
 if(!full)actions.append(control('Manage account in full desktop','status'));
 else actions.append(signIn,confirm,recheck,retry,cancel,lock,signOut,local);
 let sequence=0,navigating=false;
 async function refresh(){
  const n=++sequence;
  try{
   const r=await request('status');if(n!==sequence||!group.isConnected)return;
   if(!r?.ok)throw Error();
   // Storage notifications can be delivered before attachment completes.
   // A locked view must also reconcile the worker's actual ready state.
   if(locked&&!r.busy&&!navigating&&(r.status==='signed-in'||(['local','account','locked','signed-out'].includes(r.workspaceMode)&&r.workspaceMode!==lockedMode))){navigating=true;location.reload();return;}
   onStatus(r);
   signIn.disabled=r.busy||r.canSignIn===false;signIn.hidden=r.busy||r.canConfirm===true;
   const label=r.status==='signed-in'?'Switch account':'Sign in';
   signIn.setAttribute('aria-label',label);signIn.title=label;signIn.querySelector('span').textContent=label;
   labelText.textContent=r.accountLabel?(r.status==='signed-in'?'Signed in as ':'Verified account: ')+r.accountLabel:'';
   confirmationId=r.canConfirm===true?r.confirmationId:null;confirm.hidden=!full||!r.canConfirm||r.busy;confirm.disabled=!confirmationId;
   rememberRow.hidden=!full||r.busy||r.canConfirm===true;remember.disabled=r.busy;
   recheck.hidden=r.canRecheck!==true||r.busy;
   retry.hidden=!r.canRetryRevocation||r.busy;
   cancel.hidden=!(r.canCancel===true||(r.busy&&r.cancellable===true));signOut.hidden=r.busy||r.canSignOut!==true;lock.hidden=r.busy||r.status!=='signed-in';
   local.hidden=!locked&&r.status!=='signed-in';
   status.textContent=r.busy?messages.working:messages[r.notice]??'';
   if(!r.busy&&r.notice==='idle'&&locked)status.textContent=r.workspaceMode==='signed-out'?'Sign in or continue locally.':'Verify your account or continue locally.';
  }catch{if(n===sequence){status.textContent='Account service unavailable.';signIn.disabled=true;confirm.hidden=true;recheck.hidden=true;retry.hidden=true;signOut.hidden=true;lock.hidden=true;cancel.hidden=true;local.hidden=!locked;}}
 }
 where.append(group);
 const changed=message=>{if(message?.channel==='smi.personal-account.changed')void refresh();};
 chrome.runtime.onMessage.addListener(changed);window.addEventListener('focus',refresh);
 window.addEventListener('pagehide',()=>{chrome.runtime.onMessage.removeListener(changed);window.removeEventListener('focus',refresh);},{once:true});
 void refresh();
}
mount.replaceChildren(el('section',{class:'entry-screen','aria-label':'Starting Superior MI'},el('div',{class:'entry-card'},el('header',{class:'entry-brand'},el('strong',{text:'Superior MI'})),el('div',{class:'entry-body'},el('h1',{text:'Starting Desktop Engine'}),el('p',{role:'status',text:'Restoring your workspace…'})))));
try{
 const store=await createStore(chrome,registry,localStorage,{onInvalidated:()=>{mount.replaceChildren();location.reload();}});
 mount.replaceChildren();
 const dispose=mountDesktop(mount,registry,store,surface);
 const accountChanged=message=>{if(message?.channel==='smi.personal-account.changed')void store.refresh();};
 chrome.runtime.onMessage.addListener(accountChanged);
 const accountStorageChanged=(changes,area)=>{if(area==='session'&&Object.hasOwn(changes,'smi.desktop-auth.browser-session.v3')&&store.workspaceMode()==='account')void store.refresh()};
 chrome.storage.onChanged.addListener(accountStorageChanged);
 // The shell and app catalog are unchanged. Attach account controls to the
 // existing entry, desktop and pause surfaces only for this staging package.
 const row=mount.querySelector('.entry-choice');
 if(row){row.querySelector('.entry-choice-copy p').textContent='Sign in with your Superior MI account using the available provider options. Local guest access is also available.';row.querySelector('.entry-unavailable')?.remove();accountControls(row.querySelector('.entry-choice-copy'));}
 const header=mount.querySelector('.brandbar');
 if(header){
  const account=button('Account controls',()=>{panel.hidden=!panel.hidden;},{className:'chrome-action',text:'Account'});
  const panel=el('section',{class:'launcher','aria-label':'Account Center',hidden:true,style:'position:absolute;top:30px;bottom:auto;right:4px;left:auto;z-index:9999;max-width:95%;padding:8px;'});
  accountControls(panel,{onStatus:r=>{
   const title=r.status==='signed-in'?'Account · signed in':(r.busy||r.canConfirm)?'Account · checking':r.canRetryRevocation?'Account · sign-out pending':'Account · guest';
   account.querySelector('span').textContent=title;account.setAttribute('aria-label',title);
   if(['confirm-account','same-account','remember-failed','account-mismatch','denied','timeout'].includes(r.notice))panel.hidden=false;
  }});header.append(account);header.append(panel);
 }
 accountControls(mount.querySelector('.privacy-curtain'));
 window.addEventListener('pagehide',e=>{chrome.runtime.onMessage.removeListener(accountChanged);chrome.storage.onChanged.removeListener(accountStorageChanged);if(!e.persisted)dispose();},{once:true});
}catch(error){
 if(['workspace-locked','workspace-unavailable','workspace-changed'].includes(error?.code)){
  mountWorkspaceGate(mount,chrome,error);
  // Use the dedicated worker account lane, never the storage-only fallback.
  mount.querySelector('button[aria-label="Open local workspace"]')?.remove();
  accountControls(mount.querySelector('.recovery-screen'),{locked:true,lockedMode:error.workspace?.mode??null});
 }else await mountRecovery(mount,chrome);
}
