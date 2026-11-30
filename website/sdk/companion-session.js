// Transport-neutral companion side of Gateway Echo Pilot v1.
// A trusted future transport must independently authenticate its channel.
// No networking, credentials, or authorization grant is implemented here.
const V=1,MAX_LEASE=900000,MAX_CALL=9000,MAX_CALLS=30,MAX_FRAME=16384;
const fields=(x,keys)=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const opaque=x=>typeof x==="string"&&x.length>0&&x.length<=128&&!/[\x00-\x20\x7f]/.test(x);
const textOk=x=>typeof x==="string"&&x.length>0&&x.length<=1000;
const bounded=x=>{try{return new TextEncoder().encode(JSON.stringify(x)).byteLength<=MAX_FRAME;}catch{return false;}};
const errorCodes=new Map([["Cancelled","cancelled"],["Timeout","timeout"],["link-revoked","denied"],["Capability not available on an approved link","denied"],["Disconnected","unavailable"],["timeout","timeout"],["cancelled","cancelled"]]);
const errorCode=e=>errorCodes.get(e?.message)??"unavailable";
// At the future text transport boundary reject binary and oversized data BEFORE parsing.
export function decodeGatewayFrame(text){
 if(typeof text!=="string"||text.length>MAX_FRAME||new TextEncoder().encode(text).byteLength>MAX_FRAME)throw Error("Invalid gateway frame");
 let frame;try{frame=JSON.parse(text);}catch{throw Error("Invalid gateway frame");}
 if(!frame||typeof frame!=="object"||Array.isArray(frame))throw Error("Invalid gateway frame");
 return frame;
}

export function createEchoCompanion({client,send,disconnect,now=Date.now}){
 if(!client||typeof client.request!=="function"||typeof client.disconnect!=="function"||typeof send!=="function"||typeof disconnect!=="function")throw Error("Invalid companion boundary");
 let state="awaiting-offer",generation=null,offerExpiry=null,target=null,bridgeGeneration=null,localExpiry=null,timer=null,pending=null;
 const used=new Set();
 const envelope=(type,body={})=>({version:V,generation,type,...body});
 function eligible(id){
  const r=client.registry;
  return !!client.port&&r?.approved===true&&r.role==="client"&&opaque(r.connection)&&Number.isSafeInteger(r.expiresAt)&&r.expiresAt>now()&&Array.isArray(r.endpoints)&&r.endpoints.some(e=>e.id===id&&Array.isArray(e.capabilities)&&e.capabilities.some(c=>c.id==="echo"));
 }
 function localLive(){return target!==null&&eligible(target)&&client.registry.connection===bridgeGeneration&&client.registry.expiresAt===localExpiry;}
 function close(notify=true){
  if(state==="closed")return;
  state="closed";clearTimeout(timer);
  const job=pending;pending=null;if(job){clearTimeout(job.timer);job.controller.abort();}
  if(notify&&generation)try{send(envelope("revoked"));}catch{}
  try{client.disconnect();}catch{}
  try{disconnect();}catch{}
 }
 function sendFrame(type,body){
  if(state==="closed")return;
  try{send(envelope(type,body));}catch{close(false);}
 }
 function expiresAt(){return Math.min(offerExpiry??Infinity,localExpiry??Infinity);}
 function schedule(){
  clearTimeout(timer);
  const expiry=expiresAt();
  if(Number.isFinite(expiry)){if(expiry<=now())close();else timer=setTimeout(()=>close(),expiry-now());}
 }
 function alive(){
  if(state==="closed")return false;
  if(now()>=expiresAt()||(target!==null&&!localLive())){close();return false;}
  return true;
 }
 function maybeReady(){
  if(!alive()||state==="ready"||!generation||!target)return;
  state="ready";sendFrame("ready",{bridgeGeneration,target});
 }
 function select(id){
  if(state==="closed"||target!==null||!opaque(id)||!eligible(id))throw Error("Select one locally approved echo target");
  target=id;bridgeGeneration=client.registry.connection;localExpiry=client.registry.expiresAt;
  schedule();maybeReady();
 }
 function observe(event){
  if(event?.type==="disconnected"){close();return;}
  if(event?.type==="registry")alive();
 }
 function receive(msg){
  if(!alive())return;
  if(!msg||typeof msg!=="object"||Array.isArray(msg)||!bounded(msg)){close();return;}
  if(!generation){
   if(!fields(msg,["version","generation","type","expiresAt"])||msg.version!==V||msg.type!=="offer"||!opaque(msg.generation)||!Number.isSafeInteger(msg.expiresAt)||msg.expiresAt<=now()||msg.expiresAt>now()+MAX_LEASE){close();return;}
   generation=msg.generation;offerExpiry=msg.expiresAt;state="awaiting-selection";schedule();maybeReady();return;
  }
  if(!opaque(msg.generation)){close();return;}
  if(msg.generation!==generation)return;
  if(msg.version!==V||state!=="ready"){close();return;}
  if(msg.type==="cancel"){
   if(!fields(msg,["version","generation","type","id"])||!opaque(msg.id)){close();return;}
   if(pending?.id===msg.id){const job=pending;pending=null;clearTimeout(job.timer);job.controller.abort();sendFrame("error",{id:job.id,code:"cancelled"});}
   return;
  }
  if(msg.type!=="call"||!fields(msg,["version","generation","type","id","target","capability","input","deadline"])||!opaque(msg.id)||msg.target!==target||msg.capability!=="echo"||!fields(msg.input,["text"])||!textOk(msg.input.text)||!Number.isSafeInteger(msg.deadline)){close();return;}
  if(used.has(msg.id)||used.size>=MAX_CALLS){close();return;}
  used.add(msg.id);
  const deadline=Math.min(msg.deadline,expiresAt());
  if(msg.deadline>now()+MAX_CALL||msg.deadline>offerExpiry){close();return;}
  if(deadline<=now()){sendFrame("error",{id:msg.id,code:"timeout"});return;}
  if(pending){sendFrame("error",{id:msg.id,code:"unavailable"});return;}
  const controller=new AbortController(),job={id:msg.id,controller,text:msg.input.text,deadline,timer:null};
  pending=job;
  // Independently bound the request even if an injected SDK fails to settle.
  job.timer=setTimeout(()=>{
   if(pending!==job||!alive())return;
   pending=null;controller.abort();sendFrame("error",{id:job.id,code:"timeout"});
  },Math.max(0,deadline-now()));
  Promise.resolve().then(()=>{
   if(pending!==job||!alive())throw Error("Cancelled");
   const remaining=deadline-now();if(remaining<=0)throw Error("Timeout");
   return client.request(target,"echo",{text:job.text},{signal:controller.signal,timeoutMs:remaining});
  }).then(output=>{
   if(pending!==job||!alive())return;
   pending=null;clearTimeout(job.timer);
   if(now()>=deadline){sendFrame("error",{id:job.id,code:"timeout"});return;}
   if(!fields(output,["text"])||output.text!==job.text){close();return;}
   sendFrame("result",{id:job.id,output:{text:output.text}});
  },error=>{
   if(pending!==job||!alive())return;
   pending=null;clearTimeout(job.timer);sendFrame("error",{id:job.id,code:now()>=deadline?"timeout":errorCode(error)});
  });
 }
 return Object.freeze({receive,receiveText:text=>{if(state==="closed")return;let frame;try{frame=decodeGatewayFrame(text);}catch{close();return;}receive(frame);},select,observe,close:()=>close(false),status:()=>{alive();return {state,expiresAt:Number.isFinite(expiresAt())?expiresAt():null,target,bridgeGeneration,pending:!!pending};}});
}
