// Qualification-only port of reviewed PKCE transaction from legacy commit
// 0e0289a48c845fdcfc34ce56069653e29c1f5ee4. No packaged import.
// Synthetic and separately reserved staging bindings are fixed, private choices.
// Only the unshipped operator fixture may opt into the exact staging entrypoint.
export const CALLBACK_PATH="oauth/rebuild-qualification";
export const FIXTURE_ID="dldinpjpomibgjaphdafbbkklgidping";
export const FIXTURE_CLIENT="client_01MAT2A6FVJKWAT315RCEV98YY";
export const FIXTURE_ISSUER="https://rebuild-qualification-issuer.invalid";
export const FIXTURE_RESOURCE="https://rebuild-qualification-gateway.invalid/companion-rebuild-qualification";
// Provider environment and the reserved, suspended Render service; not discovery.
export const STAGING_ISSUER="https://organic-school-43-staging.authkit.app";
export const STAGING_RESOURCE="https://superior-mi-rebuild-qualification.onrender.com/companion-rebuild-qualification";
const SYNTHETIC=Object.freeze({issuer:FIXTURE_ISSUER,resource:FIXTURE_RESOURCE});
const STAGING=Object.freeze({issuer:STAGING_ISSUER,resource:STAGING_RESOURCE});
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
function validateBinding({issuer,authorizationEndpoint,tokenEndpoint,clientId,resource,scope,redirect},expectedId,binding){
 verifyRedirect(redirect,expectedId);
 if(expectedId!==FIXTURE_ID||clientId!==FIXTURE_CLIENT||issuer!==binding.issuer||resource!==binding.resource||scope!=="openid")throw Error("Unqualified client binding");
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
export function validatePublicClient(config,expectedId){return validateBinding(config,expectedId,SYNTHETIC)}
// All OAuth JSON responses share one bounded, non-redirecting read boundary.
export async function boundedJson(response,{url,limit,signal,live=()=>true}){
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

async function createTransaction(config,expectedId,binding){
 const {issuer,authorizationEndpoint,tokenEndpoint,clientId,resource,scope,redirect}=validateBinding(config,expectedId,binding);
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
   if(u.searchParams.get("iss")!==issuer)throw Error("Unexpected issuer");
   return {code,verifier,redirect,clientId,resource,tokenEndpoint};
  }finally{close();}
 }
 // Exchange is single-use because the existing callback consumer burns the
 // transaction before any network request. The server, not this helper,
 // validates the access token's signature, audience, claims and active consent.
 async function exchange(callback,{fetchImpl,signal}={}){
  let proof;
  try{proof=consume(callback)}catch{throw stagedError("Companion callback rejected","callback_rejected")}
  const controller=new AbortController(),abort=()=>controller.abort();
  activeExchange=controller;
  const timeout=setTimeout(abort,Math.max(0,Math.min(10000,expires-now())));
  try{
   signal?.addEventListener("abort",abort,{once:true});
   if(signal?.aborted||now()>=expires)abort();
   if(controller.signal.aborted||typeof fetchImpl!=="function")throw Error("Cancelled or no offline transport");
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
 return Object.freeze({authorizationUrl:auth.href,exchange,close});
}

export function createPkceTransaction(config,expectedId){return createTransaction(config,expectedId,SYNTHETIC)}
export function createStagingPkceTransaction(config,expectedId){return createTransaction(config,expectedId,STAGING)}
