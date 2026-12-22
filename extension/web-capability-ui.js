import {WEB_OPERATIONS,createWebCapabilityProvider,createMediaPreview} from "./web-capability-provider.js";
const $=id=>document.getElementById(id),provider=createWebCapabilityProvider(),media=createMediaPreview();
let busy=false,mediaBusy=false,mediaActive=false,epoch=0,mediaEpoch=0;
function text(tag,value){const node=document.createElement(tag);node.textContent=value;return node;}
function render(){
 const ops=$("operations");ops.replaceChildren();
 for(const op of WEB_OPERATIONS){
  const item=document.createElement("article");item.className="permission-card";
  item.append(text("h3",op.label),text("p",op.note));
  const available=provider.supported(op.id),button=text("button",available?"Run":"Unavailable in this browser");button.disabled=!available||busy||mediaBusy||mediaActive;button.type="button";
  button.addEventListener("click",event=>{if(event.isTrusted)run(op);});item.append(button);ops.append(item);
 }
 $("camera").disabled=!media.supported()||busy||mediaBusy||mediaActive;$("microphone").disabled=$("camera").disabled;
 $("stop-media").disabled=!mediaBusy&&!mediaActive;
}
function clearResult(){epoch++;$("result").textContent="";$("operation-status").textContent="Result cleared.";}
async function run(op){
 if(busy||mediaBusy||mediaActive)return;
 const current=++epoch;busy=true;render();$("result").textContent="";$("operation-status").textContent="Running "+op.label+"…";
 try{
  // Immediate invocation preserves the click's transient user activation.
  const output=await provider.invoke(op.id,$("text").value);
  if(current!==epoch||document.visibilityState!=="visible")return;
  $("result").textContent=JSON.stringify(output,null,2);$("operation-status").textContent="Local operation completed.";
 }catch(e){if(current===epoch)$("operation-status").textContent=e?.name==="AbortError"?"Selection cancelled.":e?.name==="NotAllowedError"?"Permission denied or browser restriction.":e.message||"Operation unavailable.";}
 finally{busy=false;render();}
}
function stopMedia(message="Preview stopped."){
 mediaEpoch++;media.stop();mediaBusy=false;mediaActive=false;$("camera-preview").srcObject=null;$("camera-preview").hidden=true;$("media-status").textContent=message;render();
}
async function startMedia(kind){
 if(busy||mediaBusy||mediaActive)return;
 clearResult();const current=++mediaEpoch;mediaBusy=true;render();$("media-status").textContent="Requesting "+kind+" access…";
 try{
  const stream=await media.start(kind,()=>stopMedia("20-second preview ended."));
  if(current!==mediaEpoch){for(const track of stream.getTracks())track.stop();return;}
  mediaActive=true;
  if(kind==="camera"){$("camera-preview").srcObject=stream;$("camera-preview").hidden=false;}
  $("media-status").textContent=kind==="camera"?"Camera preview active.":"Microphone access active; no audio recorded or played.";
 }catch(e){if(current===mediaEpoch)$("media-status").textContent=e?.name==="NotAllowedError"?"Permission denied or browser restriction.":e.message||"Media preview unavailable.";}
 finally{if(current===mediaEpoch){mediaBusy=false;render();}}
}
$("camera").addEventListener("click",e=>{if(e.isTrusted)startMedia("camera");});
$("microphone").addEventListener("click",e=>{if(e.isTrusted)startMedia("microphone");});
$("stop-media").addEventListener("click",e=>{if(e.isTrusted)stopMedia();});
$("clear").addEventListener("click",clearResult);
$("clear-text").addEventListener("click",()=>{$("text").value="";});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState!=="visible"){clearResult();stopMedia("Preview stopped when page became hidden.");provider.clear();$("text").value="";}});
window.addEventListener("pagehide",()=>{clearResult();media.stop();provider.clear();});
render();
