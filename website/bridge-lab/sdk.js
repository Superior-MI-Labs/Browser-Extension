// Version 1 qualification client. No remote services or credentials.
export class BridgeClient{
 constructor(id,onEvent=()=>{},capabilities=[]){
  if(!/^[a-p]{32}$/.test(id))throw Error("Enter the extension ID shown in Connection Atlas.");
  if(!globalThis.chrome?.runtime?.connect)throw Error("Chrome extension messaging unavailable.");
  this.onEvent=onEvent;this.port=chrome.runtime.connect(id,{name:"smi.bridge.v1"});
  this.port.onMessage.addListener(m=>{if(m?.version!==1)return;if(m.type==="describe-request"&&capabilities.length)this.send({type:"describe",capabilities});else this.onEvent(m);});
  this.port.onDisconnect.addListener(()=>{const reason=chrome.runtime.lastError?.message;this.port=null;this.onEvent({type:"disconnected",reason});});
 }
 send(message){if(!this.port)throw Error("Connect first");this.port.postMessage({...message,version:1});}
 call(target,capability,input){const id=crypto.randomUUID();this.send({type:"call",id,target,capability,input:typeof input==="string"?{text:input}:input});return id;}
 resolve(route,output){this.send({type:"resolve",route,output:typeof output==="string"?{text:output}:output});}
 cancel(id){this.send({type:"cancel",id});}
 disconnect(){const port=this.port;this.port=null;if(port)port.disconnect();this.onEvent({type:"disconnected"});}
}
