import {node,button,text} from "../dom.js";
import {TABS_PERMISSION} from "../../browser-workbench-contract.js";
import {reviewedPageContext} from "../../assistant-inputs.js";

// The desktop and classic workbench share the same worker service, target
// validation and optional permission. No tab data is persisted in desktop state.
export function mountBrowser(host,{openPage,surface,api=chrome}){
 let dead=false,granted=false,busy=false,epoch=0,tabs=[],pending=null,inspectEpoch=0,inspecting=false;
 const call=async message=>{const result=await api.runtime.sendMessage(message);if(!result||result.error)throw Error(result?.error??"Browser service unavailable.");return result;};
 const action=(label,fn,props={})=>button(label,e=>{if(e.isTrusted&&!dead)void fn();},props);
 const status=node("p",{role:"status",className:"browser-status",text:"Checking browser access…"});
 const select=node("select",{"aria-label":"Ordinary web tabs",disabled:true});
 const detail=text("Refresh to choose a tab.","small");
 const actions=node("div",{className:"button-row"});
 const review=node("section",{className:"browser-review",hidden:true,"aria-label":"Confirm browser action"});
 const reviewText=text("");
 const confirm=action("Confirm action",()=>{const request=pending;if(request){pending=null;void run(request);}}, {className:"primary"});
 const cancel=action("Cancel action",()=>{pending=null;render();});
 review.append(reviewText,node("div",{className:"button-row"},cancel,confirm));
 const grant=action("Grant tab access",()=>permission(true)),revoke=action("Revoke tab access",()=>permission(false)),refresh=action("Refresh tabs",()=>load());
 const tabPanel=node("div",{className:"app-stack"},text("Optional access to ordinary browser tabs. Titles and origins stay local.","small"),
  node("div",{className:"button-row"},grant,revoke,refresh),status,select,detail,actions,review,
  action("Advanced browser workbench ↗",()=>openPage("browser-workbench.html"),{className:"secondary"}));
 const pageStatus=node("p",{role:"status",text:surface==="popup"?"Inspect the web page you opened the toolbar on.":"Open the mini-desktop from the toolbar on a web page to inspect it."});
 const result=node("textarea",{"aria-label":"Reviewed page context",readonly:"",rows:7,hidden:true});
 const pageDetails=action("Page details",()=>inspect("details")),pageSelection=action("Selected text",()=>inspect("selection"));
 const clear=action("Clear review",()=>clearInspection());
 const copy=action("Copy reviewed context",async()=>{const seq=inspectEpoch;if(result.hidden||!result.value)return;try{await navigator.clipboard.writeText(result.value);if(!dead&&seq===inspectEpoch)pageStatus.textContent="Copied. Paste into the chat or document you choose.";}catch{if(!dead&&seq===inspectEpoch){result.focus();result.select();pageStatus.textContent="Use your keyboard to copy the selected review.";}}});
 const pagePanel=node("div",{className:"app-stack",hidden:true},pageStatus,node("div",{className:"button-row"},pageDetails,pageSelection,clear),result,copy,text("Nothing is sent to an AI provider automatically.","small"));
 function show(which){pending=null;render();tabPanel.hidden=which!=="tabs";pagePanel.hidden=which!=="page";tabsButton.setAttribute("aria-pressed",String(which==="tabs"));pageButton.setAttribute("aria-pressed",String(which==="page"));if(which==="tabs")clearInspection();}
 const tabsButton=action("Tabs",()=>show("tabs"),{"aria-pressed":"true"}),pageButton=action("Page inspection",()=>show("page"),{"aria-pressed":"false"});
 host.append(node("div",{className:"button-row browser-nav"},tabsButton,pageButton),tabPanel,pagePanel);
 const selected=()=>tabs.find(t=>String(t.id)===select.value);
 function render(){
  if(dead)return;
  const tab=selected(),disabled=!granted||busy||!!pending;
  grant.disabled=granted||busy;revoke.disabled=!granted||busy;refresh.disabled=disabled;select.disabled=disabled||!tabs.length;
  detail.textContent=tab?tab.origin+" · Window "+tab.windowId+" · "+(tab.pinned?"Pinned":"Unpinned")+" · "+(tab.muted?"Muted":"Sound enabled"):"No ordinary tabs selected.";
  actions.replaceChildren(...[["Activate","activate"],["Reload","reload"],["Back","back"],["Forward","forward"],["Duplicate","duplicate"],[tab?.pinned?"Unpin":"Pin",tab?.pinned?"unpin":"pin"],[tab?.muted?"Unmute":"Mute",tab?.muted?"unmute":"mute"],["Close tab","close"]].map(([name,op])=>action(name,()=>prepare(name,op),{disabled:disabled||!tab})));
  review.hidden=!pending;confirm.disabled=!pending||!granted||busy;
 }
 function reset(){tabs=[];pending=null;select.replaceChildren();}
 function setTabs(response){
  const previous=select.value;tabs=response.tabs;
  select.replaceChildren(...tabs.map(tab=>node("option",{value:String(tab.id),text:(tab.title||tab.origin)+" · "+tab.origin+" · W"+tab.windowId})));
  if(tabs.some(t=>String(t.id)===previous))select.value=previous;
  status.textContent=tabs.length+" ordinary web tabs"+(response.truncated?" (partial list).":".");
 }
 async function access(){
  const seq=++epoch;busy=true;render();
  try{const response=await call({type:"workbench.status"});if(dead||seq!==epoch)return;granted=response.granted===true;if(!granted)reset();status.textContent=granted?"Access granted. Refresh to list tabs.":"Optional browser tab access not granted.";}
  catch(e){if(dead||seq!==epoch)return;granted=false;reset();status.textContent=e.message;}
  finally{if(!dead&&seq===epoch){busy=false;render();}}
 }
 async function permission(enable){
  if(busy)return;
  const seq=++epoch;busy=true;reset();render();
  try{if(enable)await api.permissions.request(TABS_PERMISSION);else await api.permissions.remove(TABS_PERMISSION);}
  catch(e){if(!dead&&seq===epoch)status.textContent=e.message;}
  finally{if(!dead&&seq===epoch){busy=false;void access();}}
 }
 async function load(){
  if(!granted||busy||pending)return;
  const seq=++epoch;busy=true;render();status.textContent="Refreshing tabs…";
  try{const response=await call({type:"workbench.list"});if(!dead&&seq===epoch)setTabs(response);}
  catch(e){if(!dead&&seq===epoch){reset();status.textContent=e.message;}}
  finally{if(!dead&&seq===epoch){busy=false;render();}}
 }
 function prepare(name,operation){
  const tab=selected();if(!tab||busy||!granted||pending)return;
  pending={type:"workbench.tab",target:{tabId:tab.id,windowId:tab.windowId,origin:tab.origin},operation,value:null};
  reviewText.textContent=name+" for "+(tab.title||tab.origin)+" ("+tab.origin+", tab "+tab.id+")?"+(operation==="close"?" Unsaved work may be lost.":"");
  render();cancel.focus();
 }
 async function run(request){
  if(!granted||busy)return;
  const seq=++epoch;busy=true;render();status.textContent="Working locally…";
  try{await call(request);if(dead||seq!==epoch)return;const response=await call({type:"workbench.list"});if(!dead&&seq===epoch){setTabs(response);status.textContent="Browser accepted the operation. "+status.textContent;}}
  catch(e){if(!dead&&seq===epoch){reset();status.textContent=e.message;}}
  finally{if(!dead&&seq===epoch){busy=false;render();}}
 }
 function inspectionControls(){
  pageDetails.disabled=pageSelection.disabled=surface!=="popup"||inspecting;copy.disabled=result.hidden||inspecting;clear.disabled=result.hidden&&!inspecting;
 }
 function clearInspection(){
  inspectEpoch++;inspecting=false;result.value="";result.hidden=true;pageStatus.textContent=surface==="popup"?"No inspection yet.":"Open the mini-desktop from the toolbar on a web page to inspect it.";inspectionControls();
 }
 async function inspect(mode){
  if(surface!=="popup"||inspecting)return;
  clearInspection();const seq=++inspectEpoch;inspecting=true;inspectionControls();pageStatus.textContent="Inspecting active page…";
  try{const response=await call({type:"browser.inspect",mode});if(dead||seq!==inspectEpoch)return;const context=reviewedPageContext(response.page);if(!context)throw Error("Page review unavailable.");result.value=context;result.hidden=false;pageStatus.textContent=mode==="selection"&&!response.page.selection?"No non-editable selection found.":"Inspection complete.";}
  catch(e){if(!dead&&seq===inspectEpoch)pageStatus.textContent=e.message;}
  finally{if(!dead&&seq===inspectEpoch){inspecting=false;inspectionControls();}}
 }
 const revoked=p=>{if(p.permissions?.includes("tabs")&&!dead){epoch++;busy=false;granted=false;reset();status.textContent="Access revoked.";render();}};
 const added=p=>{if(p.permissions?.includes("tabs")&&!dead)void access();};
 api.permissions.onRemoved.addListener(revoked);api.permissions.onAdded.addListener(added);
 select.addEventListener("change",()=>{pending=null;render();});
 render();inspectionControls();void access();
 return ()=>{dead=true;epoch++;inspectEpoch++;reset();result.value="";api.permissions.onRemoved.removeListener(revoked);api.permissions.onAdded.removeListener(added);};
}
