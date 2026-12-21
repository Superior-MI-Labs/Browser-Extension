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

// Shield is a separately allowlisted operation, only after a valid hello. It
// never accepts a service name, domain, URL, credential or arbitrary payload.
export function shieldRequest(event,expectedFrame,accepted){
 if(!accepted||!expectedFrame||event.source!==expectedFrame||event.origin!==HUB_ORIGIN)return null;
 const d=event.data;
 if(!d||d.protocol!==PROTOCOL||d.version!==1||typeof d.requestId!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(d.requestId))return null;
 if((d.kind==="shield-status"||d.kind==="shield-cancel")&&exactKeys(d,["protocol","version","kind","requestId"]))return {kind:d.kind,requestId:d.requestId};
 if(d.kind==="shield-set-enabled"&&exactKeys(d,["protocol","version","kind","requestId","enabled"])&&typeof d.enabled==="boolean")return {kind:d.kind,requestId:d.requestId,enabled:d.enabled};
 return null;
}
const SHIELD_FAILURES=["permission-required","busy","declined","expired","unavailable","revoked"];
export function shieldResult(requestId,status,shield){
 if(typeof requestId!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(requestId))return null;
 const base={protocol:PROTOCOL,version:1,kind:"shield-result",requestId,status};
 if(SHIELD_FAILURES.includes(status))return base;
 if(status!=="ok"||!exactKeys(shield,["enabled","active","healthy"])||!Object.values(shield).every(v=>typeof v==="boolean"))return null;
 return {...base,shield:{enabled:shield.enabled,active:shield.active,healthy:shield.healthy}};
}
export function shieldAccess(helloId,connected){
 if(typeof helloId!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(helloId)||typeof connected!=="boolean")return null;
 return {protocol:PROTOCOL,version:1,kind:"shield-access",requestId:helloId,connected};
}
