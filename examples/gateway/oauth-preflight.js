// Local development preflight only. No token requests, login, or network transport.
export const DEV_COMPANION_ID="bakopgdliifmlicbakeolfafgbhelekp";
export const CALLBACK_PATH="oauth/companion";
export const DEV_REDIRECT="https://"+DEV_COMPANION_ID+".chromiumapp.org/"+CALLBACK_PATH;
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
export function verifyRedirect(value){if(value!==DEV_REDIRECT)throw Error("Unexpected development companion redirect");return value;}
export async function createPkceTransaction({issuer,clientId,resource,scope,redirect,now=Date.now}){
 verifyRedirect(redirect);
 const origin=new URL(issuer);
 if(origin.protocol!=="https:"||origin.username||origin.password||origin.search||origin.hash||origin.pathname!=="/")throw Error("Invalid issuer origin");
 const res=new URL(resource);
 if(res.protocol!=="https:"||res.username||res.password||res.search||res.hash||!clientId||typeof clientId!=="string"||clientId.length>256||typeof scope!=="string"||!scope.trim()||scope.length>256||scope.split(/\s+/).includes("offline_access"))throw Error("Invalid public-client configuration");
 const verifier=b64url(crypto.getRandomValues(new Uint8Array(32))),state=b64url(crypto.getRandomValues(new Uint8Array(32))),challenge=b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
 const expires=now()+300000;
 let pending=true;
 const auth=new URL("/oauth2/authorize",origin);
 auth.search=new URLSearchParams({response_type:"code",client_id:clientId,redirect_uri:redirect,resource:res.href,scope,state,code_challenge:challenge,code_challenge_method:"S256"}).toString();
 function consume(callback){
  if(!pending)throw Error("Transaction closed");pending=false;
  if(now()>=expires||typeof callback!=="string"||callback.length>8192)throw Error("Invalid or expired callback");
  const u=new URL(callback),expected=new URL(redirect);
  if(u.origin!==expected.origin||u.pathname!==expected.pathname||u.username||u.password||u.hash)throw Error("Unexpected callback");
  for(const key of ["state","code","error","iss"])if(u.searchParams.getAll(key).length>1)throw Error("Duplicate callback parameter");
  if(u.searchParams.get("state")!==state||u.searchParams.has("error")||!u.searchParams.get("code")||u.searchParams.get("code").length>4096)throw Error("Authorization rejected");
  if(u.searchParams.has("iss")&&u.searchParams.get("iss")!==issuer)throw Error("Unexpected issuer");
  return {code:u.searchParams.get("code"),verifier,redirect,clientId,resource:res.href};
 }
 return Object.freeze({authorizationUrl:auth.href,consume,close:()=>{pending=false;}});
}
