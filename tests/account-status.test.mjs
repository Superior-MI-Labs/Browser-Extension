import test from "node:test";
import assert from "node:assert/strict";
import {ACCOUNT_CHECK_KEY,normalizeAccountCheck,accountSummary,saveAccountCheck,readAccountSummary,accountExpiryLabel,accountPhase,accountStateLabel,createAccountStatusObserver} from "../extension/account-status.js";
test("diagnostic receipts contain only version, finite outcome and time; no credentials",async()=>{
 const now=Date.now(),r=normalizeAccountCheck({version:"0.4.17",at:now,status:"passed",code:null,accessToken:"secret"},"0.4.17",now);
 assert.deepEqual(r,{version:"0.4.17",at:now,status:"passed",code:null});
 assert.match(accountSummary(r,"0.4.17"),/^Last check: passed/);
 assert.doesNotMatch(accountSummary(r,"0.4.17"),/signed in|secret/i);
 for(const bad of [{...r,code:"secret"},{...r,status:"signed-in"},{...r,at:now+1},{...r,version:"0.4.16"},{...r,status:"failed",code:"raw provider secret"}])assert.equal(normalizeAccountCheck(bad,"0.4.17",now),null);
 let record={};
 const api={runtime:{getManifest:()=>({version:"0.4.17"})},storage:{session:{set:async v=>{record=v},get:async()=>record}}};
 assert.equal(await readAccountSummary(api),"No completed account check this session.");
 await saveAccountCheck("failed","metadata_unavailable",api);
 assert.match(await readAccountSummary(api),/metadata_unavailable/);
 assert.deepEqual(Object.keys(record[ACCOUNT_CHECK_KEY]).sort(),["at","code","status","version"]);
 await assert.rejects(saveAccountCheck("failed","secret",api));
});

test("expiry guidance uses the projected active session and never implies persistence",()=>{
 const now=1000000,a={status:"signed-in",expiresAt:now+300000,accessToken:"synthetic-secret"};
 assert.match(accountExpiryLabel(a,now),/^Expires: .+ · ends on browser restart\. No automatic renewal\.$/);
 assert.doesNotMatch(accountExpiryLabel(a,now),/synthetic-secret/);
 for(const state of [null,{...a,status:"signed-out"},{...a,expiresAt:now},{...a,expiresAt:Infinity},{...a,expiresAt:"1300000"}]){
  assert.match(accountExpiryLabel(state,now),/expire automatically.*browser restart/);
  assert.doesNotMatch(accountExpiryLabel(state,now),/^Expires:/);
 }
});

test("shared account phase distinguishes a finite live projection from expired or unavailable state",()=>{
 const now=1000000,active={status:"signed-in",expiresAt:now+300000,verifiedAt:now};
 assert.equal(accountPhase(active,now),"signed-in");
 assert.equal(accountPhase(active,active.expiresAt),"signed-out");
 assert.equal(accountPhase({status:"signed-out",busy:true},now),"checking");
 for(const invalid of [null,{}, {...active,expiresAt:Infinity},{...active,expiresAt:"1300000"}]){
  assert.equal(accountPhase(invalid,now),"unavailable");
  assert.equal(accountStateLabel(invalid,now),"Account status unavailable.");
 }
});

function clock(){
 let time=1000000,id=0;
 const timers=new Map();
 return {now:()=>time,setTimer:(fn,delay)=>{timers.set(++id,{fn,at:time+delay});return id;},clearTimer:key=>timers.delete(key),
  advance:(ms,run=true)=>{time+=ms;if(run)for(const [key,t] of [...timers])if(t.at<=time){timers.delete(key);t.fn();}},timers};
}
const projection=(expiresAt,busy=false)=>({status:"signed-in",expiresAt,verifiedAt:1000000,busy});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
test("known expiry immediately clears the signed-in presentation even when the worker read is pending",async()=>{
 const c=clock(),seen=[],pending=deferred(),active=projection(c.now()+3000);let reads=0;
 const observer=createAccountStatusObserver((p,t)=>seen.push(accountPhase(p,t)),{...c,read:()=>++reads===1?Promise.resolve(active):pending.promise});
 await observer.refresh();assert.deepEqual(seen,["signed-in"]);assert.equal(c.timers.size,1);
 c.advance(3000);assert.equal(seen.at(-1),"signed-out");assert.equal(reads,2);assert.equal(c.timers.size,0);
 pending.reject(Error("worker unavailable"));await Promise.resolve();await Promise.resolve();
 assert.equal(seen.at(-1),"unavailable");assert.equal(c.timers.size,0);observer.stop();
});
test("resume after a delayed timer reconciles an expired projection and ignores older reads",async()=>{
 const c=clock(),seen=[],first=deferred(),second=deferred(),active=projection(c.now()+1000);let reads=0;
 const observer=createAccountStatusObserver((p,t)=>seen.push(accountPhase(p,t)),{...c,read:()=>[Promise.resolve(active),first.promise,second.promise][reads++]});
 await observer.refresh();c.advance(3000,false);
 const old=observer.refresh();assert.equal(seen.at(-1),"signed-out");assert.equal(c.timers.size,0);
 const recent=observer.refresh();second.resolve({status:"signed-out",busy:false});await recent;
 first.resolve(projection(c.now()+50000));await old;
 assert.equal(seen.at(-1),"signed-out");assert.equal(c.timers.size,0);
 observer.stop();
});
test("replacement projection replaces the deadline; stopping cancels timers and pending responses",async()=>{
 const c=clock(),seen=[],pending=deferred();let reads=0;
 const observer=createAccountStatusObserver((p,t)=>seen.push(accountPhase(p,t)),{...c,read:()=>[Promise.resolve(projection(c.now()+1000)),Promise.resolve(projection(c.now()+10000)),pending.promise][reads++]});
 await observer.refresh();await observer.refresh();assert.equal(c.timers.size,1);
 c.advance(1500);assert.equal(seen.at(-1),"signed-in");assert.equal(reads,2);
 const late=observer.refresh();observer.stop();assert.equal(c.timers.size,0);
 pending.resolve({status:"signed-out"});await late;assert.equal(seen.at(-1),"signed-in");
});
