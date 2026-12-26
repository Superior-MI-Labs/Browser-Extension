import test from "node:test";
import assert from "node:assert/strict";
import {prepareRebuildAccountCheck} from "../qualification/rebuild-account-check.js";
import {FIXTURE_ID,FIXTURE_CLIENT,FIXTURE_ISSUER,FIXTURE_RESOURCE,redirectFor} from "../qualification/oauth-transaction.js";
const redirect=redirectFor(FIXTURE_ID),metadata=new URL("/.well-known/oauth-protected-resource"+new URL(FIXTURE_RESOURCE).pathname,FIXTURE_RESOURCE).href;
const token="fixture.account.token",now=1700000000000;
function setup({subjectCase="a",metadataPatch={},oppositeStatus=403,bothAllowed=false,genericDenial=false,invalidReceipt=false,invalidMismatch={},challenge=false}={}){
 const seen=[];
 const fetchImpl=async(url,opts)=>{
  seen.push({url,authorization:opts.headers.authorization});
  assert.equal(opts.redirect,"error");assert.equal(opts.credentials,"omit");assert.equal(opts.referrerPolicy,"no-referrer");
  if(url===metadata){
   assert.equal(opts.headers.authorization,undefined);
   return Response.json({resource:FIXTURE_RESOURCE,authorization_servers:[FIXTURE_ISSUER],scopes_supported:["openid"],bearer_methods_supported:["header"],smi_rebuild_qualification:{version:2,client_id:FIXTURE_CLIENT,redirect_uri:redirect,cases:["a","b"],expires_at:now+60000,...metadataPatch}});
  }
  if(url===FIXTURE_ISSUER+"/oauth2/token")return Response.json({access_token:token,expires_in:300,token_type:"Bearer"});
  assert.equal(opts.headers.authorization,"Bearer "+token);
  const label=url.split("/").at(-1);
  if(label===subjectCase||bothAllowed)return Response.json({status:"ok",authenticated:true,case:invalidReceipt?"other":label,deviceEnrolled:false,browserBridge:"not-connected"});
  return Response.json(genericDenial||oppositeStatus===401?{error:"invalid_token"}:{error:"case_mismatch",authenticated:true,case:label,deviceEnrolled:false,browserBridge:"not-connected",...invalidMismatch},{status:oppositeStatus,headers:challenge||oppositeStatus===401?{"www-authenticate":'Bearer resource_metadata="'+metadata+'", error="invalid_token"'}:{}});
 };
 const launch=async url=>{
  const state=new URL(url).searchParams.get("state");
  return redirect+"?"+new URLSearchParams({state,code:"synthetic-code",iss:FIXTURE_ISSUER});
 };
 const prepare=()=>prepareRebuildAccountCheck({runtimeId:FIXTURE_ID,actualRedirect:redirect,fetchImpl,now:()=>now});
 return {prepare,launch,seen};
}
test("one credential, two exact diagnostic cases; reciprocal test matrix retains only bounded match receipt",async()=>{
 for(const label of ["a","b"]){
  const f=setup({subjectCase:label}),check=await f.prepare();
  const response=await check.run({expectedCase:label,launch:f.launch});
  assert.deepEqual(response,{matchedCase:label,oppositeDenied:true,deviceEnrolled:false,remoteAccess:false});
  assert.equal(f.seen.length,4);
  assert.deepEqual(f.seen.slice(2).map(x=>x.authorization),["Bearer "+token,"Bearer "+token]);
  assert.ok(!JSON.stringify(response).includes(token));
  await assert.rejects(check.run({expectedCase:label,launch:f.launch}));
 }
});
test("unexpected provider account, both allowed, bad receipt or non-authoritative denial cannot pass",async()=>{
 for(const options of [{subjectCase:"b"},{bothAllowed:true},{oppositeStatus:401},{oppositeStatus:503},{oppositeStatus:404},{oppositeStatus:201},{genericDenial:true},{challenge:true},{invalidReceipt:true},{invalidMismatch:{authenticated:false}},{invalidMismatch:{case:"a"}},{invalidMismatch:{deviceEnrolled:true}},{invalidMismatch:{extra:"unexpected"}}]){
  const f=setup(options);const check=await f.prepare();
  await assert.rejects(check.run({expectedCase:"a",launch:f.launch}));
 }
});
test("changed callback, public client, case list or qualification deadline blocks before provider launch",async()=>{
 for(const metadataPatch of [{version:1},{client_id:"client_legacy"},{redirect_uri:"https://legacy.invalid/callback"},{cases:["a"]},{expires_at:now},{expires_at:now+1800001}]){
  const f=setup({metadataPatch});await assert.rejects(f.prepare());assert.equal(f.seen.length,1);
 }
 await assert.rejects(prepareRebuildAccountCheck({runtimeId:FIXTURE_ID,actualRedirect:redirect+"-bad",fetchImpl:()=>{throw Error("must not fetch")}}));
});

import {prepareStagingRebuildAccountCheck} from "../qualification/rebuild-account-check.js";
import {createStagingPkceTransaction,createPkceTransaction,STAGING_ISSUER,STAGING_RESOURCE} from "../qualification/oauth-transaction.js";
test("explicit staging entrypoint uses only the exact reserved service and verified issuer, with no transport by default",async()=>{
 const config={issuer:STAGING_ISSUER,authorizationEndpoint:STAGING_ISSUER+"/oauth2/authorize",tokenEndpoint:STAGING_ISSUER+"/oauth2/token",resource:STAGING_RESOURCE,clientId:FIXTURE_CLIENT,scope:"openid",redirect};
 await assert.rejects(createPkceTransaction(config,FIXTURE_ID));
 for(const patch of [{resource:FIXTURE_RESOURCE},{resource:"https://openai-plugin.onrender.com/companion"},{issuer:FIXTURE_ISSUER},{clientId:"client_legacy"},{scope:"openid offline_access"}])
  await assert.rejects(createStagingPkceTransaction({...config,...patch},FIXTURE_ID));
 await assert.rejects(prepareStagingRebuildAccountCheck({runtimeId:FIXTURE_ID,actualRedirect:redirect}));
 const tx=await createStagingPkceTransaction(config,FIXTURE_ID),u=new URL(tx.authorizationUrl);
 assert.equal(u.origin,STAGING_ISSUER);assert.equal(u.searchParams.get("resource"),STAGING_RESOURCE);
 assert.equal(u.searchParams.get("client_id"),FIXTURE_CLIENT);assert.equal(u.searchParams.get("redirect_uri"),redirect);
 tx.close();
});
test("staging check synthetic transport asserts both exact cases, no fallback and no credentials in receipt",async()=>{
 const metadata=new URL("/.well-known/oauth-protected-resource"+new URL(STAGING_RESOURCE).pathname,STAGING_RESOURCE).href;
 for(const label of ["a","b"]){
  const seen=[];
  const fetchImpl=async(url,opts)=>{
   seen.push(url);
   assert.equal(opts.redirect,"error");assert.equal(opts.credentials,"omit");
   if(url===metadata)return Response.json({resource:STAGING_RESOURCE,authorization_servers:[STAGING_ISSUER],scopes_supported:["openid"],bearer_methods_supported:["header"],smi_rebuild_qualification:{version:2,client_id:FIXTURE_CLIENT,redirect_uri:redirect,cases:["a","b"],expires_at:now+60000}});
   if(url===STAGING_ISSUER+"/oauth2/token"){
    assert.equal(opts.body.get("resource"),STAGING_RESOURCE);assert.equal(opts.body.get("client_id"),FIXTURE_CLIENT);assert.equal(opts.body.has("client_secret"),false);
    return Response.json({access_token:token,expires_in:300,token_type:"Bearer"});
   }
   assert.equal(opts.headers.authorization,"Bearer "+token);
   const which=url.split("/").at(-1);assert.equal(url,STAGING_RESOURCE+"/"+which);
   if(which===label)return Response.json({status:"ok",authenticated:true,case:which,deviceEnrolled:false,browserBridge:"not-connected"});
   return Response.json({error:"case_mismatch",authenticated:true,case:which,deviceEnrolled:false,browserBridge:"not-connected"},{status:403});
  };
  const check=await prepareStagingRebuildAccountCheck({runtimeId:FIXTURE_ID,actualRedirect:redirect,fetchImpl,now:()=>now});
  const result=await check.run({expectedCase:label,launch:async url=>{
   const u=new URL(url);assert.equal(u.origin,STAGING_ISSUER);assert.equal(u.searchParams.get("resource"),STAGING_RESOURCE);
   return redirect+"?"+new URLSearchParams({state:u.searchParams.get("state"),code:"synthetic-code",iss:STAGING_ISSUER});
  }});
  assert.deepEqual(result,{matchedCase:label,oppositeDenied:true,deviceEnrolled:false,remoteAccess:false});
  assert.deepEqual(seen,[metadata,STAGING_ISSUER+"/oauth2/token",STAGING_RESOURCE+"/"+label,STAGING_RESOURCE+"/"+(label==="a"?"b":"a")]);
 }
 const synthetic=setup();
 await assert.rejects(prepareStagingRebuildAccountCheck({runtimeId:FIXTURE_ID,actualRedirect:redirect,fetchImpl:async()=>Response.json({resource:FIXTURE_RESOURCE,authorization_servers:[FIXTURE_ISSUER]})}));
 const check=await synthetic.prepare();assert.ok(check);
});
