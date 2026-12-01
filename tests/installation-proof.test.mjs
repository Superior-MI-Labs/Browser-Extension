import test from "node:test";
import assert from "node:assert/strict";
import {createInstallationKey} from "../website/sdk/installation-proof.js";
const resource="https://gateway.example.test/companion",epoch=1700000000123;
const b64=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
function challenge(key,{purpose="enroll",aud=resource,nonce=Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url"),iat=Math.floor(epoch/1000),exp=Math.floor(epoch/1000)+30,header={},payload={}}={}){
 const h={alg:"ES256",typ:"smi-installation-proof+jwt",kid:key.keyThumbprint,...header};
 const p={aud,jti:nonce,iat,exp,purpose,...payload};
 return {challengeId:nonce,expiresAt:exp*1000,signingInput:b64(h)+"."+b64(p)};
}
test("nonextractable key projection and fixed proof verified with actual WebCrypto",async()=>{
 const k=await createInstallationKey({resource,now:()=>epoch});
 assert.deepEqual(Object.keys(k).sort(),["close","keyThumbprint","prove","publicJwk"]);
 assert.deepEqual(Object.keys(k.publicJwk).sort(),["crv","kty","x","y"]);
 const c=challenge(k),proof=await k.prove(c,"enroll"),[h,p,s]=proof.split(".");
 assert.equal(h+"."+p,c.signingInput);
 const publicKey=await crypto.subtle.importKey("jwk",k.publicJwk,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
 assert.equal(await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},publicKey,Buffer.from(s,"base64url"),new TextEncoder().encode(c.signingInput)),true);
 k.close();await assert.rejects(k.prove(c,"enroll"),/unavailable/);
});
test("wrong key, resource, purpose, timing, extra claims and arbitrary signing denied",async()=>{
 const k=await createInstallationKey({resource,now:()=>epoch}),other=await createInstallationKey({resource,now:()=>epoch});
 for(const c of [
  challenge(other),challenge(k,{aud:"https://other.example.test/companion"}),challenge(k,{purpose:"connect"}),challenge(k,{exp:Math.floor(epoch/1000)}),challenge(k,{iat:Math.floor(epoch/1000)+10}),challenge(k,{exp:Math.floor(epoch/1000)+61}),challenge(k,{header:{jwk:k.publicJwk}}),challenge(k,{payload:{command:"arbitrary"}}),{...challenge(k),signingInput:"arbitrary"}, {...challenge(k),challengeId:"x"}
 ])await assert.rejects(k.prove(c,"enroll"),/denied/);
 assert.match(await k.prove(challenge(k,{purpose:"connect"}),"connect"),/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
});
test("concurrent signing, close and expiry during async signing fail closed",async()=>{
 let time=epoch;const k=await createInstallationKey({resource,now:()=>time}),c=challenge(k);
 const pending=k.prove(c,"enroll");await assert.rejects(k.prove(c,"enroll"),/unavailable/);await pending;
 const late=k.prove(c,"enroll");time=c.expiresAt;await assert.rejects(late,/denied/);
 time=epoch;const closed=k.prove(c,"enroll");k.close();await assert.rejects(closed,/denied/);
});
