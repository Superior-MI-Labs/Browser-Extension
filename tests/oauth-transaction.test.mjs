import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {createPkceTransaction, validatePublicClient, verifyRedirect, CALLBACK_PATH, FIXTURE_ID, FIXTURE_CLIENT, FIXTURE_ISSUER, FIXTURE_RESOURCE} from "../qualification/oauth-transaction.js";

const binding=JSON.parse(readFileSync(new URL("../qualification/staging-binding.json",import.meta.url),"utf8"));
const config=Object.freeze({
 issuer:FIXTURE_ISSUER, authorizationEndpoint:FIXTURE_ISSUER+"/oauth2/authorize", tokenEndpoint:FIXTURE_ISSUER+"/oauth2/token",
 clientId:FIXTURE_CLIENT, resource:FIXTURE_RESOURCE, scope:"openid", redirect:binding.redirectUri
});
const token="synthetic.header.signature";
const tokenResponse=(patch={})=>new Response(JSON.stringify({access_token:token,token_type:"Bearer",expires_in:300,...patch}),{headers:{"content-type":"application/json"}});
const callbackFor=(tx,params={})=>{
 const state=new URL(tx.authorizationUrl).searchParams.get("state");
 return config.redirect+"?"+new URLSearchParams({state,code:"synthetic-code",iss:FIXTURE_ISSUER,...params});
};

test("new qualification OAuth binding is exact and isolated from live addresses",()=>{
 assert.equal(FIXTURE_ID,binding.extensionId);
 assert.equal(CALLBACK_PATH,binding.redirectPath);
 assert.equal(verifyRedirect(binding.redirectUri,FIXTURE_ID),binding.redirectUri);
 assert.equal(validatePublicClient(config,FIXTURE_ID).clientId,FIXTURE_CLIENT);
 assert.ok(FIXTURE_ISSUER.endsWith(".invalid"));
 assert.ok(new URL(FIXTURE_RESOURCE).hostname.endsWith(".invalid"));
 const variants=[
  {clientId:"client_legacy"},{redirect:"https://dcphfalpppkbooifaphmhnkehdnmibal.chromiumapp.org/oauth/companion"},
  {resource:"https://openai-plugin.onrender.com/companion"},{resource:FIXTURE_RESOURCE+"/other"},
  {issuer:"https://untrusted.example",authorizationEndpoint:"https://untrusted.example/oauth2/authorize",tokenEndpoint:"https://untrusted.example/oauth2/token"},
  {authorizationEndpoint:FIXTURE_ISSUER+"/other"},{tokenEndpoint:FIXTURE_ISSUER+"/other"},
  {scope:"openid offline_access"},{scope:"openid profile"},{scope:"openid openid"}
 ];
 for(const patch of variants)assert.throws(()=>validatePublicClient({...config,...patch},FIXTURE_ID));
 assert.throws(()=>validatePublicClient(config,"dcphfalpppkbooifaphmhnkehdnmibal"));
});

test("PKCE exchange binds one exact callback and returns only a bounded unverified synthetic access credential",async()=>{
 const tx=await createPkceTransaction(config,FIXTURE_ID);
 const auth=new URL(tx.authorizationUrl);
 assert.equal(auth.origin,FIXTURE_ISSUER);
 assert.equal(auth.pathname,"/oauth2/authorize");
 assert.equal(auth.searchParams.get("response_type"),"code");
 assert.equal(auth.searchParams.get("client_id"),FIXTURE_CLIENT);
 assert.equal(auth.searchParams.get("redirect_uri"),binding.redirectUri);
 assert.equal(auth.searchParams.get("resource"),FIXTURE_RESOURCE);
 assert.equal(auth.searchParams.get("scope"),"openid");
 assert.equal(auth.searchParams.get("code_challenge_method"),"S256");
 assert.equal(auth.searchParams.get("state").length,43);
 assert.equal(auth.searchParams.get("nonce").length,43);
 assert.equal(tx.consume,undefined);
 let calls=0;
 const fetchImpl=async(url,opts)=>{
  calls++;
  assert.equal(url,config.tokenEndpoint);
  assert.equal(opts.method,"POST");assert.equal(opts.redirect,"error");assert.equal(opts.credentials,"omit");
  assert.equal(opts.body.get("client_id"),FIXTURE_CLIENT);
  assert.equal(opts.body.get("redirect_uri"),binding.redirectUri);
  assert.equal(opts.body.get("resource"),FIXTURE_RESOURCE);
  assert.equal(opts.body.get("code"),"synthetic-code");
  assert.equal(opts.body.has("client_secret"),false);
  assert.equal(createHash("sha256").update(opts.body.get("code_verifier")).digest("base64url"),auth.searchParams.get("code_challenge"));
  return tokenResponse({id_token:"must-not-return",refresh_token:"must-not-return"});
 };
 const result=await tx.exchange(callbackFor(tx),{fetchImpl});
 assert.deepEqual(Object.keys(result).sort(),["accessToken","expiresAt"]);
 assert.equal(result.accessToken,token);
 assert.ok(result.expiresAt>Date.now());
 await assert.rejects(tx.exchange(callbackFor(tx),{fetchImpl}),{code:"callback_rejected"});
 assert.equal(calls,1);
});

test("wrong, duplicated, missing or replayed callback values burn transaction before exchange",async()=>{
 const corruptions=[
  tx=>callbackFor(tx,{state:"wrong"}),
  tx=>callbackFor(tx,{iss:"https://wrong.invalid"}),
  tx=>callbackFor(tx).replace("&iss=","&unexpected="),
  tx=>callbackFor(tx)+"&code=duplicate",
  tx=>callbackFor(tx)+"&error=access_denied",
  tx=>callbackFor(tx).replace(binding.redirectUri,"https://dcphfalpppkbooifaphmhnkehdnmibal.chromiumapp.org/oauth/companion"),
  tx=>callbackFor(tx)+"#unexpected",
  tx=>callbackFor(tx).replace(binding.redirectUri,binding.redirectUri+"-wrong")
 ];
 for(const corrupt of corruptions){
  const tx=await createPkceTransaction(config,FIXTURE_ID);
  let calls=0;const fetchImpl=async()=>{calls++;return tokenResponse()};
  await assert.rejects(tx.exchange(corrupt(tx),{fetchImpl}),{code:"callback_rejected"});
  await assert.rejects(tx.exchange(callbackFor(tx),{fetchImpl}),{code:"callback_rejected"});
  assert.equal(calls,0);
 }
});

test("offline qualification exchange has no default network transport and rejects expired, invalid or oversized responses",async()=>{
 let tx=await createPkceTransaction(config,FIXTURE_ID);
 await assert.rejects(tx.exchange(callbackFor(tx)),{code:"token_exchange_failed"});
 const responses=[
  ()=>tokenResponse({expires_in:901}),
  ()=>tokenResponse({token_type:"DPoP"}),
  ()=>tokenResponse({scope:"openid profile"}),
  ()=>tokenResponse({access_token:"not-a-jwt"}),
  ()=>new Response("x".repeat(32769),{headers:{"content-type":"application/json"}}),
  ()=>new Response("{}",{headers:{"content-type":"text/plain"}}),
  ()=>Response.redirect("https://wrong.invalid")
 ];
 for(const response of responses){
  tx=await createPkceTransaction(config,FIXTURE_ID);
  await assert.rejects(tx.exchange(callbackFor(tx),{fetchImpl:async()=>response()}),{code:"token_exchange_failed"});
 }
 let now=1000;
 tx=await createPkceTransaction({...config,now:()=>now},FIXTURE_ID);
 now+=300000;
 await assert.rejects(tx.exchange(callbackFor(tx),{fetchImpl:async()=>{throw Error("must not fetch")}}),{code:"callback_rejected"});
});

test("explicit cancellation invalidates an in-flight exchange and rejects late success",async()=>{
 const tx=await createPkceTransaction(config,FIXTURE_ID);
 let release,started;
 const began=new Promise(resolve=>{started=resolve});
 const response=new Promise(resolve=>{release=resolve});
 const result=tx.exchange(callbackFor(tx),{fetchImpl:async()=>{started();return response}});
 await began;tx.close();release(tokenResponse());
 await assert.rejects(result,{code:"token_exchange_failed"});
});
