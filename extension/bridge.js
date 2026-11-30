import {HANDOFF_ENDPOINT,HANDOFF_TIMEOUT,selectChatService} from "./handoff.js";
// Version 1 external protocol; capability lists and structured operations are additive.
export const PROTOCOL=1;
export const LAB_ROOT="https://superior-mi-labs.github.io/Browser-Extension/bridge-lab/";
const boundedText=value=>typeof value==="string"&&value.length<=1000;
const record=value=>!!value&&typeof value==="object"&&!Array.isArray(value);
const count=value=>Number.isSafeInteger(value)&&value>=0&&value<=1000;
const textSchema=Object.freeze({type:"object",properties:{text:{type:"string",maxLength:1000}},required:["text"]});
const statsSchema=Object.freeze({type:"object",properties:{characters:{type:"integer",minimum:0,maximum:1000},words:{type:"integer",minimum:0,maximum:1000}},required:["characters","words"]});
const textResult=value=>record(value)&&boundedText(value.text)?{text:value.text}:null;
const statsResult=value=>record(value)&&count(value.characters)&&count(value.words)&&value.words<=value.characters?{characters:value.characters,words:value.words}:null;
export const AI_ENDPOINT="provider-ollama",AI_CAPABILITY="ai.generate";
const aiOutput=value=>record(value)&&typeof value.text==="string"&&value.text.trim()&&value.text.length<=8000?{text:value.text}:null;
const contracts=Object.freeze({
 [AI_CAPABILITY]:Object.freeze({id:AI_CAPABILITY,name:"Request AI reply",input:textSchema,output:{type:"object",properties:{text:{type:"string",maxLength:8000}},required:["text"]},validateOutput:aiOutput}),
 echo:Object.freeze({id:"echo",name:"Echo text",input:textSchema,output:textSchema,validateOutput:textResult}),
 uppercase:Object.freeze({id:"uppercase",name:"Uppercase text",input:textSchema,output:textSchema,validateOutput:textResult}),
 "text.stats":Object.freeze({id:"text.stats",name:"Text statistics",input:textSchema,output:statsSchema,validateOutput:statsResult})
});
export const ENDPOINTS=Object.freeze({
 alpha:Object.freeze({id:"alpha",name:"Lab Alpha",capability:"echo",allowed:Object.freeze(["echo","text.stats"]),url:LAB_ROOT+"alpha.html"}),
 beta:Object.freeze({id:"beta",name:"Lab Beta",capability:"uppercase",allowed:Object.freeze(["uppercase","text.stats"]),url:LAB_ROOT+"beta.html"})
});
export const isExtensionId=x=>typeof x==="string"&&/^[a-p]{32}$/.test(x);
export const INTERNAL_GATEWAY="internal-gateway",GATEWAY_ECHO="gateway-echo";
export const CLIENT_LEASE_MS=900000,CLIENT_MAX_REQUESTS=256;
export function adapterDescriptor(id,name,role="adapter"){
 if(!["adapter","client"].includes(role))throw Error("Invalid adapter role");
 if(!isExtensionId(id)||typeof name!=="string"||!name.trim()||name.trim().length>48||/[\u0000-\u001f\u007f]/.test(name))throw Error("Enter a valid extension ID and name (1–48 characters)");
 return {id:"ext-"+id,name:name.trim(),extensionId:id,kind:"adapter",role,group:"adapters",capability:role==="client"?null:"echo",allowed:role==="client"?[]:["echo","uppercase","text.stats"]};
}
export function normalizeAdapters(raw){
 const result=[];if(!Array.isArray(raw))return result;
 for(const a of raw.slice(0,12)){try{const e=adapterDescriptor(a.extensionId,a.name,a.role??"adapter");if(!result.some(x=>x.id===e.id))result.push(e);}catch{}}
 return result;
}
const validId=x=>typeof x==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(x);
function descriptor(id){const {validateOutput,...d}=contracts[id];return structuredClone(d);}
function allowedCapabilities(endpoint,ids){
 if(!Array.isArray(ids)||(ids.length===0&&endpoint.role!=="client")||ids.length>endpoint.allowed.length||new Set(ids).size!==ids.length||ids.some(id=>!endpoint.allowed.includes(id)))throw Error("Unsupported capability declaration");
 return [...ids];
}
export function identifySender(sender){
 if(!sender||sender.frameId!==0||sender.tab?.incognito||sender.id)return null;
 return Object.values(ENDPOINTS).find(e=>sender.url===e.url)?.id??null;
}
export class Registry{
 constructor({changed=()=>{},timeout=10000,clock=Date.now,uuid=()=>crypto.randomUUID()}={}){
  this.changed=changed;this.timeout=timeout;this.clock=clock;this.uuid=uuid;this.enabled=false;this.catalog=new Map(Object.values(ENDPOINTS).map(e=>[e.id,{...e,kind:"lab",group:"lab"}]));this.peers=new Map();this.links=new Map();this.pending=new Map();this.events=[];
 }
 emit(){this.changed();}
 snapshot(){return {enabled:this.enabled,endpoints:[...this.catalog.values()].map(e=>{
  const peer=this.peers.get(e.id),ids=peer?(peer.approved?peer.grants:peer.declared):[];
  return {id:e.id,name:e.name,url:e.url,extensionId:e.extensionId,kind:e.kind,internal:e.internal===true,role:e.role,described:peer?.described??false,expiresAt:peer?.expiresAt??null,mode:e.mode,model:e.model,capability:ids[0]??e.capability,capabilities:ids.map(descriptor),status:this.live(peer)?"connected":peer&&!peer.approved&&peer.approvalExpiresAt>this.clock()?"pending":"offline",connection:peer?.connection??null};
 }),linkOptions:this.linkOptions(),links:[...this.links.values()].map(({from,to})=>({from,to})),pending:this.pending.size,routes:[...this.pending.values()].map(({route,source,target,capability,startedAt,deadline})=>({route,source,target,capability,startedAt,deadline})),events:this.events.slice()};}
 log(p,status){this.events.push({source:p.source,target:p.target,capability:p.capability,status,at:this.clock()});this.events=this.events.slice(-20);}
 send(peer,msg){try{peer.send(msg);return true;}catch{return false;}}
 broadcast(){const s=this.snapshot();for(const peer of this.peers.values()){
  const client=this.catalog.get(peer.id)?.role==="client",approved=this.live(peer);
  const endpoints=approved?s.endpoints.filter(e=>e.status==="connected"&&(e.id===peer.id||this.canRoute(peer,this.peers.get(e.id)))).map(({id,name,mode,capability,capabilities})=>client?{id,name,mode,capability:id===peer.id?null:"echo",capabilities:capabilities.filter(c=>c.id==="echo")}:{id,name,mode,capability,capabilities}):[];
  this.send(peer,{type:"registry",version:PROTOCOL,approved,connection:peer.connection,role:client?"client":this.catalog.get(peer.id)?.kind,expiresAt:peer.expiresAt??null,endpoints});
 }this.emit();}
 live(p){return !!p?.approved&&(!p.expiresAt||p.expiresAt>this.clock());}
 linkKey(a,b){return [a,b].sort().join("|");}
 // One directional capability policy for discovery, link eligibility and dispatch.
 routeCapabilities(a,b){
  if(!this.enabled||!this.live(a)||!this.live(b)||a===b||this.peers.get(a.id)!==a||this.peers.get(b.id)!==b)return [];
  const source=this.catalog.get(a.id),target=this.catalog.get(b.id);
  if(!source||!target||source.group!==target.group||target.role==="client")return [];
  if(source.group==="lab")return [...b.grants];
  if(target.id===GATEWAY_ECHO)return source.id===INTERNAL_GATEWAY&&b.grants.includes("echo")?["echo"]:[];
  if(source.id===GATEWAY_ECHO)return [];
  if(source.group!=="adapters"||source.kind!=="adapter")return [];
  if(source.role==="client")return target.kind==="adapter"&&b.grants.includes("echo")?["echo"]:[];
  return [...b.grants];
 }
 linkOptions(){
  const peers=[...this.peers.values()].filter(p=>this.catalog.get(p.id)?.group==="adapters"&&this.live(p)),options=[];
  for(let i=0;i<peers.length;i++)for(let j=i+1;j<peers.length;j++){
   const a=peers[i],b=peers[j],directions=[];
   for(const [from,to] of [[a,b],[b,a]]){const capabilities=this.routeCapabilities(from,to);if(capabilities.length)directions.push({from:from.id,to:to.id,capabilities});}
   if(directions.length)options.push({from:a.id,to:b.id,directions,linked:this.links.has(this.linkKey(a.id,b.id))});
  }
  return options;
 }
 canRoute(a,b){
  if(!this.routeCapabilities(a,b).length)return false;
  return this.catalog.get(a.id)?.group==="lab"||this.links.has(this.linkKey(a.id,b.id));
 }
 registerProvider(model,transport){
  if(typeof model!=="string"||!model||model.length>200)throw Error("Invalid model");
  return this.addProvider({id:AI_ENDPOINT,name:"Ollama AI",mode:"ollama",model},transport);
 }
 registerHandoff(serviceId,transport){
  const service=selectChatService(serviceId);
  return this.addProvider({id:HANDOFF_ENDPOINT,name:service.name+" · handoff",mode:"handoff",model:"Human-reviewed handoff"},transport);
 }
 addProvider(details,transport){
  if(!this.enabled||this.peers.has(details.id))throw Error("AI endpoint unavailable or already enabled");
  const e={...details,kind:"provider",group:"adapters",capability:AI_CAPABILITY,allowed:[AI_CAPABILITY]};
  const peer={id:e.id,connection:this.uuid(),approved:true,described:true,declared:[AI_CAPABILITY],grants:[AI_CAPABILITY],recent:[],send:transport.send,close:transport.close};
  this.catalog.set(e.id,e);this.peers.set(e.id,peer);this.broadcast();return peer;
 }
 setLink(from,fromConnection,to,toConnection,on){
  const a=this.peers.get(from),b=this.peers.get(to);
  if(typeof on!=="boolean"||!this.enabled||!this.live(a)||!this.live(b)||a===b||a.connection!==fromConnection||b.connection!==toConnection||this.catalog.get(from)?.group!=="adapters"||this.catalog.get(to)?.group!=="adapters"||(this.catalog.get(from)?.kind!=="adapter"&&this.catalog.get(to)?.kind!=="adapter"))throw Error("Select two approved, current endpoint connections");
  const key=this.linkKey(from,to);
  if(on&&!this.routeCapabilities(a,b).length&&!this.routeCapabilities(b,a).length)throw Error("No permitted operations between these endpoints");
  if(on)this.links.set(key,{from,to});else{
   this.links.delete(key);
   for(const p of [...this.pending.values()])if(this.linkKey(p.source,p.target)===key)this.finish(p,"link-revoked",null);
  }
  this.broadcast();
 }
 setEnabled(on){this.enabled=on===true;if(!this.enabled)for(const peer of [...this.peers.values()])this.disconnect(peer);this.broadcast();}
 setAdapters(raw){
  const next=normalizeAdapters(raw);
  for(const [id,e] of [...this.catalog])if(e.kind==="adapter"&&!e.internal&&!next.some(n=>n.id===id&&n.role===e.role)){const p=this.peers.get(id);if(p)this.disconnect(p);this.catalog.delete(id);}
  for(const e of next)this.catalog.set(e.id,e);
  this.broadcast();return next;
 }
 identify(sender){
  if(sender?.id){if(!isExtensionId(sender.id)||sender.tab?.incognito||typeof sender.url!=="string"||!sender.url.startsWith("chrome-extension://"+sender.id+"/"))return null;const id="ext-"+sender.id;return this.catalog.has(id)?id:null;}
  return identifySender(sender);
 }
 registerInternalGateway(transport){
  if(!this.enabled||this.peers.has(INTERNAL_GATEWAY))throw Error("Gateway session unavailable or already connected");
  this.catalog.set(INTERNAL_GATEWAY,{id:INTERNAL_GATEWAY,name:"Integrated AI gateway",kind:"adapter",internal:true,role:"client",group:"adapters",allowed:[],capability:null});
  try{
   const client=this.register(INTERNAL_GATEWAY,transport);
   const e={id:GATEWAY_ECHO,name:"Built-in gateway echo",kind:"adapter",internal:true,role:"adapter",group:"adapters",allowed:["echo"],capability:"echo"};
   const target={id:e.id,connection:this.uuid(),approved:true,described:true,declared:["echo"],grants:["echo"],recent:[],close:()=>{},send:m=>{
    if(m.type==="invoke"){const p=this.pending.get(m.route);if(p&&p.source===INTERNAL_GATEWAY&&p.target===GATEWAY_ECHO)this.receive(target,{type:"resolve",version:PROTOCOL,route:m.route,output:{text:m.input.text}});}
   }};
   this.catalog.set(e.id,e);this.peers.set(e.id,target);this.broadcast();return client;
  }catch(e){const p=this.peers.get(INTERNAL_GATEWAY);if(p)this.disconnect(p);this.catalog.delete(INTERNAL_GATEWAY);throw e;}
 }
 register(id,transport){
  if(!this.enabled||!this.catalog.has(id)||this.catalog.get(id).kind==="provider"||this.peers.has(id))throw Error("Endpoint unavailable or already registered");
  const peer={id,send:transport.send,close:transport.close,connection:this.uuid(),approved:false,described:false,declared:this.catalog.get(id).kind==="lab"?[this.catalog.get(id).capability]:[],grants:[],recent:[],used:new Set()};
  peer.approvalExpiresAt=this.clock()+60000;
  peer.approvalTimer=setTimeout(()=>{if(!peer.approved)this.disconnect(peer);},60000);peer.approvalTimer?.unref?.();
  this.peers.set(id,peer);this.broadcast();
  // Existing v1 clients can still use their legacy operation; newer clients respond with a declaration.
  this.send(peer,{type:"describe-request",version:PROTOCOL});
  return peer;
 }
 approve(id,connection,capabilities){
  const p=this.peers.get(id);
  if(p&&!p.approved&&p.approvalExpiresAt<=this.clock()){this.disconnect(p);throw Error("Approval expired; reconnect");}
  if(!this.enabled||!p||p.approved||p.connection!==connection)throw Error("Connection changed; reconnect and approve again");
  const client=this.catalog.get(id).role==="client";
  if(client&&!p.described)throw Error("Wait for the client declaration");
  const granted=allowedCapabilities(this.catalog.get(id),capabilities??p.declared);
  if(granted.some(c=>!p.declared.includes(c)))throw Error("Capability was not advertised");
  p.grants=granted;p.approved=true;clearTimeout(p.approvalTimer);
  if(client){p.expiresAt=this.clock()+CLIENT_LEASE_MS;p.leaseTimer=setTimeout(()=>this.disconnect(p),CLIENT_LEASE_MS);p.leaseTimer?.unref?.();}
  // The approved integrated diagnostic grants only the paired built-in echo link; all other targets still require explicit links.
  if(id===INTERNAL_GATEWAY){const echo=this.peers.get(GATEWAY_ECHO);if(echo)this.setLink(id,p.connection,GATEWAY_ECHO,echo.connection,true);else this.broadcast();}else this.broadcast();
 }
 reconcileExpired(){
  const now=this.clock();
  for(const p of [...this.peers.values()])if(p.approved?p.expiresAt&&p.expiresAt<=now:p.approvalExpiresAt<=now)this.disconnect(p);
  for(const route of [...this.pending.values()])if(route.deadline<=now)this.finish(route,"timeout",null);
 }
 cancelRoute(route){const p=this.pending.get(route);if(!p)throw Error("Request is no longer active");this.finish(p,"cancelled",null);}
 revoke(id,connection){const p=this.peers.get(id);if(!p||p.connection!==connection)throw Error("Connection changed");this.disconnect(p);}
 disconnect(peer){
  if(this.peers.get(peer.id)!==peer)return;
  this.peers.delete(peer.id);clearTimeout(peer.approvalTimer);clearTimeout(peer.leaseTimer);
  for(const [key,link] of this.links)if(link.from===peer.id||link.to===peer.id)this.links.delete(key);
  for(const p of [...this.pending.values()])if(p.source===peer.id||p.target===peer.id)this.finish(p,"disconnected",null);
  try{peer.close();}catch{}if(this.catalog.get(peer.id)?.kind==="provider"||this.catalog.get(peer.id)?.internal)this.catalog.delete(peer.id);
  if(peer.id===INTERNAL_GATEWAY){const echo=this.peers.get(GATEWAY_ECHO);if(echo)this.disconnect(echo);}
  this.broadcast();
 }
 finish(p,status,output){
  if(this.pending.get(p.route)!==p)return;
  this.pending.delete(p.route);clearTimeout(p.timer);this.log(p,status);
  const target=this.peers.get(p.target);if(status!=="success"&&target)this.send(target,{type:"cancelled",version:PROTOCOL,route:p.route});
  const source=this.peers.get(p.source);if(source)this.send(source,{type:"result",version:PROTOCOL,id:p.id,status,...(status==="success"?{output}:{})});this.emit();
 }
 receive(peer,m){
  if(!this.enabled||this.peers.get(peer.id)!==peer)throw Error("Connection not authorized");
  if(!m||m.version!==PROTOCOL)throw Error("Unsupported protocol");
  if(!peer.approved&&peer.approvalExpiresAt<=this.clock()){this.disconnect(peer);throw Error("Approval expired; reconnect");}
  if(m.type==="describe"){
   if(peer.approved||peer.described)throw Error("Disconnect before changing capabilities");
   peer.declared=allowedCapabilities(this.catalog.get(peer.id),m.capabilities);peer.described=true;this.broadcast();return;
  }
  if(!this.live(peer)){if(peer.approved)this.disconnect(peer);throw Error("Connection not authorized");}
  const client=this.catalog.get(peer.id)?.role==="client";
  if(client&&!["call","cancel"].includes(m.type))throw Error("Request-only client");
  if(m.type==="call"){
   const target=this.peers.get(m.target),input=textResult(m.input);
   if(!validId(m.id)||(client&&m.capability!=="echo")||!this.canRoute(peer,target)||!this.routeCapabilities(peer,target).includes(m.capability)||!input||(m.capability===AI_CAPABILITY&&!input.text.trim()))throw Error("Invalid or unauthorized request");
   if([...this.pending.values()].some(p=>p.source===peer.id&&p.id===m.id)||this.pending.size>=8)throw Error("Duplicate request or relay busy");
   if(client&&(peer.used.has(m.id)||peer.used.size>=CLIENT_MAX_REQUESTS))throw Error("Request ID reused or client request limit reached");
   const now=this.clock();peer.recent=peer.recent.filter(t=>now-t<60000);if(peer.recent.length>=30)throw Error("Rate limit exceeded");peer.recent.push(now);if(client)peer.used.add(m.id);
   const duration=m.capability===AI_CAPABILITY?(target.id===HANDOFF_ENDPOINT?HANDOFF_TIMEOUT:125000):this.timeout;
   const p={route:this.uuid(),source:peer.id,target:target.id,id:m.id,capability:m.capability,startedAt:now,deadline:now+duration};
   p.timer=setTimeout(()=>this.finish(p,"timeout",null),duration);this.pending.set(p.route,p);
   if(!this.send(target,{type:"invoke",version:PROTOCOL,route:p.route,source:peer.id,capability:p.capability,input}))this.finish(p,"disconnected",null);
   else this.emit();
  }else if(m.type==="resolve"){
   const p=this.pending.get(m.route);if(!p||p.target!==peer.id)throw Error("Invalid result");
   if(p.deadline<=this.clock()){this.finish(p,"timeout",null);throw Error("Request expired");}
   const source=this.peers.get(p.source);if(!this.live(source)){if(source)this.disconnect(source);else this.finish(p,"disconnected",null);throw Error("Request expired");}
   const output=contracts[p.capability].validateOutput(m.output);if(!output)throw Error("Result does not match capability contract");
   this.finish(p,"success",output);
  }else if(m.type==="cancel"){
   const p=[...this.pending.values()].find(p=>p.source===peer.id&&p.id===m.id);if(!p)throw Error("Unknown request");
   this.finish(p,"cancelled",null);
  }else throw Error("Unknown operation");
 }
}
