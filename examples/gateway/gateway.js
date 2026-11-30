import {DEV_REDIRECT,CALLBACK_PATH,verifyRedirect} from "./oauth-preflight.js";
import {BridgeClient} from "./client.js";
const $=id=>document.getElementById(id);
$("own").value=chrome.runtime.id;
let client=null,job=null;
function render(){
 const state=client?.registry,approved=state?.approved===true&&state.role==="client",before=$("peer").value;
 $("status").textContent=!client?"Disconnected":!state?"Connecting":state.role!=="client"?"Register as a request-only client":approved?"Approved · echo only":"Waiting for local approval";
 $("generation").textContent=state?.connection?"Connection: "+state.connection:"";
 $("expiry").textContent=approved&&state.expiresAt?"Expires: "+new Date(state.expiresAt).toLocaleTimeString():"";
 $("peer").replaceChildren();
 if(approved)for(const e of state.endpoints){if(!e.capabilities?.some(c=>c.id==="echo"))continue;const option=document.createElement("option");option.value=e.id;option.textContent=e.name??e.id;$("peer").append(option);}
 if([...$("peer").options].some(o=>o.value===before))$("peer").value=before;
 $("connect").disabled=!!client;$("disconnect").disabled=!client;$("peer").disabled=!approved||!!job;
 $("send").disabled=!approved||!$("peer").value||!!job;$("cancel").disabled=!job;
}
$("connect").addEventListener("click",()=>{
 try{let instance;instance=new BridgeClient($("bridge").value.trim(),event=>{
  if(client!==instance)return;
  if(event.type==="disconnected")client=null;
  else if(event.type==="registry"&&event.role!=="client"){instance.disconnect();$("result").textContent="Wrong registration role. Register as request-only client.";}
  render();
 },[]);client=instance;$("result").textContent="";}
 catch(e){$("result").textContent=e.message;}render();
});
$("disconnect").addEventListener("click",()=>client?.disconnect());
$("send").addEventListener("click",async()=>{
 if(!client||job)return;
 const controller=new AbortController();job=controller;$("result").textContent="Waiting…";render();
 try{const output=await client.request($("peer").value,"echo",{text:$("message").value},{signal:controller.signal,timeoutMs:10000});$("result").textContent=output.text;}
 catch(e){$("result").textContent=e.message;}
 finally{if(job===controller)job=null;render();}
});
$("cancel").addEventListener("click",()=>job?.abort());
window.addEventListener("pagehide",()=>{job?.abort();client?.disconnect();});
render();

const identityPermission={permissions:["identity"]};
$("oauth-redirect").value=DEV_REDIRECT;
let identitySeq=0;
async function identityStatus(){
 const seq=++identitySeq,granted=await chrome.permissions.contains(identityPermission);
 if(seq!==identitySeq)return;
 $("identity-revoke").disabled=!granted;
 if(!granted){$("identity-status").textContent="Identity permission not granted.";return;}
 try{verifyRedirect(chrome.identity.getRedirectURL(CALLBACK_PATH));$("identity-status").textContent="Browser callback verified. Login and pairing remain disabled.";}
 catch{$("identity-status").textContent="Callback mismatch or identity API unavailable. Do not register this build.";}
}
$("identity-check").addEventListener("click",async()=>{try{await chrome.permissions.request(identityPermission);await identityStatus();}catch{$("identity-status").textContent="Identity permission unavailable."; }});
$("identity-revoke").addEventListener("click",async()=>{try{await chrome.permissions.remove(identityPermission);await identityStatus();}catch{$("identity-status").textContent="Could not revoke; review browser extension permissions."; }});
chrome.permissions.onRemoved.addListener(()=>identityStatus().catch(()=>{}));
chrome.permissions.onAdded.addListener(()=>identityStatus().catch(()=>{}));
identityStatus().catch(()=>{$("identity-status").textContent="Identity API unavailable.";});
