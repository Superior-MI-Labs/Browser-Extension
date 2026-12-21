import {HUB_ORIGIN,HUB_PREVIEW_URL,helloResult,shieldRequest,shieldResult,shieldAccess} from "./hub-preview-protocol.js";
import {createShieldGate} from "./hub-shield-gate.js";
const $=id=>document.getElementById(id);
let frame=null,timer=null,accepted=false,loads=0,helloId=null,gate=null,reviewTimer=null;
const trusted=event=>event.isTrusted&&navigator.userActivation?.isActive===true;
function post(data){if(data&&frame&&accepted)frame.contentWindow.postMessage(data,HUB_ORIGIN);}
function clearReview(){
 clearTimeout(reviewTimer);reviewTimer=null;
 $("shield-review").hidden=true;
 if($("shield-dialog").open)$("shield-dialog").close();
}
function updateConnection(){
 $("shield-connect").disabled=!accepted||!gate||chrome.extension.inIncognitoContext===true;
 $("shield-connect").textContent=gate?.granted?"Disconnect Shield":"Connect Shield";
 $("shield-connect").setAttribute("aria-pressed",String(gate?.granted===true));
}
function reset(){
 clearTimeout(timer);timer=null;accepted=false;loads=0;helloId=null;gate=null;clearReview();
 frame?.remove();frame=null;updateConnection();
}
function fail(message){reset();$("status").textContent=message;$("retry").disabled=false;}
function start(){
 reset();
 $("status").textContent="Loading anonymous Hub preview…";
 $("retry").disabled=true;
 const next=document.createElement("iframe");
 if(!("credentialless" in next)){fail("Isolated frames are unavailable in this browser. Use local controls or open Hub.");return;}
 next.credentialless=true;
 if(next.credentialless!==true){fail("Isolated frame could not be established. Use local controls or open Hub.");return;}
 next.title="Anonymous Hub desktop preview";
 next.setAttribute("sandbox","allow-scripts allow-same-origin");
 next.referrerPolicy="no-referrer";
 next.setAttribute("allow","camera 'none'; microphone 'none'; geolocation 'none'");
 next.hidden=true;next.src=HUB_PREVIEW_URL;frame=next;
 next.addEventListener("load",()=>{if(frame===next&&++loads>1)fail("Preview navigated away. Retry or use local controls.");});
 next.addEventListener("error",()=>{if(frame===next)fail("Preview unavailable. Retry or use local controls.");});
 $("viewport").replaceChildren(next);
 timer=setTimeout(()=>{if(frame===next&&!accepted)fail("Hub preview unavailable or not enabled. Retry or use local controls.");},8000);
}
function handle(result,current=gate){
 if(!result||!current||gate!==current)return;
 if(result.kind==="reply"){
  if(!current.pending)clearReview();
  post(shieldResult(result.requestId,result.status));return;
 }
 if(result.kind==="review"){
  $("shield-review").hidden=false;
  $("shield-request-text").textContent=result.enabled?"Enable Shield's local third-party domain blocking?":"Disable Shield's local third-party domain blocking?";
  reviewTimer=setTimeout(()=>handle(current.expire(),current),Math.max(0,result.expires-Date.now()));
  return;
 }
 if(result.kind==="read"||result.kind==="write"){
  if(result.kind==="write")clearReview();
  const request=result.kind==="read"?{type:"companion.shield.status"}:{type:"companion.shield.setEnabled",enabled:result.enabled};
  // No generic message forwarding. A write is reachable only by local approval.
  chrome.runtime.sendMessage(request).then(response=>{
   if(gate!==current||!current.complete(result.requestId))return;
   post(shieldResult(result.requestId,"ok",response?.shield)??shieldResult(result.requestId,"unavailable"));
  },()=>{if(gate===current&&current.complete(result.requestId))post(shieldResult(result.requestId,"unavailable"));});
 }
}
window.addEventListener("message",event=>{
 const active=frame;
 const reply=helloResult(event,active?.contentWindow,accepted);
 if(reply&&active&&frame===active){
  accepted=true;helloId=reply.requestId;gate=createShieldGate();clearTimeout(timer);timer=null;
  post(reply);active.hidden=false;
  $("status").textContent="Connected · anonymous Hub preview";$("retry").disabled=false;updateConnection();return;
 }
 const request=shieldRequest(event,active?.contentWindow,accepted);
 if(!request||!gate||frame!==active||chrome.extension.inIncognitoContext===true)return;
 handle(gate.expire());handle(gate.request(request));
});
$("shield-connect").addEventListener("click",event=>{
 if(!trusted(event)||!gate||!accepted||chrome.extension.inIncognitoContext===true)return;
 handle(gate.setGranted(!gate.granted));updateConnection();post(shieldAccess(helloId,gate.granted));
});
$("shield-review").addEventListener("click",event=>{
 if(!trusted(event)||!gate)return;
 handle(gate.expire());if(gate.pending&&!$("shield-dialog").open)$("shield-dialog").showModal();
});
$("shield-approve").addEventListener("click",event=>{if(trusted(event)&&gate&&$("shield-dialog").open)handle(gate.approve());});
$("shield-deny").addEventListener("click",event=>{if(trusted(event)&&gate)handle(gate.decline());});
$("shield-dialog").addEventListener("cancel",event=>{event.preventDefault();if(gate)handle(gate.decline());});
$("retry").addEventListener("click",start);
$("local").addEventListener("click",()=>{reset();location.replace(chrome.runtime.getURL("popup.html"));});
$("expand").addEventListener("click",async()=>{try{await chrome.tabs.create({url:HUB_ORIGIN+"/"});}catch{$("status").textContent="Unable to open Hub. Use local controls or retry.";}});
window.addEventListener("pagehide",reset,{once:true});
start();
