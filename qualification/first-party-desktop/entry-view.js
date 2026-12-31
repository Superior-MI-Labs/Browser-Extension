// One entry surface, one worker status projection. No renderer credentials or
// second authentication gate. Account labels are displayed only after attach.
import {el,button} from '../engine/dom.js';
import {icon} from '../engine/icons.js';
export const request=(op,fields={})=>chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op,...fields});
const notices={
 'storage-interrupted':'This change may not survive a restart. Keep this browser open and try again before leaving this device.',
 'account-storage-unavailable':'Your account data could not be opened. No data was replaced. Try again or continue locally.',
 'unlock-denied':'We couldn’t verify this choice. Your desktop is still locked.',
 denied:'Verification failed. No workspace opened. You can try again or continue locally.',
 timeout:'Sign-in timed out. Please try again.',
 'gateway-pending':'Account service is not available yet. You can continue locally.',
 'verification-required':'',
 'remember-failed':'Signed in, but this browser could not save the remember preference.',
 'same-account':'You’re already using this account.',
 busy:'The account service is busy. Wait a moment and try again.',
 'restore-unavailable':'Session verification was unavailable. Try again or sign in.',
 unavailable:'Account verification unavailable. No account workspace opened.',
 cancelled:'Sign-in cancelled.',
 'session-lost':'The account service lost the previous session. Server sign-out is unconfirmed. Sign in again to open a desktop.',
 'revocation-expired':'The previous desktop session expired. Server sign-out was never confirmed. You can sign in again.',
 'revocation-pending':'Signed out locally. Server revocation has not been confirmed. Retry before signing in again.',
 'permission-required':'Account access permission is unavailable.',
 'state-changed':'Account state changed. Review your current session and try again.',
 invalid:'This action is no longer available. Please try again.',
};
const notice=r=>r?.pendingSave?(r.backupSaved?
 'A backup keeps this desktop closed. Retry saving to finish.':
 r.lockProtected?'Your desktop stays locked. Retry saving to keep the sign-out request.':
 'The account could reopen if the extension restarts. Retry saving before leaving this device.'):notices[r?.notice]??'';
const saveHeading=r=>r.pendingSave==='lock'?(r.backupSaved?'Desktop locked':'Lock not saved'):
 (r.backupSaved?'Sign-out pending':'Sign-out not saved');
function rememberControl(next=false){
 const input=el('input',{type:'checkbox'});
 return {input,row:el('label',{class:'account-remember'},input,el('span',{text:next?'Remember the next account after a clean close (up to 7 days)':'Remember this browser after a clean close (up to 7 days)'}))};
}
function watchStatus(render){
 let generation=0,disposed=false;
 async function refresh(){
  const n=++generation;
  let r;try{r=await request('status');}catch{}
  if(!disposed&&n===generation)render(r?.ok?r:null);
 }
 const change=message=>{if(message?.channel==='smi.personal-account.changed')void refresh();};
 chrome.runtime.onMessage.addListener(change);window.addEventListener('focus',refresh);
 function dispose(){disposed=true;chrome.runtime.onMessage.removeListener(change);window.removeEventListener('focus',refresh);}
 window.addEventListener('pagehide',dispose,{once:true});
 return {refresh,dispose};
}
export function mountEntry(mount,{surface,epoch=null,bootError=null,desktopReady=false,onReady,onRepair,onUnavailable,starting=false}){
 const full=surface==='full';
 const heading=el('h1',{text:'Sign in to Superior MI',tabindex:'-1'});
 const intro=el('p',{text:'Choose a Google account, or continue locally on this browser.'});
 const status=el('p',{role:'status','aria-live':'polite',class:'entry-status'});
 const remember=rememberControl();
 let acting=false,watch,actionRevision=null,actionNotice=null;
 const section=el('section',{class:'entry-screen auth-entry','aria-label':'Sign in to Superior MI','aria-busy':'true'});
 const actions=el('div',{class:'auth-actions'});
 const showBusy=()=>{section.setAttribute('aria-busy','true');status.textContent='Working…';for(const b of actions.querySelectorAll('button'))b.disabled=true;};
 const action=(label,op,primary=false)=>button(label,async()=>{
  if(acting&&op!=='cancel')return;
  if(!actionRevision){void watch.refresh();return;}
  actionNotice=null;acting=true;showBusy();
  try{
   const r=await request(op,{actionRevision,...(op==='signIn'?{remember:remember.input.checked}:{})});
   if(r?.notice==='state-changed')actionNotice=notice(r);
   if(op==='useLocal'&&r?.ok){onReady();return;}
   status.textContent=notice(r);
  }catch{status.textContent='Account service unavailable. Please try again.';}
  finally{acting=false;void watch.refresh();}
 },{className:primary?'btn entry-primary':'btn auth-secondary',text:label});
 const signOut=action('Sign out','signOut'),save=action('Retry saving','retryStorage',true);
 const confirm=action('Switch to selected account','confirmSwitch',true),decline=action('Keep desktop locked','declineSwitch');
 const signIn=action('Sign in with Google','signIn',true),unlock=action('Unlock desktop','recheck',true),
  local=action('Continue locally','useLocal'),retry=action('Retry server sign-out','retryRevocation'),cancel=action('Cancel','cancel');
 const reconnect=button('Retry connection',()=>void watch.refresh(),{className:'btn auth-secondary',text:'Retry connection'});
 reconnect.hidden=true;
 const repair=button('Repair local data',()=>onRepair?.(),{className:'btn auth-secondary',text:'Repair local data'});
 repair.hidden=!onRepair;
 actions.append(save,confirm,decline,unlock,signIn,signOut,local,retry,cancel,reconnect,repair);
 const brand=el('header',{class:'entry-brand'},icon('harbor'),el('div',{},el('strong',{text:'Superior MI'}),el('small',{text:'Desktop Engine'})));
 section.append(el('div',{class:'entry-card'},brand,el('div',{class:'entry-body'},heading,intro,remember.row,actions,status),
  el('footer',{class:'entry-footer'},el('span',{text:full?'Your browser · Private desktop':'Mini desktop'}),full?null:el('a',{href:'desktop.html',target:'_blank',rel:'noopener',class:'entry-expand',text:'Open full desktop'}))));
 mount.replaceChildren(section);
 function render(r){
  actionRevision=r?.actionRevision??null;
  if(!r){
   section.setAttribute('aria-busy','false');intro.textContent='The account service could not be reached.';
   status.textContent='Try the connection again.';
   signIn.hidden=false;signIn.disabled=true;local.hidden=false;local.disabled=true;
   save.hidden=confirm.hidden=decline.hidden=signOut.hidden=unlock.hidden=retry.hidden=cancel.hidden=true;remember.row.hidden=true;
   reconnect.hidden=false;reconnect.disabled=false;repair.hidden=!onRepair;repair.disabled=!onRepair;return;
  }
  reconnect.hidden=true;
  // A worker can hold a valid account even when this view's boot failed.
  // An absent epoch cannot establish that the workspace actually changed.
  if(!r.busy&&!acting&&r.status==='signed-in'&&bootError&&epoch===null&&onUnavailable){
   onUnavailable();return;
  }
  // Entry pages wait for the final, hydrated epoch—not an intermediate
  // selection marker or the provider's verification notification.
  if(!r.busy&&!acting&&(r.status==='signed-in'&&(desktopReady||r.workspaceEpoch!==epoch)||
     r.workspaceMode==='local'&&(desktopReady||r.workspaceEpoch!==epoch&&(epoch!==null||bootError==='workspace-changed')))){onReady();return;}
  const busy=r.busy||acting,locked=r.canRecheck===true,offer=r.switchOffered===true;
  const manual=locked&&r.workspaceMode==='locked',saving=!!r.pendingSave;
  section.setAttribute('aria-busy',String(busy));
  heading.textContent=busy?'Checking your account…':saving?saveHeading(r):offer?'Switch accounts?':
   manual?'Desktop locked':locked?'Reconnect your desktop':'Sign in to Superior MI';
  section.setAttribute('aria-label',heading.textContent);
  intro.textContent=busy?(r.cancellable?'Finish in the Google tab. You can reopen this desktop afterward.':'Updating this desktop…'):
   saving?(r.pendingSave==='lock'?'Your desktop is hidden. Browser storage is unavailable.':'Your desktop is hidden. Server sign-out is unconfirmed.'):
   offer?'You chose another Google account. Open its own desktop for this browser session? Your current desktop stays locked.':
   manual?'Choose your original Google account to unlock. Choose a different one to switch. Continuing locally signs you out.':
   locked?'Retry the connection to your account or sign out.':
   full?'Choose a Google account or continue locally on this browser.':
   'Google opens in a tab. Reopen this popup after signing in.';
  confirm.disabled=confirm.hidden=decline.disabled=decline.hidden=busy||!offer;
  save.disabled=save.hidden=busy||!saving;
  signIn.hidden=busy||locked||offer||saving;signIn.disabled=r.canSignIn===false||signIn.hidden;
  signOut.hidden=busy||!r.canSignOut;signOut.disabled=signOut.hidden;
  unlock.disabled=unlock.hidden=busy||!locked;
  const label=manual?'Unlock desktop':'Reconnect';
  unlock.setAttribute('aria-label',label);unlock.title=label;unlock.querySelector('span').textContent=label;
  remember.input.disabled=remember.row.hidden=busy||locked||offer||r.canSignIn===false;
  local.disabled=local.hidden=busy||offer||saving;
  retry.disabled=retry.hidden=busy||!r.canRetryRevocation;
  cancel.disabled=cancel.hidden=!r.busy||!r.cancellable;
  repair.hidden=busy||!onRepair;repair.disabled=busy;
  status.textContent=busy?'':saving?notice(r):actionNotice||notice(r)||(bootError==='storage-damaged'||bootError==='storage-unsupported'?'Local data needs attention before it can be opened.':'');
 }
 for(const b of actions.querySelectorAll('button'))b.disabled=true;
 save.hidden=confirm.hidden=decline.hidden=signOut.hidden=unlock.hidden=retry.hidden=cancel.hidden=true;remember.row.hidden=true;
 if(starting){intro.textContent='Checking your session…';status.textContent='';return ()=>{};}
 watch=watchStatus(render);void watch.refresh();
 heading.focus({preventScroll:true});
 return watch.dispose;
}
// An idle worker can disappear while its desktop remains on screen.
// Never transfer a stale click to a newly attached workspace. Only the
// original detached account can supply a fresh revision for this retry.
export async function stopDisplayedAccount(op,actionRevision,workspaceEpoch,send=request){
 const changed={ok:false,notice:'state-changed'};
 if(!['lock','signOut'].includes(op)||!workspaceEpoch||!actionRevision)return changed;
 const result=await send(op,{actionRevision,workspaceEpoch});
 if(result?.notice!=='state-changed')return result;
 const s=await send('status');
 if(!s?.ok||s.busy||s.workspaceEpoch!==workspaceEpoch||s.status!=='verification-required'||
    !s.canSignOut||!s.actionRevision||s.actionRevision===actionRevision)return changed;
 if(!['account','locked'].includes(s.workspaceMode))return changed;
 return send(op,{actionRevision:s.actionRevision,workspaceEpoch});
}

export function mountAccountMenu(header,{surface,store,onTransition,onStop}){
 const remember=rememberControl(true);
 const panel=el('section',{id:'account-center',class:'launcher auth-account-menu','aria-label':'Account Center',hidden:true});
 const trigger=button('Account controls',()=>setOpen(panel.hidden),{className:'chrome-action auth-account-toggle',text:''});
 const stateLabel=el('span',{class:'auth-account-state'});
 trigger.append(el('span',{},'Account',stateLabel));
 trigger.setAttribute('aria-controls',panel.id);
 trigger.setAttribute('aria-expanded','false');
 function setOpen(open,restore=false){
  if(open&&panel.hidden)panel.scrollTop=0;
  panel.hidden=!open;
  trigger.setAttribute('aria-expanded',String(open));
  if(restore)trigger.focus({preventScroll:true});
 }
 const root=header.parentElement,events=new AbortController(),options={signal:events.signal};
 const outside=e=>{
  if(!panel.hidden&&!panel.contains(e.target)&&!trigger.contains(e.target))setOpen(false);
 };
 root.addEventListener('pointerdown',outside,options);
 root.addEventListener('focusin',outside,options);
 header.addEventListener('keydown',e=>{
  if(panel.hidden)return;
  if(e.key==='Escape'){
   e.preventDefault();e.stopPropagation();setOpen(false,true);
  }else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){
   // Give the palette a visible return target before its handler runs.
   setOpen(false,true);
  }
 },options);
 const identity=el('p',{class:'auth-account-identity'}),status=el('p',{class:'entry-status',role:'status','aria-live':'polite'});
 let watch,acting=false,actionRevision=null,actionNotice=null;
 const control=(label,op)=>button(label,async()=>{
  if(acting)return;
  if(!actionRevision){void watch.refresh();return;}
  actionNotice=null;acting=true;
  if(op==='lock'||op==='signOut'){
   const revision=actionRevision,epoch=store.workspaceEpoch();
   onStop(op,()=>stopDisplayedAccount(op,revision,epoch));
   return;
  }
  try{const r=await request(op,{actionRevision,...(op==='signIn'?{remember:remember.input.checked}:{})});
   if(r?.notice==='state-changed')actionNotice=notice(r);status.textContent=notice(r);await watch.refresh();}
  catch{status.textContent='Account service unavailable.';}
  finally{acting=false;}
 },{className:'btn',text:label});
 const switchAccount=control('Switch account with Google','signIn'),lock=control('Lock desktop','lock'),out=control('Sign out','signOut'),signIn=control('Sign in','signIn'),retry=control('Retry server sign-out','retryRevocation');
 const leave=button('Return to sign-in',()=>store.exitLocal(),{className:'btn',text:'Return to sign-in'});
 const remembered=el('p',{class:'auth-account-identity'});
 const save=control('Retry saving','retryStorage');
 const buttons=[save,switchAccount,lock,out,signIn,retry,leave];
 panel.append(identity,remembered,remember.row,el('div',{class:'auth-actions'},...buttons),status);
 header.append(trigger,panel);
 for(const b of buttons)b.hidden=true;
 remember.row.hidden=true;
 watch=watchStatus(r=>{
  actionRevision=r?.actionRevision??null;
  if(!r){
   if(store.workspaceMode()==='account'){onTransition();return;}
   remembered.textContent='';identity.textContent='Local guest · Account service unavailable.';for(const b of buttons)b.hidden=true;leave.hidden=false;return;
  }
  if(r.busy||store.workspaceMode()==='account'&&r.status!=='signed-in'||
     r.status==='signed-in'&&(store.workspaceMode()!=='account'||r.workspaceEpoch!==store.workspaceEpoch())){
   onTransition();return;
  }
  const signed=r.status==='signed-in';
  save.hidden=!r.pendingSave;
  const detail=r.pendingSave?saveHeading(r):r.canRetryRevocation?'sign-out pending':signed?'signed in':'guest';
  const title=r.pendingSave?detail:'Account · '+detail;
  trigger.setAttribute('aria-label',title);trigger.title=title;
  trigger.toggleAttribute('data-warning',!!r.pendingSave||!!r.canRetryRevocation);
  stateLabel.textContent=' · '+detail;
  identity.textContent=signed?'Signed in as '+r.accountLabel:'Local guest';
  remembered.textContent=signed?(r.remembered?'Remembered after a clean close for up to 7 days. Sign in again after 24 hours idle.':'Until this browser closes or the session expires'):'';
  remember.row.hidden=r.canSignIn===false;
  remember.row.querySelector('span').textContent=signed?'Remember the next account after a clean close (up to 7 days)':'Remember this browser after a clean close (up to 7 days)';
  switchAccount.hidden=lock.hidden=out.hidden=!signed;
  signIn.hidden=signed;signIn.disabled=r.canSignIn===false;leave.hidden=signed;retry.hidden=!r.canRetryRevocation;
  status.textContent=r.pendingSave?notice(r):actionNotice||notice(r);
  if(r.pendingSave||['same-account','remember-failed'].includes(r.notice))setOpen(true);
 });
 void watch.refresh();return ()=>{events.abort();watch.dispose();};
}
