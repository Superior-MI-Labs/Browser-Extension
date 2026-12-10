// Trusted public-client PKCE transaction and bounded exchange candidate.
// Used by the installed account service; account/device identity remains gateway-verified.
export const CALLBACK_PATH="oauth/companion";
export function redirectFor(id){if(typeof id!=="string"||!/^[a-p]{32}$/.test(id))throw Error("Invalid extension ID");return "https://"+id+".chromiumapp.org/"+CALLBACK_PATH;}
const stagedError=(message,code)=>Object.assign(Error(message),{code});
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
export function verifyRedirect(value,expectedId){if(value!==redirectFor(expectedId))throw Error("Unexpected extension redirect");return value;}
function canonicalHttps(value){
 if(typeof value!=="string"||value.length>2048)throw Error("Invalid HTTPS configuration");
 const u=new URL(value);
 if(u.protocol!=="https:"||u.username||u.password||u.search||u.hash||u.href!==value)throw Error("Invalid HTTPS configuration");
 return u;
}
// Explicitly reviewed metadata, not discovery from user inputs or model arguments.
export function validatePublicClient({issuer,authorizationEndpoint,tokenEndpoint,clientId,resource,scope,redirect},expectedId){
 verifyRedirect(redirect,expectedId);
 if(typeof issuer!=="string"||issuer.length>2048)throw Error("Invalid issuer");
 const origin=new URL(issuer);
 if(origin.protocol!=="https:"||origin.username||origin.password||origin.search||origin.hash||origin.pathname!=="/"||issuer!==origin.origin)throw Error("Invalid issuer origin");
 const auth=canonicalHttps(authorizationEndpoint),token=canonicalHttps(tokenEndpoint);
 if(auth.href!==origin.origin+"/oauth2/authorize"||token.href!==origin.origin+"/oauth2/token")throw Error("Unexpected WorkOS endpoints");
 const res=canonicalHttps(resource);
 if(typeof clientId!=="string"||!clientId||clientId.length>256||!(/^[A-Za-z0-9._-]+$/).test(clientId)||typeof scope!=="string"||scope.length>256||!(/^[A-Za-z0-9._:-]+(?: [A-Za-z0-9._:-]+)*$/).test(scope))throw Error("Invalid public-client configuration");
 const scopes=scope.split(" ");
 if(!scopes.includes("openid")||scopes.includes("offline_access")||new Set(scopes).size!==scopes.length)throw Error("Invalid companion scopes");
 return Object.freeze({issuer,authorizationEndpoint:auth.href,tokenEndpoint:token.href,clientId,resource:res.href,scope,redirect});
}
// All OAuth JSON responses share one bounded, non-redirecting read boundary.
async function boundedJson(response,{url,limit,signal,live=()=>true}){
 const check=()=>{if(signal?.aborted||!live())throw Error("Cancelled")};
 check();
 if(!response.ok||response.redirected||(response.url&&response.url!==url)||
  response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!response.body)throw Error("Invalid response");
 const declared=response.headers.get("content-length");
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw Error("Response too large");
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let bytes=0,body="";
 try{
  while(true){
   const {done,value}=await reader.read();check();
   if(done)break;
   bytes+=value.byteLength;if(bytes>limit)throw Error("Response too large");
   body+=decoder.decode(value,{stream:true});
  }
  body+=decoder.decode();
 }catch(e){void reader.cancel().catch(()=>{});throw e;}finally{reader.releaseLock();}
 check();return JSON.parse(body);
}

export async function createPkceTransaction(config,expectedId){
 const {issuer,authorizationEndpoint,tokenEndpoint,clientId,resource,scope,redirect}=validatePublicClient(config,expectedId);
 const now=config.now??Date.now;
 let verifier=b64url(crypto.getRandomValues(new Uint8Array(32))),state=b64url(crypto.getRandomValues(new Uint8Array(32)));
 const challenge=b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
 const expires=now()+300000;
 const nonce=b64url(crypto.getRandomValues(new Uint8Array(32)));
 let pending=true,activeExchange=null;
 const auth=new URL(authorizationEndpoint);
 auth.search=new URLSearchParams({response_type:"code",client_id:clientId,redirect_uri:redirect,resource,scope,state,nonce,code_challenge:challenge,code_challenge_method:"S256"}).toString();
 function close(){pending=false;verifier=null;state=null;activeExchange?.abort();}
 function consume(callback){
  if(!pending)throw Error("Transaction closed");
  try{
   if(now()>=expires||typeof callback!=="string"||callback.length>8192)throw Error("Invalid or expired callback");
   const u=new URL(callback),expected=new URL(redirect);
   if(!callback.startsWith(redirect+"?")||u.origin!==expected.origin||u.pathname!==expected.pathname||u.username||u.password||u.hash)throw Error("Unexpected callback");
   const allowed=new Set(["state","code","error","error_description","error_uri","iss"]);
   for(const key of u.searchParams.keys())if(!allowed.has(key)||u.searchParams.getAll(key).length!==1)throw Error("Unexpected callback parameter");
   const code=u.searchParams.get("code");
   if(u.searchParams.get("state")!==state||u.searchParams.has("error")||!code||code.length>4096||/[\x00-\x20\x7f]/.test(code))throw Error("Authorization rejected");
   if(u.searchParams.has("iss")&&u.searchParams.get("iss")!==issuer)throw Error("Unexpected issuer");
   return {code,verifier,redirect,clientId,resource,tokenEndpoint};
  }finally{close();}
 }
 // Exchange is single-use because the existing callback consumer burns the
 // transaction before any network request. The server, not this helper,
 // validates the access token's signature, audience, claims and active consent.
 async function exchange(callback,{fetchImpl=fetch,signal}={}){
  let proof;
  try{proof=consume(callback)}catch{throw stagedError("Companion callback rejected","callback_rejected")}
  const controller=new AbortController(),abort=()=>controller.abort();
  activeExchange=controller;
  const timeout=setTimeout(abort,Math.max(0,Math.min(10000,expires-now())));
  try{
   signal?.addEventListener("abort",abort,{once:true});
   if(signal?.aborted||now()>=expires)abort();
   if(controller.signal.aborted)throw Error("Cancelled");
   const requestStartedAt=now();
   const response=await fetchImpl(proof.tokenEndpoint,{
    method:"POST",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
    headers:{"content-type":"application/x-www-form-urlencoded",accept:"application/json"},
    body:new URLSearchParams({grant_type:"authorization_code",client_id:proof.clientId,
     code:proof.code,redirect_uri:proof.redirect,code_verifier:proof.verifier,resource:proof.resource}),
    signal:controller.signal
   });
   const result=await boundedJson(response,{url:proof.tokenEndpoint,limit:32768,signal:controller.signal,live:()=>now()<expires});
   if(!result||typeof result!=="object"||Array.isArray(result)||Object.hasOwn(result,"error")||
      typeof result.access_token!=="string"||result.access_token.length>16400||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(result.access_token)||
      typeof result.token_type!=="string"||result.token_type.toLowerCase()!=="bearer"||
      !Number.isInteger(result.expires_in)||result.expires_in<1||result.expires_in>900||
      (Object.hasOwn(result,"scope")&&(typeof result.scope!=="string"||result.scope.split(" ").sort().join(" ")!==scope.split(" ").sort().join(" "))))throw Error("Invalid token response");
   if(controller.signal.aborted||now()>=expires||now()>=requestStartedAt+result.expires_in*1000)throw Error("Cancelled");
   // Return only an unverified access credential, never ID/refresh tokens.
   // No persistence, token logging, account identity or local grant.
   return Object.freeze({accessToken:result.access_token,expiresAt:requestStartedAt+result.expires_in*1000});
  }catch{throw stagedError("Companion token exchange failed","token_exchange_failed");}
  finally{clearTimeout(timeout);signal?.removeEventListener("abort",abort);activeExchange=null;controller.abort();}
 }
 return Object.freeze({authorizationUrl:auth.href,consume,exchange,close});
}

export const STAGING_GATEWAY="https://openai-plugin.onrender.com";
const resource=STAGING_GATEWAY+"/companion",metadataUrl=STAGING_GATEWAY+"/.well-known/oauth-protected-resource/companion";
const exactList=(value,expected)=>Array.isArray(value)&&value.length===1&&value[0]===expected;
const exactFields=(value,fields)=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===fields.length&&fields.every(k=>Object.hasOwn(value,k));
async function readGatewayJson(url,{fetchImpl,signal,token,now=Date.now,expiresAt=Infinity}){
 // A free hosting instance can need a cold start. Only public metadata gets
 // the extended deadline; credential-bearing requests keep the short bound.
 const timeout=AbortSignal.timeout(token?10000:90000),combined=signal?AbortSignal.any([signal,timeout]):timeout;
 if(combined.aborted||now()>=expiresAt)throw Error("Cancelled");
 let response;
 try{response=await fetchImpl(url,{method:"GET",credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",headers:{accept:"application/json",...(token?{authorization:"Bearer "+token}:{})},signal:combined});}
 catch{
  if(token&&!signal?.aborted&&now()<expiresAt)throw stagedError("Companion gateway unavailable","gateway_unavailable");
  throw Error("Gateway request failed");
 }
 // Only classify exact, nonredirected responses to a credential-bearing
 // request. Do not consume or display any untrusted error body or headers.
 if(token&&!combined.aborted&&now()<expiresAt&&!response.redirected&&(!response.url||response.url===url)&&!response.ok){
  const code=[401,403].includes(response.status)?"gateway_credential_rejected":response.status===429||response.status>=500&&response.status<=599?"gateway_unavailable":null;
  if(code){void response.body?.cancel().catch(()=>{});throw stagedError("Companion gateway check failed",code);}
 }
 return boundedJson(response,{url,limit:8192,signal:combined,live:()=>now()<expiresAt});
}
// Reuse the exact gateway verification for live account-session rechecks.
export async function verifyCompanionCredential(credential,{fetchImpl=fetch,signal,now=Date.now}={}){
 if(!credential||typeof credential.accessToken!=="string"||credential.accessToken.length>16400||
 !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(credential.accessToken)||
 !Number.isSafeInteger(credential.expiresAt)||now()>=credential.expiresAt)throw Error("Invalid companion credential");
 const result=await readGatewayJson(resource,{fetchImpl,signal,token:credential.accessToken,now,expiresAt:credential.expiresAt});
 if(!exactFields(result,["status","authenticated","deviceEnrolled","browserBridge"])||result.status!=="ok"||result.authenticated!==true||result.deviceEnrolled!==false||result.browserBridge!=="not-connected"||signal?.aborted||now()>=credential.expiresAt)throw Error("Invalid diagnostic");
 return Object.freeze({status:"ok",authenticated:true,deviceEnrolled:false,browserBridge:"not-connected"});
}
// Trusted built-in UI only: fixed HTTPS resource, no arbitrary endpoints from
// user/model content. The UI must separately obtain optional host access to
// the gateway and exact issuer before calling prepare/run respectively.
export async function prepareCompanionAccountCheck({expectedId,fetchImpl=fetch,signal,now=Date.now}={}){
 let stage="metadata_unavailable";
 try{
  const redirect=redirectFor(expectedId);
  const metadata=await readGatewayJson(metadataUrl,{fetchImpl,signal});
  stage="metadata_mismatch";
  if(!exactFields(metadata,["resource","authorization_servers","scopes_supported","bearer_methods_supported","smi_companion"])||
   metadata.resource!==resource||!Array.isArray(metadata.authorization_servers)||metadata.authorization_servers.length!==1||
   !exactList(metadata.scopes_supported,"openid")||!exactList(metadata.bearer_methods_supported,"header")||
   !exactFields(metadata.smi_companion,["version","client_id","redirect_uri"])||
   metadata.smi_companion.version!==1||metadata.smi_companion.redirect_uri!==redirect||
   typeof metadata.smi_companion.client_id!=="string"||!/^client_[A-Za-z0-9]{1,128}$/.test(metadata.smi_companion.client_id))throw Error("Invalid metadata");
  const issuer=metadata.authorization_servers[0];
  const config=validatePublicClient({issuer,authorizationEndpoint:issuer+"/oauth2/authorize",tokenEndpoint:issuer+"/oauth2/token",clientId:metadata.smi_companion.client_id,resource,scope:"openid",redirect},expectedId);
  let used=false;
  async function run({launch,signal:runSignal,onVerified}={}){
   if(used||typeof launch!=="function")throw Error("Account check unavailable");
   used=true;
   const controller=new AbortController();
   const combined=AbortSignal.any([controller.signal,...[signal,runSignal].filter(Boolean)]);
   let tx,stage="provider_launch_failed";
   const stop=()=>tx?.close();
   combined.addEventListener("abort",stop,{once:true});
   try{
    if(combined.aborted)throw Error("Cancelled");
    tx=await createPkceTransaction({...config,now},expectedId);
    if(combined.aborted)throw Error("Cancelled");
    const callback=await launch(tx.authorizationUrl);
    if(combined.aborted)throw Error("Cancelled");
    stage="callback_rejected";
    const credential=await tx.exchange(callback,{fetchImpl,signal:combined});
    stage="gateway_verification_failed";
    if(combined.aborted||now()>=credential.expiresAt)throw Error("Cancelled");
    const result=await verifyCompanionCredential(credential,{fetchImpl,signal:combined,now});
    if(combined.aborted||now()>=credential.expiresAt)throw Error("Cancelled");
    // Optional trusted owner callback runs only after the exact gateway verifies.
    // Default diagnostic API still returns no credentials.
    if(onVerified!==undefined){if(typeof onVerified!=="function")throw Error("Invalid session owner");onVerified(credential);}
    return result;
   }catch(e){const code=e?.code==="token_exchange_failed"?"token_exchange_failed":stage==="gateway_verification_failed"&&["gateway_credential_rejected","gateway_unavailable"].includes(e?.code)?e.code:stage;throw stagedError("Companion account check failed",code)}
   finally{combined.removeEventListener("abort",stop);tx?.close();controller.abort();}
  }
  // No credential, account identifiers or grants are retained or returned.
  return Object.freeze({issuer:config.issuer,clientId:config.clientId,redirect:config.redirect,run});
 }catch{throw stagedError("Companion configuration unavailable",stage)}
}
