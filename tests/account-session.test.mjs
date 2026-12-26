import test from "node:test";
import assert from "node:assert/strict";
import {createAccountSession,ACCOUNT_SESSION_KEY} from "../qualification/account-session.js";
const ok={status:"ok",authenticated:true,deviceEnrolled:false,browserBridge:"not-connected"},token="fixture.header.signature";
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
function fixture(){
 let time=1000000,allowed=true,stored={},verifyResult=ok,expiry=null;
 const storage={get:async key=>({[key]:stored[key]}),set:async v=>Object.assign(stored,structuredClone(v)),remove:async key=>{delete stored[key];}};
 const config={storage,hasPermission:async()=>allowed,authenticate:async()=>({accessToken:token,expiresAt:time+300000,result:ok}),verify:async()=>verifyResult,now:()=>time,onExpiry:async at=>{expiry=at}};
 return {config,session:createAccountSession(config),storage,advance:n=>{time+=n},revoke:()=>{allowed=false},deny:()=>{verifyResult={...ok,authenticated:false}},expiry:()=>expiry,stored:()=>stored};
}
test("worker recreation requires fresh verification, exposes only safe status, expires and erases",async()=>{
 const f=fixture(),s=await f.session.signIn();
 assert.deepEqual(s,{status:"signed-in",busy:false,verifiedAt:1000000,expiresAt:1300000,deviceEnrolled:false,remoteAccess:false});
 assert.equal(f.expiry(),1300000);assert.ok(!JSON.stringify(s).includes(token));
 const restarted=createAccountSession(f.config);
 assert.deepEqual(await restarted.status(),{status:"verification-required",busy:false,verifiedAt:null,expiresAt:1300000,deviceEnrolled:false,remoteAccess:false});
 f.advance(1000);assert.equal((await restarted.recheck()).verifiedAt,1001000);
 assert.equal((await restarted.status()).expiresAt,1300000);
 f.advance(299000);assert.equal((await restarted.status()).status,"signed-out");assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);assert.equal(f.expiry(),null);
});
test("signout, permission revocation and failed revalidation erase the session",async()=>{
 const f=fixture();await f.session.signIn();await f.session.signOut();assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 await f.session.signIn();f.deny();await assert.rejects(f.session.recheck());assert.equal((await f.session.status()).status,"signed-out");
 await f.session.signIn();f.revoke();assert.equal((await f.session.status()).status,"signed-out");assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
});
test("cancel and signout invalidate late authentication; concurrent starts are refused",async()=>{
 for(const method of ["cancel","signOut"]){
  const f=fixture(),gate=deferred(),started=deferred(),session=createAccountSession({...f.config,authenticate:async()=>{started.resolve();return gate.promise}});
  const attempt=session.signIn();const rejection=assert.rejects(attempt,{code:"cancelled"});await started.promise;
  assert.throws(()=>session.signIn(),/already running/);await session[method]();
  gate.resolve({accessToken:token,expiresAt:1300000,result:ok});await rejection;
  assert.equal((await session.status()).status,"signed-out");assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 }
});
test("logout during storage commit cannot resurrect credential",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();
 const session=createAccountSession({...f.config,storage:{...f.storage,set:async v=>{if(v[ACCOUNT_SESSION_KEY]?.accessToken){started.resolve();await gate.promise;}await f.storage.set(v)}}});
 const attempt=session.signIn(),rejected=assert.rejects(attempt,{code:"cancelled"});await started.promise;
 const logout=session.signOut();gate.resolve();await rejected;await logout;
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
});
test("unverified or malformed credentials never become a session",async()=>{
 for(const c of [{accessToken:token,expiresAt:1300000,result:{...ok,deviceEnrolled:true}},{accessToken:"secret",expiresAt:1300000,result:ok},{accessToken:token,expiresAt:1900001,result:ok}]){
  const f=fixture(),s=createAccountSession({...f.config,authenticate:async()=>c});await assert.rejects(s.signIn());assert.equal((await s.status()).status,"signed-out");
 }
});

test("replacement removes former credential before asynchronous permission and provider checks",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();
 let hold=false;
 const s=createAccountSession({...f.config,hasPermission:async()=>{
  if(hold){started.resolve();await gate.promise;}return true;
 }});
 await s.signIn();hold=true;
 const attempt=s.signIn();await started.promise;
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 const status=await s.status();assert.equal(status.status,"signed-out");assert.equal(status.busy,true);
 hold=false;gate.resolve();assert.equal((await attempt).status,"signed-in");
});
test("a status read begun before logout does not return the old signed-in state",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();
 let hold=false;
 const s=createAccountSession({...f.config,hasPermission:async()=>{
  if(hold){started.resolve();await gate.promise;}return true;
 }});
 await s.signIn();hold=true;
 const read=s.status();await started.promise;
 const logout=s.signOut();hold=false;gate.resolve();
 assert.equal((await read).status,"signed-out");
 assert.equal((await logout).status,"signed-out");
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
});
test("cancelled revalidation cannot retain the previous credential or accept a late result",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();
 const s=createAccountSession({...f.config,verify:async()=>{started.resolve();return gate.promise}});
 await s.signIn();
 const attempt=s.recheck(),rejected=assert.rejects(attempt,{code:"cancelled"});await started.promise;
 assert.equal((await s.cancel()).status,"signed-out");
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 gate.resolve(ok);await rejected;
 assert.equal((await s.status()).status,"signed-out");
});
test("observed expiry during a pending recheck invalidates it and removes the credential",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();
 const s=createAccountSession({...f.config,verify:async()=>{started.resolve();return gate.promise}});
 await s.signIn();
 const attempt=s.recheck(),rejected=assert.rejects(attempt,{code:"cancelled"});await started.promise;
 f.advance(300000);
 assert.equal((await s.status()).status,"signed-out");
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 gate.resolve(ok);await rejected;assert.equal(f.expiry(),null);
});
test("permission loss during alarm scheduling denies the commit",async()=>{
 const f=fixture();
 const s=createAccountSession({...f.config,onExpiry:async at=>{if(at!==null)f.revoke()}});
 await assert.rejects(s.signIn());
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 assert.equal((await s.status()).status,"signed-out");
});

test("failed credential cleanup denies status and blocks replacement until cleanup succeeds",async()=>{
 const f=fixture();let fail=false,starts=0;
 const session=createAccountSession({...f.config,
  storage:{...f.storage,remove:async key=>{if(fail)throw Error("storage unavailable");await f.storage.remove(key);}},
  authenticate:async()=>{starts++;return f.config.authenticate();}
 });
 await session.signIn();fail=true;
 await assert.rejects(session.signOut(),/storage unavailable/);
 assert.deepEqual(f.stored()[ACCOUNT_SESSION_KEY],{invalidated:true}); // No credential remains even when removal fails.
 await assert.rejects(session.status(),/storage unavailable/);
 await assert.rejects(session.signIn(),/storage unavailable/);
 assert.equal(starts,1);
 fail=false;assert.equal((await session.status()).status,"signed-out");
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 assert.equal((await session.signIn()).status,"signed-in");assert.equal(starts,2);
});
test("failed expiry cleanup never reports a prior credential as usable in the same worker",async()=>{
 const f=fixture();let fail=false;
 const session=createAccountSession({...f.config,onExpiry:async at=>{if(at===null&&fail)throw Error("alarm unavailable");}});
 await session.signIn();fail=true;
 await assert.rejects(session.signOut(),/alarm unavailable/);
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 await assert.rejects(session.status(),/alarm unavailable/);
 fail=false;assert.equal((await session.status()).status,"signed-out");
});
test("a replacement account is not exposed before its independent verification; no credential or authority leaks",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();let second=false;
 const session=createAccountSession({...f.config,authenticate:async()=>{
  if(!second)return f.config.authenticate();
  started.resolve();return gate.promise;
 }});
 await session.signIn();second=true;
 const pending=session.signIn();await started.promise;
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 const interim=await session.status();assert.equal(interim.status,"signed-out");assert.equal(interim.busy,true);
 gate.resolve({accessToken:"second.fixture.signature",expiresAt:1300000,result:{...ok,principal:"synthetic",roles:["owner"],remoteAccess:true}});
 const state=await pending;assert.equal(state.status,"signed-in");
 assert.equal(state.remoteAccess,false);assert.equal(state.deviceEnrolled,false);
 assert.deepEqual(Object.keys(state).sort(),["busy","deviceEnrolled","expiresAt","remoteAccess","status","verifiedAt"]);
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY].accessToken,"second.fixture.signature");
});
test("cancellation does not open a second concurrent provider flow before the first settles",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();
 const session=createAccountSession({...f.config,authenticate:async()=>{started.resolve();return gate.promise;}});
 const attempt=session.signIn(),rejected=assert.rejects(attempt,{code:"cancelled"});await started.promise;
 const state=await session.cancel();assert.equal(state.status,"signed-out");
 assert.throws(()=>session.signIn(),/already running/);
 gate.resolve({accessToken:token,expiresAt:1300000,result:ok});await rejected;
 assert.equal((await session.status()).status,"signed-out");
});

test("durable invalidation survives worker death when physical removal fails",async()=>{
 const f=fixture();let removeFails=false,verified=0;
 const config={...f.config,
  storage:{...f.storage,remove:async key=>{if(removeFails)throw Error("storage unavailable");await f.storage.remove(key);}},
  verify:async()=>{verified++;return ok;}
 };
 const session=createAccountSession(config);
 await session.signIn();removeFails=true;
 await assert.rejects(session.signOut(),/storage unavailable/);
 assert.deepEqual(f.stored()[ACCOUNT_SESSION_KEY],{invalidated:true});
 const restarted=createAccountSession(config);
 await assert.rejects(restarted.status(),/storage unavailable/);
 await assert.rejects(restarted.recheck(),/storage unavailable/);
 assert.equal(verified,0);
 removeFails=false;
 assert.equal((await restarted.status()).status,"signed-out");
 assert.equal((await restarted.recheck()).status,"signed-out");
 assert.equal(verified,0);
});

test("credential removal independently succeeds when tombstone write fails",async()=>{
 const f=fixture();
 const session=createAccountSession({...f.config,storage:{...f.storage,
  set:async v=>{if(v[ACCOUNT_SESSION_KEY]?.invalidated)throw Error("write unavailable");await f.storage.set(v);}
 }});
 await session.signIn();
 assert.equal((await session.signOut()).status,"signed-out");
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 assert.equal((await createAccountSession(f.config).status()).status,"signed-out");
});

test("total storage failure is not acknowledged and a fresh worker does not trust the old receipt",async()=>{
 const f=fixture();let fail=false,verified=0;
 const config={...f.config,storage:{...f.storage,
  set:async v=>{if(fail)throw Error("write unavailable");await f.storage.set(v);},
  remove:async key=>{if(fail)throw Error("remove unavailable");await f.storage.remove(key);}
 },verify:async()=>{verified++;return { ...ok,authenticated:false };}};
 const session=createAccountSession(config);await session.signIn();fail=true;
 await assert.rejects(session.signOut(),/remove unavailable/);
 await assert.rejects(session.status(),/remove unavailable/);
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY].accessToken,token);
 // No durable logout could be recorded. A passive read cannot claim a
 // signed-in account, and no provider call occurs until explicit recheck.
 const restarted=createAccountSession(config);
 const status=await restarted.status();
 assert.equal(status.status,"verification-required");
 assert.equal(status.verifiedAt,null);
 assert.ok(!JSON.stringify(status).includes(token));
 assert.equal(verified,0);
 fail=false;
 await assert.rejects(restarted.recheck(),/Account no longer verified/);
 assert.equal(verified,1);
 assert.equal((await restarted.status()).status,"signed-out");
});

test("fresh worker requires online verification and denies expired or revoked credentials",async()=>{
 const f=fixture();let calls=0;
 await f.session.signIn();
 const restarted=createAccountSession({...f.config,verify:async()=>{calls++;throw Error("provider unavailable");}});
 assert.equal((await restarted.status()).status,"verification-required");
 assert.equal(calls,0);
 await assert.rejects(restarted.recheck(),/provider unavailable/);
 assert.equal(calls,1);
 assert.equal((await restarted.status()).status,"signed-out");
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 await f.session.signIn();f.advance(300000);
 const expired=createAccountSession({...f.config,verify:async()=>{calls++;return ok;}});
 assert.equal((await expired.status()).status,"signed-out");
 assert.equal((await expired.recheck()).status,"signed-out");
 assert.equal(calls,1);
});

test("a changed stored record does not inherit another credential's verification",async()=>{
 const f=fixture();await f.session.signIn();
 const original=structuredClone(f.stored()[ACCOUNT_SESSION_KEY]);
 await f.storage.set({[ACCOUNT_SESSION_KEY]:{...original,accessToken:"other.fixture.signature"}});
 const state=await f.session.status();
 assert.equal(state.status,"verification-required");
 assert.equal(state.verifiedAt,null);
 assert.equal(state.remoteAccess,false);
 await f.storage.set({[ACCOUNT_SESSION_KEY]:original});
 assert.equal((await f.session.status()).status,"verification-required");
});

test("storage or permission inspection failure discards local verification",async()=>{
 for(const failing of ["get","permission"]){
  const f=fixture();let fail=false;
  const config={...f.config,storage:{...f.storage,get:async key=>{
   if(fail&&failing==="get")throw Error("inspection unavailable");return f.storage.get(key);
  }},hasPermission:async()=>{if(fail&&failing==="permission")throw Error("inspection unavailable");return true;}};
  const session=createAccountSession(config);await session.signIn();fail=true;
  await assert.rejects(session.status(),/inspection unavailable/);fail=false;
  assert.equal((await session.status()).status,"verification-required");
  assert.equal((await session.recheck()).status,"signed-in");
 }
});

test("credential is not persisted while alarm scheduling is pending",async()=>{
 const f=fixture(),gate=deferred(),started=deferred();
 const session=createAccountSession({...f.config,onExpiry:async at=>{if(at!==null){started.resolve();await gate.promise;}}});
 const attempt=session.signIn(),rejected=assert.rejects(attempt,{code:"cancelled"});
 await started.promise;
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 const restarted=createAccountSession(f.config);
 assert.equal((await restarted.status()).status,"signed-out");
 const logout=session.signOut();gate.resolve();await rejected;await logout;
 assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
});

test("mixed or malformed persisted invalidation records cannot be rechecked",async()=>{
 const f=fixture();let calls=0;
 const restarted=createAccountSession({...f.config,verify:async()=>{calls++;return ok;}});
 for(const record of [{invalidated:true,accessToken:token,expiresAt:1300000,verifiedAt:1000000},{accessToken:token,expiresAt:1300000,verifiedAt:1000000,unknown:true},["invalidated"]]){
  await f.storage.set({[ACCOUNT_SESSION_KEY]:record});
  assert.equal((await restarted.recheck()).status,"signed-out");
  assert.equal(f.stored()[ACCOUNT_SESSION_KEY],undefined);
 }
 assert.equal(calls,0);
});
