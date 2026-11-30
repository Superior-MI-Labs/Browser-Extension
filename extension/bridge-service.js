import {HANDOFF_ENDPOINT,selectChatService,reviewedReply} from "./handoff.js";
import {Registry,PROTOCOL,adapterDescriptor,normalizeAdapters,AI_ENDPOINT} from "./bridge.js";
import {providerModel,generateForAdapter} from "./chat-service.js";
import {CHAT_KEY,OLLAMA_ORIGIN} from "./chat.js";
import {normalize} from "./core.js";
const ADAPTER_KEY="smi.adapters.v1";
export const registry=new Registry({changed:()=>{chrome.runtime.sendMessage({type:"lab.changed"}).catch(()=>{});}});
let adapters=[],handoff=null;
const ready=chrome.storage.local.get(["smi.state.v1",ADAPTER_KEY]).then(s=>{
 adapters=normalizeAdapters(s[ADAPTER_KEY]);registry.setAdapters(adapters);registry.setEnabled(normalize(s["smi.state.v1"]).enabled.bridge);
});
let queue=Promise.resolve();
function enqueue(fn){const run=queue.then(()=>ready).then(fn);queue=run.catch(()=>{});return run;}
export function setLabEnabled(value){return enqueue(()=>registry.setEnabled(value));}
async function enableAI(expectedModel){
 const model=await providerModel();
 if(!model||model!==expectedModel)throw Error("Select an Ollama model in AI Chat Bridge first");
 const jobs=new Map();let peer;
 const close=()=>{for(const controller of jobs.values())controller.abort();jobs.clear();};
 function send(m){
  if(m.type==="cancelled"){jobs.get(m.route)?.abort();jobs.delete(m.route);return;}
  if(m.type!=="invoke")return;
  const p=registry.pending.get(m.route);
  if(!p||p.target!==AI_ENDPOINT)return;
  if(jobs.size){registry.finish(p,"provider-busy",null);return;}
  const controller=new AbortController();jobs.set(m.route,controller);
  generateForAdapter(model,m.input.text,controller.signal).then(text=>{
   if(jobs.get(m.route)===controller&&!controller.signal.aborted&&registry.peers.get(AI_ENDPOINT)===peer)
    registry.receive(peer,{type:"resolve",version:PROTOCOL,route:m.route,output:{text}});
  }).catch(()=>{
   if(jobs.get(m.route)===controller&&registry.pending.get(m.route)===p)registry.finish(p,"provider-error",null);
  }).finally(()=>{if(jobs.get(m.route)===controller)jobs.delete(m.route);});
 }
 peer=registry.registerProvider(model,{send,close});
}
function enableHandoff(serviceId,link){
 const service=selectChatService(serviceId,link);
 if(handoff)throw Error("Disconnect the existing chat handoff first");
 const session={service,peer:null,pending:null};
 function send(m){
  if(m.type==="cancelled"){if(session.pending?.route===m.route)session.pending=null;return;}
  if(m.type!=="invoke")return;
  const p=registry.pending.get(m.route);
  if(!p||p.target!==HANDOFF_ENDPOINT)return;
  if(session.pending){registry.finish(p,"provider-busy",null);return;}
  session.pending={route:m.route,source:m.source,text:m.input.text};
 }
 session.peer=registry.registerHandoff(service.id,{send,close:()=>{session.pending=null;if(handoff===session)handoff=null;}});
 handoff=session;
}
function handoffStatus(){
 if(!handoff)return null;
 const {service,pending}=handoff;
 return {service,pending:pending?{...pending,sourceName:registry.catalog.get(pending.source)?.name??pending.source}:null};
}
function completeHandoff(m,decline){
 const session=handoff,job=session?.pending;
 if(!job||m.route!==job.route||registry.peers.get(HANDOFF_ENDPOINT)!==session.peer)throw Error("Request expired or changed");
 const p=registry.pending.get(job.route);
 if(!p||p.target!==HANDOFF_ENDPOINT)throw Error("Request expired or changed");
 if(decline){session.pending=null;registry.finish(p,"declined",null);}
 else{const text=reviewedReply(m.text);registry.receive(session.peer,{type:"resolve",version:PROTOCOL,route:job.route,output:{text}});session.pending=null;}
}
async function reconcileAI(){
 const peer=registry.peers.get(AI_ENDPOINT);if(!peer)return;
 if(await providerModel()!==registry.catalog.get(AI_ENDPOINT)?.model&&registry.peers.get(AI_ENDPOINT)===peer)registry.disconnect(peer);
}
chrome.storage.onChanged.addListener((changes,area)=>{if(area==="session"&&changes[CHAT_KEY]&&changes[CHAT_KEY].oldValue?.model!==changes[CHAT_KEY].newValue?.model)enqueue(reconcileAI).catch(()=>{});});
chrome.permissions.onRemoved.addListener(p=>{if(p.origins?.includes(OLLAMA_ORIGIN))enqueue(reconcileAI).catch(()=>{});});
export function labCommand(m){return enqueue(async()=>{
 await reconcileAI();
 registry.reconcileExpired();
 if(m.type==="lab.approve")registry.approve(m.endpoint,m.connection,m.capabilities);
 else if(m.type==="lab.revoke")registry.revoke(m.endpoint,m.connection);
 else if(m.type==="lab.cancelRoute")registry.cancelRoute(m.route);
 else if(m.type==="lab.ai.enable")await enableAI(m.model);
 else if(m.type==="lab.handoff.enable")enableHandoff(m.service,m.link);
 else if(m.type==="lab.handoff.reply")completeHandoff(m,false);
 else if(m.type==="lab.handoff.decline")completeHandoff(m,true);
 else if(m.type==="lab.link")registry.setLink(m.from,m.fromConnection,m.to,m.toConnection,m.enabled);
 else if(m.type==="lab.adapter.add"){
  const e=adapterDescriptor(m.extensionId,m.name,m.role??"adapter");if(e.extensionId===chrome.runtime.id)throw Error("Cannot register this extension as its own adapter");
  if(adapters.some(a=>a.id===e.id))throw Error("Adapter is already registered");
  if(adapters.length>=12)throw Error("Adapter catalog is full (12)");
  const next=[...adapters,e];await chrome.storage.local.set({[ADAPTER_KEY]:next});adapters=registry.setAdapters(next);
 }else if(m.type==="lab.adapter.remove"){
  if(!adapters.some(a=>a.id===m.endpoint))throw Error("Adapter is not registered");
  const next=adapters.filter(a=>a.id!==m.endpoint);await chrome.storage.local.set({[ADAPTER_KEY]:next});adapters=registry.setAdapters(next);
 }else if(m.type!=="lab.status")throw Error("Unknown lab operation");
 return {lab:registry.snapshot(),extensionId:chrome.runtime.id,handoff:handoffStatus()};
});}
function bindPort(port,internal=false){
 if(port.name!==(internal?"smi.gateway.local.v1":"smi.bridge.v1")){port.disconnect();return;}
 let peer=null,closed=false;
 port.onDisconnect.addListener(()=>{closed=true;if(peer)registry.disconnect(peer);});
 port.onMessage.addListener(m=>{
  if(closed||!peer)return;
  try{registry.receive(peer,m);}catch(e){try{port.postMessage({type:"error",version:PROTOCOL,id:typeof m?.id==="string"?m.id.slice(0,80):null,error:e.message});}catch{}}
 });
 enqueue(()=>{
  if(closed)return;
  const transport={send:m=>port.postMessage(m),close:()=>port.disconnect()};
  if(internal){peer=registry.registerInternalGateway(transport);return;}
  const id=registry.identify(port.sender);
  if(!id)throw Error("Unregistered sender");
  peer=registry.register(id,transport);
 }).catch(()=>{try{port.disconnect();}catch{}});
}
chrome.runtime.onConnectExternal.addListener(port=>bindPort(port));
chrome.runtime.onConnect.addListener(port=>{
 if(port.name!=="smi.gateway.local.v1")return;
 if(port.sender?.id!==chrome.runtime.id||port.sender?.url!==chrome.runtime.getURL("gateway.html")||port.sender?.tab?.incognito||port.sender?.frameId!==0){port.disconnect();return;}
 bindPort(port,true);
});
