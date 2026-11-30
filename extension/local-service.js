// Internal one-shot native messaging diagnostic. Never route external requests here.
export const NATIVE_HOST="com.superior_mi.local_bridge";
const permission={permissions:["nativeMessaging"]},MAX_BYTES=1000;
const fields=(x,keys)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function nativeRequest(operation,text,id=crypto.randomUUID()){
 if(operation==="diagnostic")return {version:1,id,operation};
 if(operation==="echo"&&typeof text==="string"&&new TextEncoder().encode(text).byteLength<=MAX_BYTES&&!/[\uD800-\uDFFF]/u.test(text))return {version:1,id,operation,text};
 throw Error("Unsupported native operation or echo exceeds 1000 UTF-8 bytes");
}
export function nativeResult(request,result){
 if(!fields(result,["version","id","output"])||result.version!==1||result.id!==request.id)throw Error("Invalid native response");
 const out=result.output;
 if(request.operation==="diagnostic"&&fields(out,["host","protocol","capabilities"])&&out.host===NATIVE_HOST&&out.protocol===1&&Array.isArray(out.capabilities)&&out.capabilities.length===2&&out.capabilities[0]==="diagnostic"&&out.capabilities[1]==="echo")return {host:NATIVE_HOST,protocol:1,capabilities:["diagnostic","echo"]};
 if(request.operation==="echo"&&fields(out,["text"])&&out.text===request.text)return {text:out.text};
 throw Error("Invalid native response");
}
export function createLocalService(api,timeoutMs=5000){
 let active=null;
 const granted=()=>api.permissions.contains(permission);
 api.permissions.onRemoved.addListener(p=>{if(p.permissions?.includes("nativeMessaging"))active?.finish(Error("Native permission revoked"));});
 async function handle(message){
  if(message.type==="local.status")return {granted:await granted()};
  if(!["local.diagnostic","local.echo"].includes(message.type))throw Error("Unsupported native operation");
  const request=nativeRequest(message.type==="local.echo"?"echo":"diagnostic",message.text);
  if(!await granted())throw Error("Grant optional native messaging permission first");
  if(active)throw Error("Local diagnostic already running");
  const output=await new Promise((resolve,reject)=>{
   let port,timer,settled=false;
   const finish=(error,value)=>{
    if(settled)return;settled=true;clearTimeout(timer);active=null;
    try{port?.disconnect();}catch{}
    if(error)reject(error);else resolve(value);
   };
   active={finish};
   try{
    port=api.runtime.connectNative(NATIVE_HOST);
    port.onMessage.addListener(result=>{try{finish(null,nativeResult(request,result));}catch(e){finish(e);}});
    port.onDisconnect.addListener(()=>{void api.runtime.lastError;finish(Error("Native host unavailable. Check registration and browser support."));});
    timer=setTimeout(()=>finish(Error("Native diagnostic timed out")),timeoutMs);
    port.postMessage(request);
   }catch{finish(Error("Native host unavailable. Check registration and browser support."));}
  });
  if(!await granted())throw Error("Native permission revoked");
  return {granted:true,output};
 }
 return {handle};
}
