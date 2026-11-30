// Local preflight only; trusted deployment configuration, no live login or token exchange.
export const CALLBACK_PATH="oauth/companion";
export function redirectFor(id){if(typeof id!=="string"||!/^[a-p]{32}$/.test(id))throw Error("Invalid extension ID");return "https://"+id+".chromiumapp.org/"+CALLBACK_PATH;}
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
export async function createPkceTransaction(config,expectedId){
 const {issuer,authorizationEndpoint,tokenEndpoint,clientId,resource,scope,redirect}=validatePublicClient(config,expectedId);
 const now=config.now??Date.now;
 let verifier=b64url(crypto.getRandomValues(new Uint8Array(32))),state=b64url(crypto.getRandomValues(new Uint8Array(32)));
 const challenge=b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
 const expires=now()+300000;
 let pending=true;
 const auth=new URL(authorizationEndpoint);
 auth.search=new URLSearchParams({response_type:"code",client_id:clientId,redirect_uri:redirect,resource,scope,state,code_challenge:challenge,code_challenge_method:"S256"}).toString();
 function close(){pending=false;verifier=null;state=null;}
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
 return Object.freeze({authorizationUrl:auth.href,consume,close});
}
