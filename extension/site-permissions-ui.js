import {SITE_PERMISSIONS} from "./site-permission-catalog.js";
import {SITE_SETTINGS_PERMISSION,siteOrigin} from "./site-settings-contract.js";
const $=id=>document.getElementById(id);
const installed=Boolean(globalThis.chrome?.runtime?.id&&chrome.permissions?.contains);
let granted=false,busy=false,epoch=0,receipt=null,contextStates={},review=null;
const status=text=>$("site-status").textContent=text;
const send=async message=>{const result=await chrome.runtime.sendMessage(message);if(!result||result.error)throw Error(result?.error??"Browser settings unavailable.");return result;};
const label=(tag,text,cls)=>{const element=document.createElement(tag);element.textContent=text;if(cls)element.className=cls;return element;};
function control(text,action,disabled=false){const b=label("button",text);b.type="button";b.disabled=disabled;b.addEventListener("click",event=>{if(event.isTrusted)action();});return b;}
function render(){
 $("grant").disabled=!installed||busy||granted;$("revoke").disabled=!installed||busy||!granted;$("inspect").disabled=busy||!granted;
 $("access-status").textContent=!installed?"Website mode: only this page’s web-permission states are accessible. Install the extension to inspect other sites.":granted?"Optional content settings permission granted.":"Site settings access not granted.";
 const filter=$("filter").value.trim().toLowerCase(),list=$("catalog");list.replaceChildren();
 for(const row of SITE_PERMISSIONS){
  if(filter&&!(row.label+" "+row.note).toLowerCase().includes(filter))continue;
  const item=label("article","","permission-card");
  item.append(label("h3",row.label),label("p",row.note));
  const value=receipt?.rows.find(r=>r.id===row.id)?.state;
  item.append(label("p",row.api?(value?"Selected site: "+value:"Documented browser settings API; inspect to check support."):"No documented per-site extension settings API. Browser controls or web API only.","permission-state"));
  if(row.query)item.append(label("p","Current page: "+(contextStates[row.id]??"Not checked")));
  if(row.api&&row.changes.length){
   const actions=label("div","","permission-controls");
   for(const setting of row.changes)actions.append(control(setting.charAt(0).toUpperCase()+setting.slice(1),()=>beginReview({type:"siteSettings.change",origin:receipt.origin,id:row.id,setting},row),busy||!granted||!receipt||!row.values.includes(value)));
   actions.append(control("Clear our rules for this setting",()=>beginReview({type:"siteSettings.clear",id:row.id},row),busy||!granted));
   item.append(actions);
  }
  list.append(item);
 }
 if(!list.children.length)list.append(label("p","No matching settings."));
}
function invalidate(){epoch++;receipt=null;review=null;if($("review").open)$("review").close();}
async function refreshAccess(){if(!installed){render();return;}try{const response=await send({type:"siteSettings.status"});granted=response.granted===true;if(!granted)invalidate();}catch{granted=false;invalidate();}render();}
async function inspect(origin){
 if(busy||!granted)return;
 let target;try{target=siteOrigin(origin);}catch(e){status(e.message);return;}
 invalidate();const current=epoch;busy=true;render();status("Reading effective settings for "+target.origin+"…");
 try{const result=await send({type:"siteSettings.inspect",origin:target.origin});if(current!==epoch)return;receipt=result;status("Effective settings for "+receipt.origin+". Organization policy or browser restrictions may take precedence.");}
 catch(e){if(current===epoch)status(e.message);}
 finally{busy=false;render();}
}
function beginReview(message,row){
 if(busy||!granted)return;
 review=message;
 $("review-text").textContent=message.type==="siteSettings.change"?"Set "+row.label+" to "+message.setting+" for "+message.origin+" in the regular browser profile? This is a persistent rule created by this extension.":"Clear ALL rules created by Superior MI for "+row.label+" in this browser profile? This does not reset rules created by the browser, other extensions or policies.";
 $("review").showModal();
}
$("grant").addEventListener("click",async event=>{if(!event.isTrusted||busy)return;busy=true;render();try{await chrome.permissions.request(SITE_SETTINGS_PERMISSION);}catch(e){status(e.message);}finally{busy=false;await refreshAccess();}});
$("revoke").addEventListener("click",async event=>{
 if(!event.isTrusted||busy)return;
 if(!window.confirm("Clear all Superior MI site-setting rules in this regular browser profile, then revoke access? Browser or other extensions’ rules are not affected."))return;
 invalidate();busy=true;render();try{await send({type:"siteSettings.clearAll"});const removed=await chrome.permissions.remove(SITE_SETTINGS_PERMISSION);status(removed?"Our site rules cleared and access revoked.":"Our site rules cleared; browser access was not removed.");}catch(e){status(e.message);}finally{busy=false;await refreshAccess();}
});
$("inspect-form").addEventListener("submit",event=>{event.preventDefault();if(event.isTrusted)inspect($("origin").value);});
$("origin").addEventListener("input",()=>{invalidate();status("Inspect the new origin before making changes.");render();});
$("filter").addEventListener("input",render);
$("cancel").addEventListener("click",()=>{review=null;$("review").close();});
$("review").addEventListener("cancel",()=>{review=null;});
$("confirm").addEventListener("click",async event=>{
 if(!event.isTrusted||!review||busy||!granted)return;
 const request=review;review=null;$("review").close();const prior=receipt?.origin,current=++epoch;busy=true;render();
 try{
  const result=await send(request);
  if(current!==epoch)return;
  const message=request.type==="siteSettings.clear"?"Our rules for this setting were cleared.":result.matched?"Effective setting confirmed.":"Browser effective setting differs; inspect the site's browser controls.";
  receipt=null;status(message);
  if(prior){const refreshed=await send({type:"siteSettings.inspect",origin:prior});if(current===epoch){receipt=refreshed;status(message+" "+prior);}}
 }catch(e){if(current===epoch){receipt=null;status(e.message);}}
 finally{busy=false;render();}
});
$("check-context").addEventListener("click",async event=>{
 if(!event.isTrusted)return;
 $("check-context").disabled=true;$("context-status").textContent="Checking this page without requesting new access…";
 const results=await Promise.all(SITE_PERMISSIONS.filter(r=>r.query).map(async row=>{try{const value=await navigator.permissions.query(row.query);return [row.id,["granted","denied","prompt"].includes(value.state)?value.state:"Unavailable"];}catch{return [row.id,"Unsupported in this context"];} }));
 contextStates=Object.fromEntries(results);$("context-status").textContent="Current page context only; these do not grant access to devices or another origin.";$("check-context").disabled=false;render();
});
$("check-storage").addEventListener("click",async event=>{
 if(!event.isTrusted)return;
 $("check-storage").disabled=true;
 try{
  const estimate=await navigator.storage.estimate();
  if(!Number.isFinite(estimate.usage)||!Number.isFinite(estimate.quota)||estimate.usage<0||estimate.quota<0)throw Error();
  const format=new Intl.NumberFormat(undefined,{maximumFractionDigits:1});
  $("storage-status").textContent="Estimated storage for this page’s origin: "+format.format(estimate.usage/1024)+" KiB used of "+format.format(estimate.quota/1024)+" KiB quota. Not browser-wide or exact.";
 }catch{$("storage-status").textContent="Storage estimate unavailable in this context.";}
 finally{$("check-storage").disabled=false;}
});
if(installed)chrome.permissions.onRemoved.addListener(permissions=>{if(permissions.permissions?.includes("contentSettings")){granted=false;invalidate();render();status("Access revoked.");}});
if(installed)chrome.permissions.onAdded.addListener(permissions=>{if(permissions.permissions?.includes("contentSettings"))refreshAccess();});
render();refreshAccess();
