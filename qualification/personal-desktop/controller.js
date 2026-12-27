// Worker-owned account controls; a renderer supplies neither a principal nor a credential.
export const ACCOUNT_CHANNEL='smi.personal-account.v1';
export function createAccountController({session,router,remembered,notify=()=>{},enabled=()=>true}){
 let active=null,generation=0,last='idle',bootChecked=false,bootJob=null,stopping=false;
 const update=()=>{try{notify();}catch{}};
 async function status(){
  if(!enabled())return {ok:true,status:'signed-out',busy:false,notice:'gateway-pending',remembered:false};
  if(active)return {ok:true,status:'working',busy:true,notice:'working',remembered:false,cancellable:!stopping};
  const epoch=generation;
  try{
   const credential=await session.status(),workspace=await router.inspectAccount();
   let preferenceFailed=false;const saved=await remembered.read().catch(()=>{preferenceFailed=true;return null;});
   if(active||epoch!==generation)return {ok:true,status:'working',busy:true,notice:'working',remembered:false,cancellable:!!active&&!stopping};
   const attached=credential.status==='signed-in'&&workspace.attached;
   const accountMode=['account','locked'].includes(workspace.mode);
   const retained=accountMode&&credential.status!=='signed-out';
   const hasRemembered=accountMode&&!!saved;
   const state=attached?'signed-in':accountMode&&(retained||hasRemembered||workspace.mode==='locked')?'verification-required':'signed-out';
   const notice=attached?(preferenceFailed?'remember-failed':['remember-failed','same-account'].includes(last)?last:'verified'):last==='verified'?'verification-required':last;
   return {ok:true,status:state,busy:false,notice,workspaceMode:workspace.mode,remembered:hasRemembered,canRecheck:!attached&&retained,canSignOut:attached||retained||hasRemembered};
  }catch{return {ok:false,status:'signed-out',busy:false,notice:'unavailable',remembered:false};}
 }
 async function stop(local=false,{forget=true}={}){
  if(stopping)return {ok:false,notice:'busy'};
  const epoch=++generation;active=epoch;stopping=true;last='working';bootChecked=false;
  // Fence account authority synchronously before touching durable preferences.
  const transition=local?router.returnLocal():forget?router.signOutAccount():router.lockAccount();update();
  try{
   const [result]=await Promise.all([transition,forget?remembered.forget():Promise.resolve()]);
   if(!result.ok)throw Error('Workspace unavailable');
   last='idle';return {ok:true,notice:'idle'};
  }catch{last='unavailable';return {ok:false,notice:last};}
  finally{if(generation===epoch){active=null;stopping=false;update();}}
 }
 async function start(kind,{remember=false,expected=null}={}){
  if(!enabled())return {ok:false,notice:'gateway-pending'};
  if(active)return {ok:false,notice:'busy'};
  const epoch=++generation;active=epoch;last='working';update();
  const current=()=>generation===epoch;
  try{
   let previous=null;
   if(kind==='signIn'){
    previous=router.currentAccountPartition();
    // A previous preference must never restore while an explicit switch is in
    // progress. Fence first, persist signed-out, then erase old remember state.
    if(!(await router.signOutAccount()).ok||!current())throw Error('Workspace unavailable');
    await remembered.forget();
    if(!current()||!(await router.beginAccount()).ok||!current())throw Error('Workspace unavailable');
    await session.signIn();
   }else if(kind==='restore'){
    if(!expected||!current())throw Error('No remembered account');
    await session.restore();
   }else{
    await session.recheck();
   }
   if(!current())return {ok:false,notice:'cancelled'};
   const attached=await router.attachAccount(kind==='restore'?expected.partition:null,{excludePartition:kind==='signIn'?previous:null});
   if(!current())return {ok:false,notice:'cancelled'};
   if(!attached.ok){
    // The verified receipt is insufficient when the requested identity
    // did not match the operation. Do not attach, report success or save it.
    const mismatch=attached.code==='account-unchanged'?'same-account':attached.code==='account-mismatch'?'restore-mismatch':null;
    if(mismatch){
     await session.signOut();
     if(!current())return {ok:false,notice:'cancelled'};
     last=mismatch;return {ok:false,notice:last};
    }
    throw Error('Workspace unavailable');
   }
   last='verified';
   try{
    if(kind==='signIn'&&remember)await remembered.save(attached.partition);
    if(kind==='restore')await remembered.restored();
   }catch{last='remember-failed';}
   return current()?{ok:true,notice:last}:{ok:false,notice:'cancelled'};
  }catch{
   if(!current())return {ok:false,notice:'cancelled'};
   await session.signOut().catch(()=>{});
   if(current())last=kind==='restore'?'restore-unavailable':'unavailable';
   return {ok:false,notice:current()?last:'cancelled'};
  }finally{if(current()){active=null;update();}}
 }
 // Only at a deliberate desktop boot, never on a status read, timer or poll.
 // A surviving browser-session token must be freshly verified after a worker
 // restart. A browser restart can make one silent, opt-in provider attempt.
 async function restoreForBoot(){
  if(!enabled()||active)return;
  if(bootJob)return bootJob;
  if(bootChecked)return;
  bootChecked=true;
  const original=generation;
  bootJob=(async()=>{
   try{
    const workspace=await router.inspectAccount();
    if(active||original!==generation||workspace.mode!=='account'||workspace.attached)return;
    const credential=await session.status();
    if(active||original!==generation)return;
    if(credential.status==='verification-required'||credential.status==='signed-in'){
     await start('recheck');return;
    }
    const expected=await remembered.claimAutomatic();
    if(expected&&!active&&original===generation)await start('restore',{expected});
   }catch{/* Locked is the safe fallback; no authority from the preference. */}
  })();
  try{await bootJob;}finally{bootJob=null;}
 }
 async function run(message,{full=false}={}){
  if(!message||message.channel!==ACCOUNT_CHANNEL||typeof message.op!=='string')return {ok:false,notice:'invalid'};
  const keys=Object.keys(message);
  if(keys.some(k=>!['channel','op',...(message.op==='signIn'?['remember']:[])].includes(k))||
    (Object.hasOwn(message,'remember')&&typeof message.remember!=='boolean'))return {ok:false,notice:'invalid'};
  if(message.op==='status')return status();
  if(!full)return {ok:false,notice:'open-full'};
  switch(message.op){
   case 'signIn':return start('signIn',{remember:message.remember===true});
   case 'recheck':{
    if(active)return {ok:false,notice:'busy'};
    const original=generation,workspace=await router.inspectAccount();
    if(original!==generation||active||!['account','locked'].includes(workspace.mode)||workspace.attached)return {ok:false,notice:'invalid'};
    return start('recheck');
   }
   case 'restore':{
    if(active)return {ok:false,notice:'busy'};
    const original=generation,workspace=await router.inspectAccount(),expected=await remembered.read();
    if(original!==generation||active||!['account','locked'].includes(workspace.mode)||workspace.attached||!expected)return {ok:false,notice:'invalid'};
    return start('restore',{expected});
   }
   case 'cancel':return active&&!stopping?stop():{ok:false,notice:'idle'};
   case 'lock':{
    const original=generation,s=await status();
    if(original!==generation||active||s.status!=='signed-in')return {ok:false,notice:'idle'};
    const epoch=++generation;active=epoch;stopping=true;last='working';bootChecked=false;
    const operation=router.pauseAccount();update();
    try{const result=await operation;last=result.ok?'idle':'unavailable';return {ok:result.ok===true,notice:last};}
    finally{if(generation===epoch){active=null;stopping=false;update();}}
   }
   case 'signOut':{
    const original=generation,s=await status();
    if(original!==generation||active||s.canSignOut!==true)return {ok:false,notice:'idle'};
    return stop();
   }
   case 'useLocal':return stop(true);
   default:return {ok:false,notice:'invalid'};
  }
 }
 async function expire(){
  const original=generation;
  if(active)return;
  const workspace=await router.inspectAccount(),credential=await session.status();
  if(original!==generation||active||workspace.mode!=='account')return;
  if(credential.status==='signed-out')return stop(false,{forget:false});
 }
 return Object.freeze({run,stop,restoreForBoot,expire});
}
