// First-party session port. One record is the source of restoration intent;
// a fresh in-memory lease is the ONLY source of workspace authority.
// The durable port must be worker-only, atomic per write, and exclude backups.
import {ORIGIN,exact,opaque,subjectOk,validateReceipt,validatePending,fault} from './client.js';
import {DURABLE_KEY,VOLATILE_KEY} from './record-keys.js';
export {DURABLE_KEY,VOLATILE_KEY};
const disabled=Object.freeze({schema:1,kind:'disabled'});
// Only this non-authorizing marker survives confirmed loss of continuity.
const detached=Object.freeze({schema:1,kind:'detached'});
const recordKeys=['schema','kind','ledgerId','handle','subject','absoluteExpiresAt','idleExpiresAt','remember'];
function decode(v){
 if(v===undefined||v===null)return disabled;
 if(exact(v,['schema','kind'])&&v.schema===1&&v.kind==='disabled')return disabled;
 if(exact(v,['schema','kind'])&&v.schema===1&&v.kind==='detached')return detached;
 if(!exact(v,recordKeys)||v.schema!==1||!['active','locked','revoke'].includes(v.kind)||!opaque(v.ledgerId)||!opaque(v.handle)||!subjectOk(v.subject)||
 typeof v.remember!=='boolean'||!Number.isSafeInteger(v.absoluteExpiresAt)||!Number.isSafeInteger(v.idleExpiresAt)||v.idleExpiresAt>v.absoluteExpiresAt)throw fault('storage');
 return Object.freeze({...v});
}
const record=r=>({schema:1,kind:'active',ledgerId:r.ledgerId,handle:r.handle,subject:r.subject,absoluteExpiresAt:r.absoluteExpiresAt,idleExpiresAt:r.idleExpiresAt,remember:r.remember});
const revocation=r=>({...record(r),kind:'revoke'});
const matches=(a,b)=>a.ledgerId===b.ledgerId&&a.handle===b.handle&&a.subject===b.subject&&a.absoluteExpiresAt===b.absoluteExpiresAt&&a.remember===b.remember;
export function createFirstPartySession({client,durable,volatile,offers,now=Date.now,onExpiry=async()=>{},hasPermission=async()=>true}){
 let ephemeralOffer=null;
 const previews=offers??{load:async()=>ephemeralOffer,save:async v=>{ephemeralOffer=v}};
 let lease=null,epoch=0,tail=Promise.resolve(),working=false,interactive=null;
 const queue=fn=>{const p=tail.then(fn);tail=p.catch(()=>{});return p};
 const fence=()=>{lease=null;interactive?.abort();return ++epoch};
 const fresh=r=>['active','locked'].includes(r.kind)&&r.absoluteExpiresAt>now()&&r.idleExpiresAt>now();
 async function read(){
  const d=decode(await durable.load()),v=decode(await volatile.load());
  // Durable revocation supersedes a surviving volatile receipt. A copied or
  // conflicting record is not a request to repair or restore another session.
  if(d.kind==='revoke'||d===detached)return d;
  if(d!==disabled&&!d.remember)throw fault('storage');
  if(v===detached||d!==disabled&&v!==disabled&&!matches(d,v))throw fault('storage');
  // A failed local write can leave a more restrictive session-only record.
  if(v.kind==='revoke'||v.kind==='locked')return v;
  return d!==disabled?d:v;
 }
 // Fallback only when the router cannot persist a lock or the durable
 // sign-out write fails. Never promote a session-only grant to Remember.
 async function restrict(p,kind){
  const marker={...record(p),kind};
  const d=decode(await durable.load());
  if(d!==disabled&&(!matches(d,p)||!fresh(d)))throw fault('storage');
  const saveRestricted=async()=>{
   try{await volatile.save(marker)}
   catch(error){
    const latest=decode(await volatile.load());
    if(fresh(latest)&&matches(latest,p))await volatile.remove?.();
    throw error;
   }
  };
  if(d!==disabled){
   try{await durable.save(marker);return}
   catch{
    // Disk writes may be full. Retain only a non-renewable marker in
    // browser-session storage and remove this exact remembered record.
    try{await saveRestricted()}
    finally{
     const latest=decode(await durable.load());
     if(!fresh(latest)||!matches(latest,p)||!durable.remove)throw fault('storage');
     await durable.remove();
    }
    return;
   }
  }
  await saveRestricted();
 }
 function requireUnlock(){
  fence();
  return queue(async()=>{
   const p=await read();
   if(fresh(p))await restrict(p,'locked');
  });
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
 async function detach(p){
  const current=await read();
  if(!matches(current,p))throw fault('storage');
  // Write the fence first. Interruption must never reactivate a volatile grant.
  await durable.save(detached);
  await volatile.save(disabled);await previews.save(null);await onExpiry(null);
 }
 async function cleanupPending(p){
  try{
   const result=await client.revoke(p.handle,p.ledgerId);
   if(result.revoked!==true||result.providerRevoked!==true)return false;
   // The current marker may not have changed underneath the network call:
   // all journal changes are serialized through the queue.
   const d=decode(await durable.load());if(d.kind!=='revoke'||!matches(d,p))return false;
   await durable.save(disabled);return true;
  }catch(error){
   if(error.code==='ledger-changed')await detach(p);
   return false;
  }
 }
 // A confirmed provider result can outlive a failed local write. Remove
 // only matching records, volatile first so an old session cannot reappear.
 async function clearConfirmed(p){
  const v=decode(await volatile.load());
  if(v!==disabled){
   if(!matches(v,p)||!volatile.remove)return;
   await volatile.remove();
  }
  const d=decode(await durable.load());
  if(d!==disabled&&matches(d,p))await durable.remove?.();
 }
 async function retire(){
  const p=await read();
  if(p===detached)return {providerRevoked:false,recoveryRequired:true};
  if(p.kind==='disabled'){await volatile.save(disabled);await onExpiry(null);return {providerRevoked:true}}
  // A bounded broker grant cannot be renewed beyond its absolute lifetime.
  // Preserve truthful upstream uncertainty, but an expired grant must not
  // permanently prevent a new explicitly authenticated session.
  if(p.absoluteExpiresAt<=now()){await volatile.save(disabled);await durable.save(disabled);await onExpiry(null);return {providerRevoked:false,expired:true}}
  // Write revocation-only tombstone before removing any volatile credential.
  // A worker crash in either gap therefore cannot restore authority.
  try{
   try{await durable.save(revocation(p))}
   catch(error){await restrict(p,'revoke');throw error}
   await volatile.save(disabled);await onExpiry(null);
  }catch(error){
   // Local persistence failure must not skip the exact server sign-out.
   // Keep the retry marker until both sides agree. Report the storage error.
   try{
    const result=await client.revoke(p.handle,p.ledgerId);
    if(result.revoked===true&&result.providerRevoked===true)await clearConfirmed(p);
   }catch{/* The surviving marker remains non-authorizing. */}
   throw error;
  }
  return {providerRevoked:await cleanupPending(p)};
 }
 // Only the controller that suspended an open desktop can return to it.
 // A lock, a restart, a changed handle or lease expiry removes that option.
 function suspend(){
  const prior=lease;fence();
  if(!prior||prior.receipt.expiresAt<=now())return null;
  let used=false;
  return async()=>{
   if(used)return false;
   used=true;const e=epoch;
   return queue(async()=>{
    const r=await read();
    if(r.kind!=='active'||!fresh(r)||!matches(prior.receipt,r)||!await hasPermission()||
       e!==epoch||prior.receipt.expiresAt<=now())return false;
    lease=Object.freeze({receipt:prior.receipt,scope:Object.freeze({...prior.scope})});
    return true;
   });
  };
 }
 async function proposal(old){
  const v=await previews.load();
  if(!v)return null;
  try{
   if(!fresh(old)||!exact(v,['prior','preview'])||v.prior!==old.handle)throw fault('denied');
   const p=validatePending(v.preview,now());
   if(p.ledgerId!==old.ledgerId||p.handle===old.handle||p.subject===old.subject||p.remember)throw fault('denied');
   return p;
  }catch{
   await previews.save(null);return null;
  }
 }
 async function discard(){
  const p=await proposal(await read());
  if(!p)return false;
  await previews.save(null);
  await client.revoke(p.handle).catch(()=>{}); // gateway also retires expired previews
  return true;
 }
 async function commit(p,previous,e,onCommit,alternate=false){
    const before=previous?decode(await durable.load()):null;
    if(previous&&(epoch!==e||!await hasPermission()||epoch!==e)){
     await client.revoke(p.handle).catch(()=>{});check(e);throw fault('denied');
    }
    // This is the point of no return. A cancel must never race acceptance.
    if(e===epoch)onCommit(p.remember);
    let refused=false;
    try{
     await durable.save(revocation(p));check(e);
     if(!await hasPermission())throw fault('denied');check(e);
     let response;
     try{response=await client.accept(p.handle,alternate)}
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

 }
 async function signIn({remember=false,source,unlock=false,onCommit=()=>{}}={}){
  if(working)throw fault('busy');if(typeof remember!=='boolean')throw fault('denied');
  const e=fence();working=true;const abort=new AbortController();interactive=abort;
  try{
   let recovery=false;
   const previous=await queue(async()=>{
    check(e);const old=await read();check(e);
    if(await proposal(old))throw fault('busy');
    if(old===detached&&!unlock){recovery=true;return null}
    if(fresh(old))return old;
    if(unlock)throw fault('denied');
    const retired=await retire();check(e);
    if(!retired.providerRevoked&&!retired.expired)throw fault('unavailable');
    return null;
   });
   check(e);
   const intent=previous?(unlock?'unlock':'switch'):recovery?'recover':null;
   if(unlock)remember=previous.remember;
   let p;
   try{
    p=validatePending(await client.signIn({remember,signal:abort.signal,source,
     prior:previous?.handle??null,ledgerId:previous?.ledgerId??null,intent}),now());
   }catch(error){
    if(previous&&error.code==='ledger-changed')await queue(async()=>{check(e);await detach(previous)});
    throw error;
   }
   const same=previous?.subject===p.subject,alternate=unlock&&!same;
   const expected=same?previous.remember:alternate?false:remember;
   if((previous&&p.ledgerId!==previous.ledgerId)||p.handle===previous?.handle||p.remember!==expected||same&&p.absoluteExpiresAt>previous.absoluteExpiresAt||
      previous&&epoch!==e){
    if(p.handle!==previous?.handle)await client.revoke(p.handle).catch(()=>{});
    check(e);throw fault('denied');
   }
   return await queue(async()=>{
    if(!alternate)return commit(p,previous,e,onCommit);
    try{
     check(e);
     if(!await hasPermission()||!matches(previous,await read()))throw fault('denied');
     check(e);await previews.save({prior:previous.handle,preview:p});
     await onExpiry(p.expiresAt);check(e);
     return {offered:true};
    }catch(error){
     await previews.save(null).catch(()=>{});await client.revoke(p.handle).catch(()=>{});throw error;
    }
   });
  }finally{interactive=null;working=false}
 }
 async function confirmSwitch(onCommit=()=>{}){
  if(working)throw fault('busy');
  const e=fence();working=true;
  try{
   return await queue(async()=>{
    const previous=await read(),p=await proposal(previous);check(e);
    if(!p)throw fault('denied');
    await previews.save(null);check(e);
    return commit(p,previous,e,onCommit,true);
   });
  }finally{working=false}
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
   const p=await queue(async()=>{check(e);const r=await read();if(r.kind!=='active'||!fresh(r))throw fault('denied');return r});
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
 function signOut(){fence();return queue(async()=>{
  // Never let failure to discard a pending offer prevent local sign-out.
  try{await discard()}catch{}
  return retire();
 })}
 async function inspect(){
  const e=epoch;
  try{
   const permitted=await hasPermission(),r=await read(),d=decode(await durable.load());
   if(e!==epoch)return {record:disabled,remembered:false};
   if(lease&&(!permitted||r.kind!=='active'||!fresh(r)||!matches(r,lease.receipt)||lease.receipt.expiresAt<=now()))fence();
   return {record:r,remembered:fresh(d)&&fresh(r)};
  }catch(error){fence();throw error}
 }
 async function status(){
  return queue(async()=>{
   const {record:r,remembered}=await inspect();
   if(lease)return {status:'signed-in',accountLabel:lease.receipt.email,remembered,expiresAt:lease.receipt.expiresAt};
   const offer=await proposal(r);
   if(r===detached)return {status:'signed-out',recoveryRequired:true,revocationPending:false};
   return {status:fresh(r)?'verification-required':'signed-out',...(offer?{switchOffered:true}:{}),...(r.kind==='locked'&&fresh(r)?{requiresUnlock:true}:{}),revocationPending:r.kind==='revoke'&&r.absoluteExpiresAt>now(),...(remembered?{remembered:true}:{})};
  });
 }
 async function acquireScope(){return queue(async()=>{try{await inspect();return lease?.scope??null}catch{return null}})}
 const scopeIsCurrent=scope=>!!lease&&scope===lease.scope&&lease.receipt.expiresAt>now();
 return Object.freeze({signIn,suspend,confirmSwitch,declineSwitch:()=>queue(discard),remember,recheck,restore:recheck,signOut,status,acquireScope,scopeIsCurrent,
  // A privacy lock preserves the server session, but never an active lease.
  lock:()=>{fence()},requireUnlock,
  retryRevocation:()=>queue(async()=>{
   if((await read()).kind!=='revoke')return false;
   return (await retire()).providerRevoked;
  })
 });
}
