import {MODULES,apply,initialState,compareVersions,validateRelease,RELEASE_URL,SITE_URL} from "./core.js";
const $=id=>document.getElementById(id);
const installed=location.protocol==="chrome-extension:"&&!!globalThis.chrome?.runtime?.id;
let state=initialState(),selected="bridge";
const version=installed?chrome.runtime.getManifest().version:null;
async function request(q){
 let out=installed?await chrome.runtime.sendMessage(q):apply(state,q);
 if(out.error)throw Error(out.error);
 state=out.state;render();return out.result;
}
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;}
function action(text,fn){const b=el("button",text);b.addEventListener("click",()=>safe(fn));return b;}
async function safe(fn){$("error").textContent="";try{await fn();}catch(e){$("error").textContent=e.message;}}
function show(view){for(const s of document.querySelectorAll("main section"))s.hidden=s.id!==view;for(const b of document.querySelectorAll("[data-view]"))b.setAttribute("aria-current",String(b.dataset.view===view));}
function render(){
 $("mode").textContent=installed?"Installed extension":"Isolated preview";
 $("status").textContent=state.enabled.bridge?"Local relay ready":"Relay disabled";
 $("launcher").replaceChildren();
 if(state.enabled.launcher){
  for(const [name,url] of [["Atlas","https://superior-mi-labs.github.io/Superior-MI-Icon-Atlas/"],["Atlas Worlds","https://superior-mi-labs.github.io/Atlas-Worlds/"],["Studio","https://github.com/Superior-MI-Labs/Superior-MI-Studio"],["All projects","https://github.com/Superior-MI-Labs"]]){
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
$("open-workspace").hidden=!installed;$("open-workspace").addEventListener("click",()=>window.open(chrome.runtime.getURL("index.html"),"_blank","noopener"));
$("check").addEventListener("click",()=>safe(async()=>{
 $("update-result").textContent="Checking…";
 try{
  if(installed){const granted=await chrome.permissions.request({origins:["https://superior-mi-labs.github.io/*"]});if(!granted){$("update-result").textContent="Permission declined.";return;}}
  const r=await fetch(installed?RELEASE_URL:new URL("../release.json",location.href),{credentials:"omit",redirect:"error",cache:"no-store"});
  if(!r.ok)throw Error("Release metadata unavailable");
  const release=validateRelease(await r.json());
  $("update-result").textContent=installed?(compareVersions(release.version,version)>0?"Update available: "+release.version:compareVersions(release.version,version)===0?"You are up to date.":"Installed build is newer than the published preview."):"Published development build: "+release.version;
 }catch(e){$("update-result").textContent="Update check failed: "+e.message;}
}));
show("home");safe(()=>request({type:"state"}));
