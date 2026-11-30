import {Registry,PROTOCOL,adapterDescriptor,normalizeAdapters} from "./bridge.js";
import {normalize} from "./core.js";
const ADAPTER_KEY="smi.adapters.v1";
export const registry=new Registry({changed:()=>{chrome.runtime.sendMessage({type:"lab.changed"}).catch(()=>{});}});
let adapters=[];
const ready=chrome.storage.local.get(["smi.state.v1",ADAPTER_KEY]).then(s=>{
 adapters=normalizeAdapters(s[ADAPTER_KEY]);registry.setAdapters(adapters);registry.setEnabled(normalize(s["smi.state.v1"]).enabled.bridge);
});
let queue=Promise.resolve();
function enqueue(fn){const run=queue.then(()=>ready).then(fn);queue=run.catch(()=>{});return run;}
export function setLabEnabled(value){return enqueue(()=>registry.setEnabled(value));}
export function labCommand(m){return enqueue(async()=>{
 if(m.type==="lab.approve")registry.approve(m.endpoint,m.connection,m.capabilities);
 else if(m.type==="lab.revoke")registry.revoke(m.endpoint,m.connection);
 else if(m.type==="lab.link")registry.setLink(m.from,m.fromConnection,m.to,m.toConnection,m.enabled);
 else if(m.type==="lab.adapter.add"){
  const e=adapterDescriptor(m.extensionId,m.name);if(e.extensionId===chrome.runtime.id)throw Error("Cannot register this extension as its own adapter");
  if(adapters.some(a=>a.id===e.id))throw Error("Adapter is already registered");
  if(adapters.length>=12)throw Error("Adapter catalog is full (12)");
  const next=[...adapters,e];await chrome.storage.local.set({[ADAPTER_KEY]:next});adapters=registry.setAdapters(next);
 }else if(m.type==="lab.adapter.remove"){
  if(!adapters.some(a=>a.id===m.endpoint))throw Error("Adapter is not registered");
  const next=adapters.filter(a=>a.id!==m.endpoint);await chrome.storage.local.set({[ADAPTER_KEY]:next});adapters=registry.setAdapters(next);
 }else if(m.type!=="lab.status")throw Error("Unknown lab operation");
 return {lab:registry.snapshot(),extensionId:chrome.runtime.id};
});}
chrome.runtime.onConnectExternal.addListener(port=>{
 if(port.name!=="smi.bridge.v1"){port.disconnect();return;}
 let peer=null,closed=false;
 port.onDisconnect.addListener(()=>{closed=true;if(peer)registry.disconnect(peer);});
 port.onMessage.addListener(m=>{
  if(closed||!peer)return;
  try{registry.receive(peer,m);}catch(e){try{port.postMessage({type:"error",version:PROTOCOL,id:typeof m?.id==="string"?m.id.slice(0,80):null,error:e.message});}catch{}}
 });
 enqueue(()=>{
  if(closed)return;
  const id=registry.identify(port.sender);
  if(!id)throw Error("Unregistered sender");
  peer=registry.register(id,{send:m=>port.postMessage(m),close:()=>port.disconnect()});
 }).catch(()=>{try{port.disconnect();}catch{}});
});
