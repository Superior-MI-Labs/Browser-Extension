import test from "node:test";
import assert from "node:assert/strict";
import {registerAccountInstallationWorker,QUALIFICATION_EXPIRY_ALARM} from "../qualification/account-installation-worker.js";
import {ACCOUNT_SESSION_KEY} from "../qualification/account-session.js";

const origin="chrome-extension://fixture-example";
const sender={id:"fixture-example",url:origin+"/fixture.html",origin};
const verified={status:"ok",authenticated:true,deviceEnrolled:false,browserBridge:"not-connected"};
const TOKEN="fixture.header.signature";
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
const event=()=>({listener:null,addListener(fn){this.listener=fn},emit(value){return this.listener(value)}});
function build({provider,failRestriction=false}={}){
 let prepared=false,permission=true,clock=1000000,restrictionCalls=0;
 const saved={},alarms=new Map();
 const sessionStorage={
  async setAccessLevel(options){restrictionCalls++;assert.deepEqual(options,{accessLevel:"TRUSTED_CONTEXTS"});if(failRestriction)throw Error("blocked")},
  async get(key){return {[key]:structuredClone(saved[key])}},
  async set(values){Object.assign(saved,structuredClone(values))},
  async remove(key){delete saved[key]}
 };
 const browser={
  runtime:{id:sender.id,getURL:path=>origin+"/"+path,onMessage:event()},
  storage:{session:sessionStorage},
  permissions:{contains:async spec=>{assert.deepEqual(spec,{permissions:["storage","alarms"]});return permission},onRemoved:event()},
  alarms:{create:async (name,options)=>alarms.set(name,options.when),clear:async name=>alarms.delete(name),onAlarm:event()}
 };
 const credential=()=>({accessToken:TOKEN,expiresAt:clock+300000,result:verified});
 const installation={
  status:async()=>({status:prepared?"prepared":"not-prepared",deviceEnrolled:false,remoteAccess:false}),
  prepare:async()=>{prepared=true;return installation.status()}
 };
 registerAccountInstallationWorker({
  browser,provider:provider??{authenticate:async()=>credential(),verify:async()=>verified},installation,now:()=>clock
 });
 function call(msg,from=sender){
  return new Promise(resolve=>{
   if(browser.runtime.onMessage.listener(msg,from,resolve)===false)resolve(null);
  });
 }
 return {browser,call,saved,alarms,credential,
  restrictionCalls:()=>restrictionCalls,advance:ms=>{clock+=ms},
  revoke:()=>{permission=false;browser.permissions.onRemoved.emit({permissions:["alarms"]})}};
}
const call=(f,op)=>f.call({op});
test("one fixed worker dispatcher rejects cross-surface and arbitrary argument requests",async()=>{
 const f=build();
 for(const msg of [{op:"signIn",url:"https://other.invalid"},{op:"__proto__"},{op:"execute"},{op:"prepareInstallation",id:"claimed"},[],null])assert.equal(await f.call(msg),null);
 for(const from of [{...sender,url:origin+"/popup.html"},{...sender,id:"other"},{...sender,origin:"https://other.invalid"}])assert.equal(await f.call({op:"signIn"},from),null);
 assert.equal((await call(f,"status")).state.status,"signed-out");
 assert.deepEqual(await call(f,"prepareInstallation"),{ok:true,incarnation:(await call(f,"status")).incarnation,state:{status:"prepared",deviceEnrolled:false,remoteAccess:false}});
 const signed=await call(f,"signIn");
 assert.equal(signed.state.status,"signed-in");assert.equal(signed.state.deviceEnrolled,false);
 assert.equal(signed.state.remoteAccess,false);assert.ok(!JSON.stringify(signed).includes(TOKEN));
 assert.equal(f.restrictionCalls(),1);
 await call(f,"signOut");
 assert.equal(f.saved[ACCOUNT_SESSION_KEY],undefined);
 assert.equal((await call(f,"installationStatus")).state.status,"prepared");
});
test("interactive account operation does not block local preparation; logout fences late results",async()=>{
 const started=deferred(),gate=deferred(),f=build({provider:{
  authenticate:async()=>{started.resolve();return gate.promise},verify:async()=>verified
 }});
 const pending=call(f,"signIn");await started.promise;
 assert.equal((await call(f,"prepareInstallation")).state.status,"prepared");
 assert.equal((await call(f,"status")).state.status,"signed-out");
 assert.equal((await call(f,"signOut")).ok,true);
 gate.resolve(f.credential());
 assert.equal((await pending).ok,false);
 assert.equal((await call(f,"status")).state.status,"signed-out");
 assert.equal(f.saved[ACCOUNT_SESSION_KEY],undefined);
});
test("alarm expiry and required permission removal clear account only",async()=>{
 const f=build();
 await call(f,"prepareInstallation");
 await call(f,"signIn");assert.ok(f.alarms.has(QUALIFICATION_EXPIRY_ALARM));
 f.advance(300000);f.browser.alarms.onAlarm.emit({name:QUALIFICATION_EXPIRY_ALARM});
 assert.equal((await call(f,"status")).state.status,"signed-out");
 assert.equal(f.saved[ACCOUNT_SESSION_KEY],undefined);
 await call(f,"signIn");
 f.revoke();
 assert.equal((await call(f,"status")).state.status,"signed-out");
 assert.equal((await call(f,"installationStatus")).state.status,"prepared");
 assert.equal(f.saved[ACCOUNT_SESSION_KEY],undefined);
});
test("session storage restriction failure prevents any operations",async()=>{
 const f=build({failRestriction:true});
 for(const op of ["status","signIn","prepareInstallation","signOut"]){
  const result=await call(f,op);assert.equal(result.ok,false);assert.deepEqual(Object.keys(result).sort(),["incarnation","ok"]);
 }
 assert.deepEqual(f.saved,{});
});
