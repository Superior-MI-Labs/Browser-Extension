import {BridgeClient} from "./sdk.js";
const $=id=>document.getElementById(id);
const role=document.documentElement.dataset.endpoint,target=role==="alpha"?"beta":"alpha",capability=role==="alpha"?"uppercase":"echo";
let client=null,available=false,pending=null;
function controls(){ $("connect").disabled=!!client;$("disconnect").disabled=!client;$("send").disabled=!available||!!pending;$("cancel").disabled=!pending; }
function event(m){
 if(m.type==="disconnected"){client=null;available=false;pending=null;$("status").textContent="Disconnected"+(m.reason?": "+m.reason:"");}
 else if(m.type==="registry"){available=m.approved&&m.endpoints.some(e=>e.id===target);$("status").textContent=m.approved?(available?"Connected · peer ready":"Connected · waiting for peer"):"Waiting for approval in the extension";}
 else if(m.type==="invoke"&&typeof m.input?.text==="string"){const output=role==="alpha"?m.input.text:m.input.text.toUpperCase();client.resolve(m.route,output.slice(0,1000));}
 else if(m.type==="result"&&m.id===pending){pending=null;$("result").textContent=m.status==="success"?m.output.text:"Request "+m.status;}
 else if(m.type==="error"){if(m.id===pending)pending=null;$("result").textContent=m.error;}
 controls();
}
function run(fn){try{fn();}catch(e){$("result").textContent=e.message;}controls();}
$("connect").addEventListener("click",()=>run(()=>{client=new BridgeClient($("id").value.trim(),event);$("status").textContent="Connecting…";}));
$("disconnect").addEventListener("click",()=>run(()=>client.disconnect()));
$("send").addEventListener("click",()=>run(()=>{pending=client.call(target,capability,$("message").value);$("result").textContent="Waiting for response…";}));
$("cancel").addEventListener("click",()=>run(()=>client.cancel(pending)));
controls();
