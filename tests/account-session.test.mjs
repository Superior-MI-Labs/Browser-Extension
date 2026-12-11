import test from "node:test";
import assert from "node:assert/strict";
import {createAccountSession,ACCOUNT_SESSION_KEY} from "../extension/account-session.js";
const ok={status:"ok",authenticated:true,deviceEnrolled:false,browserBridge:"not-connected"},token="fixture.header.signature";
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
function fixture(){
 let time=1000000,allowed=true,stored={},verifyResult=ok,expiry=null;
 const storage={get:async key=>({[key]:stored[key]}),set:async v=>Object.assign(stored,structuredClone(v)),remove:async key=>{delete stored[key];}};
 const config={storage,hasPermission:async()=>allowed,authenticate:async()=>({accessToken:token,expiresAt:time+300000,result:ok}),verify:async()=>verifyResult,now:()=>time,onExpiry:async at=>{expiry=at}};
 return {config,session:createAccountSession(config),storage,advance:n=>{time+=n},revoke:()=>{allowed=false},deny:()=>{verifyResult={...ok,authenticated:false}},expiry:()=>expiry,stored:()=>stored};
}
test("session survives worker recreation, exposes only safe status, expires and erases",async()=>{
 const f=fixture(),s=await f.session.signIn();
 assert.deepEqual(s,{status:"signed-in",busy:false,verifiedAt:1000000,expiresAt:1300000,deviceEnrolled:false,remoteAccess:false});
 assert.equal(f.expiry(),1300000);assert.ok(!JSON.stringify(s).includes(token));
 const restarted=createAccountSession(f.config);assert.deepEqual(await restarted.status(),s);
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
 const session=createAccountSession({...f.config,storage:{...f.storage,set:async v=>{started.resolve();await gate.promise;await f.storage.set(v)}}});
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
