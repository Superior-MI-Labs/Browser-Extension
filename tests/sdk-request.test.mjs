import test from "node:test";
import assert from "node:assert/strict";
import {BridgeClient} from "../website/sdk/client.js";
test("SDK correlates promises, cancels and drops late results, rejects disconnect",async()=>{
 const sent=[],listeners={},event=name=>({addListener:fn=>listeners[name]=fn});
 globalThis.chrome={runtime:{connect:()=>({postMessage:m=>sent.push(m),onMessage:event("message"),onDisconnect:event("disconnect"),disconnect(){listeners.disconnect();}})}};
 try{
  const c=new BridgeClient("a".repeat(32),()=>{},[]),emit=m=>listeners.message({version:1,...m});
  emit({type:"describe-request"});assert.deepEqual(sent.at(-1).capabilities,[]);
  await assert.rejects(c.request("echoer","echo",{text:"test"}));
  emit({type:"registry",approved:true,endpoints:[{id:"echoer",capabilities:[{id:"echo"}]}]});
  const p=c.request("echoer","echo",{text:"test"});const id=sent.at(-1).id;
  emit({type:"result",id:"wrong",status:"success",output:{text:"wrong"}});
  emit({type:"result",id,status:"success",output:{text:"test"}});assert.deepEqual(await p,{text:"test"});
  const ac=new AbortController(),q=c.request("echoer","echo",{text:"cancel"},{signal:ac.signal}),qid=sent.at(-1).id;
  ac.abort();await assert.rejects(q,/Cancelled/);assert.equal(sent.at(-1).type,"cancel");assert.equal(sent.at(-1).id,qid);
  emit({type:"result",id:qid,status:"success",output:{text:"late"}});assert.equal(c.pending.size,0);
  const t=c.request("echoer","echo",{text:"timeout"},{timeoutMs:5});await assert.rejects(t,/Timeout/);
  const r=c.request("echoer","echo",{text:"disconnect"});listeners.disconnect();await assert.rejects(r,/Disconnected/);assert.equal(c.registry,null);
 }finally{delete globalThis.chrome;}
});
