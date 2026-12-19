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

// Presentation observer. A known expiry is rendered locally before asking the
// worker for a fresh read-only projection; no renewal, network call or grant.
export function createAccountStatusObserver(render,{read=readAccountState,now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 let known=null,timer=null,sequence=0,stopped=false;
 function publish(account){
  if(timer!==null){clearTimer(timer);timer=null;}
  known=account;const time=now();
  render(account,time);
  if(accountPhase(account,time)==="signed-in"){
   const delay=Math.min(account.expiresAt-time,2147483647);
   timer=setTimer(()=>{timer=null;void refresh();},delay);
  }
 }
 async function refresh(){
  if(stopped)return;
  const turn=++sequence;
  // Deadline and wake-up reconciliation cannot depend on an available worker
  // or a storage event. An old in-flight read cannot overwrite a newer read.
  if(known?.status==="signed-in"&&accountPhase(known,now())!=="signed-in")publish(known);
  let account=null;try{account=await read();}catch{}
  if(!stopped&&turn===sequence)publish(account);
 }
 function stop(){stopped=true;sequence++;if(timer!==null){clearTimer(timer);timer=null;}}
 return Object.freeze({refresh,stop});
}
export function watchAccountStatus(render){
 const observer=createAccountStatusObserver(render);
 const visible=()=>{if(document.visibilityState==="visible")void observer.refresh();};
 document.addEventListener("visibilitychange",visible);
 window.addEventListener("focus",visible);
 window.addEventListener("pageshow",visible);
 window.addEventListener("pagehide",event=>{
  if(event.persisted)return;
  observer.stop();
  document.removeEventListener("visibilitychange",visible);
  window.removeEventListener("focus",visible);
  window.removeEventListener("pageshow",visible);
 });
 return observer;
}
