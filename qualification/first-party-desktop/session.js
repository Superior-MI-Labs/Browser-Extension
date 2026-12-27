// First-party session port. One record is the source of restoration intent;
// a fresh in-memory lease is the ONLY source of workspace authority.
// The durable port must be worker-only, atomic per write, and exclude backups.
import {ORIGIN,exact,opaque,subjectOk,accountEmail,validateReceipt,validatePending,fault} from './client.js';
export const DURABLE_KEY='smi.desktop-auth.continuation.v3';
export const VOLATILE_KEY='smi.desktop-auth.browser-session.v3';
const disabled=Object.freeze({schema:1,kind:'disabled'});
const recordKeys=['schema','kind','handle','subject','absoluteExpiresAt','idleExpiresAt','remember'];
const pendingKeys=[...recordKeys,'email','expiresAt','confirmationId'];
const validId=v=>typeof v==='string'&&/^[0-9a-f-]{36}$/.test(v);
function decode(v){
 if(v===undefined||v===null)return disabled;
 if(exact(v,['schema','kind'])&&v.schema===1&&v.kind==='disabled')return disabled;
 if(!exact(v,v?.kind==='pending'?pendingKeys:recordKeys)||v.schema!==1||!['active','revoke','pending'].includes(v.kind)||!opaque(v.handle)||!subjectOk(v.subject)||
 typeof v.remember!=='boolean'||!Number.isSafeInteger(v.absoluteExpiresAt)||!Number.isSafeInteger(v.idleExpiresAt)||v.idleExpiresAt>v.absoluteExpiresAt)throw fault('storage');
 if(v.kind==='pending'&&(!accountEmail(v.email)||accountEmail(v.email)!==v.email||!validId(v.confirmationId)||!Number.isSafeInteger(v.expiresAt)||v.expiresAt>v.idleExpiresAt))throw fault('storage');
 return Object.freeze({...v});
}
const record=r=>({schema:1,kind:'active',handle:r.handle,subject:r.subject,absoluteExpiresAt:r.absoluteExpiresAt,idleExpiresAt:r.idleExpiresAt,remember:r.remember});
const revocation=r=>({...record(r),kind:'revoke'});
const matches=(a,b)=>a.handle===b.handle&&a.subject===b.subject&&a.absoluteExpiresAt===b.absoluteExpiresAt&&a.remember===b.remember;
export function createFirstPartySession({client,durable,volatile,now=Date.now,onExpiry=async()=>{},hasPermission=async()=>true}){
 let lease=null,epoch=0,tail=Promise.resolve(),working=false,interactive=null;
 const queue=fn=>{const p=tail.then(fn);tail=p.catch(()=>{});return p};
 const fence=()=>{lease=null;interactive?.abort();return ++epoch};
 const fresh=r=>r.kind==='active'&&r.absoluteExpiresAt>now()&&r.idleExpiresAt>now();
 async function read(){
  const d=decode(await durable.load()),v=decode(await volatile.load());
  // Durable revocation supersedes a surviving volatile receipt. A copied or
  // conflicting record is not a request to repair or restore another session.
  if(d.kind==='pending')throw fault('storage');
  if(d.kind==='revoke')return v.kind==='pending'&&matches(d,v)&&v.expiresAt>now()?v:d;
  if(v.kind==='pending')throw fault('storage');
  if(d.kind==='active'&&!d.remember)throw fault('storage');
  if(d.kind==='active'&&v.kind==='active'&&!matches(d,v))throw fault('storage');
  if(v.kind==='revoke')throw fault('storage');
  return d.kind==='active'?d:v;
 }
 async function save(r){
  // Persist the browser session only, unless Remember was explicitly accepted
  // after verified workspace attachment. No preference hints authorize access.
  await volatile.save(record(r));
 }
 const check=e=>{if(e!==epoch)throw fault('cancelled')};
 async function install(r,e){
  const checked=validateReceipt(r,now());
  check(e);if(!await hasPermission())throw fault('denied');check(e);await onExpiry(checked.expiresAt);check(e);await save(checked);check(e);
  lease=Object.freeze({receipt:checked,scope:Object.freeze({issuer:ORIGIN,subject:checked.subject})});
  return lease.scope;
 }
 async function cleanupPending(p){
  try{
   const result=await client.revoke(p.handle);
   if(result.revoked!==true||result.providerRevoked!==true)return false;
   // The current marker may not have changed underneath the network call:
   // all journal changes are serialized through the queue.
   const d=decode(await durable.load());if(d.kind!=='revoke'||!matches(d,p))return false;
   await durable.save(disabled);return true;
  }catch{return false}
 }
 async function retire(){
  const p=await read();
  if(p.kind==='disabled'){await volatile.save(disabled);await onExpiry(null);return {providerRevoked:true}}
  // A bounded broker grant cannot be renewed beyond its absolute lifetime.
  // Preserve truthful upstream uncertainty, but an expired grant must not
  // permanently prevent a new explicitly authenticated session.
  if(p.absoluteExpiresAt<=now()){await volatile.save(disabled);await durable.save(disabled);await onExpiry(null);return {providerRevoked:false,expired:true}}
  // Write revocation-only tombstone before removing any volatile credential.
  // A worker crash in either gap therefore cannot restore authority.
  await durable.save(revocation(p));await volatile.save(disabled);await onExpiry(null);
  return {providerRevoked:await cleanupPending(p)};
 }
 async function signIn({remember=false}={}){
  if(working)throw fault('busy');if(typeof remember!=='boolean')throw fault('denied');
  const e=fence();working=true;const abort=new AbortController();interactive=abort;
  try{
   await queue(async()=>{check(e);const previous=await retire();check(e);if(!previous.providerRevoked&&!previous.expired)throw fault('unavailable')});
   // Interactive browser work deliberately outside the storage queue.
   const r=validatePending(await client.signIn({remember,signal:abort.signal}),now());
   return await queue(async()=>{
    if(e!==epoch){await durable.save(revocation(record(r)));await volatile.save(disabled);await cleanupPending(r);throw fault('cancelled')}
    if(r.remember!==remember){await durable.save(revocation(record(r)));await volatile.save(disabled);await cleanupPending(r);throw fault('denied')}
    try{
     // Store no renewable grant before explicit account confirmation. A lost
     // browser session leaves only the durable revoke marker, never a restore.
     const pending={...record(r),kind:'pending',email:r.email,expiresAt:r.expiresAt,confirmationId:crypto.randomUUID()};
     await durable.save(revocation(r));check(e);await volatile.save(pending);check(e);await onExpiry(r.expiresAt);check(e);
     return {accountLabel:r.email,confirmationId:pending.confirmationId};
    }catch(error){
     // Even if storage fails, attempt exact remote revocation; report failure.
     try{await durable.save(revocation(record(r)));await volatile.save(disabled);await cleanupPending(r)}catch{await client.revoke(r.handle).catch(()=>{})}
     throw error
    }
   });
  }finally{interactive=null;working=false}
 }
 async function confirm(confirmationId){
  if(working)throw fault('busy');if(!validId(confirmationId))throw fault('denied');
  const e=fence();working=true;
  try{return await queue(async()=>{
   check(e);const p=await read();if(p.kind!=='pending'||p.confirmationId!==confirmationId||p.expiresAt<=now()||!await hasPermission())throw fault('denied');
   check(e);
   try{
    const r=validateReceipt(await client.accept(p.handle),now());check(e);
    if(!matches(p,r)||p.email!==r.email)throw fault('denied');
    await install(r,e);check(e);
    // A crash before this write still sees the revoke fence and cannot restore.
    await durable.save(disabled);check(e);
    return {scope:lease.scope,remember:r.remember};
   }catch(error){lease=null;try{await volatile.save(disabled);await durable.save(revocation(p));await cleanupPending(p)}catch{await client.revoke(p.handle).catch(()=>{})}throw error}
  })}finally{working=false}
 }
 async function remember(){
  const e=epoch;
  return queue(async()=>{
   check(e);
   if(!lease||!lease.receipt.remember||lease.receipt.expiresAt<=now())throw fault('denied');
   const r=record(lease.receipt);await durable.save(r);check(e);
  });
 }
 async function recheck(){
  if(working)throw fault('busy');working=true;const e=fence();
  try{
   const p=await queue(async()=>{check(e);const r=await read();if(!fresh(r))throw fault('denied');return r});
   let renewed;
   try{renewed=validateReceipt(await client.renew(p.handle),now())}catch(error){
    if(error.code==='denied')await queue(async()=>{if(e===epoch)await retire()});
    throw error;
   }
   return await queue(async()=>{
    check(e);
    if(!matches(p,renewed)){await retire();throw fault('denied')}
    const d=decode(await durable.load());
    if(d.kind==='active'){if(!matches(d,p))throw fault('storage');await durable.save(record(renewed));check(e)}
    return install(renewed,e);
   });
  }finally{working=false}
 }
 function signOut(){fence();return queue(retire)}
 async function inspect(){
  const e=epoch;
  try{
   const permitted=await hasPermission(),r=await read(),d=decode(await durable.load());
   if(e!==epoch)return {record:disabled,remembered:false};
   if(lease&&(!permitted||!fresh(r)||!matches(r,lease.receipt)||lease.receipt.expiresAt<=now()))fence();
   return {record:r,remembered:d.kind==='active'&&fresh(d)};
  }catch(error){fence();throw error}
 }
 async function status(){
  return queue(async()=>{
   const {record:r,remembered}=await inspect();
   if(r.kind==='pending')return {status:'confirmation-required',accountLabel:r.email,confirmationId:r.confirmationId,rememberRequested:r.remember,expiresAt:r.expiresAt};
   if(lease)return {status:'signed-in',accountLabel:lease.receipt.email,remembered,expiresAt:lease.receipt.expiresAt};
   return {status:fresh(r)?'verification-required':'signed-out',revocationPending:r.kind==='revoke'&&r.absoluteExpiresAt>now(),...(remembered?{remembered:true}:{})};
  });
 }
 async function acquireScope(){return queue(async()=>{try{await inspect();return lease?.scope??null}catch{return null}})}
 const scopeIsCurrent=scope=>!!lease&&scope===lease.scope&&lease.receipt.expiresAt>now();
 return Object.freeze({signIn,confirm,remember,recheck,restore:recheck,signOut,status,acquireScope,scopeIsCurrent,
  // A privacy lock preserves the server session, but never an active lease.
  lock:()=>{fence()},retryRevocation:()=>queue(async()=>{const d=decode(await durable.load());if(d.kind!=='revoke')return false;await volatile.save(disabled);if(d.absoluteExpiresAt<=now()){await durable.save(disabled);return false}return cleanupPending(d)})
 });
}
