import {CALLBACK_PATH,redirectFor,verifyRedirect} from "./sdk/oauth-preflight.js";
import {BridgeClient} from "./sdk/client.js";
const $=id=>document.getElementById(id);
$("callback").value=redirectFor(chrome.runtime.id);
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
 try{verifyRedirect(chrome.identity.getRedirectURL(CALLBACK_PATH),chrome.runtime.id);$("identity-status").textContent="Browser callback verified. Login and pairing remain disabled.";}
 catch{$("identity-status").textContent="Callback mismatch or identity API unavailable.";}
}
$("identity-check").addEventListener("click",async()=>{try{await chrome.permissions.request(identityPermission);await identityStatus();}catch{$("identity-status").textContent="Identity permission unavailable.";}});
$("identity-revoke").addEventListener("click",async()=>{try{await chrome.permissions.remove(identityPermission);await identityStatus();}catch{$("identity-status").textContent="Could not revoke; review extension permissions.";}});
chrome.permissions.onAdded.addListener(()=>identityStatus().catch(()=>{}));
chrome.permissions.onRemoved.addListener(()=>identityStatus().catch(()=>{}));
identityStatus().catch(()=>{$("identity-status").textContent="Identity API unavailable.";});
