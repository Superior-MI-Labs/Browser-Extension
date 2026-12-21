import test from "node:test";
import assert from "node:assert/strict";
import {HUB_ORIGIN,shieldRequest,shieldResult,shieldAccess} from "../extension/hub-preview-protocol.js";
import {createShieldGate,SHIELD_REVIEW_MS,SHIELD_REQUEST_LIMIT} from "../extension/hub-shield-gate.js";
import {companionShield,isCompanionShieldSender} from "../extension/companion-shield.js";
const frame={},other={},base={protocol:"smi.hub-companion",version:1,kind:"shield-status",requestId:"one"};
const event=(data=base,source=frame,origin=HUB_ORIGIN)=>({data,source,origin});
test("Shield messages require prior hello, exact origin/frame, fixed bounded fields and booleans",()=>{
 assert.deepEqual(shieldRequest(event(),frame,true),{kind:"shield-status",requestId:"one"});
 assert.equal(shieldRequest(event(),frame,false),null);
 assert.equal(shieldRequest(event(base,other),frame,true),null);
 assert.equal(shieldRequest(event(base,frame,"null"),frame,true),null);
 const toggle={...base,kind:"shield-set-enabled",enabled:true};
 assert.deepEqual(shieldRequest(event(toggle),frame,true),{kind:"shield-set-enabled",requestId:"one",enabled:true});
 for(const data of [null,[],{}, {...base,version:2},{...base,kind:"shield.configure"},{...base,kind:"browser.inspect"},{...base,kind:"shield-status",extra:true},{...base,requestId:"x".repeat(65)},{...toggle,enabled:"true"},{...toggle,domains:["test.example"]},{...toggle,operation:{action:"enabled",value:true}}]){
  assert.equal(shieldRequest(event(data),frame,true),null);
 }
 assert.equal(shieldResult("one","ok",{enabled:true,active:true,healthy:true,domains:[]}),null);
 assert.deepEqual(shieldResult("one","ok",{enabled:true,active:true,healthy:true}),{...base,kind:"shield-result",status:"ok",shield:{enabled:true,active:true,healthy:true}});
 assert.deepEqual(shieldResult("one","revoked",{secret:true}),{...base,kind:"shield-result",status:"revoked"});
 assert.equal(shieldAccess("one",true).connected,true);
});
test("no configuration without explicit local grant and approval; correlate one request and reject replay",()=>{
 let time=100000;const gate=createShieldGate(()=>time);
 const status=id=>({kind:"shield-status",requestId:id});
 const toggle=(id,enabled=true)=>({kind:"shield-set-enabled",requestId:id,enabled});
 assert.deepEqual(gate.request(toggle("a")),{kind:"reply",requestId:"a",status:"permission-required"});
 assert.equal(gate.approve(),null);
 gate.setGranted(true);
 assert.equal(gate.request(toggle("a")),null);
 assert.deepEqual(gate.request(status("b")),{kind:"read",requestId:"b"});
 assert.equal(gate.request(toggle("c")).status,"busy");
 assert.equal(gate.complete("wrong"),false);
 assert.equal(gate.complete("b"),true);
 assert.equal(gate.request(status("d")).status,"busy");
 assert.equal(gate.request(toggle("e")).kind,"review");
 assert.equal(gate.request(toggle("f")).status,"busy");
 assert.deepEqual(gate.approve(),{kind:"write",requestId:"e",enabled:true});
 assert.equal(gate.approve(),null);
 assert.equal(gate.complete("e"),true);
 assert.equal(gate.request(toggle("g")).status,"busy");
 time+=5000;assert.equal(gate.request(toggle("h",false)).kind,"review");
 assert.equal(gate.decline().status,"declined");
 assert.equal(gate.approve(),null);
});
test("withdrawal, expiry, cancel, stale in-flight result and quota do not grant authority",()=>{
 let time=1;const gate=createShieldGate(()=>time);gate.setGranted(true);
 const req=id=>({kind:"shield-set-enabled",requestId:id,enabled:false});
 gate.request(req("a"));assert.equal(gate.setGranted(false).status,"revoked");
 assert.equal(gate.approve(),null);gate.setGranted(true);time+=5000;
 gate.request(req("b"));time+=SHIELD_REVIEW_MS;
 assert.equal(gate.approve().status,"expired");
 gate.request(req("c"));assert.equal(gate.request({kind:"shield-cancel",requestId:"wrong"}),null);
 assert.equal(gate.request({kind:"shield-cancel",requestId:"c"}).status,"declined");
 time+=5000;gate.request(req("d"));assert.equal(gate.approve().kind,"write");
 gate.setGranted(false);gate.setGranted(true);assert.equal(gate.complete("d"),false);
 const limited=createShieldGate(()=>0);
 for(let i=0;i<SHIELD_REQUEST_LIMIT;i++)assert.equal(limited.request(req("r"+i)).status,"permission-required");
 assert.equal(limited.request(req("overflow")),null);
});
test("worker adapter admits only packaged top-level companion and minimizes all outputs",async()=>{
 const runtime={id:"test",getURL:name=>"chrome-extension://test/"+name};
 const sender={id:"test",url:runtime.getURL("hub-preview.html"),origin:"chrome-extension://test",frameId:0,tab:{incognito:false}};
 const calls=[];
 const service=async request=>{calls.push(request);return {shield:{enabled:true,active:true,error:null,domains:["sensitive.example"],exceptions:["another.example"],selected:42}};};
 assert.equal(isCompanionShieldSender(sender,runtime),true);
 for(const s of [{...sender,id:"other"},{...sender,url:runtime.getURL("popup.html")},{...sender,url:"https://superior-mi-hub.onrender.com/mini-desktop"},{...sender,origin:"null"},{...sender,frameId:1},{...sender,tab:{incognito:true}},{...sender,frameId:undefined}]){
  assert.deepEqual(await companionShield({type:"companion.shield.status"},s,runtime,service),{error:"Unauthorized sender"});
 }
 assert.deepEqual(await companionShield({type:"companion.shield.status"},{...sender,frameId:undefined,tab:undefined},runtime,service),{shield:{enabled:true,active:true,healthy:true}});
 assert.deepEqual(await companionShield({type:"companion.shield.setEnabled",enabled:true},sender,runtime,service),{shield:{enabled:true,active:true,healthy:true}});
 for(const msg of [{type:"companion.shield.setEnabled",enabled:"true"},{type:"companion.shield.setEnabled",enabled:true,operation:{action:"importDomains"}},{type:"companion.shield.status",secret:true},{type:"shield.configure",operation:{action:"enabled",value:true}}]){
  assert.deepEqual(await companionShield(msg,sender,runtime,service),{error:"Invalid Shield request"});
 }
 assert.deepEqual(calls,[{type:"shield.status"},{type:"shield.configure",operation:{action:"enabled",value:true}}]);
 assert.deepEqual(await companionShield({type:"companion.shield.status"},sender,runtime,async()=>{throw Error("sensitive");}),{error:"Shield unavailable"});
});
