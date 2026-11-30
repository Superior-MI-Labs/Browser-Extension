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
const contracts=Object.freeze({
 echo:Object.freeze({id:"echo",name:"Echo text",input:textSchema,output:textSchema,validateOutput:textResult}),
 uppercase:Object.freeze({id:"uppercase",name:"Uppercase text",input:textSchema,output:textSchema,validateOutput:textResult}),
 "text.stats":Object.freeze({id:"text.stats",name:"Text statistics",input:textSchema,output:statsSchema,validateOutput:statsResult})
});
export const ENDPOINTS=Object.freeze({
 alpha:Object.freeze({id:"alpha",name:"Lab Alpha",capability:"echo",allowed:Object.freeze(["echo","text.stats"]),url:LAB_ROOT+"alpha.html"}),
 beta:Object.freeze({id:"beta",name:"Lab Beta",capability:"uppercase",allowed:Object.freeze(["uppercase","text.stats"]),url:LAB_ROOT+"beta.html"})
});
export const isExtensionId=x=>typeof x==="string"&&/^[a-p]{32}$/.test(x);
export function adapterDescriptor(id,name){
 if(!isExtensionId(id)||typeof name!=="string"||!name.trim()||name.trim().length>48||/[\u0000-\u001f\u007f]/.test(name))throw Error("Enter a valid extension ID and name (1–48 characters)");
 return {id:"ext-"+id,name:name.trim(),extensionId:id,kind:"adapter",group:"adapters",capability:"echo",allowed:["echo","uppercase","text.stats"]};
}
export function normalizeAdapters(raw){
 const result=[];if(!Array.isArray(raw))return result;
 for(const a of raw.slice(0,12)){try{const e=adapterDescriptor(a.extensionId,a.name);if(!result.some(x=>x.id===e.id))result.push(e);}catch{}}
 return result;
}
const validId=x=>typeof x==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(x);
function descriptor(id){const {validateOutput,...d}=contracts[id];return structuredClone(d);}
function allowedCapabilities(endpoint,ids){
 if(!Array.isArray(ids)||ids.length===0||ids.length>endpoint.allowed.length||new Set(ids).size!==ids.length||ids.some(id=>!endpoint.allowed.includes(id)))throw Error("Unsupported capability declaration");
 return [...ids];
}
export function identifySender(sender){
 if(!sender||sender.frameId!==0||sender.tab?.incognito||sender.id)return null;
 return Object.values(ENDPOINTS).find(e=>sender.url===e.url)?.id??null;
}
export class Registry{
 constructor({changed=()=>{},timeout=10000,clock=Date.now,uuid=()=>crypto.randomUUID()}={}){
  this.changed=changed;this.timeout=timeout;this.clock=clock;this.uuid=uuid;this.enabled=false;this.catalog=new Map(Object.values(ENDPOINTS).map(e=>[e.id,{...e,kind:"lab",group:"lab"}]));this.peers=new Map();this.pending=new Map();this.events=[];
 }
 emit(){this.changed();}
 snapshot(){return {enabled:this.enabled,endpoints:[...this.catalog.values()].map(e=>{
  const peer=this.peers.get(e.id),ids=peer?(peer.approved?peer.grants:peer.declared):[];
  return {id:e.id,name:e.name,url:e.url,extensionId:e.extensionId,kind:e.kind,capability:ids[0]??e.capability,capabilities:ids.map(descriptor),status:peer?.approved?"connected":peer?"pending":"offline",connection:peer?.connection??null};
 }),pending:this.pending.size,routes:[...this.pending.values()].map(({source,target,capability})=>({source,target,capability})),events:this.events.slice()};}
 log(p,status){this.events.push({source:p.source,target:p.target,capability:p.capability,status,at:this.clock()});this.events=this.events.slice(-20);}
 send(peer,msg){try{peer.send(msg);return true;}catch{return false;}}
 broadcast(){const s=this.snapshot();for(const peer of this.peers.values())this.send(peer,{type:"registry",version:PROTOCOL,approved:peer.approved,endpoints:peer.approved?s.endpoints.filter(e=>e.status==="connected"&&this.catalog.get(e.id).group===this.catalog.get(peer.id).group).map(({id,capability,capabilities})=>({id,capability,capabilities})):[]});this.emit();}
 setEnabled(on){this.enabled=on===true;if(!this.enabled)for(const peer of [...this.peers.values()])this.disconnect(peer);this.broadcast();}
 setAdapters(raw){
  const next=normalizeAdapters(raw);
  for(const [id,e] of [...this.catalog])if(e.kind==="adapter"&&!next.some(n=>n.id===id)){const p=this.peers.get(id);if(p)this.disconnect(p);this.catalog.delete(id);}
  for(const e of next)this.catalog.set(e.id,e);
  this.broadcast();return next;
 }
 identify(sender){
  if(sender?.id){if(!isExtensionId(sender.id)||sender.tab?.incognito||typeof sender.url!=="string"||!sender.url.startsWith("chrome-extension://"+sender.id+"/"))return null;const id="ext-"+sender.id;return this.catalog.has(id)?id:null;}
  return identifySender(sender);
 }
 register(id,transport){
  if(!this.enabled||!this.catalog.has(id)||this.peers.has(id))throw Error("Endpoint unavailable or already registered");
  const peer={id,send:transport.send,close:transport.close,connection:this.uuid(),approved:false,declared:this.catalog.get(id).kind==="lab"?[this.catalog.get(id).capability]:[],grants:[],recent:[]};
  this.peers.set(id,peer);this.broadcast();
  // Existing v1 clients can still use their legacy operation; newer clients respond with a declaration.
  this.send(peer,{type:"describe-request",version:PROTOCOL});
  return peer;
 }
 approve(id,connection,capabilities){
  const p=this.peers.get(id);
  if(!this.enabled||!p||p.approved||p.connection!==connection)throw Error("Connection changed; reconnect and approve again");
  const granted=allowedCapabilities(this.catalog.get(id),capabilities??p.declared);
  if(granted.some(c=>!p.declared.includes(c)))throw Error("Capability was not advertised");
  p.grants=granted;p.approved=true;this.broadcast();
 }
 revoke(id,connection){const p=this.peers.get(id);if(!p||p.connection!==connection)throw Error("Connection changed");this.disconnect(p);}
 disconnect(peer){
  if(this.peers.get(peer.id)!==peer)return;
  this.peers.delete(peer.id);
  for(const p of [...this.pending.values()])if(p.source===peer.id||p.target===peer.id)this.finish(p,"disconnected",null);
  try{peer.close();}catch{}this.broadcast();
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
  if(m.type==="describe"){
   if(peer.approved)throw Error("Disconnect before changing capabilities");
   peer.declared=allowedCapabilities(this.catalog.get(peer.id),m.capabilities);this.broadcast();return;
  }
  if(!peer.approved)throw Error("Connection not authorized");
  if(m.type==="call"){
   const target=this.peers.get(m.target),input=textResult(m.input);
   if(!validId(m.id)||!target?.approved||target===peer||this.catalog.get(target.id).group!==this.catalog.get(peer.id).group||!target.grants.includes(m.capability)||!input)throw Error("Invalid or unauthorized request");
   if([...this.pending.values()].some(p=>p.source===peer.id&&p.id===m.id)||this.pending.size>=8)throw Error("Duplicate request or relay busy");
   const now=this.clock();peer.recent=peer.recent.filter(t=>now-t<60000);if(peer.recent.length>=30)throw Error("Rate limit exceeded");peer.recent.push(now);
   const p={route:this.uuid(),source:peer.id,target:target.id,id:m.id,capability:m.capability};
   p.timer=setTimeout(()=>this.finish(p,"timeout",null),this.timeout);this.pending.set(p.route,p);
   if(!this.send(target,{type:"invoke",version:PROTOCOL,route:p.route,source:peer.id,capability:p.capability,input}))this.finish(p,"disconnected",null);
   else this.emit();
  }else if(m.type==="resolve"){
   const p=this.pending.get(m.route);if(!p||p.target!==peer.id)throw Error("Invalid result");
   const output=contracts[p.capability].validateOutput(m.output);if(!output)throw Error("Result does not match capability contract");
   this.finish(p,"success",output);
  }else if(m.type==="cancel"){
   const p=[...this.pending.values()].find(p=>p.source===peer.id&&p.id===m.id);if(!p)throw Error("Unknown request");
   this.finish(p,"cancelled",null);
  }else throw Error("Unknown operation");
 }
}
