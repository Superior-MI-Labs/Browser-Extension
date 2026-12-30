// First-party session port. One record is the source of restoration intent;
// a fresh in-memory lease is the ONLY source of workspace authority.
// The durable port must be worker-only, atomic per write, and exclude backups.
import {ORIGIN,exact,opaque,stopTag,subjectOk,validateReceipt,validatePending,fault} from './client.js';
import {DURABLE_KEY,VOLATILE_KEY} from './record-keys.js';
export {DURABLE_KEY,VOLATILE_KEY};
const disabled=Object.freeze({schema:1,kind:'disabled'});
// Only this non-authorizing marker survives confirmed loss of continuity.
const detached=Object.freeze({schema:1,kind:'detached'});
// This exact legacy key is never used for V8 admission. Only recognize the
// closed V7 test format, never enumerate or migrate other browser records.
export async function pruneExpiredV7({read,remove,now=Date.now}){
 const key='smi.desktop-auth.continuation.v7',v=await read(key);
 if(!exact(v,['schema','kind','handle','subject','absoluteExpiresAt','idleExpiresAt','remember'])||
    v.schema!==1||!['active','revoke'].includes(v.kind)||!opaque(v.handle)||!subjectOk(v.subject)||
    typeof v.remember!=='boolean'||!Number.isSafeInteger(v.absoluteExpiresAt)||!Number.isSafeInteger(v.idleExpiresAt)||
    v.idleExpiresAt<=0||v.idleExpiresAt>v.absoluteExpiresAt||v.absoluteExpiresAt>now())return;
 await remove(key);
}
const retryKeys=['schema','kind','ledgerId','handle','absoluteExpiresAt'];
const recordKeys=['schema','kind','ledgerId','handle','subject','absoluteExpiresAt','idleExpiresAt','remember'];
function decode(v){
 if(v===undefined||v===null)return disabled;
 if(exact(v,['schema','kind'])&&v.schema===1&&v.kind==='disabled')return disabled;
 if(exact(v,['schema','kind'])&&v.schema===1&&v.kind==='detached')return detached;
 // Older V8 releases also wrote the full record with kind 'revoke'.
 // Accept that exact form below and compact it on the next maintenance pass.
 if(exact(v,retryKeys)&&v.schema===1&&v.kind==='revoke'&&opaque(v.ledgerId)&&opaque(v.handle)&&
    Number.isSafeInteger(v.absoluteExpiresAt))return Object.freeze({...v});
 if(!exact(v,recordKeys)||v.schema!==1||!['active','locked','revoke'].includes(v.kind)||!opaque(v.ledgerId)||!opaque(v.handle)||!subjectOk(v.subject)||
 typeof v.remember!=='boolean'||!Number.isSafeInteger(v.absoluteExpiresAt)||!Number.isSafeInteger(v.idleExpiresAt)||v.idleExpiresAt>v.absoluteExpiresAt)throw fault('storage');
 return Object.freeze({...v});
}
const record=r=>({schema:1,kind:'active',ledgerId:r.ledgerId,handle:r.handle,subject:r.subject,absoluteExpiresAt:r.absoluteExpiresAt,idleExpiresAt:r.idleExpiresAt,remember:r.remember});
const revocation=({ledgerId,handle,absoluteExpiresAt})=>({schema:1,kind:'revoke',ledgerId,handle,absoluteExpiresAt});
// Cleanup needs the exact grant only. Admission still checks identity and consent.
const sameGrant=(a,b)=>a.ledgerId===b.ledgerId&&a.handle===b.handle&&a.absoluteExpiresAt===b.absoluteExpiresAt;
const matches=(a,b)=>sameGrant(a,b)&&a.subject===b.subject&&a.remember===b.remember;
// The existing profile database can sometimes commit when chrome.storage
// cannot. This slot can only restrict a matching grant. The worker queue
// serializes access and a compare-and-replace guards cleanup.
function stopJournal(port){
 let cached,owned=null;
 async function load(){
  if(!port)return null;
  if(cached===undefined){
   const value=await port.load();
   if(value!==null&&(!exact(value,['schema','kind','tag'])||value.schema!==1||
      !['locked','revoke','expired'].includes(value.kind)||!opaque(value.tag)))throw fault('storage');
   cached=value;
  }
  return cached;
 }
 async function replace(next){
  owned=null;
  try{await port.replace(cached,next);cached=next}
  catch(error){cached=undefined;throw error}
 }
 // The durable format is an ordinary lock, including for older V8
 // readers. Only this worker recognizes the exact object it committed.
 async function arm(r){
  if(!port)throw fault('storage');
  const marker=await load(),tag=await stopTag(r);
  if(marker){
   if(marker===owned&&marker.tag===tag)return;
   throw fault('storage');
  }
  await replace({schema:1,kind:'locked',tag});
  owned=cached;
 }
 async function release(r){
  if(!owned||owned!==cached||owned.tag!==await stopTag(r))throw fault('storage');
  await replace(null);
 }
 async function save(r,kind){
  if(!port)return false;
  const prior=await load(),tag=await stopTag(r);
  // A second interruption can strengthen an earlier restriction only.
  if(prior?.tag===tag&&(prior.kind===kind||prior.kind==='expired'||kind==='locked'))return true;
  await replace({schema:1,kind,tag});return true;
 }
 async function restriction(r,d){
  const marker=await load();
  if(!marker)return null;
  if(r.handle&&marker.tag===await stopTag(r)){
   if(marker===owned&&r.kind==='active')return null;
   if(marker.kind==='expired')return 'expired';
   // A restriction in browser-session storage alone cannot survive exit.
   const lockSaved=marker.kind==='locked'&&(d.kind==='locked'||d===disabled&&r.kind==='locked');
   if(d.kind!=='revoke'&&!lockSaved)return marker.kind;
  }
  // The durable store has the restriction, or the target is gone. A failed
  // deletion is safe and will be retried on the next read.
  await replace(null).catch(()=>{});
  return null;
 }
 async function resolved(r){
  if(cached&&cached.tag===await stopTag(r))await replace(null);
 }
 async function locked(r){
  const marker=await load();
  return marker?.kind==='locked'&&marker.tag===await stopTag(r);
 }
 return {save,restriction,resolved,arm,release,locked};
}
export function createFirstPartySession({client,durable,volatile,offers,interruptions,now=Date.now,elapsedNow=()=>performance.now(),onExpiry=async()=>{},hasPermission=async()=>true}){
 let ephemeralOffer=null;
 const previews=offers??{load:async()=>ephemeralOffer,save:async v=>{ephemeralOffer=v}};
 let lease=null,epoch=0,tail=Promise.resolve(),working=false,interactive=null;
 const queue=fn=>{const p=tail.then(fn);tail=p.catch(()=>{});return p};
 const fence=()=>{lease=null;interactive?.abort();return ++epoch};
 let pendingExpiry=null;
 const expired=r=>r.absoluteExpiresAt<=now()||!!pendingExpiry&&sameGrant(r,pendingExpiry);
 const fresh=r=>['active','locked'].includes(r.kind)&&!expired(r)&&r.idleExpiresAt>now();
 // Bind each in-memory lease to both clocks. Browser sleep can pause the
 // elapsed clock. A wall-clock correction cannot extend the elapsed budget.
 // Once a view has observed expiry, rewinding the clock cannot revive it.
 function leaseGuard(expiresAt){
  let last=elapsedNow(),wall=now(),valid=true;
  const limit=last+(expiresAt-wall);
  return ()=>{
   if(!valid)return false;
   const tick=elapsedNow(),time=now();
   // Allow small corrections and clock precision differences. Require
   // fresh verification if the wall clock falls behind by over a second.
   wall=Math.max(time,wall+(tick-last));
   valid=tick>=last&&tick<limit&&wall<expiresAt&&wall-time<=1000;
   last=tick;
   return valid;
  };
 }
 // A single alarm wakes the worker for the next relevant deadline. Reads
 // still check time, including when the browser delayed or lost that alarm.
 let scheduled,revocationExpired=false;
 async function schedule(at){
  if(at===scheduled)return;
  try{await onExpiry(at);scheduled=at}
  catch(error){
   scheduled=undefined;
   // A stale wakeup re-reads storage. A missing deadline for a live grant
   // must fail the operation, but clearing an idle alarm confers no access.
   if(at!==null)throw error;
  }
 }
 // If even removals fail, the current worker can still deny restoration.
 // Only the matching grant can be restricted. A new login never inherits it.
 const journal=stopJournal(interruptions);
 let pendingFence=null;
 async function readPair(){
  const d=decode(await durable.load()),v=decode(await volatile.load());
  if(pendingExpiry&&!sameGrant(d,pendingExpiry)&&!sameGrant(v,pendingExpiry))pendingExpiry=null;
  // Durable revocation supersedes a surviving volatile receipt. A copied or
  // conflicting record is not a request to repair or restore another session.
  let r=d;
  if(d.kind!=='revoke'&&d!==detached){
   if(d!==disabled&&!d.remember)throw fault('storage');
   if(v===detached)throw fault('storage');
   if(d!==disabled&&v!==disabled&&!(v.kind==='revoke'?sameGrant(d,v):matches(d,v)))throw fault('storage');
   if(v.kind==='revoke'||v.kind==='locked'||d===disabled)r=v;
  }
  let stop;
  try{stop=await journal.restriction(r,d)}
  catch(error){
   // Never renew an account while a previous stop cannot be ruled out.
   // Local guest entry and cleanup do not require reading a credential.
   if(r.kind==='active'||r.kind==='locked')throw error;
  }
  if(stop==='expired')pendingExpiry=revocation(r);
  if(stop==='revoke')r=revocation(r);
  if(stop==='locked'&&r.kind==='active')r={...r,kind:'locked'};
  if(pendingFence){
   if(!sameGrant(pendingFence,r)||r.kind==='revoke'||r.kind===pendingFence.kind)pendingFence=null;
   else r=pendingFence.kind==='revoke'?pendingFence:{...r,kind:'locked'};
  }
  return {r,d,v};
 }
 async function read(){return (await readPair()).r}
 // Only this worker writes these ports. Use the same serialized queue as
 // acceptance and sign-out. An unreadable or conflicting pair never gets here.
 async function clearPort(port){
  if(port.remove){
   try{await port.remove();return}catch{/* Fall back to the inert record. */}
  }
  await port.save(disabled);
 }
 async function forget({r,d,v}){
  // Clear an active copy before its lock or revocation marker. If removal
  // fails, a clock correction must not restore the same expired grant.
  const diskFirst=d.kind==='active'&&['locked','revoke'].includes(v.kind);
  try{
   if(diskFirst)await clearPort(durable);
   if(v!==disabled)await clearPort(volatile);
   if(!diskFirst&&d!==disabled)await clearPort(durable);
  }catch(error){
   pendingExpiry=revocation(r);
   await journal.save(r,'expired').catch(()=>{});
   await schedule(now()+60000);
   throw error;
  }
  pendingFence=pendingExpiry=null;
  await journal.resolved(r).catch(()=>{});
 }
 async function markPending(p){
  try{await durable.save(revocation(p))}
  catch(error){await restrict(p,'revoke');throw error}
  await volatile.save(disabled);
  await schedule(p.absoluteExpiresAt);
 }
 async function maintain(pair,selection){
  const {r,d,v}=pair;
  if(r===disabled)return r;
  if(expired(r)){
   await forget(pair);
   // This worker may explain why Retry disappeared without retaining any
   // account data or claiming that the provider confirmed the old logout.
   revocationExpired=r.kind==='revoke';
   return disabled;
  }
  // Finish the local part of a logout interrupted immediately after the
  // selection write. Recovery never opens a provider or claims remote success.
  if(r!==detached&&r.kind!=='revoke'&&
     (r.idleExpiresAt<=now()||selection==='signed-out'||selection==='local')){
   await markPending(r);return revocation(r);
  }
  // Before the temporary copy disappears, finish any restriction that
  // could not be saved on disk. Never write a session-only lock to disk.
  const retryLogout=r.kind==='revoke'&&d.kind!=='revoke';
  const retryLock=r.kind==='locked'&&(d===disabled?v:d).kind!=='locked';
  if(retryLogout||retryLock){
   const marker=r.kind==='revoke'?revocation(r):r;
   const port=retryLock&&d===disabled?volatile:durable;
   try{await port.save(marker)}
   catch{
    pair.interrupted=true;
    // The profile database may have recovered since the failed action.
    pair.backupSaved=await journal.save(r,marker.kind).catch(()=>false);
    if(!pair.backupSaved)pair.lockProtected=await journal.locked(r).catch(()=>false);
    // Session storage may recover sooner than disk.
    if(port===durable&&v.kind!==marker.kind){
     try{await volatile.save(marker)}catch{/* the worker still denies renewal */}
    }
    return marker;
   }
   pendingFence=null;
   if(port===durable&&v!==disabled)await clearPort(volatile);
   await journal.resolved(r).catch(()=>{});
   return marker;
  }
  if((d.kind==='revoke'||d===detached)&&v!==disabled)await clearPort(volatile);
  if(r.kind==='revoke'&&Object.hasOwn(r,'subject')){
   const compact=revocation(r);
   await (d.kind==='revoke'?durable:volatile).save(compact);
   return compact;
  }
  return r;
 }
 // Fallback only when the router cannot persist a lock or the durable
 // sign-out write fails. Never promote a session-only grant to Remember.
 async function restrict(p,kind){
  pendingFence={...revocation(p),kind};
  try{await saveRestriction(p,kind)}
  catch(error){
   // Wait for the fallback transaction before reporting the failed action.
   // If that also fails, the in-memory restriction and warning still apply.
   await journal.save(p,kind).catch(()=>{});
   // The user can close the popup before it requests another status.
   await schedule(Math.min(p.absoluteExpiresAt,now()+60000));
   throw error;
  }
 }
 async function saveRestriction(p,kind){
  const marker=kind==='revoke'?revocation(p):{...record(p),kind};
  const d=decode(await durable.load());
  const targetsGrant=r=>fresh(r)&&(kind==='revoke'?sameGrant(r,p):matches(r,p));
  if(d!==disabled&&!targetsGrant(d))throw fault('storage');
  const saveRestricted=async()=>{
   try{await volatile.save(marker)}
   catch(error){
    const latest=decode(await volatile.load());
    if(targetsGrant(latest))await volatile.remove?.();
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
     if(!targetsGrant(latest)||!durable.remove)throw fault('storage');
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
  const checked=validateReceipt(r,now()),live=leaseGuard(checked.expiresAt);
  check(e);if(!await hasPermission())throw fault('denied');check(e);await schedule(checked.expiresAt);check(e);await save(checked);check(e);
  if(!live())throw fault('denied');
  revocationExpired=false;
  lease=Object.freeze({receipt:checked,live,scope:Object.freeze({issuer:ORIGIN,subject:checked.subject})});
  return lease.scope;
 }
 async function detach(p){
  const current=await read();
  if(!sameGrant(current,p))throw fault('storage');
  // Write the fence first. Interruption must never reactivate a volatile grant.
  await durable.save(detached);
  await volatile.save(disabled);await previews.save(null);await schedule(null);
 }
 async function cleanupPending(p){
  try{
   const result=await client.revoke(p.handle,p.ledgerId);
   if(result.revoked!==true||result.providerRevoked!==true)return false;
   // The current marker may not have changed underneath the network call:
   // all journal changes are serialized through the queue.
   const d=decode(await durable.load());if(d.kind!=='revoke'||!sameGrant(d,p))return false;
   await durable.save(disabled);await schedule(null);return true;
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
   if(!sameGrant(v,p)||!volatile.remove)return;
   await volatile.remove();
  }
  const d=decode(await durable.load());
  if(d!==disabled&&sameGrant(d,p))await durable.remove?.();
 }
 async function retire(){
  const pair=await readPair(),p=pair.r;
  if(p===detached)return {providerRevoked:false,recoveryRequired:true};
  if(p.kind==='disabled'){await volatile.save(disabled);await schedule(null);return {providerRevoked:true}}
  // A bounded broker grant cannot be renewed beyond its absolute lifetime.
  // Preserve truthful upstream uncertainty, but an expired grant must not
  // permanently prevent a new explicitly authenticated session.
  if(expired(p)){await forget(pair);await schedule(null);return {providerRevoked:false,expired:true}}
  // Write revocation-only tombstone before removing any volatile credential.
  // A worker crash in either gap therefore cannot restore authority.
  try{
   await markPending(p);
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
  if(!prior||!prior.live())return null;
  let used=false;
  return async()=>{
   if(used)return false;
   used=true;const e=epoch;
   return queue(async()=>{
    const r=await read();
    if(r.kind!=='active'||!fresh(r)||!matches(prior.receipt,r)||!await hasPermission()||
       e!==epoch||!prior.live())return false;
    lease=Object.freeze({...prior,scope:Object.freeze({...prior.scope})});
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
     await schedule(Math.min(p.expiresAt,previous.idleExpiresAt));check(e);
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
   if(!lease||!lease.receipt.remember||!lease.live())throw fault('denied');
   const r=record(lease.receipt);await durable.save(r);check(e);
  });
 }
 async function recheck(){
  if(working)throw fault('busy');working=true;const e=fence();
  try{
   const p=await queue(async()=>{
    check(e);const pair=await readPair(),{r,v}=pair;check(e);
    if(r.kind!=='active'||!fresh(r))throw fault('denied');
    // Installation requires a writable session port. A restarted worker
    // may have lost the only evidence of an interrupted stop. Check the
    // port before renewal, without copying a remembered grant into it.
    try{
     await volatile.save(v);check(e);
     // Protect the Reconnect screen too. A lost network reply can leave
     // a person with a Sign out button before a new lease exists.
     if(interruptions)await journal.arm(r);
    }catch{
     check(e);
     // We cannot infer sign-out or revoke on someone's behalf. Require
     // a deliberate unlock even if storage recovers later in this worker.
     pendingFence={...revocation(r),kind:'locked'};
     pair.r={...r,kind:'locked'};
     await maintain(pair);
     if(pair.interrupted)await schedule(Math.min(r.idleExpiresAt,now()+60000));
     throw fault('storage-interrupted');
    }
    check(e);if(!fresh(r))throw fault('denied');
    return r;
   });
   let renewed;
   try{renewed=validateReceipt(await client.renew(p.handle),now())}catch(error){
    if(error.code==='denied')await queue(async()=>{if(e===epoch)await retire()});
    throw error;
   }
   return await queue(async()=>{
    check(e);
    if(!matches(p,renewed)){await retire();throw fault('denied')}
    const {r,d}=await readPair();check(e);
    if(r.kind!=='active'||!matches(r,p)||!fresh(r))throw fault('denied');
    if(d.kind==='active'){await durable.save(record(renewed));check(e)}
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
   const permitted=await hasPermission(),pair=await readPair(),{r}=pair;
   if(e!==epoch)return null;
   if(lease&&(!permitted||r.kind!=='active'||!fresh(r)||!matches(r,lease.receipt)||!lease.live()))fence();
   return pair;
  }catch(error){fence();throw error}
 }
 async function status({selection,alarmFired=false}={}){
  return queue(async()=>{
   if(alarmFired)scheduled=undefined;
   const pair=await inspect();
   if(!pair)throw fault('cancelled');
   if(lease){
    await schedule(lease.receipt.expiresAt);
    if(!lease)throw fault('cancelled');
    if(lease.live())return {status:'signed-in',accountLabel:lease.receipt.email,remembered:fresh(pair.d),expiresAt:lease.receipt.expiresAt};
    fence();
   }
   const r=await maintain(pair,selection);
   const remembered=fresh(pair.d)&&fresh(r);
   const offer=await proposal(r);
   const next=r.kind==='revoke'?r.absoluteExpiresAt:fresh(r)?Math.min(r.idleExpiresAt,offer?.expiresAt??Infinity):null;
   // Retry only local persistence while a restriction is still at risk.
   // No provider call or refresh is started by this wakeup.
   await schedule(pair.interrupted?Math.min(next,now()+60000):next);
   if(r===detached)return {status:'signed-out',recoveryRequired:true,revocationPending:false};
   if(r===disabled&&revocationExpired)return {status:'signed-out',revocationExpired:true,revocationPending:false};
   return {status:fresh(r)?'verification-required':'signed-out',...(pair.interrupted?{
    storageInterrupted:true,pendingSave:r.kind==='revoke'?'signOut':'lock',backupSaved:pair.backupSaved===true,lockProtected:pair.lockProtected===true
   }:{}),...(offer?{switchOffered:true}:{}),...(r.kind==='locked'&&fresh(r)?{requiresUnlock:true}:{}),revocationPending:r.kind==='revoke'&&r.absoluteExpiresAt>now(),...(remembered?{remembered:true}:{})};
  });
 }
 // Serialize the last clean close with new views and all changes of grant.
 // A failed write or a lost worker always leaves the ordinary lock in force.
 function protectView(){
  const e=epoch;
  return queue(async()=>{
   const pair=await inspect();check(e);
   if(!lease||pair?.r.kind!=='active'||!lease.live())throw fault('denied');
   try{await journal.arm(lease.receipt)}
   catch{fence();throw fault('storage-interrupted')}
   check(e);if(!lease.live())throw fault('denied');
  });
 }
 function releaseView(){
  const e=epoch;
  return queue(async()=>{
   const pair=await inspect();check(e);
   if(!lease||pair?.r.kind!=='active'||!lease.live()||pendingFence)throw fault('denied');
   try{await journal.release(lease.receipt)}
   catch{fence();throw fault('storage-interrupted')}
   check(e);
  });
 }
 async function acquireScope(){return queue(async()=>{try{await inspect();return lease?.scope??null}catch{return null}})}
 const scopeIsCurrent=scope=>!!lease&&scope===lease.scope&&lease.live();
 return Object.freeze({protectView,releaseView,signIn,suspend,confirmSwitch,declineSwitch:()=>queue(discard),remember,recheck,restore:recheck,signOut,status,acquireScope,scopeIsCurrent,
  // A privacy lock preserves the server session, but never an active lease.
  lock:()=>{fence()},requireUnlock,
  retryRevocation:()=>queue(async()=>{
   if((await read()).kind!=='revoke')return false;
   return (await retire()).providerRevoked;
  })
 });
}
