import {createSession,passed,exact} from "./session-core.js";
export const PERSONAL_ACCOUNT_SESSION_KEY="smi.account.personal-session.v2";
const validSubject=subject=>typeof subject==="string"&&/^[A-Za-z0-9_-]{1,160}$/.test(subject);
// Proposed personal login contract, not a deployed endpoint. The trusted
// adapter pins and verifies the exact provider/client/resource; this layer
// accepts only a fresh canonical receipt from that adapter, not token claims.
export function createPersonalAccountSession(options){
 const issuer=options?.issuer;
 let url;
 try{url=new URL(issuer)}catch{throw Error("Invalid pinned issuer");}
 if(url.protocol!=="https:"||url.origin!==issuer||url.username||url.password)throw Error("Invalid pinned issuer");
 const samePrincipal=(a,b)=>a.issuer===b.issuer&&a.subject===b.subject;
 const policy={
  key:PERSONAL_ACCOUNT_SESSION_KEY,
  valid:v=>exact(v,["accessToken","expiresAt","verifiedAt","issuer","subject"])&&v.issuer===issuer&&validSubject(v.subject),
  same:samePrincipal,
  principal:r=>exact(r,["version","status","authenticated","issuer","subject","deviceEnrolled","browserBridge"])&&r.version===1&&passed(r)&&r.issuer===issuer&&validSubject(r.subject)?{issuer,subject:r.subject}:null,
  keep:v=>({issuer:v.issuer,subject:v.subject}),
  personal:true
 };
 return createSession(options,policy);
}

