// Typed browser-local operations. No arbitrary method names or executable code.
export const TABS_PERMISSION=Object.freeze({permissions:["tabs"]});
export const WORKBENCH_TYPES=Object.freeze(["workbench.status","workbench.list","workbench.create","workbench.tab","workbench.window"]);
export const TAB_OPERATIONS=Object.freeze(["activate","reload","back","forward","duplicate","pin","unpin","mute","unmute","zoom","move","navigate","group","ungroup","close"]);
export const WINDOW_OPERATIONS=Object.freeze(["focus","maximize","restore","minimize","resize","close"]);
export function normalUrl(value){
 if(typeof value!=="string"||value.length>2048||value!==value.trim()||/[\x00-\x20\x7f*\\]/.test(value)||!/^https?:\/\//i.test(value))throw Error("Enter an ordinary HTTP(S) URL.");
 const url=new URL(value);
 if(!["http:","https:"].includes(url.protocol)||url.username||url.password)throw Error("Enter an ordinary HTTP(S) URL without credentials.");
 return url;
}
