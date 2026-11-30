import {UPDATE_KEY,UPDATE_ORIGIN,PACKAGE_URL,fetchRelease} from "./updates.js";
import {layout} from "./layout.js";
import {MODULES,apply,initialState,compareVersions,validateRelease,RELEASE_URL,SITE_URL,APPLICATIONS,workspaceView} from "./core.js";
document.body.insertAdjacentHTML("afterbegin",layout);
const $=id=>document.getElementById(id);
const installed=location.protocol==="chrome-extension:"&&!!globalThis.chrome?.runtime?.id;
const popup=installed&&document.documentElement.dataset.surface==="popup";
let state=initialState(),selected="bridge",currentView="home";
const version=installed?chrome.runtime.getManifest().version:null;
async function request(q){
 let out=installed?await chrome.runtime.sendMessage(q):apply(state,q);
 if(out.error)throw Error(out.error);
 state=out.state;render();return out.result;
}
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;}
function action(text,fn){const b=el("button",text);b.addEventListener("click",()=>safe(fn));return b;}
async function safe(fn){$("error").textContent="";try{await fn();}catch(e){$("error").textContent=e.message;}}
function show(view){currentView=workspaceView(view);for(const s of document.querySelectorAll("main section"))s.hidden=s.id!==currentView;for(const b of document.querySelectorAll("[data-view]"))b.setAttribute("aria-current",String(b.dataset.view===currentView));if(popup)document.querySelector("main").scrollTop=0;}
function render(){
 $("mode").textContent=installed?"v"+version:"Isolated preview";
 $("bridge-summary").textContent=state.enabled.bridge?"Local relay ready · no external endpoints":"Local relay disabled";
 $("module-summary").textContent=MODULES.filter(m=>m.ready&&state.enabled[m.id]).length+" enabled";
 $("activity-summary").textContent=state.activity.length+" recent local calls";
 $("status").textContent=state.enabled.bridge?"Local relay ready":"Relay disabled";
 $("launcher").replaceChildren();
 if(state.enabled.launcher){
  for(const {name,url} of APPLICATIONS){
   const a=el("a",name);a.href=url;a.target="_blank";a.rel="noopener noreferrer";$("launcher").append(a);
  }
 }else $("launcher").append(el("p","Application launcher disabled."));
 $("module-list").replaceChildren();
 for(const m of MODULES){
  const row=el("div",undefined,"item"),info=el("div");info.append(el("strong",m.name),el("p",m.description));row.append(info);
  const b=action(m.ready?(state.enabled[m.id]?"Disable":"Enable"):"Planned",()=>request({type:"toggle",module:m.id,enabled:!state.enabled[m.id]}));b.disabled=!m.ready;row.append(b);$("module-list").append(row);
 }
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 340 220");svg.setAttribute("aria-label","Local connection graph");
 function shape(tag,attrs,parent){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n;}
 const online=state.enabled.bridge;
 shape("line",{x1:80,y1:110,x2:260,y2:110,stroke:online?"#65c7bb":"#64748b","stroke-width":3,"stroke-dasharray":online?"":"6 6"},svg);
 for(const [id,x,name] of [["bridge",80,"Bridge"],["echo",260,"Local echo"]]){
  const g=shape("g",{tabindex:"0",role:"button","aria-label":name},svg);
  shape("circle",{cx:x,cy:110,r:47,fill:online?"#203f56":"#243040",stroke:selected===id?"#8cb9ff":"#52677f","stroke-width":selected===id?3:1.5},g);
  shape("text",{x,y:114,"text-anchor":"middle"},g).textContent=name;
  const choose=()=>{selected=id;render()};g.addEventListener("click",choose);g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose()}});
 }
 $("graph").replaceChildren(svg);$("inspector-title").textContent=selected==="bridge"?"Bridge Core":"Local echo endpoint";$("inspector-detail").textContent=selected==="bridge"?"Routes validated local requests. No external access.":"A test endpoint returning input text, not an AI model.";
 $("node-controls").replaceChildren(action(online?"Disable relay":"Enable relay",()=>request({type:"toggle",module:"bridge",enabled:!online})));$("send").disabled=!online;
 $("events").replaceChildren();if(!state.activity.length)$("events").append(el("p","No activity yet."));
 for(const a of [...state.activity].reverse())$("events").append(el("div",new Date(a.at).toLocaleTimeString()+" · local.echo · success","item"));
}
for(const b of document.querySelectorAll("[data-view]"))b.addEventListener("click",()=>show(b.dataset.view));
for(const b of document.querySelectorAll("[data-go]"))b.addEventListener("click",()=>show(b.dataset.go));
$("send").addEventListener("click",()=>safe(async()=>{const result=await request({type:"call",envelope:{version:1,id:crypto.randomUUID(),target:"local.echo",capability:"echo",input:{text:$("echo").value}}});$("result").textContent=JSON.stringify(result,null,2);}));
$("version").textContent=installed?"Installed version: "+version:"Public preview — not an installed extension.";
$("open-workspace").hidden=!popup;$("open-workspace").addEventListener("click",()=>safe(async()=>{await chrome.tabs.create({url:chrome.runtime.getURL("index.html")+"#"+currentView});window.close();}));
let updateRequest=0;
function renderUpdate(u){
 $("automatic-setting").hidden=false;
 $("automatic").checked=u.automatic;
 $("update-access").textContent=u.granted?(u.automatic?"Automatic checks enabled.":"Automatic checks disabled."):"Grant release-site access using Check for updates.";
 $("last-check").textContent=u.lastSuccess?"Last successful check: "+new Date(u.lastSuccess).toLocaleString():"No successful check yet.";
 const result=u.release&&u.granted?(u.available?"Update available: "+u.release.version:compareVersions(u.release.version,version)===0?"You are up to date.":"Installed build is newer than the published release."):"No release checked yet.";
 $("update-result").textContent=result+(u.error&&u.granted?" Last check failed: "+u.error:"");
 $("update-action").hidden=!u.available;
 $("update-notice").hidden=!u.available;
 $("update-notice").textContent=u.available?"Update available · v"+u.release.version+" ›":"";
}
async function updateCommand(type,extra={}){
 const id=++updateRequest;
 const out=await chrome.runtime.sendMessage({type,...extra});if(out.error)throw Error(out.error);
 if(id===updateRequest)renderUpdate(out.update);
}
$("update-zip").href=PACKAGE_URL;
$("automatic").addEventListener("change",()=>safe(async()=>{await updateCommand("updates.configure",{automatic:$("automatic").checked});}));
$("check").addEventListener("click",()=>safe(async()=>{
 $("update-result").textContent="Checking…";$("check").disabled=true;
 try{
  if(installed){
   const granted=await chrome.permissions.request({origins:[UPDATE_ORIGIN]});
   if(!granted){$("update-result").textContent="Permission declined.";return;}
   await updateCommand("updates.check");
  }else{
   const release=await fetchRelease(new URL("../release.json",location.href));
   $("update-result").textContent="Published development build: "+release.version;
   $("update-action").hidden=false;
   $("update-zip").textContent="Download development build ↓";
  }
 }catch(e){$("update-result").textContent="Update check failed: "+e.message;}
 finally{$("check").disabled=false;}
}));
if(installed){
 safe(()=>updateCommand("updates.status"));
 chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&changes[UPDATE_KEY])safe(()=>updateCommand("updates.status"));});
 chrome.permissions.onRemoved.addListener(()=>safe(()=>updateCommand("updates.status")));
 chrome.permissions.onAdded.addListener(()=>safe(()=>updateCommand("updates.status")));
}
show(workspaceView(location.hash));safe(()=>request({type:"state"}));
if(installed)chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&changes["smi.state.v1"])safe(()=>request({type:"state"}));});
window.addEventListener("hashchange",()=>show(workspaceView(location.hash)));
