import test from "node:test";
import assert from "node:assert/strict";
import {prepareCompanionAccountCheck,verifyCompanionCredential,STAGING_GATEWAY,redirectFor} from "../website/sdk/oauth-preflight.js";
const id="a".repeat(32),redirect=redirectFor(id),issuer="https://identity.example.test",clientId="client_fixture",resource=STAGING_GATEWAY+"/companion",metadataUrl=STAGING_GATEWAY+"/.well-known/oauth-protected-resource/companion";
const metadata={resource,authorization_servers:[issuer],scopes_supported:["openid"],bearer_methods_supported:["header"],smi_companion:{version:1,client_id:clientId,redirect_uri:redirect}};
const token="fixture.header.signature",result={status:"ok",authenticated:true,deviceEnrolled:false,browserBridge:"not-connected"};
function fixture({meta=metadata,reply=result,fetchOverride,now=Date.now,signal}={}){
 const calls=[],launches=[];
 const fetchImpl=async(url,options)=>{
  calls.push({url,options});
  assert.equal(options.credentials,"omit");assert.equal(options.redirect,"error");assert.equal(options.cache,"no-store");assert.equal(options.referrerPolicy,"no-referrer");
  if(fetchOverride){const response=await fetchOverride(url,options);if(response)return response;}
  if(url===metadataUrl){assert.equal(options.headers.authorization,undefined);return Response.json(meta);}
  if(url===issuer+"/oauth2/token"){assert.equal(options.body.get("resource"),resource);assert.equal(options.body.getAll("resource").length,1);assert.equal(options.headers.authorization,undefined);assert.equal(options.body.get("client_secret"),null);return Response.json({access_token:token,token_type:"bearer",expires_in:300,id_token:"discard-me"});}
  if(url===resource){assert.equal(options.headers.authorization,"Bearer "+token);return Response.json(reply);}
  throw Error("Unexpected URL");
 };
 const launch=async url=>{launches.push(url);const u=new URL(url);assert.equal(u.origin,issuer);assert.equal(u.pathname,"/oauth2/authorize");assert.equal(u.searchParams.get("client_id"),clientId);assert.equal(u.searchParams.get("resource"),resource);assert.equal(u.searchParams.get("redirect_uri"),redirect);assert.equal(u.searchParams.get("scope"),"openid");return redirect+"?code=fixture&state="+u.searchParams.get("state");};
 return {calls,launches,launch,prepare:()=>prepareCompanionAccountCheck({expectedId:id,fetchImpl,now,signal})};
}
test("fixed metadata, PKCE and authenticated diagnostic produce only fixed nonsecret result",async()=>{
 const f=fixture(),check=await f.prepare();
 assert.equal(check.issuer,issuer);assert.equal(check.clientId,clientId);assert.equal(check.redirect,redirect);
 assert.equal(f.calls.length,1);
 assert.deepEqual(await check.run({launch:f.launch}),result);
 assert.deepEqual(f.calls.map(c=>c.url),[metadataUrl,issuer+"/oauth2/token",resource]);
 assert.equal(f.launches.length,1);
 await assert.rejects(check.run({launch:f.launch}),/Account check unavailable/);
 assert.equal(f.calls.length,3);
});
test("reject mismatched redirect, resource, scopes, version, client and untrusted endpoint before launch",async()=>{
 for(const meta of [
  {...metadata,resource:"https://evil.example.test/companion"},
  {...metadata,authorization_servers:[issuer,"https://evil.example.test"]},
  {...metadata,authorization_servers:["http://identity.example.test"]},
  {...metadata,authorization_servers:[issuer+"/extra"]},
  {...metadata,scopes_supported:["openid","offline_access"]},
  {...metadata,smi_companion:{...metadata.smi_companion,redirect_uri:redirectFor("b".repeat(32))}},
  {...metadata,smi_companion:{...metadata.smi_companion,version:2}},
  {...metadata,smi_companion:{...metadata.smi_companion,client_id:"https://chatgpt.com/oauth/client.json"}},
  {...metadata,smi_companion:{...metadata.smi_companion,token_endpoint:"https://evil.example.test/token"}}
 ]){
  const f=fixture({meta});await assert.rejects(f.prepare(),/Companion configuration unavailable/);
  assert.equal(f.calls.length,1);assert.equal(f.launches.length,0);
 }
});
test("refuse changed diagnostic claims, excess fields and authorization denial",async()=>{
 for(const reply of [{...result,deviceEnrolled:true},{...result,browserBridge:"connected"},{...result,authenticated:false},{...result,subject:"private"}]){
  const f=fixture({reply}),check=await f.prepare();
  await assert.rejects(check.run({launch:f.launch}),/Companion account check failed/);
  await assert.rejects(check.run({launch:f.launch}),/Account check unavailable/);
  assert.equal(f.calls.length,3);
 }
 const f=fixture({fetchOverride:async url=>url===resource?Response.json({error:"secret provider detail"},{status:401}):null}),check=await f.prepare();
 await assert.rejects(check.run({launch:f.launch}),/^Error: Companion account check failed$/);
});
test("cancelled or expired callback cannot dispatch a token exchange",async()=>{
 const f=fixture(),check=await f.prepare(),controller=new AbortController();
 await assert.rejects(check.run({signal:controller.signal,launch:async url=>{controller.abort();return f.launch(url)}}),/Companion account check failed/);
 assert.equal(f.calls.length,1);
 let clock=1000;const g=fixture({now:()=>clock}),late=await g.prepare();
 await assert.rejects(late.run({launch:async url=>{clock+=300000;return g.launch(url)}}),/Companion account check failed/);
 assert.equal(g.calls.length,1);
});
test("late successful diagnostic after cancellation is discarded",async()=>{
 const controller=new AbortController();
 const f=fixture({fetchOverride:async url=>{if(url===resource){controller.abort();return Response.json(result)}return null}});
 const check=await f.prepare();
 await assert.rejects(check.run({signal:controller.signal,launch:f.launch}),/Companion account check failed/);
});

test("failure stage codes are bounded and contain no provider details",async()=>{
 const offline=fixture({fetchOverride:async()=>{throw Error("private network detail")}});
 await assert.rejects(offline.prepare(),{message:"Companion configuration unavailable",code:"metadata_unavailable"});
 const wrong=fixture({meta:{...metadata,resource:"https://wrong.example.test/companion"}});
 await assert.rejects(wrong.prepare(),{code:"metadata_mismatch"});
 const f=fixture(),check=await f.prepare();
 await assert.rejects(check.run({launch:async()=>{throw Error("private provider detail")}}),{message:"Companion account check failed",code:"provider_launch_failed"});
 const g=fixture(),bad=await g.prepare();
 await assert.rejects(bad.run({launch:async()=>redirect+"?code=fixture&state=wrong"}),{code:"callback_rejected"});
 const h=fixture({fetchOverride:async url=>url===issuer+"/oauth2/token"?Response.json({error:"private provider detail"},{status:400}):null}),exchange=await h.prepare();
 await assert.rejects(exchange.run({launch:h.launch}),{code:"token_exchange_failed"});
 const i=fixture({reply:{...result,authenticated:false}}),gateway=await i.prepare();
 await assert.rejects(gateway.run({launch:i.launch}),{code:"gateway_verification_failed"});
});

test("credential rejection and service unavailability have finite distinct codes for login and recheck",async()=>{
 const cases=[
  ...[401,403].map(status=>({code:"gateway_credential_rejected",respond:()=>new Response("private provider detail",{status})})),
  ...[429,500,502,503,504].map(status=>({code:"gateway_unavailable",respond:()=>new Response("private provider detail",{status})})),
  {code:"gateway_unavailable",respond:()=>{throw Error("private network detail")}}
 ];
 for(const {code,respond} of cases){
  const f=fixture({fetchOverride:async url=>url===resource?respond():null}),check=await f.prepare();
  await assert.rejects(check.run({launch:f.launch,onVerified:()=>assert.fail("must not verify")}),{message:"Companion account check failed",code});
  await assert.rejects(verifyCompanionCredential({accessToken:token,expiresAt:Date.now()+300000},{fetchImpl:async()=>respond()}),{code});
  assert.equal(f.calls.length,3);
 }
});
test("cancellation, unexpected URL or invalid response cannot masquerade as verified or credential rejection",async()=>{
 const controller=new AbortController(),credential={accessToken:token,expiresAt:Date.now()+300000};
 await assert.rejects(verifyCompanionCredential(credential,{signal:controller.signal,fetchImpl:async()=>{controller.abort();return new Response("private",{status:401});}}),e=>!["gateway_credential_rejected","gateway_unavailable"].includes(e.code));
 const unexpected=new Response("private",{status:401});Object.defineProperty(unexpected,"url",{value:"https://other.example.test/companion"});
 await assert.rejects(verifyCompanionCredential(credential,{fetchImpl:async()=>unexpected}),e=>e.code!=="gateway_credential_rejected");
 await assert.rejects(verifyCompanionCredential(credential,{fetchImpl:async()=>Response.json({...result,subject:"private"})}));
});
