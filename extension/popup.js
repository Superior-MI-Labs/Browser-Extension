import {APPLICATIONS,MODULES,workspaceView} from "./core.js";
const $=id=>document.getElementById(id);
$("version").textContent="v"+chrome.runtime.getManifest().version;
for(const button of document.querySelectorAll("[data-view]"))button.addEventListener("click",async()=>{
 try{await chrome.tabs.create({url:chrome.runtime.getURL("index.html")+"#"+workspaceView(button.dataset.view)});window.close();}
 catch(e){$("error").textContent=e.message;}
});
async function render(){
 try{
  const out=await chrome.runtime.sendMessage({type:"state"});if(out.error)throw Error(out.error);
  const s=out.state;
  $("bridge-status").textContent=s.enabled.bridge?"Local relay ready · no external connections":"Local relay disabled";
  $("module-count").textContent=MODULES.filter(m=>m.ready&&s.enabled[m.id]).length+" enabled";
  $("activity-count").textContent=s.activity.length+" recent local calls";
  $("apps").replaceChildren();
  if(s.enabled.launcher)for(const {name,url} of APPLICATIONS){const a=document.createElement("a");a.textContent=name;a.href=url;a.target="_blank";a.rel="noopener noreferrer";$("apps").append(a);}
  else $("apps").textContent="Application launcher disabled.";
 }catch(e){$("error").textContent="Unable to load workspace: "+e.message;}
}
render();
