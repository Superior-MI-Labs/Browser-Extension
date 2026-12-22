// Explicit, narrow worker route for this packaged desktop. Do not add it to
// trustedWorkspaceSender: other browser, routing, provider and native APIs
// retain their original exact local authority.
export const DESKTOP_TYPES=Object.freeze(["account.status","shield.status","shield.configure"]);
export function desktopSender(sender,runtime){
 if(sender?.id!==runtime.id||typeof sender.url!=="string"||sender.tab?.incognito===true)return false;
 if(sender.url.split(/[?#]/,1)[0]!==runtime.getURL("desktop.html"))return false;
 const origin=runtime.getURL("").replace(/\/$/,"");
 if(sender.origin!==undefined&&sender.origin!==origin)return false;
 return sender.frameId===0||(sender.frameId===undefined&&sender.tab===undefined);
}
export function desktopRequest(message){
 if(!message||typeof message!=="object"||!DESKTOP_TYPES.includes(message.type))return false;
 const keys=Object.keys(message);
 if(message.type!=="shield.configure")return keys.length===1&&keys[0]==="type";
 const op=message.operation;
 if(keys.length!==2||!Object.hasOwn(message,"operation")||!op||typeof op!=="object"||Object.keys(op).length!==2||!Object.hasOwn(op,"action")||!Object.hasOwn(op,"value"))return false;
 if(["enabled","starter"].includes(op.action))return typeof op.value==="boolean";
 return ["addDomain","removeDomain","addException","removeException","importDomains"].includes(op.action)&&typeof op.value==="string"&&op.value.length<=(op.action==="importDomains"?65536:253);
}
