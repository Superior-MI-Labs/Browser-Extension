// The first-party controller replaces the historical Connect controller in the
// account-enabled build. Session is the sole source of restoration and revoke
// intent. Router remains the sole workspace authority. No renderer principal.
export const ACCOUNT_CHANNEL='smi.personal-account.v1';
export function createFirstPartyController({session,router,notify=()=>{},enabled=()=>true,hasPermission=async()=>true,noDesktopViews=async()=>false}){
 let job=null,generation=0,last='idle',bootChecked=false,bootJob=null;
 // An opaque, worker-local revision binds user intent to the observed account
 // presentation. It is not a credential and conveys no workspace authority.
 let actionRevision=crypto.randomUUID();
 const rotate=()=>{actionRevision=crypto.randomUUID()};
 // Document identity comes only from browser message metadata. Never
 // release a lock because a port vanished, a timer fired or a view reloaded.
 const views=new Set();
 let displayedEpoch=null;
 function resetViews(){views.clear();displayedEpoch=null}
 const begin=kind=>{const e=++generation;job={kind};rotate();return e};
 const finish=e=>{if(current(e)){job=null;rotate();publish()}};
 const stale=()=>reply(false,'state-changed');
 const publish=()=>{try{notify()}catch{}};
 const reply=(ok,notice)=>({ok,notice});
 const current=e=>generation===e;
 const working=()=>({ok:true,status:'working',busy:true,notice:'working',actionRevision,cancellable:['signIn','unlock','recheck'].includes(job?.kind)});
 function statusNotice(s,{offer,permitted,attached}){
  if(s.storageInterrupted)return 'storage-interrupted';
  if(offer)return 'switch-offered';
  if(s.recoveryRequired)return 'session-lost';
  if(s.revocationPending)return 'revocation-pending';
  if(!permitted)return 'permission-required';
  if(s.revocationExpired&&['idle','revocation-pending','verification-required'].includes(last))return 'revocation-expired';
  if(attached)return ['remember-failed','same-account'].includes(last)?last:'verified';
  // A completed repair supersedes the transient error that triggered it.
  if(s.requiresUnlock&&['idle','storage-interrupted','restore-unavailable'].includes(last))return 'verification-required';
  return ['switch-offered','verified'].includes(last)?'verification-required':last;
 }
 async function status(retry=true){
  if(!enabled())return {ok:true,status:'signed-out',busy:false,notice:'gateway-pending',actionRevision};
  if(job)return working();
  const e=generation,revision=actionRevision;
  try{
   const w=await router.inspectAccount(),s=await session.status(),permitted=await hasPermission();
   if(job)return working();
   if(!current(e)||revision!==actionRevision)return retry?status(false):{ok:false,status:'signed-out',busy:false,notice:'state-changed'};
   const mode=s.requiresUnlock?'locked':w.mode;
   const account=['account','locked'].includes(mode);
   if(!permitted)session.lock();
   const attached=permitted&&w.attached&&s.status==='signed-in';
   const retained=account&&s.status!=='signed-out';
   const offer=!s.pendingSave&&permitted&&retained&&mode==='locked'&&s.switchOffered===true;
   return {ok:true,status:attached?'signed-in':retained?'verification-required':'signed-out',busy:false,actionRevision,
    notice:statusNotice(s,{offer,permitted,attached}),
    ...(s.pendingSave?{pendingSave:s.pendingSave,backupSaved:s.backupSaved,lockProtected:s.lockProtected}:{}),
    ...(attached?{accountLabel:s.accountLabel}:{}),workspaceMode:mode,workspaceEpoch:w.epoch,remembered:account&&s.remembered===true,canRecheck:!s.pendingSave&&permitted&&retained&&!attached&&!offer,switchOffered:offer,
    canSignOut:attached||retained,canRetryRevocation:s.revocationPending===true,canSignIn:!s.pendingSave&&permitted&&!s.revocationPending&&!offer};
  }catch{return {ok:false,status:'signed-out',busy:false,notice:'unavailable'};}
 }
 async function pause(e){
  const result=await router.pauseAccount();
  // The selection store and the session port are independent. A failed
  // selection must not turn a deliberate lock into a normal boot restore.
  if(!result.ok&&current(e)){
   // Both failures describe the same interrupted storage operation.
   // Keep the failed router result even if its fallback also failed.
   try{await session.requireUnlock()}catch{/* the lease is already fenced */}
  }
  return result;
 }
 async function start(kind,remember=false,source,toolbar=false){
  if(!enabled())return reply(false,'gateway-pending');
  if(job)return reply(false,'busy');
  const e=begin(kind);last='working';
  const interactive=['signIn','unlock','confirmSwitch'].includes(kind);
  let committed=false,freshToolbar=false;
  if(kind==='signIn')job.resume=session.suspend();
  else if(interactive)session.lock();
  const committing=consent=>{
   if(!current(e))throw Object.assign(Error('Cancelled'),{code:'cancelled'});
   remember=consent;job={kind:'committing'};rotate();publish();
  };
  publish();
  try{
   if(!await hasPermission()||!current(e))throw Error('Permission unavailable');
   if(interactive){
    // Fence every old view before provider interaction. Only an explicit
    // cancellation of an open switch may reattach the in-memory prior lease.
    const state=await session.status();
    if(!current(e))return reply(false,'cancelled');
    if(state.pendingSave){last='storage-interrupted';return reply(false,last)}
    if(state.revocationPending||!!state.switchOffered!==(kind==='confirmSwitch'))return reply(false,'invalid');
    const unlock=kind==='unlock'||!job.resume&&state.status==='verification-required';
    freshToolbar=toolbar&&kind==='signIn'&&!job.resume&&!views.size&&displayedEpoch===null&&
     state.status==='signed-out'&&!state.recoveryRequired;
    if(!(await pause(e)).ok||!current(e))throw Object.assign(Error('Workspace unavailable'),{code:'storage-interrupted'});
    const result=kind==='confirmSwitch'?await session.confirmSwitch(committing):
     await session.signIn({remember,source,unlock,onCommit:committing});
    if(!current(e))return reply(false,'cancelled');
    if(result.offered){last='switch-offered';return reply(true,last)}
    committed=true;
   }else await session.recheck();
   if(!current(e))return reply(false,'cancelled');
   if(!await hasPermission()||!current(e))throw Error('Permission unavailable');
   await session.protectView();
   if(!current(e))return reply(false,'cancelled');
   resetViews();
   const attached=await router.attachAccount();
   if(!current(e))return reply(false,'cancelled');
   if(!attached.ok)throw Object.assign(Error('Workspace unavailable'),{code:attached.code});
   last='verified';
   if(interactive&&remember){
    try{await session.remember()}catch{if(current(e))last='remember-failed'}
   }
   // A first toolbar sign-in can finish with no document to close. No
   // private response can leave workspace() during this commit. Never use
   // absence to clean up a displayed view, switch, unlock or interrupted stop.
   if(freshToolbar&&current(e)&&job?.kind==='committing'&&last==='verified'){
    try{
     if(await noDesktopViews()===true&&current(e)&&job?.kind==='committing'&&!views.size&&displayedEpoch===null){
      await session.releaseView();
     }
    }catch{/* An uncertain inventory or release leaves the protection in place. */}
   }
   return current(e)?reply(true,last):reply(false,'cancelled');
  }catch(error){
   if(!current(e))return reply(false,'cancelled');
   if(error?.code==='cancelled'&&job?.resume){
    await stop('cancel');return reply(false,'cancelled');
   }
   // Failed renewals leave a non-authorizing continuation for deliberate
   // retry. An incomplete new login must not leave an attaching lease.
   session.lock();
   if(committed)try{await session.signOut()}catch{}
   if(!current(e))return reply(false,'cancelled');
   last=error?.code==='ledger-changed'?'session-lost':kind==='recheck'?'restore-unavailable':
    kind==='unlock'&&error?.code==='denied'?'unlock-denied':
    (['same-account','account-storage-unavailable','storage-interrupted','cancelled','timeout','denied','busy'].includes(error?.code)?error.code:'unavailable');
   return reply(false,last);
  }finally{finish(e)}
 }
 async function stop(kind){
  if(job&& !['signIn','unlock','recheck'].includes(job.kind))return reply(false,'busy');
  const resume=kind==='cancel'?job?.resume:null;
  const e=begin(kind);last='working';bootChecked=true;
  // Fence session and router before any asynchronous cleanup.
  session.lock();
  const op=kind==='local'?router.enterLocal():kind==='cancel'?pause(e):router.signOutAccount();publish();
  try{
   if(!(await op).ok){
    if(kind!=='cancel'&&current(e)){
     const state=await session.status();
     if(current(e)&&state.status==='verification-required')await session.signOut();
    }
    throw Error('Workspace unavailable');
   }
   if(resume&&current(e)&&await resume()){
    await session.protectView();
    resetViews();
    if(!current(e)||!(await router.attachAccount()).ok){session.lock();throw Error('Workspace unavailable')}
    last='verified';return reply(true,last);
   }
   const s=await session.status();
   if(!current(e))return reply(false,'cancelled');
   last=s.recoveryRequired?'session-lost':s.revocationPending?'revocation-pending':kind==='cancel'?'cancelled':'idle';
   return reply(kind==='local'||(!s.revocationPending&&!s.recoveryRequired),last);
  }catch{if(!current(e))return reply(false,'cancelled');last='storage-interrupted';return reply(false,last)}
  finally{finish(e)}
 }
 async function restoreForBoot(){
  if(!enabled())return;
  if(bootJob)return bootJob;
  if(job)return;
  if(bootChecked)return;
  bootChecked=true;const e=generation;
  bootJob=(async()=>{
   try{
    const w=await router.inspectAccount();
    if(!current(e)||job||w.attached)return;
    const s=await session.status({selection:w.mode});
    if(current(e)&&!job&&w.mode==='account'&&!s.requiresUnlock&&s.status==='verification-required')await start('recheck');
   }catch{/* no authority from an unreadable record */}
  })();
  try{await bootJob}finally{bootJob=null}
 }
 // Register only a successful account boot. No document may clear a
 // restriction unless it actually received this worker's current workspace.
 async function workspace(message,documentId){
  const denied={ok:false,code:'workspace-locked'};
  if(message.type==='boot')await restoreForBoot();
  // Deny stale writes before the router can apply them. Local workspaces
  // have no account partition and retain their own request checks.
  else if(!views.has(documentId)&&router.currentAccountPartition())return denied;
  const e=generation;
  const result=await router.run(message);
  if(!result?.ok||result.workspace?.mode!=='account')return result;
  if(!documentId||typeof documentId!=='string'||job||!current(e))return denied;
  if(message.type!=='boot'){
   return displayedEpoch===result.workspace.epoch&&views.has(documentId)?result:denied;
  }
  // Count this boot before waiting for storage, so a simultaneous last
  // close cannot remove the lock between arming and delivering this view.
  if(displayedEpoch!==result.workspace.epoch){resetViews();displayedEpoch=result.workspace.epoch}
  views.add(documentId);
  try{await session.protectView()}catch{return denied}
  if(job||!current(e)||!views.has(documentId)||displayedEpoch!==result.workspace.epoch)return denied;
  return result;
 }
 async function closeView(documentId,workspaceEpoch){
  if(job||!documentId||!workspaceEpoch||displayedEpoch!==workspaceEpoch||!views.delete(documentId))return stale();
  if(views.size)return reply(true,'idle');
  displayedEpoch=null;
  try{await session.releaseView();return reply(true,'idle')}
  catch{return reply(false,'storage-interrupted')}
 }
 async function run(message,{full=false,toolbar=false,source,documentId}={}){
  if(message?.channel===ACCOUNT_CHANNEL&&message.op==='closeView'){
   if(Object.keys(message).some(k=>!['channel','op','workspaceEpoch'].includes(k)))return reply(false,'invalid');
   return closeView(documentId,message.workspaceEpoch);
  }
  if(!message||message.channel!==ACCOUNT_CHANNEL||typeof message.op!=='string'||
   Object.keys(message).some(k=>!['channel','op',...(message.op!=='status'?['actionRevision']:[]),...(message.op==='signIn'?['remember']:[]),...(['lock','signOut'].includes(message.op)?['workspaceEpoch']:[])].includes(k))||
   (Object.hasOwn(message,'remember')&&typeof message.remember!=='boolean'))return reply(false,'invalid');
  if(message.op==='status')return status();
  if(!['useLocal','signIn','cancel','recheck','restore','signOut','lock','retryStorage','retryRevocation','confirmSwitch','declineSwitch'].includes(message.op))return reply(false,'invalid');
  // A desktop command carries its displayed workspace. A fresh action
  // revision from another view cannot redirect it to a different selection.
  const sameView=s=>!Object.hasOwn(message,'workspaceEpoch')||
   typeof message.workspaceEpoch==='string'&&message.workspaceEpoch===s.workspaceEpoch;
  const observed=message.actionRevision;
  if(typeof observed!=='string'||observed!==actionRevision)return stale();
  const stillCurrent=()=>observed===actionRevision;
  // Both trusted extension surfaces share the same one-use action revision.
  if(message.op==='useLocal'){
   if(job)return reply(false,full?'busy':'open-full');
   // A stale popup must not revoke an already attached account or interrupt a
   // full-desktop authentication transaction. Guest entry is allowed only
   // from a settled, non-authorizing surface.
   if(!full){
    const e=generation,s=await status();
    if(!stillCurrent())return stale();
    if(!current(e)||job||!s.ok||s.status==='signed-in')return reply(false,'open-full');
   }
   return stop('local');
  }
  if(!enabled())return reply(false,'gateway-pending');
  switch(message.op){
   case 'signIn':return start('signIn',message.remember===true,source,toolbar);
   case 'confirmSwitch':
   case 'declineSwitch':{
    const e=generation,s=await status();
    if(!stillCurrent())return stale();
    if(!current(e)||job||!s.switchOffered)return reply(false,'invalid');
    if(message.op==='confirmSwitch')return start('confirmSwitch');
    const n=begin('decline');publish();
    try{await session.declineSwitch();last='verification-required';return reply(true,last)}
    catch{last='unavailable';return reply(false,last)}
    finally{finish(n)}
   }
   case 'cancel':return job&&['signIn','unlock','recheck'].includes(job.kind)?stop('cancel'):reply(false,'idle');
   case 'recheck':
   case 'restore':{
    const e=generation,s=await status();
    if(!stillCurrent())return stale();
    if(!current(e)||job||s.canRecheck!==true)return reply(false,'invalid');
    return s.workspaceMode==='locked'?start('unlock',s.remembered,source):start('recheck');
   }
   case 'signOut':{
    const e=generation,s=await status();
    if(!stillCurrent()||!sameView(s))return stale();
    if(!current(e)||job||s.canSignOut!==true)return reply(false,'idle');
    return stop('signOut');
   }
   case 'lock':{
    const e=generation,s=await status();
    if(!stillCurrent()||!sameView(s))return stale();
    // An open desktop may outlive the worker's lease. A current action
    // can still lock that retained selection without renewing it first.
    const retained=['account','locked'].includes(s.workspaceMode)&&s.status==='verification-required'&&
     !s.switchOffered&&!s.pendingSave&&s.canSignOut;
    if(!current(e)||job||!(s.status==='signed-in'||retained))return reply(false,'idle');
    const n=begin('lock');bootChecked=true;session.lock();
    const op=pause(n);publish();
    try{last=(await op).ok?'idle':'storage-interrupted';return reply(last==='idle',last)}
    catch{last='storage-interrupted';return reply(false,last)}
    finally{finish(n)}
   }
   case 'retryStorage':{
    if(job)return reply(false,'busy');
    // Reuse serialized local maintenance. No credentials or action type
    // come from the view. Notify both surfaces even if no key changed.
    const n=begin('retryStorage');
    try{
     const s=await session.status();
     if(s.pendingSave)return reply(false,'storage-interrupted');
     return reply(true,s.revocationPending?'revocation-pending':s.requiresUnlock?'verification-required':'idle');
    }catch{return reply(false,'storage-interrupted')}
    finally{finish(n)}
   }
   case 'retryRevocation':{
    const e=generation,s=await status();
    if(!stillCurrent())return stale();
    if(!current(e)||job||!s.canRetryRevocation)return reply(false,'idle');
    const n=begin('retry');publish();
    try{const confirmed=await session.retryRevocation();last=confirmed?'idle':(await session.status()).recoveryRequired?'session-lost':'revocation-pending';return reply(confirmed,last)}
    catch{last='revocation-pending';return reply(false,last)}
    finally{finish(n)}
   }
   default:return reply(false,'invalid');
  }
 }
 // An ordinary lease may revalidate on the next boot. Never auto-renew a
 // manual lock, failed switch, sign-out or expired continuation.
 async function expire(){
  const e=generation;
  try{
   const s=await session.status({alarmFired:true});
   if(!current(e)||job||s.status==='signed-in')return;
   bootChecked=false;session.lock();
   const n=begin('expiry');last=s.status==='verification-required'?'verification-required':'idle';
   finish(n);
  }catch{
   if(current(e)&&!job){bootChecked=true;session.lock();rotate();last='storage-interrupted';publish()}
  }
 }
 async function permissionLost(){if(!await hasPermission()){session.lock();bootChecked=true;publish();return stop('signOut')}}
 return Object.freeze({run,workspace,restoreForBoot,expire,permissionLost});
}
