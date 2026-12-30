// First-party session port. One record is the source of restoration intent;
// a fresh in-memory lease is the ONLY source of workspace authority.
// The durable port must be worker-only, atomic per write, and exclude backups.
import {ORIGIN,exact,opaque,subjectOk,validateReceipt,validatePending,fault} from './client.js';
import {DURABLE_KEY,VOLATILE_KEY} from './record-keys.js';
export {DURABLE_KEY,VOLATILE_KEY};
const disabled=Object.freeze({schema:1,kind:'disabled'});
const recordKeys=['schema','kind','handle','subject','absoluteExpiresAt','idleExpiresAt','remember'];
function decode(v){
 if(v===undefined||v===null)return disabled;
 if(exact(v,['schema','kind'])&&v.schema===1&&v.kind==='disabled')return disabled;
 if(!exact(v,recordKeys)||v.schema!==1||!['active','revoke'].includes(v.kind)||!opaque(v.handle)||!subjectOk(v.subject)||
 typeof v.remember!=='boolean'||!Number.isSafeInteger(v.absoluteExpiresAt)||!Number.isSafeInteger(v.idleExpiresAt)||v.idleExpiresAt>v.absoluteExpiresAt)throw fault('storage');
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
  if(d.kind==='revoke')return d;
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
 async function signIn({remember=false,source,unlock=false}={}){
  if(working)throw fault('busy');if(typeof remember!=='boolean')throw fault('denied');
  const e=fence();working=true;const abort=new AbortController();interactive=abort;
  try{
   const previous=await queue(async()=>{
    check(e);const old=await read();check(e);
    if(fresh(old))return old;
    if(unlock)throw fault('denied');
    const retired=await retire();check(e);
    if(!retired.providerRevoked&&!retired.expired)throw fault('unavailable');
    return null;
   });
   const intent=previous?(unlock?'unlock':'switch'):null;
   // Retain only a locked continuation while choosing. The broker checks
   // the same relationship before committing. Neither UI supplies a subject.
   if(unlock)remember=previous.remember;
   const p=validatePending(await client.signIn({remember,signal:abort.signal,source,prior:previous?.handle??null,intent}),now());
   if(previous){
    const same=previous.subject===p.subject;
    const mismatch=unlock?(!same||p.absoluteExpiresAt>previous.absoluteExpiresAt):same;
    if(mismatch||p.handle===previous.handle||p.remember!==remember||epoch!==e){
     if(p.handle!==previous.handle)await client.revoke(p.handle).catch(()=>{});
     check(e);throw fault(mismatch&&!unlock?'same-account':'denied');
    }
   }
   return await queue(async()=>{
    // Never replace a newer sign-out journal with a delayed switch result.
    const before=previous?decode(await durable.load()):null;
    if(previous&&(epoch!==e||!await hasPermission()||epoch!==e)){
     await client.revoke(p.handle).catch(()=>{});check(e);throw fault('denied');
    }
    let refused=false;
    try{
     await durable.save(revocation(p));check(e);
     if(p.remember!==remember||!await hasPermission())throw fault('denied');check(e);
     let response;
     try{response=await client.accept(p.handle)}
     catch(error){refused=error.code==='denied';throw error}
     const r=validateReceipt(response,now());check(e);
     if(!matches(p,r)||p.email!==r.email)throw fault('denied');
     const scope=await install(r,e);check(e);
     await durable.save(disabled);check(e);
     return scope;
    }catch(error){
     lease=null;
     // A definitive refusal precedes any volatile installation. Keep the
     // original consent only for explicit proof, never after logout/cancel.
     if(previous&&refused&&epoch===e&&fresh(previous)){
      try{
       await client.revoke(p.handle).catch(()=>{});
       check(e);await durable.save(before);
      }catch{/* the revocation-only marker wins on storage failure */}
      throw error;
     }
     try{await durable.save(revocation(p));await volatile.save(disabled);await cleanupPending(p)}catch{await client.revoke(p.handle).catch(()=>{})}
     throw error;
    }
   });
  }finally{interactive=null;working=false}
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
   if(lease)return {status:'signed-in',accountLabel:lease.receipt.email,remembered,expiresAt:lease.receipt.expiresAt};
   return {status:fresh(r)?'verification-required':'signed-out',revocationPending:r.kind==='revoke'&&r.absoluteExpiresAt>now(),...(remembered?{remembered:true}:{})};
  });
 }
 async function acquireScope(){return queue(async()=>{try{await inspect();return lease?.scope??null}catch{return null}})}
 const scopeIsCurrent=scope=>!!lease&&scope===lease.scope&&lease.receipt.expiresAt>now();
 return Object.freeze({signIn,remember,recheck,restore:recheck,signOut,status,acquireScope,scopeIsCurrent,
  // A privacy lock preserves the server session, but never an active lease.
  lock:()=>{fence()},retryRevocation:()=>queue(async()=>{const d=decode(await durable.load());if(d.kind!=='revoke')return false;await volatile.save(disabled);if(d.absoluteExpiresAt<=now()){await durable.save(disabled);return false}return cleanupPending(d)})
 });
}
