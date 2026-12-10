import {CALLBACK_PATH,redirectFor,verifyRedirect,STAGING_GATEWAY} from "./sdk/oauth-preflight.js";
import {ACCOUNT_CHECK_KEY,readAccountSummary,readAccountState,accountStateLabel} from "./account-status.js";
import {BridgeClient} from "./sdk/client.js";
const $=id=>document.getElementById(id);
$("callback").value=redirectFor(chrome.runtime.id);
$("build-version").textContent="Installed version "+chrome.runtime.getManifest().version;
const refreshAccountReceipt=async()=>{$("account-receipt").textContent=await readAccountSummary();};
refreshAccountReceipt().catch(()=>{});
chrome.storage.onChanged.addListener((c,a)=>{if(a==="session"&&c[ACCOUNT_CHECK_KEY])refreshAccountReceipt().catch(()=>{});});
let client=null,job=null,selectedTarget=null;
function render(){
 const r=client?.registry,approved=r?.approved===true&&r.role==="client";
 $("status").textContent=!client?"Disconnected":!r?"Connecting":approved?"Approved · local echo only":"Waiting for local approval";
 $("expiry").textContent=approved&&r.expiresAt?"Expires: "+new Date(r.expiresAt).toLocaleTimeString():"";
 $("peer").replaceChildren();
 if(approved)for(const e of r.endpoints){if(!e.capabilities?.some(c=>c.id==="echo"))continue;const o=document.createElement("option");o.value=e.id;o.textContent=e.name??e.id;$("peer").append(o);}
 if(approved){
  const choices=[...$("peer").options];
  if(selectedTarget===null&&choices.some(o=>o.value==="gateway-echo"))selectedTarget="gateway-echo";
  $("peer").value=choices.some(o=>o.value===selectedTarget)?selectedTarget:"";
 }
 $("connect").disabled=!!client;$("disconnect").disabled=!client;$("peer").disabled=!approved||!!job;
 $("send").disabled=!approved||!$("peer").value||!!job;$("cancel").disabled=!job;
}
$("connect").addEventListener("click",()=>{
 if(client)return;
 try{let instance;instance=new BridgeClient(chrome.runtime.id,event=>{
  if(client!==instance)return;
  if(event.type==="disconnected"){client=null;selectedTarget=null;const old=job;job=null;old?.abort();$("result").textContent="";}
  else if(event.type==="registry"&&event.role!=="client")instance.disconnect();
  render();
 },[],{internal:true});client=instance;$("result").textContent="";}
 catch{$("result").textContent="Local connection unavailable.";}render();
});
$("disconnect").addEventListener("click",()=>client?.disconnect());
$("peer").addEventListener("change",()=>{selectedTarget=$("peer").value;$("result").textContent="";render();});
$("send").addEventListener("click",async()=>{
 if(!client||job||!$("peer").value)return;
 const target=$("peer").value,current=client,controller=new AbortController();job=controller;$("result").textContent="Waiting…";render();
 try{const output=await current.request(target,"echo",{text:$("message").value},{signal:controller.signal,timeoutMs:10000});if(job===controller&&client===current)$("result").textContent=output.text;}
 catch(e){if(job===controller&&client===current)$("result").textContent=e.message;}
 finally{if(job===controller)job=null;render();}
});
$("cancel").addEventListener("click",()=>job?.abort());
window.addEventListener("pagehide",()=>{job?.abort();client?.disconnect();});
render();

const identityPermission={permissions:["identity"]};let identitySeq=0;
async function identityStatus(){
 const seq=++identitySeq,granted=await chrome.permissions.contains(identityPermission);
 if(seq!==identitySeq)return;
 $("identity-revoke").disabled=!granted;
 if(!granted){$("identity-status").textContent="Identity permission not granted.";return;}
 try{verifyRedirect(chrome.identity.getRedirectURL(CALLBACK_PATH),chrome.runtime.id);$("identity-status").textContent="Browser callback verified. Device pairing remains disabled.";}
 catch{$("identity-status").textContent="Callback mismatch or identity API unavailable.";}
}
$("identity-check").addEventListener("click",async()=>{try{await chrome.permissions.request(identityPermission);await identityStatus();}catch{$("identity-status").textContent="Identity permission unavailable.";}});
$("identity-revoke").addEventListener("click",async()=>{try{await chrome.permissions.remove(identityPermission);await identityStatus();}catch{$("identity-status").textContent="Could not revoke; review extension permissions.";}});
chrome.permissions.onAdded.addListener(()=>identityStatus().catch(()=>{}));
chrome.permissions.onRemoved.addListener(()=>identityStatus().catch(()=>{}));
identityStatus().catch(()=>{$("identity-status").textContent="Identity API unavailable.";});

 // Exact staging origins, reviewed against live resource metadata. No wildcard
 // optional host grant and no user/model-supplied authorization endpoint.
 const STAGING_ISSUER="https://organic-school-43-staging.authkit.app";
 const accountHosts={origins:[STAGING_GATEWAY+"/*",STAGING_ISSUER+"/*"]};
 const accountPermissions={permissions:["identity"],...accountHosts};
 let accountJob=false,seq=0,actionEpoch=0,expiryTimer;
 const messages={identity_unavailable:"Browser identity API is unavailable.",callback_mismatch:"Browser callback mismatch.",metadata_unavailable:"Gateway configuration unavailable.",metadata_mismatch:"Gateway configuration mismatch.",provider_launch_failed:"Provider sign-in window failed or was closed.",callback_rejected:"Provider callback was rejected or expired.",token_exchange_failed:"WorkOS authorization code exchange failed.",gateway_verification_failed:"The gateway response could not be verified. Sign in again or check service status.",gateway_credential_rejected:"This sign-in was not accepted by the gateway. Check that you selected the authorized account.",gateway_unavailable:"The gateway could not complete the check. Try again when the service is available.",local_setup_failed:"Local identity or permission check failed.",busy:"An account operation is already running.",cancelled:"Account check cancelled. Close any remaining provider sign-in window."};
 function renderAccount(a){
  clearTimeout(expiryTimer);
  const signed=a.status==="signed-in"&&a.expiresAt>Date.now();
  $("account-session-state").textContent=accountStateLabel(a);
  $("account-expiry").textContent=signed?"Expires: "+new Date(a.expiresAt).toLocaleTimeString():"Short-lived staging sessions expire automatically. Sign in again to start a new session.";
  $("account-check").disabled=accountJob||a.busy;
  $("account-cancel").disabled=!a.busy&&!accountJob;
  $("account-recheck").disabled=!signed||a.busy||accountJob;
  $("account-sign-out").disabled=!signed&&!a.busy&&!accountJob;
  if(signed)expiryTimer=setTimeout(()=>refreshAccount().catch(()=>{}),Math.max(0,a.expiresAt-Date.now()+20));
 }
 async function refreshAccount(){const n=++seq,a=await readAccountState();if(n===seq)renderAccount(a);}
 async function command(type){const out=await chrome.runtime.sendMessage({type});if(!out||out.error)throw Error("Account service unavailable");return out;}
 async function perform(type){
  if(accountJob)return;accountJob=true;const attempt=++actionEpoch;
  $("account-check").disabled=true;$("account-recheck").disabled=true;$("account-cancel").disabled=false;
  $("account-status").textContent=type==="account.signIn"?"Requesting account permissions…":"Verifying account…";
  try{
   if(type==="account.signIn"){
    const granted=await chrome.permissions.request(accountPermissions);
    if(attempt!==actionEpoch)return;
    if(!granted){$("account-status").textContent="Account permissions not granted.";return;}
    $("account-status").textContent="Checking gateway; complete sign-in in the provider window…";
   }
   const out=await command(type);
   if(attempt!==actionEpoch)return;
   $("account-status").textContent=out.errorCode?(messages[out.errorCode]??messages.local_setup_failed)+" ["+out.errorCode+"]":out.account.status==="signed-in"?"Account authentication passed. Device not enrolled; remote access disabled.":"No active account session.";
  }catch{if(attempt===actionEpoch)$("account-status").textContent="Account service unavailable.";}
  finally{accountJob=false;await refreshAccount().catch(()=>{});}
 }
 $("account-check").addEventListener("click",()=>perform("account.signIn"));
 $("account-recheck").addEventListener("click",()=>perform("account.recheck"));
 $("account-cancel").addEventListener("click",async()=>{++actionEpoch;try{await command("account.cancel");$("account-status").textContent=messages.cancelled;await refreshAccount();}catch{$("account-status").textContent="Account service unavailable.";}});
 $("account-sign-out").addEventListener("click",async()=>{++actionEpoch;try{await command("account.signOut");$("account-status").textContent="Signed out of this extension. Provider consent is separate.";await refreshAccount();}catch{$("account-status").textContent="Account service unavailable.";}});
 $("account-revoke").addEventListener("click",async()=>{++actionEpoch;try{await command("account.signOut");await chrome.permissions.remove(accountHosts);$("account-status").textContent="Account host access revoked. Provider consent is separate.";await refreshAccount();}catch{$("account-status").textContent="Could not revoke; review extension permissions.";}});
 chrome.runtime.onMessage.addListener((m,sender)=>{if(sender.id===chrome.runtime.id&&m?.type==="account.changed")refreshAccount().catch(()=>{});});
 chrome.storage.onChanged.addListener((c,a)=>{if(a==="session"&&c["smi.account.session.v1"])refreshAccount().catch(()=>{});});
 refreshAccount().catch(()=>{$("account-session-state").textContent="Account status unavailable.";});

// Local-only preparation; no credential, account identity, fingerprint or key
// crosses the UI boundary. Only an explicit button action creates a key.
let installationBusy=false,installationSeq=0;
async function installationStatus(prepare=false){
 if(installationBusy)return;
 const seq=++installationSeq;installationBusy=prepare;
 $("installation-prepare").disabled=true;
 if(prepare)$("installation-status").textContent="Preparing this browser…";
 try{
  const out=await chrome.runtime.sendMessage({type:prepare?"installation.prepare":"installation.status"});
  if(seq!==installationSeq)return;
  const state=out?.installation?.status;
  $("installation-status").textContent=state==="prepared"?"Browser prepared locally. Not enrolled; remote access disabled.":state==="not-prepared"?"Browser not prepared.":"Local device storage unavailable.";
  $("installation-prepare").disabled=state!=="not-prepared";
 }catch{if(seq===installationSeq){$("installation-status").textContent="Local device storage unavailable.";}}
 finally{if(seq===installationSeq)installationBusy=false;}
}
$("installation-prepare").addEventListener("click",()=>installationStatus(true));
installationStatus();
