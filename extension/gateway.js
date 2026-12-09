import {CALLBACK_PATH,redirectFor,verifyRedirect,prepareCompanionAccountCheck,STAGING_GATEWAY} from "./sdk/oauth-preflight.js";
import {ACCOUNT_CHECK_KEY,ACCOUNT_FAILURES,readAccountSummary,saveAccountCheck} from "./account-status.js";
import {BridgeClient} from "./sdk/client.js";
const $=id=>document.getElementById(id);
$("callback").value=redirectFor(chrome.runtime.id);
$("build-version").textContent="Installed version "+chrome.runtime.getManifest().version;
const refreshAccountReceipt=async()=>{$("account-receipt").textContent=await readAccountSummary();};
const recordAccount=async(status,code=null)=>{try{await saveAccountCheck(status,code);await refreshAccountReceipt();}catch{}};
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
 let accountJob=null;
 function accountBusy(busy){
  $("account-check").disabled=busy;
  $("account-cancel").disabled=!busy;
  $("account-revoke").disabled=busy;
 }
 function cancelAccount(message){
  accountJob?.abort();
  $("account-status").textContent=message;
 }
 $("account-check").addEventListener("click",async()=>{
  if(accountJob)return;
  const controller=new AbortController();accountJob=controller;
  accountBusy(true);$("account-status").textContent="Requesting optional account permissions…";
  try{
   // permissions.request must be initiated by this explicit user gesture.
   const granted=await chrome.permissions.request(accountPermissions);
   if(controller.signal.aborted)return;
   const stillGranted=granted&&await chrome.permissions.contains(accountPermissions);
   if(controller.signal.aborted)return;
   if(!stillGranted){$("account-status").textContent="Account permissions not granted.";return;}
   if(controller.signal.aborted)return;
   if(typeof chrome.identity?.getRedirectURL!=="function"||typeof chrome.identity?.launchWebAuthFlow!=="function")throw Object.assign(Error("Browser identity unavailable"),{code:"identity_unavailable"});
   try{verifyRedirect(chrome.identity.getRedirectURL(CALLBACK_PATH),chrome.runtime.id);}catch{throw Object.assign(Error("Browser callback mismatch"),{code:"callback_mismatch"});}
   $("account-status").textContent="Checking staging configuration (free hosting may need to wake up)…";
   const check=await prepareCompanionAccountCheck({expectedId:chrome.runtime.id,signal:controller.signal});
   if(check.issuer!==STAGING_ISSUER||controller.signal.aborted||!await chrome.permissions.contains(accountPermissions)||controller.signal.aborted)throw Object.assign(Error("Staging configuration mismatch"),{code:"metadata_mismatch"});
   $("account-status").textContent="Complete sign-in in the provider window…";
   const result=await check.run({signal:controller.signal,launch:async url=>{
    if(controller.signal.aborted||!await chrome.permissions.contains(accountPermissions)||controller.signal.aborted)throw Error("Permission removed");
    const endpoint=new URL(url);
    if(endpoint.origin!==STAGING_ISSUER||endpoint.pathname!=="/oauth2/authorize")throw Error("Unexpected issuer");
    // Callback form works across Chromium-derived browsers; never expose
    // the raw lastError or callback URL to UI or logs.
    return new Promise((resolve,reject)=>{
     chrome.identity.launchWebAuthFlow({url,interactive:true},callback=>{
      if(chrome.runtime.lastError||typeof callback!=="string")reject(Error("Browser sign-in unavailable"));
      else resolve(callback);
     });
    });
   }});
   if(controller.signal.aborted)return;
   if(!await chrome.permissions.contains(accountPermissions)||controller.signal.aborted||result.authenticated!==true)throw Error("Permission removed");
   $("account-status").textContent="Account authentication passed. Device not enrolled; remote access disabled.";
   await recordAccount("passed");
  }catch(error){
   if(!controller.signal.aborted){
    const messages={identity_unavailable:"Browser identity API is unavailable. Check browser compatibility and identity permission.",callback_mismatch:"The browser callback differs from the installed extension ID.",metadata_unavailable:"Gateway configuration unavailable. Check network access and retry after the staging server wakes up.",metadata_mismatch:"Gateway configuration does not match this installed extension. Verify the callback.",provider_launch_failed:"Provider sign-in window failed or was closed.",callback_rejected:"Provider sign-in callback was rejected or expired.",token_exchange_failed:"WorkOS authorization code exchange failed.",gateway_verification_failed:"Gateway rejected the account credential or could not verify it."};
    const stage=ACCOUNT_FAILURES.includes(error?.code)?error.code:"local_setup_failed";
    $("account-status").textContent=(messages[stage]??"Local identity or permission check failed.")+" ["+stage+"]";
    await recordAccount("failed",stage);
   }
  }finally{if(accountJob===controller){accountJob=null;accountBusy(false);}}
 });
 $("account-cancel").addEventListener("click",()=>cancelAccount("Account check cancelled. Close any remaining provider sign-in window."));
 $("account-revoke").addEventListener("click",async()=>{
  if(accountJob)return;
  accountBusy(true);$("account-cancel").disabled=true;
  cancelAccount("Account check cleared; removing optional host access…");
  try{
   await chrome.permissions.remove(accountHosts);
   $("account-status").textContent=await chrome.permissions.contains(accountHosts)?"Host access remains; review extension permissions.":"Account host access revoked. Provider consent is separate.";
  }catch{$("account-status").textContent="Could not remove host access; review extension permissions.";}
  finally{accountBusy(false);}
 });
 chrome.permissions.onRemoved.addListener(removed=>{
  if(removed.permissions?.includes("identity")||removed.origins?.some(o=>accountHosts.origins.includes(o)))cancelAccount("Account permissions changed. Start a fresh check.");
 });
 window.addEventListener("pagehide",()=>accountJob?.abort());
