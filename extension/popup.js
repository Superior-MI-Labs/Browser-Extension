// Thin toolbar presentation. Existing worker services own all operations.
import {reviewedPageContext} from "./assistant-inputs.js";
import {workspaceView} from "./core.js";
import {connectionOverview} from "./atlas-view.js";
import {chatServiceForTab,chatSetupPath,contextualHandoffStatus,HOSTED_DIAGNOSTIC_REQUEST} from "./handoff.js";
import {SHIELD_KEY} from "./shield.js";
import {UPDATE_KEY,UPDATE_ORIGIN} from "./updates.js";
import {ACCOUNT_CHECK_KEY,readAccountSummary,watchAccountStatus,accountPhase,accountStateLabel,accountExpiryLabel} from "./account-status.js";
const $=id=>document.getElementById(id);
const version=chrome.runtime.getManifest().version;
$("mode").textContent="v"+version;
let shield=null,refreshSeq=0,shieldBusy=false,inspectionSeq=0,reviewedContext=null;
async function call(type,extra={}){
 const result=await chrome.runtime.sendMessage({type,...extra});
 if(!result||result.error)throw Error(result?.error??"Extension unavailable");
 return result;
}
function safe(fn){return async()=>{try{$("error").textContent="";await fn()}catch{$("error").textContent="Action unavailable. Open Settings for details.";}}}
function openPage(path){return chrome.tabs.create({url:chrome.runtime.getURL(path)});}
for(const el of document.querySelectorAll("[data-view]"))el.addEventListener("click",safe(()=>openPage("index.html#"+workspaceView(el.dataset.view))));
$("settings").addEventListener("click",safe(()=>chrome.runtime.openOptionsPage()));
$("desktop-open").addEventListener("click",safe(()=>openPage("desktop.html")));
$("desktop-try-toolbar").addEventListener("click",safe(async()=>{
 await chrome.action.setPopup({popup:"desktop.html?surface=popup"});
 $("desktop-feedback").textContent="Mini desktop selected. Close and reopen the extension toolbar; Classic toolbar restores this view.";
}));
$("account").addEventListener("click",safe(()=>openPage("gateway.html")));
// Read only one active tab at popup invocation; use a validated provider ID.
let identifiedChat=null,localLab=null,chatSetupBusy=false;
async function activeChatService(){
 try{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});return chatServiceForTab(tab);}
 catch{return null;}
}
async function discoverChat(){
 identifiedChat=await activeChatService();
 $("chat-setup").hidden=!identifiedChat;
 $("chat-plugin-help").hidden=identifiedChat?.id!=="chatgpt";
 $("chat-setup-status").textContent=identifiedChat?identifiedChat.name+" detected · manual draft ready":"";
 renderChatSetupStatus();
}
function renderChatSetupStatus(){
 $("chat-handoff-status").textContent=contextualHandoffStatus(identifiedChat,localLab)??"";
}
$("chat-setup-open").addEventListener("click",safe(async()=>{
 if(chatSetupBusy)return;chatSetupBusy=true;$("chat-setup-open").disabled=true;
 try{
  const current=await activeChatService();
  if(!current||current.id!==identifiedChat?.id){await discoverChat();return;}
  await openPage(chatSetupPath(current.id));
 }finally{chatSetupBusy=false;$("chat-setup-open").disabled=false;}
}));
$("chat-diagnostic-copy").addEventListener("click",async()=>{
 if(identifiedChat?.id!=="chatgpt")return;
 const preview=$("chat-diagnostic-preview");
 preview.value="";preview.hidden=true;
 try{await navigator.clipboard.writeText(HOSTED_DIAGNOSTIC_REQUEST);$("chat-diagnostic-feedback").textContent="Copied. Paste into ChatGPT after choosing Superior MI Hosted, if available.";}
 catch{preview.value=HOSTED_DIAGNOSTIC_REQUEST;preview.hidden=false;preview.focus();preview.select();$("chat-diagnostic-feedback").textContent="Clipboard unavailable. Select and copy this request manually.";}
});
$("chat-local-test").addEventListener("click",safe(()=>openPage("gateway.html#connect")));
void discoverChat();
async function refresh(){
 const seq=++refreshSeq;
 const results=await Promise.allSettled([call("shield.status"),call("lab.status"),call("updates.status"),readAccountSummary()]);
 if(seq!==refreshSeq)return;
 const value=i=>results[i].status==="fulfilled"?results[i].value:null;
 const lab=value(1)?.lab,update=value(2)?.update;
 shield=value(0)?.shield??null;localLab=lab?{enabled:lab.enabled,endpoints:Array.isArray(lab.endpoints)?lab.endpoints.filter(e=>e.id==="provider-handoff").map(({id,name,mode,status})=>({id,name,mode,status})):[]}:null;renderChatSetupStatus();
 $("relay-summary").textContent=connectionOverview(lab).summary;
 $("shield-status").textContent=shield?(shield.active?"Protection active":shield.enabled?"Protection not active":"Protection off"):"Shield unavailable";
 $("shield-toggle").textContent=shield?.enabled?"Turn off":"Turn on";
 $("shield-toggle").disabled=!shield||shieldBusy;
 $("account-receipt").textContent=value(3)??"Account check status unavailable.";
 $("update-result").textContent=update?.available?"Update available · v"+update.release.version:update?.lastSuccess?"No newer release found":"Release not checked";
}
const accountObserver=watchAccountStatus((account,now)=>{
 $("account-session-state").textContent=accountStateLabel(account,now);
 $("account-expiry").textContent=account?accountExpiryLabel(account,now):"Session lifetime unavailable.";
 const needsSignIn=accountPhase(account,now)==="signed-out";
 $("account").textContent=needsSignIn?"Sign in":"Account";
 $("account").setAttribute("aria-label",needsSignIn?"Open account sign-in":"Open extension account");
});
function refreshAccount(){void accountObserver.refresh();void refresh();}
$("shield-toggle").addEventListener("click",safe(async()=>{
 if(!shield||shieldBusy)return;
 shieldBusy=true;$("shield-toggle").disabled=true;
 try{await call("shield.configure",{operation:{action:"enabled",value:!shield.enabled}});}
 finally{shieldBusy=false;await refresh();}
}));
$("check").addEventListener("click",safe(async()=>{
 if(!await chrome.permissions.request({origins:[UPDATE_ORIGIN]}))return;
 $("update-result").textContent="Checking…";
 await call("updates.check");await refresh();
}));
function clearInspection(){
 inspectionSeq++;reviewedContext=null;$("browser-context-preview").value="";$("browser-context-preview").hidden=true;$("browser-context-copy").disabled=true;$("browser-result").hidden=true;$("browser-title").textContent="";$("browser-origin").textContent="";$("browser-text").value="";$("browser-truncated").textContent="";$("browser-status").textContent="No inspection yet.";
 $("browser-details").disabled=false;$("browser-selection").disabled=false;$("browser-clear").disabled=true;$("browser-copy").disabled=true;
}
async function inspect(mode){
 clearInspection();const seq=inspectionSeq;
 $("browser-details").disabled=true;$("browser-selection").disabled=true;$("browser-clear").disabled=false;$("browser-status").textContent="Inspecting active page…";
 try{
  const {page}=await call("browser.inspect",{mode});if(seq!==inspectionSeq)return;
  $("browser-title").textContent=page.title||"(Untitled)";$("browser-origin").textContent=page.origin;$("browser-text").value=page.selection;$("browser-truncated").textContent=page.truncated?"Selection limited to 4000 characters.":"";$("browser-result").hidden=false;
  reviewedContext=reviewedPageContext(page);$("browser-context-copy").disabled=!reviewedContext;
  $("browser-copy").disabled=mode!=="selection"||!page.selection;
  $("browser-status").textContent=mode==="selection"&&!page.selection?"No non-editable selection found.":"Inspection complete.";
 }catch(e){if(seq===inspectionSeq)$("browser-status").textContent=e.message;}
 finally{if(seq===inspectionSeq){$("browser-details").disabled=false;$("browser-selection").disabled=false;}}
}
$("browser-details").addEventListener("click",()=>inspect("details"));
$("browser-selection").addEventListener("click",()=>inspect("selection"));
$("browser-clear").addEventListener("click",clearInspection);
$("browser-copy").addEventListener("click",async()=>{
 const text=$("browser-text").value,seq=inspectionSeq;
 if($("browser-copy").disabled||!text)return;
 try{
  await navigator.clipboard.writeText(text);
  if(seq===inspectionSeq)$("browser-status").textContent="Copied selected text to clipboard.";
 }catch{
  if(seq===inspectionSeq){$("browser-text").focus();$("browser-text").select();$("browser-status").textContent="Clipboard unavailable. Text selected for manual copy.";}
 }
});
$("browser-context-copy").addEventListener("click",async()=>{
 const text=reviewedContext,seq=inspectionSeq;
 if($("browser-context-copy").disabled||!text)return;
 try{
  await navigator.clipboard.writeText(text);
  if(seq===inspectionSeq)$("browser-status").textContent="Page context copied. Paste it manually into the chat you choose.";
 }catch{
  if(seq===inspectionSeq){const preview=$("browser-context-preview");preview.value=text;preview.hidden=false;preview.focus();preview.select();$("browser-status").textContent="Clipboard unavailable. Context selected for manual copy.";}
 }
});
clearInspection();
chrome.storage.onChanged.addListener((changes,area)=>{
 if(area==="local"&&["smi.state.v1",SHIELD_KEY,UPDATE_KEY].some(k=>changes[k]))void refresh();
 if(area==="session"&&(changes[ACCOUNT_CHECK_KEY]||changes["smi.account.session.v1"]))refreshAccount();
});
chrome.runtime.onMessage.addListener((m,sender)=>{if(sender.id!==chrome.runtime.id)return;if(m?.type==="lab.changed")void refresh();if(m?.type==="account.changed")refreshAccount();});
chrome.permissions.onAdded.addListener(refreshAccount);
chrome.permissions.onRemoved.addListener(refreshAccount);
refreshAccount();
