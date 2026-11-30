import test from "node:test";
import assert from "node:assert/strict";
import {Registry,adapterDescriptor,AI_ENDPOINT} from "../extension/bridge.js";
const ext=(letter)=>"ext-"+letter.repeat(32);
function add(r,letter,role,caps){
 const p=r.register(ext(letter),{send:()=>{},close:()=>{}});r.receive(p,{type:"describe",version:1,capabilities:caps});r.approve(p.id,p.connection,caps);return p;
}
test("link candidates are exact directional grants and exclude unsupported pairs",()=>{
 const r=new Registry();r.setEnabled(true);r.setAdapters(["a","b","c","d"].map((letter,i)=>adapterDescriptor(letter.repeat(32),letter,i===0||i===3?"client":"adapter")));
 const a=add(r,"a","client",[]),b=add(r,"b","adapter",["echo","uppercase"]),c=add(r,"c","adapter",["uppercase"]),d=add(r,"d","client",[]);
 const p=r.registerProvider("fixture",{send:()=>{},close:()=>{}});
 const options=r.snapshot().linkOptions,find=(x,y)=>options.find(o=>[o.from,o.to].includes(x.id)&&[o.from,o.to].includes(y.id));
 assert.deepEqual(find(a,b).directions,[{from:a.id,to:b.id,capabilities:["echo"]}]);assert.equal(find(a,c),undefined);assert.equal(find(a,d),undefined);assert.equal(find(a,p),undefined);
 assert.deepEqual(find(c,p).directions,[{from:c.id,to:AI_ENDPOINT,capabilities:["ai.generate"]}]);assert.equal(find(b,c).directions.length,2);
 assert.throws(()=>r.setLink(a.id,a.connection,c.id,c.connection,true));r.setLink(a.id,a.connection,b.id,b.connection,true);
 assert.equal(r.snapshot().linkOptions.find(o=>o.from===a.id&&o.to===b.id).linked,true);
 assert.equal(r.canRoute(b,a),false);assert.equal(r.canRoute(a,b),true);r.setEnabled(false);assert.deepEqual(r.snapshot().linkOptions,[]);
});
test("delayed browser timers cannot extend approval or accept a late result",()=>{
 let now=100;const r=new Registry({clock:()=>now});r.setEnabled(true);const seen=[];
 const a=r.register("alpha",{send:m=>seen.push(m),close:()=>{}});now+=60000;assert.throws(()=>r.approve(a.id,a.connection),/expired/);assert.equal(r.peers.has(a.id),false);
 const x=r.register("alpha",{send:m=>seen.push(m),close:()=>{}}),y=r.register("beta",{send:()=>{},close:()=>{}});r.approve(x.id,x.connection);r.approve(y.id,y.connection);
 r.receive(x,{version:1,type:"call",id:"one",target:y.id,capability:"uppercase",input:{text:"test"}});const route=r.snapshot().routes[0];now=route.deadline;
 assert.throws(()=>r.receive(y,{version:1,type:"resolve",route:route.route,output:{text:"TEST"}}),/expired/);assert.equal(seen.at(-1).status,"timeout");assert.equal(r.snapshot().pending,0);r.setEnabled(false);
});
