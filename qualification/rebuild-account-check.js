// Qualification-only two-policy diagnostic. No default network transport, no
// token storage, no packaged runtime imports. The synthetic entrypoint cannot
// go live; only the explicit staging entrypoint selects the reviewed binding.
import {boundedJson,createPkceTransaction,createStagingPkceTransaction,FIXTURE_ID,FIXTURE_CLIENT,FIXTURE_ISSUER,FIXTURE_RESOURCE,STAGING_ISSUER,STAGING_RESOURCE,redirectFor} from "./oauth-transaction.js";
const redirect=redirectFor(FIXTURE_ID);

const exact=(obj,keys)=>obj!==null&&typeof obj==="object"&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
const isList=(v,...expected)=>Array.isArray(v)&&v.length===expected.length&&v.every((x,i)=>x===expected[i]);
const fail=()=>Error("Qualification check failed");
async function getJson(url,{fetchImpl,signal,token,now,until,resource}){
 const timeout=AbortSignal.timeout(Math.max(1,Math.min(10000,until-now())));
 const combined=signal?AbortSignal.any([signal,timeout]):timeout;
 if(combined.aborted||now()>=until)throw fail();
 const response=await fetchImpl(url,{method:"GET",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",headers:{accept:"application/json",...(token?{authorization:"Bearer "+token}:{})},signal:combined});
 if(combined.aborted||now()>=until||response.redirected||response.url&&response.url!==url)throw fail();
 // Contract v2: a mismatch is evidence only after the gateway has freshly
 // verified the credential, including active provider consent. Generic 401
 // invalid_token, generic 403, expiry, network/provider failure or route
 // failure never qualify a case mismatch.
 if(response.status===403&&token){
  const label=url===resource+"/a"?"a":url===resource+"/b"?"b":null;
  if(!label||response.headers.get("www-authenticate")!==null)throw fail();
  // boundedJson requires an OK response. Expose only the exact 403 body's
  // original stream and metadata, retaining the same parse/size/time limits.
  const body=await boundedJson({ok:true,redirected:false,url:response.url||url,headers:response.headers,body:response.body},{url,limit:8192,signal:combined,live:()=>now()<until});
  if(!exact(body,["error","authenticated","case","deviceEnrolled","browserBridge"])||body.error!=="case_mismatch"||body.authenticated!==true||body.case!==label||body.deviceEnrolled!==false||body.browserBridge!=="not-connected")throw fail();
  return Object.freeze({denied:true});
 }
 if(response.status!==200)throw fail();
 const body=await boundedJson(response,{url,limit:8192,signal:combined,live:()=>now()<until});
 return Object.freeze({denied:false,body});
}
async function prepareCheck({runtimeId,actualRedirect,fetchImpl,signal,now=Date.now}={},issuer,resource,createTransaction){
 const metadataUrl=new URL("/.well-known/oauth-protected-resource"+new URL(resource).pathname,resource).href;
 if(runtimeId!==FIXTURE_ID||actualRedirect!==redirect||typeof fetchImpl!=="function"||signal?.aborted)throw fail();
 const read=await getJson(metadataUrl,{fetchImpl,signal,now,until:now()+10000,resource});
 const m=read.body,b=m?.smi_rebuild_qualification;
 if(read.denied||!exact(m,["resource","authorization_servers","scopes_supported","bearer_methods_supported","smi_rebuild_qualification"])||
    m.resource!==resource||!isList(m.authorization_servers,issuer)||!isList(m.scopes_supported,"openid")||!isList(m.bearer_methods_supported,"header")||
    !exact(b,["version","client_id","redirect_uri","cases","expires_at"])||b.version!==2||b.client_id!==FIXTURE_CLIENT||b.redirect_uri!==redirect||
    !isList(b.cases,"a","b")||!Number.isSafeInteger(b.expires_at)||b.expires_at<=now()||b.expires_at-now()>1800000)throw fail();
 const until=b.expires_at;
 let used=false;
 async function run({expectedCase,launch,signal:runSignal}={}){
  if(used||!["a","b"].includes(expectedCase)||typeof launch!=="function")throw fail();
  used=true;
  const controller=new AbortController(),combined=AbortSignal.any([controller.signal,...[signal,runSignal].filter(Boolean)]);
  let tx;
  const stop=()=>tx?.close();
  combined.addEventListener("abort",stop,{once:true});
  try{
   if(combined.aborted||now()>=until)throw fail();
   tx=await createTransaction({issuer,authorizationEndpoint:issuer+"/oauth2/authorize",tokenEndpoint:issuer+"/oauth2/token",clientId:FIXTURE_CLIENT,resource,scope:"openid",redirect,now},FIXTURE_ID);
   if(combined.aborted||now()>=until)throw fail();
   const callback=await launch(tx.authorizationUrl);
   if(combined.aborted||now()>=until)throw fail();
   const credential=await tx.exchange(callback,{fetchImpl,signal:combined});
   const deadline=Math.min(until,credential.expiresAt);
   const getCase=label=>getJson(resource+"/"+label,{fetchImpl,signal:combined,now,until:deadline,token:credential.accessToken,resource});
   const allowed=await getCase(expectedCase),r=allowed.body;
   if(allowed.denied||!exact(r,["status","authenticated","case","deviceEnrolled","browserBridge"])||r.status!=="ok"||r.authenticated!==true||r.case!==expectedCase||r.deviceEnrolled!==false||r.browserBridge!=="not-connected")throw fail();
   const denied=await getCase(expectedCase==="a"?"b":"a");
   if(!denied.denied||combined.aborted||now()>=deadline)throw fail();
   // Only the scenario outcome is returned, not canonical subjects, credentials
   // or any durable account or installation assertion.
   return Object.freeze({matchedCase:expectedCase,oppositeDenied:true,deviceEnrolled:false,remoteAccess:false});
  }catch{throw fail()}finally{combined.removeEventListener("abort",stop);tx?.close();controller.abort()}
 }
 return Object.freeze({run});
}

export function prepareRebuildAccountCheck(options){return prepareCheck(options,FIXTURE_ISSUER,FIXTURE_RESOURCE,createPkceTransaction)}
export function prepareStagingRebuildAccountCheck(options){return prepareCheck(options,STAGING_ISSUER,STAGING_RESOURCE,createStagingPkceTransaction)}
