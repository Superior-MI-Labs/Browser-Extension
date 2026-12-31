// Chrome can omit MessageSender.documentId for an actual action popup.
// A worker-owned port identifies that one view for its entire lifetime.
// The renderer can correlate replies but cannot name or close another view.
import {ACCOUNT_BUILD} from './record-keys.js';

const NAME='smi.desktop.popup-view.v1';
const unavailable=()=>({ok:false,code:'view-unavailable'});

export function acceptPopup(port,{runtime,trustedSender,validWorkspaceRequest,controller,accountChannel}){
 if(port.name!==NAME)return;
 const sender=port.sender;
 if(!trustedSender(sender,runtime.id,path=>runtime.getURL(path))||
    sender.tab||sender.url!==runtime.getURL('popup.html')||runtime.getManifest().version!==ACCOUNT_BUILD){
  port.disconnect();return;
 }
 const documentId='popup:'+crypto.randomUUID();
 let closed=false;
 // A disconnected port is not evidence of a clean exit. Only pagehide
 // can send the explicit close with the epoch this document displayed.
 port.onDisconnect.addListener(()=>{closed=true});
 port.onMessage.addListener(async packet=>{
  if(closed)return;
  const {id,message}=packet??{};
  if(!Number.isSafeInteger(id)||id<1)return;
  let result=unavailable();
  try{
   if(message?.channel==='smi.framework.v2'&&message.type!=='workspace.useLocal'&&validWorkspaceRequest(message)){
    result=await controller.workspace(message,documentId);
   }else if(message?.channel===accountChannel&&message.op==='closeView'){
    closed=true;
    await controller.run(message,{documentId});
    return;
   }
  }catch{/* No authority on a failed request. */}
  if(!closed)try{port.postMessage({id,result})}catch{/* Popup already gone. */}
 });
}

export function connectPopup(api,onLoss){
 const port=api.runtime.connect({name:NAME}),pending=new Map();
 let seq=0,closed=false;
 function lost(notify=true){
  if(closed)return;
  closed=true;
  for(const resolve of pending.values())resolve(unavailable());
  pending.clear();
  if(notify)onLoss();
 }
 port.onDisconnect.addListener(()=>{void api.runtime.lastError;lost()});
 port.onMessage.addListener(({id,result})=>{
  const done=pending.get(id);
  if(done){pending.delete(id);done(result)}
 });
 function sendMessage(message){
  if(closed)return Promise.resolve(unavailable());
  const id=++seq;
  return new Promise(resolve=>{
   pending.set(id,resolve);
   try{port.postMessage({id,message})}catch{lost()}
  });
 }
 return {
  api:{storage:api.storage,permissions:api.permissions,runtime:{getManifest:()=>api.runtime.getManifest(),sendMessage}},
  discard(){
   if(closed)return;
   lost(false);
   port.disconnect();
  },
  close(workspaceEpoch){
   if(closed)return;
   closed=true;
   try{port.postMessage({id:++seq,message:{channel:'smi.personal-account.v1',op:'closeView',workspaceEpoch}})}catch{/* Keep the lock. */}
  }
 };
}
