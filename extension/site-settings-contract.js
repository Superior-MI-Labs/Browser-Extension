export const SITE_SETTINGS_PERMISSION=Object.freeze({permissions:["contentSettings"]});
export const SITE_SETTINGS_TYPES=Object.freeze(["siteSettings.status","siteSettings.inspect","siteSettings.change","siteSettings.clear","siteSettings.clearAll"]);
export const exact=(value,fields)=>value&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===fields.length&&fields.every(key=>Object.hasOwn(value,key));
export function siteOrigin(input){
 if(typeof input!=="string"||input.length>300||input!==input.trim()||/[\x00-\x20\x7f*\\]/.test(input))throw Error("Enter a single HTTP(S) origin.");
 let u;try{u=new URL(input);}catch{throw Error("Enter a single HTTP(S) origin.");}
 if(!/^https?:\/\//i.test(input)||!["http:","https:"].includes(u.protocol)||u.username||u.password||u.pathname!=="/"||u.search||u.hash||
  !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(u.hostname)||u.hostname.includes(".."))throw Error("Enter an exact HTTP(S) origin without a path, wildcard, credentials, query or fragment.");
 // Content settings patterns have different port semantics than host match
 // patterns: absent port matches every port. Explicitly preserve this origin.
 return {origin:u.origin,pattern:u.protocol+"//"+u.hostname+":"+(u.port||(u.protocol==="https:"?"443":"80"))+"/*"};
}
