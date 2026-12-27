// Synthetic worker-account lifecycle; never a live OAuth or authority test.
import test from "node:test";
import assert from "node:assert/strict";
import {createPersonalAccountSession,PERSONAL_ACCOUNT_SESSION_KEY,ACCOUNT_SESSION_KEY} from "../qualification/account-session.js";

const issuer="https://identity.example.invalid",token="fixture.header.signature";
const receipt=subject=>({version:1,status:"ok",authenticated:true,issuer,subject,deviceEnrolled:false,browserBridge:"not-connected"});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}};
function fixture(){
 let now=1000000,selected="user_a",allowed=true,verification=null;
 const records={};
 const storage={get:async key=>({[key]:structuredClone(records[key])}),set:async v=>Object.assign(records,structuredClone(v)),remove:async key=>{delete records[key]}};
 const options={issuer,storage,now:()=>now,hasPermission:async()=>allowed,authenticate:async()=>({accessToken:token,expiresAt:now+300000,result:receipt(selected)}),verify:async()=>verification??receipt(selected)};
 return {options,records,session:createPersonalAccountSession(options),choose:id=>{selected=id},verifyWith:value=>{verification=value},advance:ms=>{now+=ms},revoke:()=>{allowed=false}};
}

test("verified subject is private, not an identity claim from an old boolean or UI",async()=>{
 const f=fixture();
 const state=await f.session.signIn(),lease=await f.session.acquireScope();
 assert.equal(state.status,"signed-in");
 assert.deepEqual(lease,{issuer,subject:"user_a"});
 assert.equal(Object.isFrozen(lease),true);
 assert.equal(f.session.scopeIsCurrent(lease),true);
 assert.equal(f.session.scopeIsCurrent({...lease}),false);
 assert.equal(JSON.stringify(state).includes("user_a"),false);
 assert.equal(JSON.stringify(state).includes(token),false);
 assert.equal(f.records[ACCOUNT_SESSION_KEY],undefined);
 assert.equal(f.records[PERSONAL_ACCOUNT_SESSION_KEY].subject,"user_a");
});

test("switching blocks the old scope before the provider returns",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();
 let first=true;
 const s=createPersonalAccountSession({...f.options,authenticate:async()=>{
  if(first){first=false;return f.options.authenticate()}
  started.resolve();return gate.promise;
 }});
 await s.signIn();const a=await s.acquireScope();
 f.choose("user_b");const switching=s.signIn();await started.promise;
 assert.equal(s.scopeIsCurrent(a),false);
 assert.equal(await s.acquireScope(),null);
 gate.resolve(await f.options.authenticate());await switching;
 const b=await s.acquireScope();
 assert.equal(b.subject,"user_b");assert.equal(s.scopeIsCurrent(b),true);
 assert.equal(s.scopeIsCurrent(a),false);
 await s.signOut();assert.equal(s.scopeIsCurrent(b),false);assert.equal(await s.acquireScope(),null);
});

test("worker restart exposes no private scope until an independently matching recheck",async()=>{
 const f=fixture();await f.session.signIn();const old=await f.session.acquireScope();
 const restarted=createPersonalAccountSession(f.options);
 assert.equal((await restarted.status()).status,"verification-required");
 assert.equal(await restarted.acquireScope(),null);
 assert.equal(restarted.scopeIsCurrent(old),false);
 await restarted.recheck();assert.equal((await restarted.acquireScope()).subject,"user_a");
 f.choose("user_b");await assert.rejects(restarted.recheck(),/no longer verified/);
 assert.equal(await restarted.acquireScope(),null);
 assert.equal(f.records[PERSONAL_ACCOUNT_SESSION_KEY],undefined);
});

test("boolean/case receipt, different issuer, invalid subject, extra authority or organization cannot sign in",async()=>{
 for(const result of [
  {status:"ok",authenticated:true,deviceEnrolled:false,browserBridge:"not-connected"},
  {...receipt("user_a"),case:"a"},
  {...receipt("user_a"),issuer:"https://other.example.invalid"},
  receipt(""),receipt("emerson@example.invalid"),receipt("a/b"),
  {...receipt("user_a"),organization:"org_a"}, {...receipt("user_a"),deviceEnrolled:true},
  {...receipt("user_a"),browserBridge:"connected"}, {...receipt("user_a"),remoteAccess:true}
 ]){
  const f=fixture();const s=createPersonalAccountSession({...f.options,authenticate:async()=>({...await f.options.authenticate(),result})});
  await assert.rejects(s.signIn());assert.equal(await s.acquireScope(),null);
  assert.equal(f.records[PERSONAL_ACCOUNT_SESSION_KEY],undefined);
 }
});

test("expiry, storage change and observed grant denial invalidate previous scopes",async()=>{
 for(const action of ["expiry","changed","revoked"]){
  const f=fixture();await f.session.signIn();const a=await f.session.acquireScope();
  if(action==="expiry"){f.advance(300000);assert.equal(f.session.scopeIsCurrent(a),false)}
  if(action==="changed")f.records[PERSONAL_ACCOUNT_SESSION_KEY].subject="user_b";
  if(action==="revoked")f.revoke();
  assert.equal(await f.session.acquireScope(),null);
  assert.equal(f.session.scopeIsCurrent(a),false);
 }
});

test("cancelled account change never creates an account scope",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();
 const s=createPersonalAccountSession({...f.options,authenticate:async()=>{started.resolve();return gate.promise}});
 const work=s.signIn(),rejection=assert.rejects(work,{code:"cancelled"});await started.promise;
 await s.cancel();gate.resolve(await f.options.authenticate());await rejection;
 assert.equal(await s.acquireScope(),null);
 assert.equal(f.records[PERSONAL_ACCOUNT_SESSION_KEY],undefined);
});

test("only a valid fixed HTTPS issuer may be configured",()=>{
 const f=fixture();
 for(const bad of [undefined,"http://identity.example.invalid","https://identity.example.invalid/","https://identity.example.invalid/path","https://a:b@identity.example.invalid","https://identity.example.invalid?x=1"])
  assert.throws(()=>createPersonalAccountSession({...f.options,issuer:bad}),/Invalid pinned issuer/);
});
