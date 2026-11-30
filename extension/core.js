export const MODULES = Object.freeze([
 {id:"bridge",name:"Bridge Core",description:"Local capability routing and connection graph",ready:true},
 {id:"launcher",name:"Application Launcher",description:"Shortcuts to independent Superior MI projects",ready:true},
 {id:"chat",name:"AI Chat Bridge",description:"Existing chat handoff and optional Ollama model access",ready:true,managed:true,view:"chat"},
 {id:"shield",name:"Superior MI Shield",description:"Local third-party domain blocking and site exceptions",ready:true,managed:true,view:"shield"},
 {id:"browser",name:"Browser Tools",description:"User-triggered active-page details and selected text",ready:true,managed:true,view:"browser"},
 {id:"developer",name:"Developer Tools",description:"Searchable command center, live capability explorer and diagnostics",ready:true,managed:true,view:"developer"},
 {id:"workspaces",name:"Workspaces",description:"Saved local application launch sets",ready:true,managed:true,view:"workspaces"},
 {id:"local",name:"Local Bridge",description:"Optional native companion diagnostic and echo",ready:true,managed:true,view:"local"}
]);
export const RELEASE_URL="https://superior-mi-labs.github.io/Browser-Extension/release.json";
export const SITE_URL="https://superior-mi-labs.github.io/Browser-Extension/";
export function initialState(){return {enabled:{bridge:true,launcher:true},activity:[],workspaces:[]};}
export function normalize(raw){
 const s=initialState();
 for(const m of MODULES.filter(m=>m.ready&&!m.managed)) if(typeof raw?.enabled?.[m.id]==="boolean")s.enabled[m.id]=raw.enabled[m.id];
 if(Array.isArray(raw?.activity))s.activity=raw.activity.filter(x=>x&&typeof x.id==="string"&&x.target==="local.echo"&&x.capability==="echo"&&Number.isFinite(x.at)).slice(-30).map(({id,target,capability,at})=>({id,target,capability,at}));
 s.workspaces=normalizeWorkspaces(raw?.workspaces);
 return s;
}
export function apply(raw,request){
 const s=normalize(raw);
 if(!request||typeof request!=="object")throw Error("Invalid request");
 if(request.type==="state")return {state:s};
 if(request.type==="workspace.save"||request.type==="workspace.remove")return {state:changeWorkspace(s,request)};
 if(request.type==="toggle"){
  const m=MODULES.find(m=>m.id===request.module);
  if(!m?.ready||m.managed||typeof request.enabled!=="boolean")throw Error("Module unavailable");
  s.enabled[m.id]=request.enabled;return {state:s};
 }
 if(request.type==="call"){
  const q=request.envelope;
  if(!s.enabled.bridge||q?.version!==1||q.target!=="local.echo"||q.capability!=="echo"||typeof q.id!=="string"||!/^[a-zA-Z0-9-]{1,80}$/.test(q.id)||typeof q.input?.text!=="string"||q.input.text.length>2000)throw Error("Invalid or unauthorized capability request");
  s.activity.push({id:q.id,target:q.target,capability:q.capability,at:Date.now()});s.activity=s.activity.slice(-30);
  return {state:s,result:{id:q.id,target:q.target,capability:q.capability,output:{text:q.input.text}}};
 }
 throw Error("Unknown request");
}
export function compareVersions(a,b){
 const parse=v=>{if(typeof v!=="string"||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(v))throw Error("Invalid release version");const n=v.split(".").map(Number);if(n.some(x=>x>65535))throw Error("Invalid release version");return n;};
 const x=parse(a),y=parse(b);for(let i=0;i<3;i++)if(x[i]!==y[i])return Math.sign(x[i]-y[i]);return 0;
}
export function validateRelease(r){
 if(!r||r.schema!==1||r.package!=="superior-mi-extension.zip"||typeof r.sha256!=="string"||!/^[0-9a-f]{64}$/.test(r.sha256))throw Error("Invalid release metadata");
 compareVersions(r.version,r.version);return r;
}

export const APPLICATIONS=Object.freeze([
 {id:"nexus",name:"Nexus",url:"https://superior-mi-labs.github.io/Backyard-Theorists/"},
 {id:"atlas",name:"Atlas",url:"https://superior-mi-labs.github.io/Superior-MI-Icon-Atlas/"},
 {id:"worlds",name:"Atlas Worlds",url:"https://superior-mi-labs.github.io/Atlas-Worlds/"},
 {id:"studio",name:"Studio",url:"https://github.com/Superior-MI-Labs/Superior-MI-Studio"},
 {id:"projects",name:"All projects",url:"https://github.com/Superior-MI-Labs"}
]);
// Workspaces reference only catalog IDs. No private resource data, arbitrary URLs,
// persisted grants, credentials, tab state, or cross-device sync.
export const MAX_WORKSPACES=24;
const workspaceId=x=>typeof x==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(x);
const workspaceName=x=>typeof x==="string"&&x.trim().length>=1&&x.trim().length<=64&&!/[\u0000-\u001f\u007f]/.test(x);
function validWorkspace(w){
 return !!w&&workspaceId(w.id)&&workspaceName(w.name)&&Number.isSafeInteger(w.revision)&&w.revision>=1&&Array.isArray(w.apps)&&w.apps.length>=1&&w.apps.length<=APPLICATIONS.length&&new Set(w.apps).size===w.apps.length&&w.apps.every(id=>APPLICATIONS.some(a=>a.id===id));
}
export function normalizeWorkspaces(raw){
 const out=[];if(Array.isArray(raw))for(const w of raw.slice(0,MAX_WORKSPACES)){if(validWorkspace(w)&&!out.some(x=>x.id===w.id))out.push({id:w.id,name:w.name.trim(),revision:w.revision,apps:[...w.apps]});}return out;
}
function changeWorkspace(state,request){
 const list=state.workspaces,index=list.findIndex(w=>w.id===request.id),current=list[index];
 if(request.type==="workspace.remove"){
  if(!current||request.expectedRevision!==current.revision)throw Error("Workspace changed; reopen before removing");
  list.splice(index,1);return state;
 }
 if(request.id!==undefined){
  if(!current||request.expectedRevision!==current.revision||current.revision>=Number.MAX_SAFE_INTEGER)throw Error("Workspace changed; reopen before saving");
 }else if(request.expectedRevision!==undefined||list.length>=MAX_WORKSPACES)throw Error("Workspace limit reached or invalid revision");
 const next={id:current?.id??crypto.randomUUID(),revision:current?current.revision+1:1,name:request.name,apps:request.apps};
 if(!validWorkspace(next))throw Error("Enter a name and select at least one catalog application");
 const saved={...next,name:next.name.trim(),apps:[...next.apps]};
 if(current)list[index]=saved;else list.push(saved);
 return state;
}
export function workspaceView(hash){
 const v=String(hash??"").replace(/^#/,"");
 return ["home","connections","modules","activity","updates","shield","chat","browser","developer","local","workspaces"].includes(v)?v:"home";
}
