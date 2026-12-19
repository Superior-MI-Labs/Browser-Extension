// UI command descriptors. These are navigation and explicit human actions, not remote tools.
import {MODULES,workspaceView} from "./core.js";
import {accountPhase} from "./account-status.js";
export const COMMANDS=Object.freeze([
 {id:"workspace.home",name:"Open home",group:"Workspace",view:"home"},
 {id:"workspace.connections",name:"Open Connection Atlas",group:"Workspace",view:"connections"},
 {id:"workspace.modules",name:"Open modules",group:"Workspace",view:"modules"},
 {id:"workspace.activity",name:"Open activity",group:"Workspace",view:"activity"},
 {id:"workspace.updates",name:"Open updates",group:"Workspace",view:"updates"},
 ...MODULES.filter(m=>m.ready&&m.view&&m.id!=="developer").map(m=>({id:"workspace."+m.id,name:"Open "+m.name,group:"Modules",view:m.view})),
 {id:"bridge.echo",name:"Run local echo diagnostic",group:"Bridge",requires:"relay",input:true},
 {id:"bridge.refresh",name:"Refresh connection diagnostics",group:"Bridge",requires:"installed"}
].map(Object.freeze));
export function searchCommands(query=""){
 const terms=String(query).toLowerCase().trim().slice(0,200).split(/\s+/).filter(Boolean);
 return COMMANDS.filter(c=>terms.every(t=>(c.id+" "+c.name+" "+c.group).toLowerCase().includes(t)));
}
export function commandAvailable(c,{installed=false,relay=false}={}){
 return COMMANDS.includes(c)&&(!c.requires||(c.requires==="installed"?installed:c.requires==="relay"?relay:false));
}
export function commandRequest(id,text=""){
 const c=COMMANDS.find(c=>c.id===id);
 if(!c)throw Error("Unknown command");
 if(c.view)return {view:workspaceView(c.view)};
 if(c.id==="bridge.refresh")return {refresh:true};
 if(c.id==="bridge.echo"){
  if(typeof text!=="string"||text.length>2000)throw Error("Echo input is limited to 2000 characters");
  return {echo:text};
 }
 throw Error("Unknown command");
}
// Projection only: no IDs, URLs, names, transcript content, credentials, or payloads.
export function diagnostics({installed=false,version=null,state,lab,shield,chat,account,handoff,now=Date.now()}={}){
 const readiness={
  account:installed?accountPhase(account,now):"preview",
  localRegistry:installed?(typeof lab?.enabled==="boolean"?(lab.enabled?"enabled":"disabled"):"unavailable"):"preview",
  manualHandoff:installed?(typeof lab?.enabled!=="boolean"?"unavailable":lab.enabled&&handoff?"connected":"not-connected"):"preview",
  hostedPlugin:"not-checked-in-extension",
  deviceAccess:"not-enabled"
 };
 const endpoints=lab?.endpoints??[];
 return {surface:installed?"installed":"preview",version:installed?version:null,relay:!!state?.enabled?.bridge,registry:lab?"available":"unavailable",registered:endpoints.filter(e=>e.kind==="adapter").length,connected:endpoints.filter(e=>e.status==="connected").length,pendingApproval:endpoints.filter(e=>e.status==="pending").length,links:lab?.links?.length??0,inFlight:lab?.pending??0,recentRelayEvents:lab?.events?.length??0,shieldActive:!!shield?.active,localModelSelected:!!chat?.granted&&!!chat?.model,readiness};
}
export function capabilityRows(lab,relay){
 const rows=[];
 if(relay)rows.push({endpoint:"Local echo",status:"local",id:"echo",name:"Echo text (internal test)",input:{type:"object",properties:{text:{type:"string",maxLength:2000}},required:["text"]},output:{type:"object",properties:{text:{type:"string"}},required:["text"]}});
 for(const e of lab?.endpoints??[])for(const cap of e.capabilities??[])rows.push({endpoint:e.name,status:e.status,id:cap.id,name:cap.name,input:cap.input,output:cap.output});
 return rows;
}
