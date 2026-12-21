import {TABS_PERMISSION} from "./browser-workbench-contract.js";
const $=id=>document.getElementById(id),installed=Boolean(globalThis.chrome?.runtime?.id&&chrome.permissions?.contains);
let granted=false,busy=false,epoch=0,tabs=[],pending=null,debugAvailable=false,debugBusy=false;
const send=async message=>{const result=await chrome.runtime.sendMessage(message);if(!result||result.error)throw Error(result?.error??"Browser workbench unavailable.");return result;};
const status=text=>$("status").textContent=text;
const selected=()=>tabs.find(tab=>String(tab.id)===$("tab").value);
const target=tab=>({tabId:tab.id,windowId:tab.windowId,origin:tab.origin});
function button(name,callback,disabled){const b=document.createElement("button");b.type="button";b.textContent=name;b.disabled=disabled;b.addEventListener("click",event=>{if(event.isTrusted)callback();});return b;}
function render(){
 const tab=selected(),disabled=!granted||busy||!tab;
 $("grant").disabled=!installed||granted||busy;$("revoke").disabled=!granted||busy;
 for(const id of ["refresh","new-tab","new-window"])$(id).disabled=!granted||busy;
 for(const id of ["tab","go","set-zoom","move","resize"])$(id).disabled=disabled;
 $("debug-run").disabled=disabled||!debugAvailable||debugBusy;$("debug-cancel").disabled=!debugBusy;
 $("tab-detail").textContent=tab?tab.origin+" · Window "+tab.windowId+" · "+(tab.pinned?"Pinned":"Unpinned")+" · "+(tab.muted?"Muted":"Sound enabled")+(tab.groupId!==null?" · Group "+tab.groupId:""):"Refresh to choose a tab.";
 $("tab-actions").replaceChildren();$("window-actions").replaceChildren();
 const tabActions=[["Activate","activate"],["Reload","reload"],["Back","back"],["Forward","forward"],["Duplicate","duplicate"],[tab?.pinned?"Unpin":"Pin",tab?.pinned?"unpin":"pin"],[tab?.muted?"Unmute":"Mute",tab?.muted?"unmute":"mute"],[tab?.groupId!==null&&tab?"Ungroup":"New group",tab?.groupId!==null&&tab?"ungroup":"group"],["Close tab","close"]];
 for(const [name,op] of tabActions)$("tab-actions").append(button(name,()=>review("workbench.tab",op,null,name),disabled));
 for(const [name,op] of [["Focus","focus"],["Maximize","maximize"],["Restore","restore"],["Minimize","minimize"],["Close single-tab window","close"]])$("window-actions").append(button(name,()=>review("workbench.window",op,null,name),disabled));
}
function reset(){epoch++;tabs=[];$("debug-result").textContent="";$("tab").replaceChildren();pending=null;if($("review").open)$("review").close();}
function setTabs(result){
 const old=$("tab").value;tabs=result.tabs;$("tab").replaceChildren();
 for(const tab of tabs){const option=document.createElement("option");option.value=String(tab.id);option.textContent="Window "+tab.windowId+" · "+(tab.title||tab.origin)+" ("+tab.origin+")";$("tab").append(option);}
 if(tabs.some(t=>String(t.id)===old))$("tab").value=old;
 status(tabs.length+" ordinary web tabs"+(result.truncated?" (partial list).":"."));
}
async function debugStatus(){
 const debug=await send({type:"debugInspection.status"});debugAvailable=debug.available===true&&!debug.cleanupFault&&!debug.pending;
 $("debug-status").textContent=debug.cleanupFault?"Debugger detach was not confirmed. Stop it in the browser and reload the extension.":debug.pending?"Debugger cleanup/inspection is still pending.":debugAvailable?"Debugger permission available. Select a tab and confirm an inspection.":"Debugger not enabled in this build.";
}
async function access(){
 if(!installed){status("Website mode: browser tab and window controls require the installed extension.");$("debug-status").textContent="Debugger requires the installed extension.";render();return;}
 try{granted=(await send({type:"workbench.status"})).granted===true;if(!granted)reset();status(granted?"Access granted. Refresh to list ordinary tabs.":"Optional browser tab access not granted.");
 await debugStatus();
 }
 catch(e){granted=false;reset();status(e.message);}render();
}
async function refresh(){
 if(!granted||busy)return;
 const current=++epoch;busy=true;render();status("Refreshing ordinary tabs…");
 try{const result=await send({type:"workbench.list"});if(current===epoch)setTabs(result);}
 catch(e){if(current===epoch){reset();status(e.message);}}finally{busy=false;render();}
}
function review(type,operation,value,name){
 const tab=selected();if(!tab||!granted||busy)return;
 pending={type,target:target(tab),operation,value};
 $("review-text").textContent=name+" for "+tab.origin+" (window "+tab.windowId+", tab "+tab.id+")?"+(operation==="close"?" Unsaved work may be lost.":"")+(operation==="navigate"?" Destination: "+value:"");
 $("review").showModal();
}
async function run(message){
 if(!granted||busy)return;
 const current=++epoch;busy=true;render();status("Working locally…");
 try{await send(message);if(current!==epoch)return;const result=await send({type:"workbench.list"});if(current===epoch){setTabs(result);status("Browser accepted the operation. "+$("status").textContent);}}
 catch(e){if(current===epoch)status(e.message);}
 finally{busy=false;render();}
}
$("grant").addEventListener("click",async event=>{if(!event.isTrusted||busy||!installed)return;busy=true;render();try{await chrome.permissions.request(TABS_PERMISSION);}catch(e){status(e.message);}finally{busy=false;await access();}});
$("revoke").addEventListener("click",async event=>{if(!event.isTrusted||busy||!installed)return;reset();busy=true;render();try{await chrome.permissions.remove(TABS_PERMISSION);}catch(e){status(e.message);}finally{busy=false;await access();}});
$("refresh").addEventListener("click",event=>{if(event.isTrusted)refresh();});
$("tab").addEventListener("change",render);
$("create").addEventListener("submit",event=>{event.preventDefault();if(event.isTrusted&&event.submitter)run({type:"workbench.create",kind:event.submitter.value,url:$("url").value});});
for(const [form,op,read,name] of [["navigate","navigate",()=>$("destination").value,"Navigate"],["zoom-form","zoom",()=>Number($("zoom").value)/100,"Set zoom"],["move-form","move",()=>Number($("position").value),"Move tab"],["resize-form","resize",()=>({width:Number($("width").value),height:Number($("height").value)}),"Resize window"]]){
 $(form).addEventListener("submit",event=>{event.preventDefault();if(event.isTrusted)review(op==="resize"?"workbench.window":"workbench.tab",op,read(),name);});
}
$("cancel").addEventListener("click",()=>{pending=null;$("review").close();});
$("review").addEventListener("cancel",()=>pending=null);
$("confirm").addEventListener("click",event=>{if(!event.isTrusted||!pending)return;const request=pending;pending=null;$("review").close();run(request);});
$("debug-run").addEventListener("click",async event=>{
 const tab=selected();if(!event.isTrusted||!tab||!granted||!debugAvailable||busy)return;
 if(!window.confirm("Briefly attach Chromium debugger to "+tab.origin+"? The browser displays a warning. Only layout and performance numbers are returned."))return;
 const current=++epoch;busy=true;debugBusy=true;render();$("debug-result").textContent="Attaching for bounded diagnostics…";
 try{const result=await send({type:"debugInspection.inspect",target:target(tab)});if(current===epoch)$("debug-result").textContent=JSON.stringify(result,null,2);}
 catch(e){if(current===epoch)$("debug-result").textContent=e.message;}
 finally{debugBusy=false;busy=false;try{await debugStatus();}catch{}render();}
});
$("debug-cancel").addEventListener("click",async event=>{if(!event.isTrusted||!debugBusy)return;try{await send({type:"debugInspection.cancel"});}catch(e){$("debug-result").textContent=e.message;}});
if(installed){
 chrome.permissions.onRemoved.addListener(p=>{if(p.permissions?.includes("tabs")){granted=false;reset();render();status("Access revoked.");}});
 chrome.permissions.onAdded.addListener(p=>{if(p.permissions?.includes("tabs"))access();});
}
render();access();
