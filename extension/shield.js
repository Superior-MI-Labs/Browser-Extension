// Local third-party domain blocking. No browsing history or request payloads are collected.
export const SHIELD_KEY="smi.shield.v1",RULE_ID=10000;
export const MAX_CUSTOM_DOMAINS=1000,MAX_IMPORT_CHARS=65536,MAX_IMPORT_LINES=2000;
export const STARTER_DOMAINS=Object.freeze(["adnxs.com","adsrvr.org","demdex.net","doubleclick.net","google-analytics.com","googleadservices.com","googlesyndication.com","quantserve.com","scorecardresearch.com"]);
export const RESOURCE_TYPES=Object.freeze(["sub_frame","stylesheet","script","image","font","object","xmlhttprequest","ping","media","websocket","other"]);
export function domainName(value){
 if(typeof value!=="string")throw Error("Enter a domain name, not a URL");
 const v=value.trim().toLowerCase().replace(/\.$/,"");
 if(v.length>253||!v.includes(".")||!v.split(".").every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))||!/[a-z]/.test(v.split(".").at(-1)))throw Error("Enter a valid DNS domain, without a scheme, port, path or wildcard");
 return v;
}
function list(raw,limit){const result=[];if(Array.isArray(raw))for(const v of raw.slice(0,limit)){try{const d=domainName(v);if(!result.includes(d))result.push(d);}catch{}}return result.sort();}
export function normalizeShield(raw){return {enabled:raw?.enabled===true,starter:raw?.starter!==false,domains:list(raw?.domains,MAX_CUSTOM_DOMAINS),exceptions:list(raw?.exceptions,50)};}
export function selectedDomains(raw){const c=normalizeShield(raw);return [...new Set([...(c.starter?STARTER_DOMAINS:[]),...c.domains])].sort();}
export function shieldRules(raw){
 const c=normalizeShield(raw),domains=selectedDomains(c);
 if(!c.enabled||!domains.length)return [];
 const condition={requestDomains:domains,domainType:"thirdParty",resourceTypes:[...RESOURCE_TYPES]};
 if(c.exceptions.length)condition.excludedInitiatorDomains=c.exceptions;
 return [{id:RULE_ID,priority:1,action:{type:"block"},condition}];
}
// A domain-only import, deliberately not an ABP/EasyList parser. Reject the
// entire transaction on an unsupported line; never silently discard exceptions.
export function parseDomainImport(text){
 if(typeof text!=="string"||text.length>MAX_IMPORT_CHARS)throw Error("Import exceeds 64 KiB");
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
export function changeShield(raw,op){
 const c=normalizeShield(raw);
 if(!op||typeof op!=="object")throw Error("Invalid Shield operation");
 if(op.action==="enabled"||op.action==="starter"){if(typeof op.value!=="boolean")throw Error("Invalid Shield setting");c[op.action]=op.value;return c;}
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
 const c=normalizeShield(config),expected=shieldRules(c),actual=rules.filter(r=>r.id===RULE_ID);
 const equal=(a,b)=>JSON.stringify([...(a??[])].sort())===JSON.stringify([...(b??[])].sort());
 const matches=expected.length===actual.length&&(!expected.length||(
  actual[0].priority===1&&Object.keys(actual[0]).every(k=>["id","priority","action","condition"].includes(k))&&
  actual[0].action?.type==="block"&&Object.keys(actual[0].action).length===1&&actual[0].condition?.domainType==="thirdParty"&&
  Object.keys(actual[0].condition).every(k=>["requestDomains","domainType","resourceTypes","excludedInitiatorDomains"].includes(k))&&
  equal(actual[0].condition.requestDomains,expected[0].condition.requestDomains)&&equal(actual[0].condition.excludedInitiatorDomains,expected[0].condition.excludedInitiatorDomains)&&equal(actual[0].condition.resourceTypes,expected[0].condition.resourceTypes)));
 return {...c,selected:selectedDomains(c).length,active:matches&&actual.length===1,activeDomains:actual[0]?.condition?.requestDomains?.length??0,error:error??(matches?null:"Browser rule state differs from saved settings; apply a setting to retry.")};
}
