import {Registry,identifySender,PROTOCOL} from "./bridge.js";
import {normalize} from "./core.js";
export const registry=new Registry({changed:()=>{chrome.runtime.sendMessage({type:"lab.changed"}).catch(()=>{});}});
const ready=chrome.storage.local.get("smi.state.v1").then(s=>registry.setEnabled(normalize(s["smi.state.v1"]).enabled.bridge));
export async function setLabEnabled(value){await ready;registry.setEnabled(value);}
export async function labCommand(m){
 await ready;
 if(m.type==="lab.approve")registry.approve(m.endpoint,m.connection,m.capabilities);
 else if(m.type==="lab.revoke")registry.revoke(m.endpoint,m.connection);
 else if(m.type!=="lab.status")throw Error("Unknown lab operation");
 return {lab:registry.snapshot(),extensionId:chrome.runtime.id};
}
chrome.runtime.onConnectExternal.addListener(port=>{
 const id=identifySender(port.sender);if(!id||port.name!=="smi.bridge.v1"){port.disconnect();return;}
 let peer=null,closed=false;
 port.onDisconnect.addListener(()=>{closed=true;if(peer)registry.disconnect(peer);});
 port.onMessage.addListener(m=>{
  if(closed||!peer)return;
  try{registry.receive(peer,m);}catch(e){try{port.postMessage({type:"error",version:PROTOCOL,id:typeof m?.id==="string"?m.id.slice(0,80):null,error:e.message});}catch{}}
 });
 ready.then(()=>{
  if(!closed)peer=registry.register(id,{send:m=>port.postMessage(m),close:()=>port.disconnect()});
 }).catch(()=>{try{port.disconnect();}catch{}});
});
