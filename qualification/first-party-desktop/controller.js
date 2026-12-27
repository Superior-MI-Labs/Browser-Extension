// The first-party controller replaces the historical Connect controller in the
// account-enabled build. Session is the sole source of restoration and revoke
// intent. Router remains the sole workspace authority. No renderer principal.
export const ACCOUNT_CHANNEL='smi.personal-account.v1';
export function createFirstPartyController({session,router,notify=()=>{},enabled=()=>true,hasPermission=async()=>true}){
 let job=null,generation=0,last='idle',bootChecked=false,bootJob=null;
 const publish=()=>{try{notify()}catch{}};
 const reply=(ok,notice)=>({ok,notice});
 const current=e=>generation===e;
 const working=()=>({ok:true,status:'working',busy:true,notice:'working',cancellable:job?.kind==='signIn'||job?.kind==='recheck'});
 async function status(){
  if(!enabled())return {ok:true,status:'signed-out',busy:false,notice:'gateway-pending'};
  if(job)return working();
  const e=generation;
  try{
   const w=await router.inspectAccount(),s=await session.status(),permitted=await hasPermission();
   if(!current(e)||job)return working();
   const account=['account','locked'].includes(w.mode);
   if(!permitted)session.lock();
   const attached=permitted&&w.attached&&s.status==='signed-in';
   const retained=account&&s.status!=='signed-out';
   if(permitted&&account&&s.status==='confirmation-required')return {ok:true,status:'confirmation-required',busy:false,notice:'confirm-account',workspaceMode:w.mode,accountLabel:s.accountLabel,confirmationId:s.confirmationId,canConfirm:true,canSignIn:false,canCancel:true,remembered:false};
   return {ok:true,status:attached?'signed-in':retained?'verification-required':'signed-out',busy:false,
    notice:s.revocationPending?'revocation-pending':!permitted?'permission-required':attached?(['remember-failed','already-signed-in'].includes(last)?last:'verified'):last==='verified'?'verification-required':last,
    ...(attached?{accountLabel:s.accountLabel}:{}),workspaceMode:w.mode,remembered:account&&s.remembered===true,canRecheck:permitted&&retained&&!attached,
    canSignOut:attached||retained,canRetryRevocation:s.revocationPending===true,canSignIn:permitted&&!s.revocationPending};
  }catch{return {ok:false,status:'signed-out',busy:false,notice:'unavailable'};}
 }
 async function start(kind,remember=false,confirmationId){
  if(!enabled())return reply(false,'gateway-pending');
  if(job)return reply(false,'busy');
  const e=++generation;job={kind};last='working';publish();
  try{
   if(!await hasPermission()||!current(e))throw Error('Permission unavailable');
   if(kind==='signIn'){
    // The durable signed-out marker comes before cleanup. A worker death
    // cannot passively restore a former grant during explicit replacement.
    if(!(await router.signOutAccount()).ok||!current(e))throw Error('Workspace unavailable');
    if((await session.status()).revocationPending)throw Error('Revocation pending');
    if(!current(e)||!(await router.beginAccount()).ok||!current(e))throw Error('Workspace unavailable');
    await session.signIn({remember});
    if(!current(e))return reply(false,'cancelled');
    last='confirm-account';return reply(true,last);
   }else if(kind==='confirm'){const result=await session.confirm(confirmationId);remember=result.remember;}
   else await session.recheck();
   if(!current(e))return reply(false,'cancelled');
   if(!await hasPermission()||!current(e))throw Error('Permission unavailable');
   const attached=await router.attachAccount();
   if(!current(e))return reply(false,'cancelled');
   if(!attached.ok){
    if(attached.code==='account-unchanged'){
     await session.signOut();if(!current(e))return reply(false,'cancelled');
     last='same-account';return reply(false,last);
    }
    throw Error('Workspace unavailable');
   }
   last='verified';
   if(kind==='confirm'&&remember){
    try{await session.remember()}catch{if(current(e))last='remember-failed'}
   }
   return current(e)?reply(true,last):reply(false,'cancelled');
  }catch(error){
   if(!current(e))return reply(false,'cancelled');
   // Failed renewals leave a non-authorizing continuation for deliberate
   // retry. An incomplete new login must not leave an attaching lease.
   session.lock();
   if(kind==='signIn'||kind==='confirm')try{await session.signOut()}catch{}
   if(!current(e))return reply(false,'cancelled');
   last=kind==='recheck'?'restore-unavailable':(['account-mismatch','cancelled','timeout','denied','busy'].includes(error?.code)?error.code:'unavailable');
   return reply(false,last);
  }finally{if(current(e))job=null;publish()}
 }
 async function stop(kind){
  if(job&& !['signIn','recheck'].includes(job.kind))return reply(false,'busy');
  const e=++generation;job={kind};last='working';bootChecked=true;
  // Fence session and router before any asynchronous cleanup.
  session.lock();
  const op=kind==='local'?router.returnLocal():router.signOutAccount();publish();
  try{
   if(!(await op).ok)throw Error('Workspace unavailable');
   const s=await session.status();
   if(!current(e))return reply(false,'cancelled');
   last=s.revocationPending?'revocation-pending':'idle';
   return reply(!s.revocationPending,last);
  }catch{last='unavailable';return reply(false,last)}
  finally{if(current(e)){job=null;publish()}}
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
    if(!current(e)||job||w.mode!=='account'||w.attached)return;
    const s=await session.status();
    if(current(e)&&!job&&s.status==='verification-required')await start('recheck');
   }catch{/* no authority from an unreadable record */}
  })();
  try{await bootJob}finally{bootJob=null}
 }
 async function run(message,{full=false}={}){
  if(!message||message.channel!==ACCOUNT_CHANNEL||typeof message.op!=='string'||
   Object.keys(message).some(k=>!['channel','op',...(message.op==='signIn'?['remember']:message.op==='confirm'?['confirmationId']:[])].includes(k))||
   (Object.hasOwn(message,'remember')&&typeof message.remember!=='boolean')||(message.op==='confirm'&&(typeof message.confirmationId!=='string'||!/^[0-9a-f-]{36}$/.test(message.confirmationId))))return reply(false,'invalid');
  if(message.op==='status')return status();
  if(!full)return reply(false,'open-full');
  if(message.op==='useLocal')return stop('local');
  if(!enabled())return reply(false,'gateway-pending');
  switch(message.op){
   case 'signIn':return start('signIn',message.remember===true);
   case 'confirm':{
    const e=generation,s=await status();
    if(!current(e)||job||!s.canConfirm||s.confirmationId!==message.confirmationId)return reply(false,'invalid');
    return start('confirm',false,message.confirmationId);
   }
   case 'cancel':{
    if(job)return ['signIn','recheck'].includes(job.kind)?stop('cancel'):reply(false,'busy');
    const e=generation,s=await status();return current(e)&&!job&&s.canCancel?stop('cancel'):reply(false,'idle');
   }
   case 'recheck':
   case 'restore':{
    const e=generation,s=await status();
    if(!current(e)||job||s.canRecheck!==true)return reply(false,'invalid');
    return start('recheck');
   }
   case 'signOut':{
    const e=generation,s=await status();
    if(!current(e)||job||s.canSignOut!==true)return reply(false,'idle');
    return stop('signOut');
   }
   case 'lock':{
    const e=generation,s=await status();
    if(!current(e)||job||s.status!=='signed-in')return reply(false,'idle');
    const n=++generation;job={kind:'lock'};bootChecked=true;session.lock();
    const op=router.pauseAccount();publish();
    try{last=(await op).ok?'idle':'unavailable';return reply(last==='idle',last)}
    catch{last='unavailable';return reply(false,last)}
    finally{if(current(n)){job=null;publish()}}
   }
   case 'retryRevocation':{
    const e=generation,s=await status();
    if(!current(e)||job||!s.canRetryRevocation)return reply(false,'idle');
    const n=++generation;job={kind:'retry'};publish();
    try{const confirmed=await session.retryRevocation();last=confirmed?'idle':'revocation-pending';return reply(confirmed,last)}
    catch{last='revocation-pending';return reply(false,last)}
    finally{if(current(n)){job=null;publish()}}
   }
   default:return reply(false,'invalid');
  }
 }
 // An expiry event is a fence/notification, not a renewal poll. Explicit
 // lock is persistent; expired access requires a deliberate verified recheck.
 async function expire(){
  if(job)return;
  const e=generation;
  try{const s=await session.status();if(current(e)&&!job&&s.status!=='signed-in'){bootChecked=true;session.lock();if(s.revocationPending)await session.retryRevocation();last='verification-required';publish()}}
  catch{if(current(e)){bootChecked=true;session.lock();last='unavailable';publish()}}
 }
 async function permissionLost(){if(!await hasPermission()){session.lock();bootChecked=true;publish();return stop('signOut')}}
 return Object.freeze({run,restoreForBoot,expire,permissionLost});
}
