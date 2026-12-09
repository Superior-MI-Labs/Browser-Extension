import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {createPkceTransaction,redirectFor} from "../website/sdk/oauth-preflight.js";
const id="b".repeat(32),redirect=redirectFor(id);
const config={issuer:"https://auth.example.test",authorizationEndpoint:"https://auth.example.test/oauth2/authorize",tokenEndpoint:"https://auth.example.test/oauth2/token",clientId:"public-client",resource:"https://gateway.example.test/companion",scope:"openid companion.echo",redirect};
const result={access_token:"fixture.header.signature",token_type:"bearer",expires_in:300,id_token:"not-an-access-token",refresh_token:"discard-this",scope:config.scope};
const callback=t=>redirect+"?code=fixture&state="+new URL(t.authorizationUrl).searchParams.get("state");
const create=()=>createPkceTransaction(config,id);
test("one-use public token exchange submits exact PKCE fields, never a secret or cookie",async()=>{
 const t=await create();let calls=0;
 const output=await t.exchange(callback(t),{fetchImpl:async(url,opts)=>{
  calls++;
  assert.equal(url,config.tokenEndpoint);
  assert.equal(opts.method,"POST");assert.equal(opts.credentials,"omit");assert.equal(opts.redirect,"error");
  assert.equal(opts.cache,"no-store");assert.equal(opts.referrerPolicy,"no-referrer");
  assert.equal(opts.signal.aborted,false);
  assert.deepEqual([...opts.body.keys()].sort(),["client_id","code","code_verifier","grant_type","redirect_uri","resource"]);
  assert.equal(opts.body.get("grant_type"),"authorization_code");assert.equal(opts.body.get("client_id"),config.clientId);
  assert.equal(opts.body.get("resource"),config.resource);
  assert.equal(opts.body.get("resource"),new URL(t.authorizationUrl).searchParams.get("resource"));
  assert.equal(opts.body.get("redirect_uri"),redirect);assert.equal(opts.body.get("code"),"fixture");
  const challenge=createHash("sha256").update(opts.body.get("code_verifier")).digest("base64url");
  assert.equal(challenge,new URL(t.authorizationUrl).searchParams.get("code_challenge"));
  return Response.json(result);
 }});
 assert.equal(calls,1);assert.deepEqual(Object.keys(output).sort(),["accessToken","expiresAt"]);
 assert.equal(output.accessToken,result.access_token);assert.ok(output.expiresAt>Date.now());assert.ok(Object.isFrozen(output));
 await assert.rejects(t.exchange(callback(t),{fetchImpl:async()=>{calls++;return Response.json(result)}}));assert.equal(calls,1);
});
test("bad callback and already-cancelled exchange do not send code or verifier",async()=>{
 let calls=0;const fetchImpl=async()=>{calls++;return Response.json(result)};
 const t=await create();
 await assert.rejects(t.exchange(callback(t)+"&state=duplicate",{fetchImpl}));
 await assert.rejects(t.exchange(callback(t),{fetchImpl}));
 const q=await create(),controller=new AbortController();controller.abort();
 await assert.rejects(q.exchange(callback(q),{fetchImpl,signal:controller.signal}));
 await assert.rejects(q.exchange(callback(q),{fetchImpl}));assert.equal(calls,0);
});
test("provider failures, malformed and oversized response, wrong token type or scope fail closed",async()=>{
 const responses=[
  ()=>Response.json({error_description:"secret provider detail"},{status:400}),
  ()=>new Response("not JSON"),
  ()=>new Response("{",{headers:{"content-type":"application/json"}}),
  ()=>Response.json({...result,token_type:"DPoP"}),
  ()=>Response.json({...result,error:"invalid_grant"}),
  ()=>Response.json({...result,access_token:"not-a-jwt"}),
  ()=>Response.json({...result,expires_in:901}),
  ()=>Response.json({...result,scope:"openid offline_access"}),
  ()=>Response.json({...result,padding:"x".repeat(33000)}),
  ()=>new Response(new Uint8Array([0xff]),{headers:{"content-type":"application/json"}}),
  ()=>new Response("{}",{headers:{"content-type":"application/json","content-length":"40000"}}),
  ()=>{const r=Response.json(result);Object.defineProperty(r,"redirected",{value:true});return r},
  ()=>{const r=Response.json(result);Object.defineProperty(r,"url",{value:"https://other.example.test/token"});return r},
  ()=>{throw Error("secret network detail")}
 ];
 for(const response of responses){
  const t=await create();let calls=0;const fetchImpl=async()=>{calls++;return response()};
  await assert.rejects(t.exchange(callback(t),{fetchImpl}),/^Error: Companion token exchange failed$/);
  await assert.rejects(t.exchange(callback(t),{fetchImpl}));assert.equal(calls,1);
 }
});
test("cancel or close during exchange drops even a late successful provider response",async()=>{
 for(const stop of ["signal","close"]){
  const t=await create(),controller=new AbortController();let release,networkSignal;
  const p=t.exchange(callback(t),{signal:controller.signal,fetchImpl:async(url,opts)=>{
   networkSignal=opts.signal;return new Promise(resolve=>{release=resolve});
  }});
  const check=assert.rejects(p,/Companion token exchange failed/);
  assert.ok(release&&networkSignal);
  if(stop==="signal")controller.abort();else t.close();
  assert.equal(networkSignal.aborted,true);
  release(Response.json(result));await check;
 }
});
test("expired transaction rejects late response; no credential escapes",async()=>{
 let now=1000;const t=await createPkceTransaction({...config,now:()=>now},id);
 await assert.rejects(t.exchange(callback(t),{fetchImpl:async()=>{now+=300000;return Response.json(result)}}),/Companion token exchange failed/);
});

test("authorization includes a fresh independent OIDC nonce",async()=>{
 const a=await createPkceTransaction(config,id),b=await createPkceTransaction(config,id);
 const x=new URL(a.authorizationUrl).searchParams,y=new URL(b.authorizationUrl).searchParams;
 assert.match(x.get("nonce"),/^[A-Za-z0-9_-]{43}$/);
 assert.notEqual(x.get("nonce"),x.get("state"));assert.notEqual(x.get("nonce"),y.get("nonce"));
 a.close();b.close();
});
