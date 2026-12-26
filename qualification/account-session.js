// Qualification-only candidate adapted from stable extension 0.4.37; NOT packaged.
// One short-lived account session. Credential retained only in extension-session
// storage; no browser-restart persistence, refresh token, device grant or remote route.
export const ACCOUNT_SESSION_KEY="smi.account.session.v1";
const valid=(v,now)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.keys(v).length===3&&Object.hasOwn(v,"accessToken")&&Object.hasOwn(v,"expiresAt")&&Object.hasOwn(v,"verifiedAt")&&typeof v.accessToken==="string"&&v.accessToken.length<=16400&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v.accessToken)&&Number.isSafeInteger(v.expiresAt)&&v.expiresAt>now&&v.expiresAt<=now+900000&&Number.isSafeInteger(v.verifiedAt)&&v.verifiedAt<=now&&v.verifiedAt>=0&&v.verifiedAt<v.expiresAt;
const same=(a,b)=>!!a&&!!b&&a.accessToken===b.accessToken&&a.expiresAt===b.expiresAt&&a.verifiedAt===b.verifiedAt;
const state=(v,now,busy,verified=null)=>{
 const retained=valid(v,now),confirmed=retained&&same(v,verified);
 return Object.freeze({status:confirmed?"signed-in":retained?"verification-required":"signed-out",busy:!!busy,verifiedAt:confirmed?v.verifiedAt:null,expiresAt:retained?v.expiresAt:null,deviceEnrolled:false,remoteAccess:false});
};
const passed=r=>r?.status==="ok"&&r.authenticated===true&&r.deviceEnrolled===false&&r.browserBridge==="not-connected";
export function createAccountSession({storage,hasPermission,authenticate,verify,now=Date.now,onExpiry=async()=>{}}){
 let queue=Promise.resolve(),epoch=0,job=null,cleanupPending=false,verified=null;
 const enqueue=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;};
 async function erase(){
  // Replace the credential with a non-secret tombstone before removal so
  // a restarted worker cannot recheck it if deletion subsequently fails.
  // If replacement fails, still try removal. If both fail, no logout can
  // be acknowledged; a fresh worker must not trust the retained receipt.
  cleanupPending=true;verified=null;
  try{await storage.set({[ACCOUNT_SESSION_KEY]:{invalidated:true}});}catch{/* Removal is an independent cleanup attempt. */}
  await storage.remove(ACCOUNT_SESSION_KEY);
  await onExpiry(null);
  cleanupPending=false;
 }
 async function read(){
  if(cleanupPending){await erase();return null;}
  const readingJob=job,readingEpoch=epoch;
  let v,permitted;
  try{
   v=(await storage.get(ACCOUNT_SESSION_KEY))[ACCOUNT_SESSION_KEY];
   permitted=valid(v,now())&&await hasPermission();
  }catch(e){verified=null;throw e;}
  if(!permitted||!valid(v,now())){
   verified=null;
   if(v!==undefined){
    // Expiry or permission loss during revalidation invalidates that exact
    // operation; never abort a newer replacement account.
    if(job===readingJob&&epoch===readingEpoch&&job?.kind==="recheck")stop();
    await erase();
   }
   return null;
  }
  if(!same(v,verified))verified=null;
  return v;
 }
 async function status(){return enqueue(async()=>{
  const readingEpoch=epoch,v=await read();
  // An in-flight status read must not expose a previous session after a
  // replacement, cancellation or logout was requested.
  return state(readingEpoch===epoch?v:null,now(),!!job,verified);
 });}
 function stop(){epoch++;job?.controller.abort();}
 function signOut(){stop();return enqueue(async()=>{await erase();return state(null,now(),!!job);});}
 function cancel(){
  const pending=!!job;stop();
  return enqueue(async()=>{
   if(pending){await erase();return state(null,now(),!!job);}
   const readingEpoch=epoch,v=await read();
   return state(readingEpoch===epoch?v:null,now(),!!job,verified);
  });
 }
 async function commit(v,active){
  if(!active()||!valid(v,now())||!await hasPermission()||!active())throw Error("Account check cancelled");
  // Schedule expiry before persisting a credential. A failure or worker
  // death while scheduling therefore cannot leave a new credential.
  await onExpiry(v.expiresAt);
  if(!active()||!valid(v,now())||!await hasPermission()||!active()||!valid(v,now())){await erase();throw Error("Account check cancelled");}
  const record={accessToken:v.accessToken,expiresAt:v.expiresAt,verifiedAt:v.verifiedAt};
  await storage.set({[ACCOUNT_SESSION_KEY]:record});
  // A cancellation or revocation may occur while the storage operation is pending.
  if(!active()||!await hasPermission()||!active()||!valid(v,now())){await erase();throw Error("Account check cancelled");}
  verified=record;
  return state(v,now(),false,verified);
 }
 function execute(kind){
  if(job)throw Error("Account operation already running");
  const current={epoch:++epoch,kind,controller:new AbortController()};job=current;verified=null;
  const active=()=>job===current&&epoch===current.epoch&&!current.controller.signal.aborted;
  // Queue removal synchronously at replacement start, before any permission
  // or provider await; subsequent status reads cannot observe the old session.
  const replacing=kind==="signin"?enqueue(erase):null;
  return (async()=>{
   try{
    if(replacing)await replacing;
    if(!await hasPermission()||!active())throw Error("Account permission unavailable");
    if(kind==="signin"){
     const credential=await authenticate({signal:current.controller.signal});
     if(!active())throw Error("Account check cancelled");
     if(!credential||!passed(credential.result))throw Error("Account not verified");
     return await enqueue(()=>commit({accessToken:credential.accessToken,expiresAt:credential.expiresAt,verifiedAt:now()},active));
    }
    const v=await enqueue(read);
    if(!v||!active())return state(null,now(),false);
    if(!passed(await verify(v,{signal:current.controller.signal}))||!active())throw Error("Account no longer verified");
    return await enqueue(()=>commit({...v,verifiedAt:now()},active));
   }catch(e){
    // Never clear a later operation. A failed verification is fail-closed.
    if(!active())throw Object.assign(Error("Account check cancelled"),{code:"cancelled"});
    await enqueue(erase);
    throw e;
   }finally{if(job===current)job=null;}
  })();
 }
 return Object.freeze({status,signIn:()=>execute("signin"),recheck:()=>execute("recheck"),signOut,cancel});
}
