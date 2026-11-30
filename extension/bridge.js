// Transport-independent, ephemeral two-endpoint qualification registry.
export const PROTOCOL=1;
export const LAB_ROOT="https://superior-mi-labs.github.io/Browser-Extension/bridge-lab/";
export const ENDPOINTS=Object.freeze({
 alpha:Object.freeze({id:"alpha",name:"Lab Alpha",capability:"echo",url:LAB_ROOT+"alpha.html"}),
 beta:Object.freeze({id:"beta",name:"Lab Beta",capability:"uppercase",url:LAB_ROOT+"beta.html"})
});
const validId=x=>typeof x==="string"&&/^[a-zA-Z0-9-]{1,80}$/.test(x);
const text=x=>typeof x==="string"&&x.length<=1000;
export function identifySender(sender){
 if(!sender||sender.frameId!==0||sender.tab?.incognito||sender.id)return null;
 return Object.values(ENDPOINTS).find(e=>sender.url===e.url)?.id??null;
}
export class Registry{
 constructor({changed=()=>{},timeout=10000,clock=Date.now,uuid=()=>crypto.randomUUID()}={}){
  this.changed=changed;this.timeout=timeout;this.clock=clock;this.uuid=uuid;this.enabled=false;this.peers=new Map();this.pending=new Map();this.events=[];
 }
 emit(){this.changed();}
 snapshot(){return {enabled:this.enabled,endpoints:Object.values(ENDPOINTS).map(e=>({...e,status:this.peers.get(e.id)?.approved?"connected":this.peers.has(e.id)?"pending":"offline",connection:this.peers.get(e.id)?.connection??null})),pending:this.pending.size,events:this.events.slice()};}
 log(p,status){this.events.push({source:p.source,target:p.target,capability:p.capability,status,at:this.clock()});this.events=this.events.slice(-20);}
 send(peer,msg){try{peer.send(msg);return true;}catch{return false;}}
 broadcast(){const s=this.snapshot();for(const peer of this.peers.values())this.send(peer,{type:"registry",version:PROTOCOL,approved:peer.approved,endpoints:peer.approved?s.endpoints.filter(e=>e.status==="connected").map(({id,capability})=>({id,capability})):[]});this.emit();}
 setEnabled(on){this.enabled=on===true;if(!this.enabled)for(const peer of [...this.peers.values()])this.disconnect(peer);this.broadcast();}
 register(id,transport){
  if(!this.enabled||!Object.hasOwn(ENDPOINTS,id)||this.peers.has(id))throw Error("Endpoint unavailable or already registered");
  const peer={id,send:transport.send,close:transport.close,connection:this.uuid(),approved:false,recent:[]};
  this.peers.set(id,peer);this.broadcast();return peer;
 }
 approve(id,connection){const p=this.peers.get(id);if(!this.enabled||!p||p.connection!==connection)throw Error("Connection changed; reconnect and approve again");p.approved=true;this.broadcast();}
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
  const source=this.peers.get(p.source);if(source)this.send(source,{type:"result",version:PROTOCOL,id:p.id,status,...(status==="success"?{output:{text:output}}:{})});this.emit();
 }
 receive(peer,m){
  if(!this.enabled||this.peers.get(peer.id)!==peer||!peer.approved)throw Error("Connection not authorized");
  if(!m||m.version!==PROTOCOL)throw Error("Unsupported protocol");
  if(m.type==="call"){
   const target=this.peers.get(m.target);
   if(!validId(m.id)||!target?.approved||target===peer||m.capability!==ENDPOINTS[target.id].capability||!text(m.input?.text))throw Error("Invalid or unauthorized request");
   if([...this.pending.values()].some(p=>p.source===peer.id&&p.id===m.id)||this.pending.size>=8)throw Error("Duplicate request or relay busy");
   const now=this.clock();peer.recent=peer.recent.filter(t=>now-t<60000);if(peer.recent.length>=30)throw Error("Rate limit exceeded");peer.recent.push(now);
   const p={route:this.uuid(),source:peer.id,target:target.id,id:m.id,capability:m.capability};
   p.timer=setTimeout(()=>this.finish(p,"timeout",null),this.timeout);this.pending.set(p.route,p);
   if(!this.send(target,{type:"invoke",version:PROTOCOL,route:p.route,source:peer.id,capability:p.capability,input:{text:m.input.text}}))this.finish(p,"disconnected",null);
   else this.emit();
  }else if(m.type==="resolve"){
   const p=this.pending.get(m.route);if(!p||p.target!==peer.id||!text(m.output?.text))throw Error("Invalid result");
   this.finish(p,"success",m.output.text);
  }else if(m.type==="cancel"){
   const p=[...this.pending.values()].find(p=>p.source===peer.id&&p.id===m.id);if(!p)throw Error("Unknown request");
   this.finish(p,"cancelled",null);
  }else throw Error("Unknown operation");
 }
}
