// Anonymous feasibility envelope, not a browser capability or grant.
export const HUB_ORIGIN="https://superior-mi-hub.onrender.com";
export const HUB_PREVIEW_URL=HUB_ORIGIN+"/mini-desktop";
const PROTOCOL="smi.hub-companion";
const exactKeys=(value,keys)=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
export function helloResult(event,expectedFrame,alreadyAccepted=false){
 if(alreadyAccepted||!expectedFrame||event.source!==expectedFrame||event.origin!==HUB_ORIGIN)return null;
 const data=event.data;
 if(!exactKeys(data,["protocol","version","kind","requestId"])||data.protocol!==PROTOCOL||data.version!==1||data.kind!=="hello"||typeof data.requestId!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(data.requestId))return null;
 // Exact scalar fields and bounded ID are intrinsically below the 2 KiB limit.
 return {protocol:PROTOCOL,version:1,kind:"hello-result",requestId:data.requestId,status:"available"};
}
