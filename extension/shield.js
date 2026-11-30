// Local third-party domain blocking. No browsing history or request payloads are collected.
export const SHIELD_KEY="smi.shield.v1",RULE_ID=10000;
export const MAX_CUSTOM_DOMAINS=1000,MAX_IMPORT_CHARS=65536,MAX_IMPORT_LINES=2000,MAX_LISTS=3;
export const OWNED_RULE_IDS=Object.freeze(Array.from({length:5},(_,i)=>RULE_ID+i));
export const STARTER_DOMAINS=Object.freeze(["adnxs.com","adsrvr.org","demdex.net","doubleclick.net","google-analytics.com","googleadservices.com","googlesyndication.com","quantserve.com","scorecardresearch.com"]);
export const RESOURCE_TYPES=Object.freeze(["sub_frame","stylesheet","script","image","font","object","xmlhttprequest","ping","media","websocket","other"]);
export function domainName(value){
 if(typeof value!=="string")throw Error("Enter a domain name, not a URL");
 const v=value.trim().toLowerCase().replace(/\.$/,"");
 if(v.length>253||!v.includes(".")||!v.split(".").every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))||!/[a-z]/.test(v.split(".").at(-1)))throw Error("Enter a valid DNS domain, without a scheme, port, path or wildcard");
 return v;
}
function list(raw,limit){const result=[];if(Array.isArray(raw))for(const v of raw.slice(0,limit)){try{const d=domainName(v);if(!result.includes(d))result.push(d);}catch{}}return result.sort();}
const packId=x=>typeof x==="string"&&/^[a-z0-9-]{1,80}$/.test(x);
const packName=x=>typeof x==="string"&&x.trim().length>=1&&x.trim().length<=64&&!/[\x00-\x1f\x7f]/.test(x);
function normalizeLists(raw){const out=[];if(Array.isArray(raw))for(const p of raw.slice(0,MAX_LISTS)){if(!p||!packId(p.id)||!packName(p.name)||out.some(x=>x.id===p.id)||!Array.isArray(p.domains)||p.domains.length>MAX_CUSTOM_DOMAINS)continue;const domains=list(p.domains,MAX_CUSTOM_DOMAINS);if(domains.length!==p.domains.length||!domains.length)continue;out.push({id:p.id,name:p.name.trim(),enabled:p.enabled===true,domains});}return out;}
export function normalizeShield(raw){return {enabled:raw?.enabled===true,starter:raw?.starter!==false,domains:list(raw?.domains,MAX_CUSTOM_DOMAINS),exceptions:list(raw?.exceptions,50),lists:normalizeLists(raw?.lists)};}
export function selectedDomains(raw){const c=normalizeShield(raw);return [...new Set([...(c.starter?STARTER_DOMAINS:[]),...c.domains,...c.lists.filter(p=>p.enabled).flatMap(p=>p.domains)])].sort();}
export function shieldRules(raw){
 const c=normalizeShield(raw),domains=selectedDomains(c);
 if(!c.enabled||!domains.length)return [];
 const rules=[];
 for(let i=0;i<domains.length;i+=MAX_CUSTOM_DOMAINS){const condition={requestDomains:domains.slice(i,i+MAX_CUSTOM_DOMAINS),domainType:"thirdParty",resourceTypes:[...RESOURCE_TYPES]};if(c.exceptions.length)condition.excludedInitiatorDomains=c.exceptions;rules.push({id:OWNED_RULE_IDS[rules.length],priority:1,action:{type:"block"},condition});}
 return rules;
}
// A domain-only import, deliberately not an ABP/EasyList parser. Reject the
// entire transaction on an unsupported line; never silently discard exceptions.
export function parseDomainImport(text){
 if(typeof text!=="string"||new TextEncoder().encode(text).byteLength>MAX_IMPORT_CHARS)throw Error("Import exceeds 64 KiB");
 const lines=text.split(/\r?\n/);
 if(lines.length>MAX_IMPORT_LINES)throw Error("Too many import lines");
 const domains=new Set();
 for(let i=0;i<lines.length;i++){
  const value=lines[i].trim();
  if(!value||value.startsWith("#"))continue;
  try{domains.add(domainName(value));}catch{throw Error("Invalid domain on line "+(i+1)+"; use one plain domain per line");}
  if(domains.size>MAX_CUSTOM_DOMAINS)throw Error("List limit reached");
 }
 if(!domains.size)throw Error("No domains to import");
 return [...domains].sort();
}
// Strict hosts subset: one domain with 0.0.0.0 or 127.0.0.1 per line. No redirects, alias expansion or silently ignored ABP exceptions.
export function parseListImport(text,format){
 if(format==="domains")return parseDomainImport(text);
 if(format!=="hosts"||typeof text!=="string"||new TextEncoder().encode(text).byteLength>MAX_IMPORT_CHARS)throw Error("Invalid list format or size");
 const lines=text.split(/\r?\n/);if(lines.length>MAX_IMPORT_LINES)throw Error("Too many import lines");
 const domains=[];for(let i=0;i<lines.length;i++){const line=lines[i].split("#",1)[0].trim();if(!line)continue;const parts=line.split(/\s+/);if(parts.length!==2||!["0.0.0.0","127.0.0.1"].includes(parts[0]))throw Error("Unsupported hosts entry on line "+(i+1));try{domains.push(domainName(parts[1]));}catch{throw Error("Invalid hosts domain on line "+(i+1));}}
 return parseDomainImport(domains.join("\n"));
}
export function changeShield(raw,op){
 const c=normalizeShield(raw);
 if(!op||typeof op!=="object")throw Error("Invalid Shield operation");
 if(op.action==="enabled"||op.action==="starter"){if(typeof op.value!=="boolean")throw Error("Invalid Shield setting");c[op.action]=op.value;return c;}
 if(op.action==="addList"){
  if(c.lists.length>=MAX_LISTS||!packName(op.name))throw Error("Enter a list name; at most three imported lists");
  const domains=parseListImport(op.value,op.format);c.lists.push({id:crypto.randomUUID(),name:op.name.trim(),enabled:false,domains});return c;
 }
 if(op.action==="listEnabled"||op.action==="removeList"){
  const i=c.lists.findIndex(p=>p.id===op.id);if(i<0)throw Error("List no longer exists");
  if(op.action==="removeList")c.lists.splice(i,1);else{if(typeof op.value!=="boolean")throw Error("Invalid list setting");c.lists[i].enabled=op.value;}return c;
 }
 if(op.action==="importDomains"){
  const merged=[...new Set([...c.domains,...parseDomainImport(op.value)])].sort();
  if(merged.length>MAX_CUSTOM_DOMAINS)throw Error("List limit reached");
  c.domains=merged;return c;
 }
 const targets={addDomain:["domains",true,MAX_CUSTOM_DOMAINS],removeDomain:["domains",false,MAX_CUSTOM_DOMAINS],addException:["exceptions",true,50],removeException:["exceptions",false,50]};
 if(!Object.hasOwn(targets,op.action))throw Error("Unknown Shield operation");
 const [key,add,max]=targets[op.action],value=domainName(op.value);
 if(add&&!c[key].includes(value)){if(c[key].length>=max)throw Error("List limit reached");c[key].push(value);}
 else if(!add)c[key]=c[key].filter(d=>d!==value);
 c[key].sort();return c;
}
export function shieldStatus(config,rules,error=null){
 const c=normalizeShield(config),expected=shieldRules(c),actual=rules.filter(r=>OWNED_RULE_IDS.includes(r.id)).sort((a,b)=>a.id-b.id);
 const equal=(a,b)=>JSON.stringify([...(a??[])].sort())===JSON.stringify([...(b??[])].sort());
 const matches=expected.length===actual.length&&expected.every((want,i)=>{const got=actual[i];return got.id===want.id&&got.priority===1&&Object.keys(actual[0]).every(k=>["id","priority","action","condition"].includes(k))&&
  got.action?.type==="block"&&Object.keys(got.action).length===1&&got.condition?.domainType==="thirdParty"&&
  Object.keys(got.condition).every(k=>["requestDomains","domainType","resourceTypes","excludedInitiatorDomains"].includes(k))&&
  equal(got.condition.requestDomains,want.condition.requestDomains)&&equal(got.condition.excludedInitiatorDomains,want.condition.excludedInitiatorDomains)&&equal(got.condition.resourceTypes,want.condition.resourceTypes);});
 return {...c,selected:selectedDomains(c).length,active:matches&&actual.length>0,activeDomains:actual.reduce((n,r)=>n+(r.condition?.requestDomains?.length??0),0),error:error??(matches?null:"Browser rule state differs from saved settings; apply a setting to retry.")};
}
