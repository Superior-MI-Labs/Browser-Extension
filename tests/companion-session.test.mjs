import test from "node:test";
import assert from "node:assert/strict";
import {createEchoCompanion,decodeGatewayFrame} from "../website/sdk/companion-session.js";
function fixture(){
 let time=1000,closed=0,localClosed=0;const frames=[],requests=[];
 const client={port:{},registry:{approved:true,role:"client",connection:"bridge-1",expiresAt:601000,endpoints:[{id:"ext-target",capabilities:[{id:"echo"}]}]},disconnect(){localClosed++;this.port=null;},request(target,cap,input,options){return new Promise((resolve,reject)=>{requests.push({target,cap,input,options,resolve,reject});options.signal.addEventListener("abort",()=>reject(Error("Cancelled")),{once:true});});}};
 const s=createEchoCompanion({client,send:m=>frames.push(m),disconnect:()=>closed++,now:()=>time});
 const offer={version:1,generation:"gateway-1",type:"offer",expiresAt:901000};
 const call={version:1,generation:"gateway-1",type:"call",id:"one",target:"ext-target",capability:"echo",input:{text:"test"},deadline:10000};
 return {s,client,frames,requests,offer,call,advance:n=>time+=n,closed:()=>[closed,localClosed]};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test("ready requires local selection, bound generation, exact echo and cancellation",async()=>{
 const f=fixture();f.s.receive(f.offer);assert.equal(f.frames.length,0);f.s.select("ext-target");assert.deepEqual(f.frames[0],{version:1,generation:"gateway-1",type:"ready",bridgeGeneration:"bridge-1",target:"ext-target"});
 f.s.receive(f.call);await tick();assert.equal(f.requests.length,1);f.requests[0].resolve({text:"test"});await tick();assert.equal(f.frames.at(-1).type,"result");
 f.s.receive({...f.call,id:"two"});await tick();f.s.receive({version:1,generation:"gateway-1",type:"cancel",id:"two"});await tick();assert.ok(f.requests[1].options.signal.aborted);assert.equal(f.frames.at(-1).code,"cancelled");
 f.s.receive({...f.call,generation:"old",id:"ignored"});await tick();assert.equal(f.requests.length,2);
 f.s.receive(f.call);assert.equal(f.frames.at(-1).type,"revoked");assert.deepEqual(f.closed(),[1,1]);
});
test("local expiry, unlink, disconnect, malformed frames and wrong output fail closed",async()=>{
 for(const mode of ["expiry","unlink","disconnect","wrong-output","invalid"]){
  const f=fixture();f.s.select("ext-target");f.s.receive(f.offer);f.s.receive(f.call);await tick();
  if(mode==="expiry"){f.advance(600000);f.s.observe({type:"registry"});}
  if(mode==="unlink"){f.client.registry.endpoints=[];f.s.observe({type:"registry"});}
  if(mode==="disconnect")f.s.observe({type:"disconnected"});
  if(mode==="wrong-output"){f.requests[0].resolve({text:"not echo"});await tick();}
  if(mode==="invalid")f.s.receive({...f.call,id:"two",extra:true});
  assert.equal(f.s.status().state,"closed",mode);assert.equal(f.frames.at(-1).type,"revoked",mode);assert.deepEqual(f.closed(),[1,1]);assert.ok(!f.frames.some(x=>x.type==="result"));
 }
});
test("cannot select unapproved or non-client peers; transport close revokes port",()=>{
 const f=fixture();f.client.registry.approved=false;assert.throws(()=>f.s.select("ext-target"));f.client.registry.approved=true;assert.throws(()=>f.s.select("unknown"));f.s.close();assert.deepEqual(f.closed(),[1,1]);assert.equal(f.frames.length,0);
});

test("raw frame boundary rejects binary, malformed and oversized UTF-8 before dispatch",()=>{
 assert.deepEqual(decodeGatewayFrame('{"type":"offer"}'),{type:"offer"});
 for(const x of [new Uint8Array([123,125]),"[]","null","{","x".repeat(16385),JSON.stringify({x:"é".repeat(9000)})])assert.throws(()=>decodeGatewayFrame(x));
 const f=fixture();f.s.select("ext-target");f.s.receiveText(JSON.stringify(f.offer));f.s.receiveText('{"version":1,"type":"call"}');assert.equal(f.s.status().state,"closed");assert.equal(f.frames.at(-1).type,"revoked");
});
test("unknown SDK errors never escape as wire codes",async()=>{
 const f=fixture();f.s.select("ext-target");f.s.receive(f.offer);f.s.receive(f.call);await tick();f.requests[0].reject(Error("constructor"));await tick();assert.equal(f.frames.at(-1).code,"unavailable");f.s.close();
});
test("companion independently expires a stuck SDK request and rejects late completion",async()=>{
 const f=fixture();f.s.select("ext-target");f.s.receive(f.offer);f.s.receive({...f.call,deadline:1020});await tick();assert.equal(f.requests.length,1);await new Promise(r=>setTimeout(r,40));assert.equal(f.frames.at(-1).code,"timeout");assert.equal(f.requests[0].options.signal.aborted,true);f.requests[0].resolve({text:"test"});await tick();assert.equal(f.frames.filter(x=>x.type==="result").length,0);f.s.close();
});
test("status reconciles expired local approval even before delayed timer fires",()=>{
 const f=fixture();f.s.select("ext-target");f.s.receive(f.offer);f.advance(600000);assert.equal(f.s.status().state,"closed");assert.deepEqual(f.closed(),[1,1]);
});
