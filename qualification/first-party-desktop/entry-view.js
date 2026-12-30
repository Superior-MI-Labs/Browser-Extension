// One entry surface, one worker status projection. No renderer credentials or
// second authentication gate. Account labels are displayed only after attach.
import {el,button} from '../engine/dom.js';
import {icon} from '../engine/icons.js';
export const request=(op,fields={})=>chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op,...fields});
const notices={
 'account-storage-unavailable':'Your account data could not be opened. No data was replaced. Try again or continue locally.',
 'unlock-denied':'Desktop still locked. Choose the original account to unlock, or choose another account to switch.',
 denied:'Verification failed. No workspace opened. You can try again or continue locally.',
 timeout:'Sign-in timed out. Please try again.',
 'gateway-pending':'Account service is not available yet. You can continue locally.',
 'verification-required':'Your session is locked. Unlock or sign in again.',
 'remember-failed':'Signed in, but this browser could not save the remember preference.',
 'same-account':'You chose the current account. Select Unlock desktop to return to it.',
 busy:'The account service is busy. Wait a moment and try again.',
 'restore-unavailable':'Session verification was unavailable. Try again or sign in.',
 unavailable:'Account verification unavailable. No account workspace opened.',
 cancelled:'Sign-in cancelled.',
 'revocation-pending':'Signed out locally. Server revocation has not been confirmed. Retry before signing in again.',
 'permission-required':'Account access permission is unavailable.',
 'state-changed':'Account state changed. Review your current session and try again.',
 invalid:'This action is no longer available. Please try again.',
};
const notice=r=>notices[r?.notice]??'';
const fullDesktop=()=>window.open(chrome.runtime.getURL('desktop.html'),'_blank','noopener');
function rememberControl(next=false){
 const input=el('input',{type:'checkbox'});
 return {input,row:el('label',{class:'account-remember'},input,el('span',{text:next?'Remember the next account for this test window':'Remember this browser for this test window (up to 30 minutes)'}))};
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
export function mountEntry(mount,{surface,epoch=null,bootError=null,desktopReady=false,onReady,onRepair,starting=false}){
 const full=surface==='full';
 const heading=el('h1',{text:'Sign in to Superior MI',tabindex:'-1'});
 const intro=el('p',{text:'Choose a Google account for this test, or continue locally on this browser.'});
 const status=el('p',{role:'status','aria-live':'polite',class:'entry-status'});
 const remember=rememberControl();
 let acting=false,watch,actionRevision=null,actionNotice=null;
 const section=el('section',{class:'entry-screen auth-entry','aria-label':'Sign in to Superior MI','aria-busy':'true'});
 const actions=el('div',{class:'auth-actions'});
 const showBusy=()=>{section.setAttribute('aria-busy','true');status.textContent='Working…';for(const b of actions.querySelectorAll('button'))b.disabled=true;};
 const action=(label,op,primary=false)=>button(label,async()=>{
  if(acting&&op!=='cancel')return;
  if(!full&&op!=='useLocal'){fullDesktop();return;}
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
 const signOut=action('Sign out','signOut');
 const signIn=action('Sign in','signIn',true),unlock=action('Unlock desktop','recheck',true),
  local=action('Continue locally','useLocal'),retry=action('Retry server sign-out','retryRevocation'),cancel=action('Cancel','cancel');
 const reconnect=button('Retry connection',()=>void watch.refresh(),{className:'btn auth-secondary',text:'Retry connection'});
 reconnect.hidden=true;
 const repair=button('Repair local data',()=>onRepair?.(),{className:'btn auth-secondary',text:'Repair local data'});
 repair.hidden=!onRepair;
 actions.append(unlock,signIn,signOut,local,retry,cancel,reconnect,repair);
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
   signOut.hidden=unlock.hidden=retry.hidden=cancel.hidden=true;remember.row.hidden=true;
   reconnect.hidden=false;reconnect.disabled=false;repair.hidden=!onRepair;repair.disabled=!onRepair;return;
  }
  reconnect.hidden=true;
  // Entry pages wait for the final, hydrated epoch—not an intermediate
  // selection marker or the provider's verification notification.
  if(!r.busy&&!acting&&(r.status==='signed-in'&&(desktopReady||r.workspaceEpoch!==epoch)||
     r.workspaceMode==='local'&&(desktopReady||r.workspaceEpoch!==epoch&&(epoch!==null||bootError==='workspace-changed')))){onReady();return;}
  const busy=r.busy||acting,locked=r.canRecheck===true;
  section.setAttribute('aria-busy',String(busy));
  intro.textContent=busy?'Complete verification in the sign-in tab.':locked?(r.workspaceMode==='locked'?'Unlock with your original Google account. If it’s missing, select “Use another account” on Google. Continuing locally signs you out.':'Retry your session or sign in with another account.'):(full?'Choose a Google account for this test, or continue locally on this browser.':'Sign in opens your full desktop for authentication. Or continue locally here.');
  if(locked&&!full)intro.textContent='Open the full desktop to unlock or switch accounts. Continuing locally signs you out.';
  signIn.hidden=busy;signIn.disabled=r.canSignIn===false||busy;
  const label=locked?'Choose another Google account':'Sign in';signIn.setAttribute('aria-label',label);signIn.title=label;signIn.querySelector('span').textContent=label;
  signOut.hidden=busy||!full||!r.canSignOut;signOut.disabled=signOut.hidden;
  unlock.hidden=busy||!locked;unlock.disabled=busy;
  remember.row.hidden=busy||!full;remember.input.disabled=busy;
  remember.row.querySelector('span').textContent=locked?'Remember the next account for this test window':'Remember this browser for this test window (up to 30 minutes)';
  local.hidden=busy;local.disabled=busy;retry.hidden=busy||!r.canRetryRevocation;retry.disabled=busy;
  cancel.hidden=!r.busy||!r.cancellable||!full;cancel.disabled=cancel.hidden;
  repair.hidden=busy||!onRepair;repair.disabled=busy;
  status.textContent=busy?'Waiting for account verification…':actionNotice||notice(r)||(bootError==='storage-damaged'||bootError==='storage-unsupported'?'Local data needs attention before it can be opened.':'');
 }
 for(const b of actions.querySelectorAll('button'))b.disabled=true;
 signOut.hidden=unlock.hidden=retry.hidden=cancel.hidden=true;remember.row.hidden=true;
 if(starting){intro.textContent='Checking your session…';status.textContent='';return ()=>{};}
 watch=watchStatus(render);void watch.refresh();
 heading.focus({preventScroll:true});
 return watch.dispose;
}
export function mountAccountMenu(header,{surface,store,onTransition}){
 const full=surface==='full',remember=rememberControl(true);
 const panel=el('section',{class:'launcher auth-account-menu','aria-label':'Account Center',hidden:true});
 const trigger=button('Account controls',()=>{panel.hidden=!panel.hidden;trigger.setAttribute('aria-expanded',String(!panel.hidden));},{className:'chrome-action',text:'Account'});
 trigger.setAttribute('aria-expanded','false');
 const identity=el('p',{class:'auth-account-identity'}),status=el('p',{class:'entry-status',role:'status','aria-live':'polite'});
 let watch,acting=false,actionRevision=null,actionNotice=null;
 const control=(label,op)=>button(label,async()=>{
  if(acting)return;
  if(!full){fullDesktop();return;}
  if(!actionRevision){void watch.refresh();return;}
  actionNotice=null;acting=true;
  try{const r=await request(op,{actionRevision,...(op==='signIn'?{remember:remember.input.checked}:{})});
   if(r?.notice==='state-changed')actionNotice=notice(r);status.textContent=notice(r);await watch.refresh();}
  catch{status.textContent='Account service unavailable.';}
  finally{acting=false;}
 },{className:'btn',text:label});
 const switchAccount=control('Switch account with Google','signIn'),lock=control('Lock desktop','lock'),out=control('Sign out','signOut'),signIn=control('Sign in','signIn'),retry=control('Retry server sign-out','retryRevocation');
 const leave=button('Return to sign-in',()=>store.exitLocal(),{className:'btn',text:'Return to sign-in'});
 const manage=button('Manage account in full desktop',fullDesktop,{className:'btn',text:'Manage account'});
 const remembered=el('p',{class:'auth-account-identity'});
 const buttons=[switchAccount,lock,out,signIn,retry,leave,manage];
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
  if(r.busy||store.workspaceMode()==='account'&&r.status!=='signed-in'){onTransition();return;}
  const signed=r.status==='signed-in';
  const title=signed?'Account · signed in':r.canRetryRevocation?'Account · sign-out pending':'Account · guest';
  trigger.setAttribute('aria-label',title);trigger.querySelector('span').textContent=title;
  identity.textContent=signed?'Signed in as '+r.accountLabel:'Local guest';
  remembered.textContent=signed?(r.remembered?'Remembered for this test window':'Only until this browser closes or the test ends'):'';
  remember.row.hidden=!full;switchAccount.hidden=!full||!signed;lock.hidden=!full||!signed;out.hidden=!full||!signed;manage.hidden=full||!signed;
  signIn.hidden=signed;signIn.disabled=r.canSignIn===false;leave.hidden=signed;retry.hidden=!full||!r.canRetryRevocation;
  status.textContent=actionNotice||notice(r);
  if(['same-account','remember-failed'].includes(r.notice))panel.hidden=false;
 });
 void watch.refresh();return watch.dispose;
}
