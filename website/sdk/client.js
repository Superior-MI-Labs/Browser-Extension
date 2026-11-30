// SMI Bridge protocol v1. A request-only companion uses an explicit empty declaration.
export class BridgeClient{
 constructor(id,onEvent=()=>{},capabilities,{internal=false}={}){
  if(!/^[a-p]{32}$/.test(id))throw Error("Enter the extension ID shown in Connection Atlas.");
  if(!globalThis.chrome?.runtime?.connect)throw Error("Chrome extension messaging unavailable.");
  this.onEvent=onEvent;this.pending=new Map();this.registry=null;if(internal&&(id!==chrome.runtime.id||!Array.isArray(capabilities)||capabilities.length))throw Error("Invalid internal gateway client");
  this.port=internal?chrome.runtime.connect({name:"smi.gateway.local.v1"}):chrome.runtime.connect(id,{name:"smi.bridge.v1"});
  this.port.onMessage.addListener(m=>{
   if(m?.version!==1||!this.port)return;
   if(m.type==="describe-request"&&Array.isArray(capabilities)){this.send({type:"describe",capabilities});return;}
   if(m.type==="registry")this.registry=m;
   if(m.type==="result"||m.type==="error"){
    const job=this.pending.get(m.id);
    if(job){if(m.type==="result"&&m.status==="success")job.finish(null,m.output);else job.finish(Error(m.type==="error"?m.error:m.status));}
   }
   this.notify(m);
  });
  this.port.onDisconnect.addListener(()=>{const reason=chrome.runtime.lastError?.message;this.closed(reason);});
 }
 notify(event){try{this.onEvent(event);}catch{if(this.port)this.disconnect();}}
 closed(reason){if(!this.port)return;this.port=null;this.registry=null;for(const job of [...this.pending.values()])job.finish(Error("Disconnected"));this.notify({type:"disconnected",reason});}
 send(message){if(!this.port)throw Error("Connect first");this.port.postMessage({...message,version:1});}
 call(target,capability,input){const id=crypto.randomUUID();this.send({type:"call",id,target,capability,input:typeof input==="string"?{text:input}:input});return id;}
 request(target,capability,input,{signal,timeoutMs=10000}={}){
  return new Promise((resolve,reject)=>{
   if(!this.port||!this.registry?.approved||!this.registry.endpoints.some(e=>e.id===target&&e.capabilities?.some(c=>c.id===capability)))return reject(Error("Capability not available on an approved link"));
   if(signal?.aborted)return reject(Error("Cancelled"));
   if(!Number.isFinite(timeoutMs)||timeoutMs<=0||timeoutMs>300000)return reject(Error("Invalid deadline"));
   const id=crypto.randomUUID();let timer;
   const finish=(error,output)=>{if(!this.pending.delete(id))return;clearTimeout(timer);signal?.removeEventListener("abort",abort);if(error)reject(error);else resolve(output);};
   const abort=()=>{finish(Error("Cancelled"));try{this.cancel(id);}catch{}};
   this.pending.set(id,{finish});
   signal?.addEventListener("abort",abort,{once:true});
   timer=setTimeout(()=>{finish(Error("Timeout"));try{this.cancel(id);}catch{}},timeoutMs);
   try{this.send({type:"call",id,target,capability,input:typeof input==="string"?{text:input}:input});}catch(e){finish(e);}
  });
 }
 resolve(route,output){this.send({type:"resolve",route,output:typeof output==="string"?{text:output}:output});}
 cancel(id){this.send({type:"cancel",id});}
 disconnect(){const port=this.port;if(!port)return;try{this.closed();}finally{port.disconnect();}}
}
