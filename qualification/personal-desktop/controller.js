// Worker-owned account controls. A caller cannot supply a principal or credential.
export const ACCOUNT_CHANNEL='smi.personal-account.v1';
export function createAccountController({session,router,notify=()=>{},enabled=()=>true}){
 let active=null,generation=0,last='idle';
 const update=()=>{try{notify();}catch{}};
 async function status(){const value=await session.status();return {ok:true,status:value.status,busy:!!active,notice:enabled()?last:'gateway-pending'};}
 async function stop(local=false){
  generation++;active=null;last='idle';update();
  const result=await (local?router.returnLocal():router.lockAccount());
  update();return {ok:result.ok===true,notice:result.ok?'idle':'unavailable'};
 }
 async function start(kind){
  if(!enabled())return {ok:false,notice:'gateway-pending'};
  if(active)return {ok:false,notice:'busy'};
  const epoch=++generation;active=epoch;last='working';update();
  const current=()=>generation===epoch;
  try{
   if(kind==='signIn'){
    if(!(await router.beginAccount()).ok||!current())throw Error('Workspace unavailable');
    await session.signIn();
   }else{
    // A recheck is only useful if the selected account can be attached.
    await session.recheck();
   }
   if(!current())return {ok:false,notice:'cancelled'};
   if(!(await router.attachAccount()).ok||!current())throw Error('Account unavailable');
   last='verified';return {ok:true,notice:last};
  }catch{
   if(!current())return {ok:false,notice:'cancelled'};
   await session.signOut().catch(()=>{});
   last='unavailable';return {ok:false,notice:last};
  }finally{if(current()){active=null;update();}}
 }
 function run(message,{full=false}={}){
  if(!message||Object.keys(message).length!==2||message.channel!==ACCOUNT_CHANNEL)return Promise.resolve({ok:false,notice:'invalid'});
  switch(message.op){
   case 'status':return status();
   case 'signIn':case 'recheck':return full?start(message.op):Promise.resolve({ok:false,notice:'open-full'});
   case 'cancel':case 'signOut':return full?stop():Promise.resolve({ok:false,notice:'open-full'});
   case 'useLocal':return full?stop(true):Promise.resolve({ok:false,notice:'open-full'});
   default:return Promise.resolve({ok:false,notice:'invalid'});
  }
 }
 return Object.freeze({run,stop});
}
