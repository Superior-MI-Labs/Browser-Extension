// Qualification-only candidate adapted from stable extension 0.4.37; NOT packaged.
// One short-lived account session. Credential retained only in extension-session
// storage; no browser-restart persistence, refresh token, device grant or remote route.
export const ACCOUNT_SESSION_KEY="smi.account.session.v1";
const validCredential=(v,now)=>v&&typeof v==="object"&&!Array.isArray(v)&&Object.hasOwn(v,"accessToken")&&Object.hasOwn(v,"expiresAt")&&Object.hasOwn(v,"verifiedAt")&&typeof v.accessToken==="string"&&v.accessToken.length<=16400&&/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(v.accessToken)&&Number.isSafeInteger(v.expiresAt)&&v.expiresAt>now&&v.expiresAt<=now+900000&&Number.isSafeInteger(v.verifiedAt)&&v.verifiedAt<=now&&v.verifiedAt>=0&&v.verifiedAt<v.expiresAt;
const sameCredential=(a,b)=>!!a&&!!b&&a.accessToken===b.accessToken&&a.expiresAt===b.expiresAt&&a.verifiedAt===b.verifiedAt;
const passed=r=>r?.status==="ok"&&r.authenticated===true&&r.deviceEnrolled===false&&r.browserBridge==="not-connected";
const exact=(value,keys)=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const legacyPolicy=Object.freeze({
 key:ACCOUNT_SESSION_KEY,
 valid:v=>exact(v,["accessToken","expiresAt","verifiedAt"]),
 same:()=>true,
 principal:r=>passed(r)?{}:null,
 keep:()=>({})
});
// Only the existing synthetic fixtures use the historical boolean diagnostic.
// This does not authenticate a principal and must not be composed into the desktop.
export function createAccountSession(options){return createSession(options,legacyPolicy);}

export const PERSONAL_ACCOUNT_SESSION_KEY="smi.account.personal-session.v2";
const validSubject=subject=>typeof subject==="string"&&/^[A-Za-z0-9_-]{1,160}$/.test(subject);
// Proposed personal login contract, not a deployed endpoint. The trusted
// adapter pins and verifies the exact provider/client/resource; this layer
// accepts only a fresh canonical receipt from that adapter, not token claims.
export function createPersonalAccountSession(options){
 const issuer=options?.issuer;
 let url;
 try{url=new URL(issuer)}catch{throw Error("Invalid pinned issuer");}
 if(url.protocol!=="https:"||url.origin!==issuer||url.username||url.password)throw Error("Invalid pinned issuer");
 const samePrincipal=(a,b)=>a.issuer===b.issuer&&a.subject===b.subject;
 const policy={
  key:PERSONAL_ACCOUNT_SESSION_KEY,
  valid:v=>exact(v,["accessToken","expiresAt","verifiedAt","issuer","subject"])&&v.issuer===issuer&&validSubject(v.subject),
  same:samePrincipal,
  principal:r=>exact(r,["version","status","authenticated","issuer","subject","deviceEnrolled","browserBridge"])&&r.version===1&&passed(r)&&r.issuer===issuer&&validSubject(r.subject)?{issuer,subject:r.subject}:null,
  keep:v=>({issuer:v.issuer,subject:v.subject}),
  personal:true
 };
 return createSession(options,policy);
}

function createSession({storage,hasPermission,authenticate,verify,now=Date.now,onExpiry=async()=>{}},policy){
 const key=policy.key,valid=(v,at)=>validCredential(v,at)&&policy.valid(v),same=(a,b)=>sameCredential(a,b)&&policy.same(a,b);
 const state=(v,at,busy,verified=null)=>{
  const retained=valid(v,at),confirmed=retained&&same(v,verified);
  return Object.freeze({status:confirmed?"signed-in":retained?"verification-required":"signed-out",busy:!!busy,verifiedAt:confirmed?v.verifiedAt:null,expiresAt:retained?v.expiresAt:null,deviceEnrolled:false,remoteAccess:false});
 };
 let queue=Promise.resolve(),epoch=0,job=null,cleanupPending=false,verified=null;
 const enqueue=fn=>{const p=queue.then(fn);queue=p.catch(()=>{});return p;};
 async function erase(){
  // Replace the credential with a non-secret tombstone before removal so
  // a restarted worker cannot recheck it if deletion subsequently fails.
  // If replacement fails, still try removal. If both fail, no logout can
  // be acknowledged; a fresh worker must not trust the retained receipt.
  cleanupPending=true;verified=null;
  try{await storage.set({[key]:{invalidated:true}});}catch{/* Removal is an independent cleanup attempt. */}
  await storage.remove(key);
  await onExpiry(null);
  cleanupPending=false;
 }
 async function read(){
  if(cleanupPending){await erase();return null;}
  const readingJob=job,readingEpoch=epoch;
  let v,permitted;
  try{
   v=(await storage.get(key))[key];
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
  const record={accessToken:v.accessToken,expiresAt:v.expiresAt,verifiedAt:v.verifiedAt,...policy.keep(v)};
  await storage.set({[key]:record});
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
     const principal=policy.principal(credential?.result);
     if(!credential||!principal)throw Error("Account not verified");
     return await enqueue(()=>commit({accessToken:credential.accessToken,expiresAt:credential.expiresAt,verifiedAt:now(),...principal},active));
    }
    const v=await enqueue(read);
    if(!v||!active())return state(null,now(),false);
    const principal=policy.principal(await verify(v,{signal:current.controller.signal}));
    if(!principal||!policy.same(v,principal)||!active())throw Error("Account no longer verified");
    return await enqueue(()=>commit({...v,verifiedAt:now()},active));
   }catch(e){
    // Never clear a later operation. A failed verification is fail-closed.
    if(!active())throw Object.assign(Error("Account check cancelled"),{code:"cancelled"});
    await enqueue(erase);
    throw e;
   }finally{if(job===current)job=null;}
  })();
 }
 // A lease is internal to one worker incarnation and one verified record.
 // It is intentionally not returned by status or transported to a renderer.
 // It is a local stale-work fence, not a remotely valid authorization grant.
 const leases=new WeakMap();
 async function acquireScope(){return enqueue(async()=>{
  const readingEpoch=epoch,v=await read();
  if(job||readingEpoch!==epoch||!valid(v,now())||!same(v,verified))return null;
  const lease=Object.freeze(policy.keep(v));
  leases.set(lease,{epoch,record:verified});return lease;
 });}
 function scopeIsCurrent(lease){
  const own=lease&&leases.get(lease);
  return !!own&&!job&&own.epoch===epoch&&own.record===verified&&valid(verified,now());
 }
 return Object.freeze({status,signIn:()=>execute("signin"),recheck:()=>execute("recheck"),signOut,cancel,...(policy.personal?{acquireScope,scopeIsCurrent}:{})});
}
