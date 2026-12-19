import {BridgeClient} from "./sdk.js";
const $=id=>document.getElementById(id);
const role=document.documentElement.dataset.endpoint,target=role==="alpha"?"beta":"alpha",legacy=role==="alpha"?"uppercase":"echo";
const own=[role==="alpha"?"echo":"uppercase","text.stats"];
let client=null,available=[],pending=null;
function controls(){ $("connect").disabled=!!client;$("disconnect").disabled=!client;$("send").disabled=!available.length||!!pending;$("cancel").disabled=!pending;$("result-state").textContent=pending?"Request in progress…":$("result").textContent?(client?"Last request result · not a connection check":"Previous request result · disconnected"):"No request result yet."; }
function discovery(peer){
 const before=$("capability").value;
 available=peer?(Array.isArray(peer.capabilities)?peer.capabilities:[{id:peer.capability??legacy,name:peer.capability??legacy}]):[];
 $("capability").replaceChildren();
 for(const c of available){const option=document.createElement("option");option.value=c.id;option.textContent=c.name??c.id;$("capability").append(option);}
 if(available.some(c=>c.id===before))$("capability").value=before;
}
function event(m){
 if(m.type==="disconnected"){client=null;discovery(null);if(pending)$("result").textContent="Request interrupted; no confirmed response.";pending=null;$("status").textContent="Disconnected"+(m.reason?": "+m.reason:"");}
 else if(m.type==="registry"){discovery(m.approved?m.endpoints.find(e=>e.id===target):null);$("status").textContent=m.approved?(available.length?"Connected · peer ready":"Connected · waiting for peer"):"Waiting for approval in the extension";}
 else if(m.type==="invoke"&&typeof m.input?.text==="string"){
  const t=m.input.text;let output;
  if(m.capability==="text.stats")output={characters:t.length,words:t.trim()?t.trim().split(/\s+/).length:0};
  else if(m.capability===own[0])output={text:(role==="alpha"?t:t.toUpperCase()).slice(0,1000)};
  else return;
  client.resolve(m.route,output);
 }
 else if(m.type==="result"&&m.id===pending){pending=null;$("result").textContent=m.status==="success"?(typeof m.output.text==="string"?m.output.text:JSON.stringify(m.output,null,2)):"Request "+m.status;}
 else if(m.type==="error"){if(m.id===pending)pending=null;$("result").textContent=m.error;}
 controls();
}
function run(fn){try{fn();}catch(e){$("result").textContent=e.message;}controls();}
$("connect").addEventListener("click",()=>run(()=>{client=new BridgeClient($("id").value.trim(),event,own);$("status").textContent="Connecting…";}));
$("disconnect").addEventListener("click",()=>run(()=>client.disconnect()));
$("send").addEventListener("click",()=>run(()=>{pending=client.call(target,$("capability").value,{text:$("message").value});$("result").textContent="Waiting for response…";}));
$("cancel").addEventListener("click",()=>run(()=>client.cancel(pending)));
controls();
