import {BridgeClient} from "./client.js";
const $=id=>document.getElementById(id);
$("own").value=chrome.runtime.id;$("name").textContent=chrome.runtime.getManifest().name;
let client=null,pending=null;
function peers(entries){const before=$("peer").value;$("peer").replaceChildren();for(const e of entries){if(e.id==="ext-"+chrome.runtime.id||!e.capabilities?.some(c=>c.id==="echo"||c.id==="ai.generate"))continue;const option=document.createElement("option");option.value=e.id;option.textContent=e.name??e.id;option.dataset.capability=e.capabilities.some(c=>c.id==="ai.generate")?"ai.generate":"echo";$("peer").append(option);}if([...$("peer").options].some(o=>o.value===before))$("peer").value=before;}
function controls(){$("connect").disabled=!!client;$("disconnect").disabled=!client;$("send").disabled=!client||!$("peer").value||!!pending;$("cancel").disabled=!client||!pending;}
function event(e){
 if(e.type==="disconnected"){client=null;pending=null;peers([]);$("status").textContent="Disconnected";}
 else if(e.type==="registry"){peers(e.approved?e.endpoints:[]);$("status").textContent=e.approved?"Approved · "+$("peer").options.length+" linked peer(s)":"Waiting for approval";}
 else if(e.type==="invoke"&&e.capability==="echo")client.resolve(e.route,{text:e.input.text});
 else if(e.type==="invoke"&&e.capability==="text.stats"){const t=e.input.text;client.resolve(e.route,{characters:t.length,words:t.trim()?t.trim().split(/\s+/).length:0});}
 else if(e.type==="result"&&e.id===pending){pending=null;$("result").textContent=e.status==="success"?JSON.stringify(e.output):e.status;}
 else if(e.type==="error"){if(e.id===pending)pending=null;$("result").textContent=e.error;}
 controls();
}
function run(fn){try{fn();}catch(e){$("result").textContent=e.message;}controls();}
$("connect").addEventListener("click",()=>run(()=>{client=new BridgeClient($("bridge").value.trim(),event,["echo","text.stats"]);$("status").textContent="Connecting";}));
$("disconnect").addEventListener("click",()=>run(()=>client.disconnect()));
$("cancel").addEventListener("click",()=>run(()=>client.cancel(pending)));
$("send").addEventListener("click",()=>run(()=>{pending=client.call($("peer").value,$("peer").selectedOptions[0].dataset.capability,{text:$("message").value});$("result").textContent="Waiting";}));
controls();
