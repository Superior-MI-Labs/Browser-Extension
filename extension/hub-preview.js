import {HUB_ORIGIN,HUB_PREVIEW_URL,helloResult} from "./hub-preview-protocol.js";
const $=id=>document.getElementById(id);
let frame=null,timer=null,accepted=false,loads=0;
function reset(){
 clearTimeout(timer);timer=null;accepted=false;loads=0;
 frame?.remove();frame=null;
}
function fail(message){reset();$("status").textContent=message;$("retry").disabled=false;}
function start(){
 reset();
 $("status").textContent="Loading anonymous Hub preview…";
 $("retry").disabled=true;
 const next=document.createElement("iframe");
 // Native credentialless capability is required; never silently fall back to a credentialed frame.
 if(!("credentialless" in next)){fail("Isolated frames are unavailable in this browser. Use local controls or open Hub.");return;}
 next.credentialless=true;
 if(next.credentialless!==true){fail("Isolated frame could not be established. Use local controls or open Hub.");return;}
 next.title="Anonymous Hub desktop preview";
 next.setAttribute("sandbox","allow-scripts allow-same-origin");
 next.referrerPolicy="no-referrer";
 next.setAttribute("allow","camera 'none'; microphone 'none'; geolocation 'none'");
 next.hidden=true;
 next.src=HUB_PREVIEW_URL;
 frame=next;
 next.addEventListener("load",()=>{
  if(frame!==next)return;
  if(++loads>1)fail("Preview navigated away. Retry or use local controls.");
 });
 next.addEventListener("error",()=>{if(frame===next)fail("Preview unavailable. Retry or use local controls.");});
 $("viewport").replaceChildren(next);
 timer=setTimeout(()=>{if(frame===next&&!accepted)fail("Hub preview unavailable or not enabled. Retry or use local controls.");},8000);
}
window.addEventListener("message",event=>{
 const active=frame;
 const reply=helloResult(event,active?.contentWindow,accepted);
 if(!reply||!active||frame!==active)return;
 accepted=true;clearTimeout(timer);timer=null;
 // Only this fixed, non-sensitive reply is sent. No worker dispatch or privilege.
 active.contentWindow.postMessage(reply,HUB_ORIGIN);
 active.hidden=false;
 $("status").textContent="Connected · anonymous Hub preview";
 $("retry").disabled=false;
});
$("retry").addEventListener("click",start);
$("local").addEventListener("click",()=>{reset();location.replace(chrome.runtime.getURL("popup.html"));});
$("expand").addEventListener("click",async()=>{
 try{await chrome.tabs.create({url:HUB_ORIGIN+"/"});}
 catch{$("status").textContent="Unable to open Hub. Use local controls or retry.";}
});
window.addEventListener("pagehide",reset,{once:true});
start();
