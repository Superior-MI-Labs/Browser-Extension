// A historical diagnostic receipt, never a token, session or authorization.
export const ACCOUNT_CHECK_KEY="smi.account.check.v1";
export const ACCOUNT_FAILURES=Object.freeze(["metadata_unavailable","metadata_mismatch","provider_launch_failed","callback_rejected","token_exchange_failed","gateway_verification_failed","gateway_credential_rejected","gateway_unavailable","local_setup_failed","identity_unavailable","callback_mismatch"]);
export function normalizeAccountCheck(raw,version,now=Date.now()){
 if(!raw||raw.version!==version||!Number.isSafeInteger(raw.at)||raw.at<0||raw.at>now||
 !["passed","failed"].includes(raw.status)||raw.status==="passed"&&raw.code!==null||raw.status==="failed"&&!ACCOUNT_FAILURES.includes(raw.code))return null;
 return Object.freeze({version,at:raw.at,status:raw.status,code:raw.code});
}
export function accountSummary(raw,version){
 const receipt=normalizeAccountCheck(raw,version);
 return receipt? "Last check: "+(receipt.status==="passed"?"passed":"failed ("+receipt.code+")")+" · "+new Date(receipt.at).toLocaleTimeString():"No completed account check this session.";
}
export async function readAccountSummary(api=chrome){
 const raw=(await api.storage.session.get(ACCOUNT_CHECK_KEY))[ACCOUNT_CHECK_KEY];
 return accountSummary(raw,api.runtime.getManifest().version);
}
export async function saveAccountCheck(status,code=null,api=chrome){
 const version=api.runtime.getManifest().version;
 const receipt=normalizeAccountCheck({version,status,code,at:Date.now()},version);
 if(!receipt)throw Error("Invalid account check receipt");
 await api.storage.session.set({[ACCOUNT_CHECK_KEY]:receipt});
}

// Public projection only; callers never receive stored credentials.
export async function readAccountState(api=chrome){const r=await api.runtime.sendMessage({type:"account.status"});if(!r?.account||r.error)throw Error("Account service unavailable");return r.account;}
// Shared, finite presentation state; never an authorization decision.
export function accountPhase(a,now=Date.now()){
 if(!a||!["signed-in","signed-out"].includes(a.status))return "unavailable";
 if(a.status==="signed-in"){
  if(!Number.isSafeInteger(a.expiresAt))return "unavailable";
  if(a.expiresAt>now)return "signed-in";
 }
 return a.busy===true?"checking":"signed-out";
}
export function accountStateLabel(a,now=Date.now()){
 const phase=accountPhase(a,now);
 if(phase==="signed-in")return Number.isSafeInteger(a.verifiedAt)?"Signed in · verified "+new Date(a.verifiedAt).toLocaleTimeString():"Signed in";
 return phase==="checking"?"Signing in…":phase==="signed-out"?"Not signed in":"Account status unavailable.";
}

// Presentation of worker-projected expiry only; never extends or renews a session.
export function accountExpiryLabel(a,now=Date.now()){
 if(accountPhase(a,now)==="signed-in")return "Expires: "+new Date(a.expiresAt).toLocaleTimeString()+" · ends on browser restart. No automatic renewal.";
 return "Staging credentials expire automatically at the issuer’s deadline. Sign in again after expiry or browser restart. Verify session does not renew a credential.";
}
