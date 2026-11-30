import test from "node:test";
import assert from "node:assert/strict";
import {Registry,adapterDescriptor,CLIENT_LEASE_MS} from "../extension/bridge.js";
const a="a".repeat(32),b="b".repeat(32);
test("client registration, explicit approval, echo-only links, replay and expiry",()=>{
 let now=1000;const r=new Registry({clock:()=>now});r.setEnabled(true);r.setAdapters([adapterDescriptor(a,"Gateway","client"),adapterDescriptor(b,"Echo")]);
 const seen=[],out=[];const p=r.register("ext-"+a,{send:m=>seen.push(m),close:()=>{}}),q=r.register("ext-"+b,{send:m=>out.push(m),close:()=>{}});
 const call={version:1,type:"call",id:"one",target:q.id,capability:"echo",input:{text:"test"}};
 assert.throws(()=>r.approve(p.id,p.connection,[]));assert.throws(()=>r.receive(p,{type:"describe",version:1,capabilities:["echo"]}));
 r.receive(p,{type:"describe",version:1,capabilities:[]});r.approve(p.id,p.connection,[]);
 r.receive(q,{type:"describe",version:1,capabilities:["echo","uppercase"]});r.approve(q.id,q.connection);
 assert.throws(()=>r.receive(p,call));r.setLink(p.id,p.connection,q.id,q.connection,true);
 assert.deepEqual(seen.at(-1).endpoints.find(e=>e.id===q.id).capabilities.map(c=>c.id),["echo"]);
 assert.throws(()=>r.receive(p,{...call,capability:"uppercase"}));
 assert.throws(()=>r.receive(q,{...call,target:p.id}));r.receive(p,call);const route=out.at(-1).route;
 r.receive(q,{version:1,type:"resolve",route,output:{text:"test"}});assert.equal(seen.at(-1).output.text,"test");assert.throws(()=>r.receive(p,call));
 r.receive(p,{...call,id:"two"});const late=out.at(-1).route;r.setLink(p.id,p.connection,q.id,q.connection,false);assert.equal(seen.findLast(m=>m.type==="result").status,"link-revoked");assert.throws(()=>r.receive(q,{version:1,type:"resolve",route:late,output:{text:"late"}}));
 r.setLink(p.id,p.connection,q.id,q.connection,true);now+=CLIENT_LEASE_MS;assert.throws(()=>r.receive(p,{...call,id:"three"}));assert.equal(r.peers.has(p.id),false);assert.equal(r.links.size,0);r.disconnect(q);
});
