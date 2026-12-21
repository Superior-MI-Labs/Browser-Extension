// Narrow, packaged worker adapter. The extension wrapper owns explicit,
// ephemeral human approval; no remote sender or general worker allowlist.
const exact=(value,keys)=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
export const COMPANION_SHIELD_TYPES=Object.freeze(["companion.shield.status","companion.shield.setEnabled"]);
export function isCompanionShieldSender(sender,runtime){
 const url=runtime.getURL("hub-preview.html");
 return sender?.id===runtime.id&&sender.url===url&&sender.origin==="chrome-extension://"+runtime.id&&
  sender.tab?.incognito!==true&&(sender.frameId===0||(sender.frameId===undefined&&sender.tab===undefined));
}
export async function companionShield(message,sender,runtime,handleShield){
 if(!isCompanionShieldSender(sender,runtime))return {error:"Unauthorized sender"};
 let request;
 if(message?.type===COMPANION_SHIELD_TYPES[0]&&exact(message,["type"]))request={type:"shield.status"};
 else if(message?.type===COMPANION_SHIELD_TYPES[1]&&exact(message,["type","enabled"])&&typeof message.enabled==="boolean")request={type:"shield.configure",operation:{action:"enabled",value:message.enabled}};
 else return {error:"Invalid Shield request"};
 try{
  const {shield}=await handleShield(request);
  if(typeof shield?.enabled!=="boolean"||typeof shield?.active!=="boolean"||!(shield.error===null||typeof shield.error==="string"))return {error:"Shield unavailable"};
  // No lists, exception hostnames, counts, browsing content or raw errors.
  return {shield:{enabled:shield.enabled,active:shield.active,healthy:shield.error===null}};
 }catch{return {error:"Shield unavailable"};}
}
