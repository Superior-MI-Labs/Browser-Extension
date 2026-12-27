// Qualification-only port from the reviewed 0.4.37 possession primitive.
// A reserved synthetic resource prevents this module signing any real gateway challenge.
// Offline installation possession primitive. Not a stored identity, OAuth
// token, device enrollment, local grant, or general-purpose signing API.
// Trusted built-in caller supplies the reviewed companion resource/purpose.
export const INSTALLATION_FIXTURE_RESOURCE="https://rebuild-installation.invalid/companion";
const encodeBytes=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const utf8=new TextEncoder(),decoder=new TextDecoder("utf-8",{fatal:true});
const segment=value=>encodeBytes(utf8.encode(JSON.stringify(value)));
const exact=(value,keys)=>value!==null&&typeof value==="object"&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
function decode(value,max=2048){
 if(typeof value!=="string"||!value.length||value.length>max||! /^[A-Za-z0-9_-]+$/.test(value))throw Error("Invalid proof challenge");
 const bytes=Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
 if(encodeBytes(bytes)!==value)throw Error("Invalid proof challenge");
 return bytes;
}
export async function createInstallationKey({resource,now=Date.now}={}){
 const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},false,["sign","verify"]);
 return createInstallationSigner(pair,{resource,now});
}
// Internal trusted key owner only. Never expose this to a message handler.
export async function createInstallationSigner(pair,{resource,now=Date.now}={}){
 const url=new URL(resource);
 if(typeof resource!=="string"||resource!==INSTALLATION_FIXTURE_RESOURCE||resource!==url.href||url.protocol!=="https:"||url.pathname!=="/companion"||url.username||url.password||url.search||url.hash||typeof now!=="function")throw Error("Invalid installation configuration");
 const {privateKey:secret,publicKey}=pair??{};
 if(secret?.type!=="private"||secret.extractable!==false||secret.algorithm?.name!=="ECDSA"||secret.algorithm?.namedCurve!=="P-256"||secret.usages.length!==1||secret.usages[0]!=="sign"||publicKey?.type!=="public"||publicKey.algorithm?.name!=="ECDSA"||publicKey.algorithm?.namedCurve!=="P-256"||publicKey.usages.length!==1||publicKey.usages[0]!=="verify")throw Error("Invalid installation key");
 // Validate the persisted pair really corresponds; no key export or user data.
 const check=crypto.getRandomValues(new Uint8Array(32));
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},secret,check);
 if(!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},publicKey,sig,check))throw Error("Invalid installation key");
 let privateKey=secret;
 const {kty,crv,x,y}=await crypto.subtle.exportKey("jwk",publicKey);
 const publicJwk=Object.freeze({kty,crv,x,y});
 // RFC 7638 lexicographic member order for an EC public JWK.
 const keyThumbprint=encodeBytes(new Uint8Array(await crypto.subtle.digest("SHA-256",utf8.encode(JSON.stringify({crv,kty,x,y})))));
 const header=segment({alg:"ES256",typ:"smi-installation-proof+jwt",kid:keyThumbprint});
 let busy=false;
 function close(){privateKey=null}
 async function prove(challenge,purpose){
  if(!privateKey||busy)throw Error("Installation proof unavailable");
  busy=true;
  try{
   const at=now();
   if(!["enroll","connect"].includes(purpose)||!Number.isSafeInteger(at)||
     !exact(challenge,["challengeId","expiresAt","signingInput"])||
     !Number.isSafeInteger(challenge.expiresAt)||challenge.expiresAt<=at||challenge.expiresAt>at+65000||
     typeof challenge.signingInput!=="string"||challenge.signingInput.length>2048||
     typeof challenge.challengeId!=="string"||challenge.challengeId.length!==43||decode(challenge.challengeId,43).length!==32)throw Error("Invalid challenge");
   const {signingInput,expiresAt,challengeId}=challenge;
   const [h,p,...extra]=signingInput.split(".");
   if(extra.length||h!==header||!p)throw Error("Invalid challenge header");
   const claims=JSON.parse(decoder.decode(decode(p)));
   if(!exact(claims,["aud","jti","iat","exp","purpose"])||
     claims.aud!==resource||claims.jti!==challengeId||claims.purpose!==purpose||
     !Number.isSafeInteger(claims.iat)||!Number.isSafeInteger(claims.exp)||
     claims.iat<0||claims.exp<=claims.iat||claims.exp-claims.iat>60||claims.iat>Math.floor(at/1000)+5||
     claims.exp*1000!==expiresAt||
     p!==segment({aud:resource,jti:challengeId,iat:claims.iat,exp:claims.exp,purpose}))throw Error("Invalid challenge payload");
   const key=privateKey,signature=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,utf8.encode(signingInput));
   if(privateKey!==key||now()>=expiresAt||signature.byteLength!==64)throw Error("Expired or closed");
   return signingInput+"."+encodeBytes(new Uint8Array(signature));
  }catch{throw Error("Installation proof denied")}
  finally{busy=false}
 }
 return Object.freeze({publicJwk,keyThumbprint,prove,close});
}
