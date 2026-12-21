// Local per-frame approval state. No grant or pending operation is persisted.
export const SHIELD_REVIEW_MS=30000;
export const SHIELD_REQUEST_LIMIT=64;
export function createShieldGate(now=Date.now){
 let granted=false,epoch=0,pending=null,inflight=null,lastReview=-Infinity,lastRead=-Infinity;
 const seen=new Set();
 const reply=(requestId,status)=>({kind:"reply",requestId,status});
 const expire=()=>{
  if(!pending||now()<pending.expires)return null;
  const {requestId}=pending;pending=null;return reply(requestId,"expired");
 };
 function setGranted(value){
  if(value===granted)return null;
  granted=value;epoch++;
  if(!value&&pending){const {requestId}=pending;pending=null;return reply(requestId,"revoked");}
  return null;
 }
 function request(data){
  // Cancellation only addresses the already correlated unapproved request.
  if(data.kind==="shield-cancel"){
   if(pending?.requestId!==data.requestId)return null;
   pending=null;return reply(data.requestId,"declined");
  }
  if(seen.has(data.requestId)||seen.size>=SHIELD_REQUEST_LIMIT)return null;
  seen.add(data.requestId);
  if(!granted)return reply(data.requestId,"permission-required");
  if(pending||inflight)return reply(data.requestId,"busy");
  if(data.kind==="shield-status"){
   if(now()-lastRead<750)return reply(data.requestId,"busy");
   lastRead=now();inflight={requestId:data.requestId,epoch};return {kind:"read",requestId:data.requestId};
  }
  if(data.kind==="shield-set-enabled"){
   if(now()-lastReview<5000)return reply(data.requestId,"busy");
   lastReview=now();pending={requestId:data.requestId,enabled:data.enabled,expires:now()+SHIELD_REVIEW_MS};
   return {kind:"review",...pending};
  }
  return null;
 }
 function decline(){
  if(!pending)return null;
  const {requestId}=pending;pending=null;return reply(requestId,"declined");
 }
 function approve(){
  const expired=expire();if(expired)return expired;
  if(!granted||!pending||inflight)return null;
  const {requestId,enabled}=pending;pending=null;inflight={requestId,epoch};
  return {kind:"write",requestId,enabled};
 }
 function complete(requestId){
  if(inflight?.requestId!==requestId)return false;
  const allowed=granted&&inflight.epoch===epoch;inflight=null;return allowed;
 }
 return {request,setGranted,decline,approve,expire,complete,get granted(){return granted;},get pending(){return pending;}};
}
