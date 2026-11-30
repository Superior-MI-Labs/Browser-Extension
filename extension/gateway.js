import {BridgeClient} from "./sdk/client.js";
const $=id=>document.getElementById(id);
$("callback").value="https://"+chrome.runtime.id+".chromiumapp.org/oauth/companion";
let client=null,job=null;
function render(){
 const r=client?.registry,approved=r?.approved===true&&r.role==="client",before=$("peer").value;
 $("status").textContent=!client?"Disconnected":!r?"Connecting":approved?"Approved · local echo only":"Waiting for local approval";
 $("expiry").textContent=approved&&r.expiresAt?"Expires: "+new Date(r.expiresAt).toLocaleTimeString():"";
 $("peer").replaceChildren();
 if(approved)for(const e of r.endpoints){if(!e.capabilities?.some(c=>c.id==="echo"))continue;const o=document.createElement("option");o.value=e.id;o.textContent=e.name??e.id;$("peer").append(o);}
 if([...$("peer").options].some(o=>o.value===before))$("peer").value=before;
 $("connect").disabled=!!client;$("disconnect").disabled=!client;$("peer").disabled=!approved||!!job;
 $("send").disabled=!approved||!$("peer").value||!!job;$("cancel").disabled=!job;
}
$("connect").addEventListener("click",()=>{
 if(client)return;
 try{let instance;instance=new BridgeClient(chrome.runtime.id,event=>{
  if(client!==instance)return;
  if(event.type==="disconnected"){client=null;job?.abort();}
  else if(event.type==="registry"&&event.role!=="client")instance.disconnect();
  render();
 },[],{internal:true});client=instance;$("result").textContent="";}
 catch{$("result").textContent="Local connection unavailable.";}render();
});
$("disconnect").addEventListener("click",()=>client?.disconnect());
$("send").addEventListener("click",async()=>{
 if(!client||job)return;
 const current=client,controller=new AbortController();job=controller;$("result").textContent="Waiting…";render();
 try{const output=await current.request($("peer").value,"echo",{text:$("message").value},{signal:controller.signal,timeoutMs:10000});if(job===controller&&client===current)$("result").textContent=output.text;}
 catch(e){if(job===controller)$("result").textContent=e.message;}
 finally{if(job===controller)job=null;render();}
});
$("cancel").addEventListener("click",()=>job?.abort());
window.addEventListener("pagehide",()=>{job?.abort();client?.disconnect();});
render();
