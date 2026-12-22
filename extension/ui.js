import {appendReviewedText,readReviewedText,checkReviewedPng,createDeviceDictation} from "./assistant-inputs.js";
import {ACCOUNT_CHECK_KEY,readAccountSummary,watchAccountStatus,accountStateLabel,accountExpiryLabel} from "./account-status.js";
import {atlasGraph,arrowSegment,endpointRelationships,connectionOverview} from "./atlas-view.js";
import {searchCommands,commandAvailable,commandRequest,diagnostics,capabilityRows} from "./commands.js";
import {CHAT_SERVICES,HANDOFF_ENDPOINT,chatSetupProvider} from "./handoff.js";
import {CHAT_KEY,OLLAMA_ORIGIN,normalizeChat} from "./chat.js";
import {MAX_INSTRUCTIONS,INSTRUCTION_HISTORY_KEY,PERSONALITY_PRESETS,normalizeInstructionHistory,rememberInstruction,localSpeechVoices} from "./composer-preferences.js";
import {SCENE_PROFILES,SCENE_RATINGS,SCENE_MEMORY_KEY,MAX_SCENE_NOTE,sceneRating,normalizeSceneNotes,buildScenePrompt,buildRecapPrompt,insertSceneDraft} from "./spirits.js";
import {SHIELD_KEY,STARTER_DOMAINS,normalizeShield} from "./shield.js";
import {UPDATE_KEY,UPDATE_ORIGIN,PACKAGE_URL,fetchRelease} from "./updates.js";
import {layout} from "./layout.js";
import {MODULES,apply,initialState,compareVersions,validateRelease,RELEASE_URL,SITE_URL,APPLICATIONS,MAX_WORKSPACES,workspaceView} from "./core.js";
document.body.insertAdjacentHTML("afterbegin",layout);
const $=id=>document.getElementById(id);
const installed=location.protocol==="chrome-extension:"&&!!globalThis.chrome?.runtime?.id;
// The installed build includes the exact companion ZIP; preview uses its own build SDK.
if(installed)$("native-download").href=chrome.runtime.getURL("downloads/local-bridge-linux.zip");
let shield=null,shieldSeq=0,chat=null,chatSeq=0,handoff=null,handoffRoute=null,accountProjection=null;
let state=initialState(),selected="bridge",currentView="home",lab=null,labSeq=0,labCheckedAt=null;
const version=installed?chrome.runtime.getManifest().version:null;
async function request(q){
 let out=installed?await chrome.runtime.sendMessage(q):apply(state,q);
 if(out.error)throw Error(out.error);
 state=out.state;render();return out.result;
}
function el(tag,text,cls){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;}
function action(text,fn){const b=el("button",text);b.addEventListener("click",()=>safe(fn));return b;}
async function safe(fn){$("error").textContent="";try{await fn();}catch(e){$("error").textContent=e.message;}}
function show(view,focusHeading=false){const next=workspaceView(view);if(currentView==="chat"&&next!=="chat")clearReviewedInputs();if(currentView==="local"&&next!=="local"){clearNativeFile();$("native-result").textContent="";}currentView=next;for(const s of document.querySelectorAll("main section"))s.hidden=s.id!==currentView;for(const b of document.querySelectorAll("[data-view]"))b.setAttribute("aria-current",String(b.dataset.view===(["shield","chat","browser","developer","local","workspaces"].includes(currentView)?"modules":currentView)));window.scrollTo(0,0);if(focusHeading){const heading=$(next).querySelector("h1")??$(next).querySelector("h2");if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true});}}if(next==="chat")requestAnimationFrame(resizeDraft);}
function render(){
 $("mode").textContent=installed?"v"+version:"Isolated preview";
 $("bridge-summary").textContent=connectionOverview(lab,installed).summary;
 $("module-summary").textContent=MODULES.filter(m=>m.ready&&(m.managed?(m.id==="shield"?shield?.active:m.id==="chat"?!!handoff||chat?.granted&&!!chat?.model:m.id==="browser"?installed:m.id==="developer"||m.id==="workspaces"?true:m.id==="local"?nativeGranted:false):state.enabled[m.id])).length+" enabled";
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
  if(m.managed){const status=m.id==="shield"?(shield?.active?"Protection active":"Protection off"):m.id==="chat"?(handoff?handoff.service.name+" handoff":chat?.granted&&chat?.model?"Model selected":"Connect your AI"):m.id==="browser"?"Use toolbar popup":m.id==="developer"?"Command center ready":m.id==="workspaces"?"Local launch sets":m.id==="local"?(nativeGranted?"Native permission granted":"Optional companion"):"Unavailable";info.append(el("p",installed?status:"Requires installed extension"));row.append(action("Open",()=>show(m.view,true)));}else{const b=action(m.ready?(state.enabled[m.id]?"Disable":"Enable"):"Planned",()=>request({type:"toggle",module:m.id,enabled:!state.enabled[m.id]}));b.disabled=!m.ready;row.append(b);}$("module-list").append(row);
 }
 renderWorkspaces();
 renderShield();
 renderChat();
 renderGraph();
 renderDeveloper();
 renderRoutes();
 $("events").replaceChildren();if(!state.activity.length)$("events").append(el("p","No activity yet."));
 for(const a of [...state.activity].reverse())$("events").append(el("div",new Date(a.at).toLocaleTimeString()+" · local.echo · success","item"));
}
let workspaceDraft=null,workspaceBusy=false;
function renderWorkspaces(){
 const items=state.workspaces??[],list=$("workspace-list"),query=$("workspace-search").value.trim().toLowerCase();
 $("workspace-summary").textContent=items.length+" saved locally";
 $("workspace-new").disabled=workspaceBusy||items.length>=MAX_WORKSPACES;
 list.replaceChildren();
 for(const w of items){
  const apps=w.apps.map(id=>APPLICATIONS.find(a=>a.id===id));
  if(query&&![w.name,...apps.map(a=>a.name)].join(" ").toLowerCase().includes(query))continue;
  const panel=el("div",undefined,"workspace-card"),title=el("strong",w.name),links=el("div",undefined,"workspace-links"),controls=el("div",undefined,"workspace-actions");
  panel.append(title);
  for(const a of apps){const link=el("a",a.name);link.href=a.url;link.target="_blank";link.rel="noopener noreferrer";links.append(link);}
  const edit=action("Edit",()=>editWorkspace(w)),remove=action("Remove",async()=>{if(!window.confirm("Remove workspace "+w.name+"? Application data is unchanged."))return;await request({type:"workspace.remove",id:w.id,expectedRevision:w.revision});if(workspaceDraft?.id===w.id)closeWorkspace();});
  edit.disabled=remove.disabled=workspaceBusy;controls.append(edit,remove);panel.append(links,controls);list.append(panel);
 }
 if(!list.childElementCount)list.append(el("p",query?"No matching workspaces.":"No saved workspaces."));
}
function editWorkspace(w){
 workspaceDraft=w?{id:w.id,expectedRevision:w.revision}:{};$("workspace-editor").hidden=false;
 $("workspace-editor-title").textContent=w?"Edit workspace":"New workspace";$("workspace-name").value=w?.name??"";
 $("workspace-editor-status").textContent="";$("workspace-apps").replaceChildren();
 for(const a of APPLICATIONS){const label=el("label",undefined,"grant-choice"),input=el("input");input.type="checkbox";input.value=a.id;input.checked=!!w?.apps.includes(a.id);label.append(input,document.createTextNode(a.name));$("workspace-apps").append(label);}
 $("workspace-name").focus();
}
function closeWorkspace(){workspaceDraft=null;$("workspace-editor").hidden=true;$("workspace-name").value="";$("workspace-apps").replaceChildren();$("workspace-editor-status").textContent="";}
$("workspace-new").addEventListener("click",()=>editWorkspace(null));
$("workspace-cancel").addEventListener("click",()=>{if(!workspaceBusy)closeWorkspace();});
$("workspace-search").addEventListener("input",renderWorkspaces);
$("workspace-form").addEventListener("submit",async e=>{
 e.preventDefault();if(!workspaceDraft||workspaceBusy)return;
 const apps=[...$("workspace-apps").querySelectorAll("input:checked")].map(x=>x.value);
 workspaceBusy=true;$("workspace-save").disabled=true;$("workspace-cancel").disabled=true;renderWorkspaces();
 try{await request({type:"workspace.save",...workspaceDraft,name:$("workspace-name").value,apps});closeWorkspace();}
 catch(error){$("workspace-editor-status").textContent=error.message;}
 finally{workspaceBusy=false;$("workspace-save").disabled=false;$("workspace-cancel").disabled=false;renderWorkspaces();}
});
let nativeGranted=false,nativeBusy=false,nativeEpoch=0,nativeProjects=[],nativeReceipt=null,nativeCapabilities=[];
const nativePermission={permissions:["nativeMessaging"]};
function renderNative(){
 $("native-extension-id").value=installed?chrome.runtime.id:"";$("native-copy-id").disabled=!installed;
 $("local-summary").textContent=nativeGranted?(nativeReceipt==="passed"?"Last local test passed":nativeReceipt==="failed"?"Last local test failed":"Permission granted · test companion"):"Optional native companion";
 $("native-status").textContent=!installed?"Requires installed extension.":nativeGranted?(nativeReceipt==="passed"?"Last local diagnostic passed in this workspace. Test again to verify now.":nativeReceipt==="failed"?"Last local diagnostic failed. Check installation and test again.":"Permission granted. Test companion to verify installation."):"No permission granted.";
 $("native-enable").disabled=!installed||nativeGranted||nativeBusy;$("native-disable").disabled=!installed||!nativeGranted;
 $("native-diagnostic").disabled=!installed||!nativeGranted||nativeBusy;$("native-echo").disabled=!installed||!nativeGranted||nativeBusy;
 $("native-system").disabled=!installed||!nativeGranted||nativeBusy||!nativeCapabilities.includes("system.summary");
 $("native-inspect").disabled=!installed||!nativeGranted||nativeBusy||!nativeCapabilities.includes("projects.inspect")||!$("native-file").value;
 $("native-search").disabled=!installed||!nativeGranted||nativeBusy||!nativeCapabilities.includes("projects.search")||!$("native-project").value||!$("native-query").value;
 $("native-entries").disabled=!installed||!nativeGranted||nativeBusy||!nativeCapabilities.includes("projects.entries")||!$("native-project").value;
 $("native-project-refresh").disabled=!installed||!nativeGranted||nativeBusy;$("native-project").disabled=!nativeGranted||nativeBusy||!nativeProjects.length;$("native-file").disabled=!nativeGranted||nativeBusy||!$("native-file").value;$("native-read").disabled=!nativeGranted||nativeBusy||!$("native-file").value;
}
async function nativeStatus(){if(installed){const out=await chrome.runtime.sendMessage({type:"local.status"});if(out.error)throw Error(out.error);nativeGranted=out.granted===true;if(!nativeGranted){nativeReceipt=null;nativeCapabilities=[];$("native-query").value="";$("native-directory").value="";setNativeProjects([]);}}renderNative();render();}
async function nativeCall(type){
 if(nativeBusy||!nativeGranted)return;
 const epoch=++nativeEpoch;nativeBusy=true;renderNative();$("native-result").textContent="Testing…";
 try{const out=await chrome.runtime.sendMessage({type,text:$("native-text").value});if(epoch!==nativeEpoch)return;if(out.error)throw Error(out.error);if(type==="local.diagnostic"){nativeReceipt="passed";nativeCapabilities=out.output.capabilities;}$("native-result").textContent=JSON.stringify(out.output,null,2);}
 catch(e){if(epoch===nativeEpoch){if(type==="local.diagnostic"){nativeReceipt="failed";nativeCapabilities=[];}$("native-result").textContent=e.message;}}
 finally{nativeBusy=false;renderNative();}
}
$("native-copy-id").addEventListener("click",async()=>{
 if(!installed||$("native-copy-id").disabled)return;
 try{await navigator.clipboard.writeText($("native-extension-id").value);$("native-id-feedback").textContent="Extension ID copied.";}
 catch{$("native-extension-id").focus();$("native-extension-id").select();$("native-id-feedback").textContent="Clipboard unavailable. Copy the selected ID manually.";}
});
$("native-enable").addEventListener("click",()=>safe(async()=>{await chrome.permissions.request(nativePermission);await nativeStatus();}));
$("native-disable").addEventListener("click",()=>safe(async()=>{nativeEpoch++;nativeReceipt=null;nativeCapabilities=[];$("native-query").value="";$("native-directory").value="";$("native-result").textContent="";setNativeProjects([]);await chrome.permissions.remove(nativePermission);await nativeStatus();}));
$("native-diagnostic").addEventListener("click",()=>nativeCall("local.diagnostic"));
$("native-echo").addEventListener("click",()=>nativeCall("local.echo"));
$("native-system").addEventListener("click",()=>nativeCall("local.system.summary"));
$("native-clear").addEventListener("click",()=>{nativeEpoch++;nativeReceipt=null;nativeCapabilities=[];$("native-result").textContent="";renderNative();});
function clearNativeFile(){nativeEpoch++;$("native-file-text").value="";$("native-file-status").textContent="File content cleared.";}
function renderNativeFiles(){
 const selected=$("native-project").value,before=$("native-file").value,project=nativeProjects.find(p=>p.id===selected);
 $("native-file").replaceChildren();
 for(const file of project?.files??[]){const option=el("option",file);option.value=file;$("native-file").append(option);}
 if(project?.files.includes(before))$("native-file").value=before;
 clearNativeFile();renderNative();
}
function setNativeProjects(projects){
 nativeProjects=projects;const before=$("native-project").value;$("native-project").replaceChildren();
 for(const p of projects){const option=el("option",p.id);option.value=p.id;$("native-project").append(option);}
 if(projects.some(p=>p.id===before))$("native-project").value=before;
 renderNativeFiles();
}
async function nativeProjectCall(operation){
 if(nativeBusy||!nativeGranted)return;
 if(operation==="list")setNativeProjects([]);else clearNativeFile();
 const epoch=++nativeEpoch;nativeBusy=true;renderNative();$("native-file-status").textContent="Working locally…";
 try{
  const project=$("native-project").value,file=$("native-file").value;
  const out=await chrome.runtime.sendMessage(operation==="list"?{type:"local.projects.list"}:operation==="search"?{type:"local.projects.search",project,query:$("native-query").value}:operation==="entries"?{type:"local.projects.entries",project,directory:$("native-directory").value}:{type:"local.projects."+operation,project,file});
  if(epoch!==nativeEpoch)return;if(out.error)throw Error(out.error);
  if(operation==="read"){$("native-file-text").value=out.output.text;$("native-file-status").textContent="Read locally. Review before sharing.";}
  else if(operation==="inspect"){$("native-file-text").value=JSON.stringify(out.output,null,2);$("native-file-status").textContent="Local file metadata.";}
  else if(operation==="entries"){$("native-file-text").value=JSON.stringify(out.output,null,2);$("native-file-status").textContent=out.output.truncated?"Partial directory listing. Scan limit reached.":"Directory listing; file contents require exact grants."; }
  else if(operation==="search"){$("native-file-text").value=JSON.stringify(out.output,null,2);$("native-file-status").textContent="Local matches by file and line number. Read a file separately to review content.";}
  else{setNativeProjects(out.output.projects);$("native-file-status").textContent=nativeProjects.length?"Select a granted file.":"No local file grants.";}
 }catch(e){if(epoch===nativeEpoch)$("native-file-status").textContent=e.message;}
 finally{nativeBusy=false;renderNative();}
}
$("native-project-refresh").addEventListener("click",()=>nativeProjectCall("list"));
$("native-read").addEventListener("click",()=>nativeProjectCall("read"));
$("native-inspect").addEventListener("click",()=>nativeProjectCall("inspect"));
$("native-search").addEventListener("click",()=>nativeProjectCall("search"));
$("native-entries").addEventListener("click",()=>nativeProjectCall("entries"));
$("native-directory").addEventListener("input",()=>{clearNativeFile();renderNative();});
$("native-query").addEventListener("input",()=>{clearNativeFile();renderNative();});
$("native-project").addEventListener("change",renderNativeFiles);
$("native-file").addEventListener("change",()=>{clearNativeFile();renderNative();});
$("native-file-clear").addEventListener("click",clearNativeFile);
renderNative();
if(installed){safe(nativeStatus);chrome.permissions.onRemoved.addListener(p=>{if(p.permissions?.includes("nativeMessaging")){nativeEpoch++;nativeReceipt=null;nativeCapabilities=[];$("native-query").value="";$("native-directory").value="";$("native-result").textContent="";setNativeProjects([]);safe(nativeStatus);}});chrome.permissions.onAdded.addListener(p=>{if(p.permissions?.includes("nativeMessaging"))safe(nativeStatus);});}
let commandBusy=false,commandEpoch=0;
function echoRequest(text){return request({type:"call",envelope:{version:1,id:crypto.randomUUID(),target:"local.echo",capability:"echo",input:{text}}});}
function renderDeveloper(){
 const context={installed,relay:state.enabled.bridge};
 const cmds=$("command-list");cmds.replaceChildren();
 for(const c of searchCommands($("command-search").value)){
  const row=el("div",undefined,"item"),info=el("div");info.append(el("strong",c.name),el("p",c.id));const run=action("Run",()=>runCommand(c.id));run.disabled=commandBusy||!commandAvailable(c,context);row.append(info,run);cmds.append(row);
 }
 if(!cmds.children.length)cmds.append(el("p","No matching commands."));
 const q=$("capability-search").value.trim().toLowerCase(),list=$("capability-list");list.replaceChildren();
 for(const c of capabilityRows(lab,state.enabled.bridge).filter(c=>(c.endpoint+" "+c.id+" "+c.name).toLowerCase().includes(q))){
  const details=el("details",undefined,"capability-detail");details.append(el("summary",c.endpoint+" · "+c.id+" · "+c.status),el("p",c.name),el("pre",JSON.stringify({input:c.input,output:c.output},null,2)));list.append(details);
 }
 if(!list.children.length)list.append(el("p","No matching capabilities."));
 renderDiagnosticSummary();
}
function renderDiagnosticSummary(){
 const report=diagnostics({installed,version,state,lab,shield,chat,account:accountProjection,handoff});
 $("diagnostic-result").textContent=JSON.stringify(report,null,2);
 const r=report.readiness;
 const labels={"signed-in":"signed in","signed-out":"signed out",checking:"checking",unavailable:"unavailable",preview:"preview only",enabled:"enabled",disabled:"disabled",connected:"connected","not-connected":"not connected"};
 const guidance="Account: "+labels[r.account]+" · Local registry: "+labels[r.localRegistry]+" · Manual handoff: "+labels[r.manualHandoff]+". Hosted plugin status must be checked in the AI conversation. Remote device access is not enabled.";
 if($("diagnostic-guidance").textContent!==guidance)$("diagnostic-guidance").textContent=guidance;
}
async function runCommand(id){
 const cmd=searchCommands().find(c=>c.id===id);
 if(commandBusy||!commandAvailable(cmd,{installed,relay:state.enabled.bridge}))return;
 const operation=commandRequest(id,$("command-input").value);
 if(operation.view){show(operation.view,true);return;}
 const epoch=++commandEpoch;commandBusy=true;renderDeveloper();$("command-result").textContent="Running…";
 try{
  if(operation.refresh){await labCommand("lab.status");if(epoch===commandEpoch)$("command-result").textContent="Connection registry refreshed.";}
  else{const result=await echoRequest(operation.echo);if(epoch===commandEpoch)$("command-result").textContent=JSON.stringify(result,null,2);}
 }catch(e){if(epoch===commandEpoch)$("command-result").textContent=e.message;}
 finally{commandBusy=false;renderDeveloper();}
}
$("command-search").addEventListener("input",renderDeveloper);
$("capability-search").addEventListener("input",renderDeveloper);
$("diagnostic-copy").addEventListener("click",async()=>{
 try{await navigator.clipboard.writeText($("diagnostic-result").textContent);$("diagnostic-status").textContent="Copied metadata summary.";}
 catch{$("diagnostic-status").textContent="Clipboard unavailable. Select and copy the summary manually.";}
});
for(const service of CHAT_SERVICES){const option=el("option",service.name);option.value=service.id;$("handoff-service").append(option);}
// A toolbar hint can preselect only the service, never create a connection.
const setupProvider=installed&&location.hash==="#chat"?chatSetupProvider(location.search):null;
if(setupProvider)$("handoff-service").value=setupProvider.id;
const manualDelivery=()=>$("chat-delivery").value==="manual";
if(setupProvider){$("chat-delivery").value="manual";$("chat-delivery").querySelector('[value="manual"]').textContent="Copy to "+setupProvider.name;}

function renderHandoff(){
 const active=!!handoff,pending=handoff?.pending,route=pending?.route??null;
 $("handoff-form").hidden=active;$("handoff-enable").disabled=!installed||!lab?.enabled;
 $("handoff-status").textContent=installed&&!lab?"Connection status unavailable.":active?handoff.service.name+" connected · "+(pending?"request waiting":"link an approved application in Connection Atlas"):"No chat handoff connected.";
 $("handoff-connected").hidden=!active;$("handoff-request").hidden=!pending;
 if(active)$("handoff-open").href=handoff.service.url;else $("handoff-open").removeAttribute("href");
 if(route!==handoffRoute){handoffRoute=route;$("handoff-reply").value="";$("handoff-feedback").textContent="";}
 $("handoff-source").textContent=pending?.sourceName??"";$("handoff-prompt").value=pending?.text??"";
}
async function handoffAction(fn){$("handoff-error").textContent="";try{await fn();}catch(e){$("handoff-error").textContent=e.message;}}
$("handoff-form").addEventListener("submit",e=>{e.preventDefault();handoffAction(()=>labCommand("lab.handoff.enable",{},undefined,{service:$("handoff-service").value,link:$("handoff-url").value}));});
$("handoff-disconnect").addEventListener("click",()=>handoffAction(()=>labCommand("lab.revoke",lab?.endpoints.find(e=>e.id===HANDOFF_ENDPOINT)??{})));
$("handoff-copy").addEventListener("click",async()=>{
 try{await navigator.clipboard.writeText($("handoff-prompt").value);$("handoff-feedback").textContent="Copied. Review and paste into your chosen chat.";}
 catch{$("handoff-prompt").focus();$("handoff-prompt").select();$("handoff-feedback").textContent="Select and copy the prompt using your keyboard.";}
});
$("handoff-reply-form").addEventListener("submit",e=>{e.preventDefault();handoffAction(()=>labCommand("lab.handoff.reply",{},undefined,{route:handoffRoute,text:$("handoff-reply").value}));});
$("handoff-decline").addEventListener("click",()=>handoffAction(()=>labCommand("lab.handoff.decline",{},undefined,{route:handoffRoute})));
// Composer-only presentation, explicitly saved instruction history, and local voice playback.
const disclosurePairs=[["chat-more","chat-tools"],["chat-settings-toggle","chat-settings"],["chat-personality-toggle","chat-personality"]];
function setComposerDisclosure(toggleId,panelId,open){
 const trigger=$(toggleId),panel=$(panelId);
 trigger.setAttribute("aria-expanded",String(open));panel.dataset.open=String(open);
 panel.inert=!open;panel.setAttribute("aria-hidden",String(!open));
 if(!open&&panel.contains(document.activeElement))trigger.focus();
 if(toggleId==="chat-more"&&!open)clearReviewedInputs();
}
for(const [i,[toggle,panel]] of disclosurePairs.entries())$(toggle).addEventListener("click",()=>{
 const open=$(toggle).getAttribute("aria-expanded")!=="true";
 if(!open)for(let j=disclosurePairs.length-1;j>i;j--)setComposerDisclosure(...disclosurePairs[j],false);
 setComposerDisclosure(toggle,panel,open);
});
document.getElementById("chat").addEventListener("keydown",event=>{
 if(event.key!=="Escape")return;
 const pair=disclosurePairs.findLast(([toggle])=>$(toggle).getAttribute("aria-expanded")==="true");
 if(pair){event.preventDefault();setComposerDisclosure(...pair,false);$(pair[0]).focus();}
});
$("chat-model-settings").addEventListener("click",()=>{$("chat-model-heading").scrollIntoView({block:"start"});$("chat-model-heading").focus({preventScroll:true});});
function resizeDraft(){
 const input=$("chat-input");if(!input||!input.offsetWidth)return;
 input.style.height="auto";
 const height=Math.max(44,Math.min(156,input.scrollHeight+2));
 input.style.height=height+"px";input.style.overflowY=input.scrollHeight+2>156?"auto":"hidden";
}
window.addEventListener("resize",resizeDraft);
let instructionsHistory=[];
function loadInstructionHistory(){
 if(!installed)return;
 try{instructionsHistory=normalizeInstructionHistory(JSON.parse(localStorage.getItem(INSTRUCTION_HISTORY_KEY)||"[]"));}
 catch{instructionsHistory=[];}
 renderInstructionHistory();
}
function renderInstructionHistory(){
 const list=$("chat-profile-list");list.replaceChildren();
 for(const value of instructionsHistory){
  const button=el("button",value,"compose-history-entry");button.type="button";button.title=value;
  button.addEventListener("click",()=>{$("chat-profile-preset").value="custom";$("chat-profile-instructions").value=value;$("chat-profile-status").textContent="Saved instructions restored for review.";renderDraftActions();});
  list.append(button);
 }
 if(!instructionsHistory.length)list.append(el("p","No saved instructions.","compose-note"));
 $("chat-profile-count").textContent="("+instructionsHistory.length+")";
 $("chat-profile-clear-history").disabled=!installed||!instructionsHistory.length;
}
function persistInstructionHistory(next){
 if(!installed)return false;
 try{if(next.length)localStorage.setItem(INSTRUCTION_HISTORY_KEY,JSON.stringify(next));else localStorage.removeItem(INSTRUCTION_HISTORY_KEY);instructionsHistory=next;renderInstructionHistory();return true;}
 catch{$("chat-profile-status").textContent="Could not save instructions on this browser.";return false;}
}
$("chat-profile-load").addEventListener("click",()=>{
 const key=$("chat-profile-preset").value;
 if(!installed||!Object.hasOwn(PERSONALITY_PRESETS,key))return;
 $("chat-profile-instructions").value=PERSONALITY_PRESETS[key];$("chat-profile-status").textContent="Style loaded for review.";renderDraftActions();
});
$("chat-profile-preset").addEventListener("change",()=>{$("chat-profile-load").disabled=!installed||$("chat-profile-preset").value==="custom";});
$("chat-profile-instructions").addEventListener("input",()=>{$("chat-profile-preset").value="custom";$("chat-profile-load").disabled=true;$("chat-profile-status").textContent="";renderDraftActions();});
$("chat-profile-save").addEventListener("click",()=>{
 if($("chat-profile-save").disabled)return;
 if(persistInstructionHistory(rememberInstruction(instructionsHistory,$("chat-profile-instructions").value)))$("chat-profile-status").textContent="Saved on this browser.";
});
$("chat-profile-clear-history").addEventListener("click",()=>{
 if(!$("chat-profile-clear-history").disabled&&persistInstructionHistory([]))$("chat-profile-status").textContent="Saved instruction history cleared.";
});
$("chat-profile-insert").addEventListener("click",()=>{
 if($("chat-profile-insert").disabled)return;
 const input=$("chat-input"),text=$("chat-profile-instructions").value.trim();
 const next=[text,input.value].filter(Boolean).join("\n\n");
 if(next.length>input.maxLength){$("chat-profile-status").textContent="Shorten the draft before inserting these instructions.";return;}
 input.value=next;$("chat-profile-status").textContent="Instructions inserted into your draft. Nothing sent.";renderDraftActions();input.focus();
});
window.addEventListener("storage",event=>{if(event.key===INSTRUCTION_HISTORY_KEY||event.key===null)loadInstructionHistory();});
$("chat-profile-preset").disabled=!installed;$("chat-profile-instructions").disabled=!installed;$("chat-profile-load").disabled=!installed;
loadInstructionHistory();
// Fictional scene preparation stays in the visible draft. No automatic turn, capture, or transfer.
let sceneId="standard",sceneRatings={},sceneScratch={};
function readSceneNotes(){
 if(!installed)return {};
 try{return normalizeSceneNotes(JSON.parse(localStorage.getItem(SCENE_MEMORY_KEY)||"{}"));}catch{return {};}
}
function writeSceneNote(id,value){
 if(!installed||!Object.hasOwn(SCENE_PROFILES,id)||typeof value!=="string"||value.length>MAX_SCENE_NOTE)return false;
 try{
  const notes=readSceneNotes();
  if(value.trim())notes[id]=value.trim();else delete notes[id];
  if(Object.keys(notes).length)localStorage.setItem(SCENE_MEMORY_KEY,JSON.stringify(notes));else localStorage.removeItem(SCENE_MEMORY_KEY);
  return true;
 }catch{return false;}
}
function renderSceneRatings(){
 const list=$("chat-scene-ratings");list.replaceChildren();
 if(!Object.hasOwn(SCENE_PROFILES,sceneId))return;
 const current=sceneRating(sceneId,sceneRatings[sceneId]);
 for(const rating of SCENE_PROFILES[sceneId].ratings){
  const b=el("button",SCENE_RATINGS[rating]);b.type="button";b.setAttribute("aria-pressed",String(current===rating));
  b.addEventListener("click",()=>{sceneRatings[sceneId]=rating;for(const child of list.children)child.setAttribute("aria-pressed",String(child===b));$("chat-scene-status").textContent="Tone selected for the next prepared draft.";});
  list.append(b);
 }
}
function renderSceneActions(){
 const enabled=installed&&Object.hasOwn(SCENE_PROFILES,sceneId),editable=enabled&&!$("chat-input").disabled;
 $("chat-scene-prepare").disabled=!editable;
 $("chat-scene-recap").disabled=!editable;
 $("chat-scene-note").disabled=!enabled;
 const note=$("chat-scene-note").value;
 $("chat-scene-save").disabled=!enabled||!note.trim()||note.length>MAX_SCENE_NOTE;
 $("chat-scene-clear").disabled=!enabled||(!note&&!readSceneNotes()[sceneId]);
}
$("chat-scene").disabled=!installed;
$("chat-scene").addEventListener("change",()=>{
 const next=$("chat-scene").value;
 sceneId=Object.hasOwn(SCENE_PROFILES,next)?next:"standard";
 const profile=Object.hasOwn(SCENE_PROFILES,sceneId)?SCENE_PROFILES[sceneId]:null;
 $("chat-scene-panel").hidden=!profile;
 $("chat-scene-settings").open=false;
 $("chat-scene-status").textContent="";
 $("chat-scene-summary").textContent=sceneId==="family"?"Fictional family · spontaneous cast dialogue":"Fictional roleplay · one-on-one";
 $("chat-scene-note").value=profile?(sceneScratch[sceneId]??readSceneNotes()[sceneId]??""):"";
 renderSceneRatings();renderSceneActions();
});
$("chat-scene-note").addEventListener("input",()=>{sceneScratch[sceneId]=$("chat-scene-note").value;$("chat-scene-status").textContent="Unsaved note";renderSceneActions();});
$("chat-scene-save").addEventListener("click",()=>{
 if($("chat-scene-save").disabled)return;
 const value=$("chat-scene-note").value.trim();
 if(writeSceneNote(sceneId,value)){delete sceneScratch[sceneId];$("chat-scene-note").value=value;$("chat-scene-status").textContent="Continuation saved on this browser.";}
 else $("chat-scene-status").textContent="Could not save the continuation.";
 renderSceneActions();
});
$("chat-scene-clear").addEventListener("click",()=>{
 if($("chat-scene-clear").disabled)return;
 if(writeSceneNote(sceneId,"")){delete sceneScratch[sceneId];$("chat-scene-note").value="";$("chat-scene-status").textContent="Continuation deleted.";}
 else $("chat-scene-status").textContent="Could not delete the continuation.";
 renderSceneActions();
});
function prepareSceneDraft(prompt){
 const input=$("chat-input"),next=insertSceneDraft(prompt,input.value);
 if(next===null){$("chat-scene-status").textContent="Draft already contains a prepared scene or would exceed 4,000 characters. Review or clear it first.";return;}
 input.value=next;$("chat-scene-status").textContent="Prepared for review. Nothing sent.";renderDraftActions();input.focus();
}
$("chat-scene-prepare").addEventListener("click",()=>{
 if($("chat-scene-prepare").disabled)return;
 prepareSceneDraft(buildScenePrompt(sceneId,sceneRatings[sceneId],$("chat-scene-note").value));
});
$("chat-scene-recap").addEventListener("click",()=>{
 if($("chat-scene-recap").disabled)return;
 prepareSceneDraft(buildRecapPrompt(sceneId));
});
window.addEventListener("storage",event=>{
 if(event.key!==SCENE_MEMORY_KEY&&event.key!==null)return;
 if(Object.hasOwn(SCENE_PROFILES,sceneId)){
  if(!Object.hasOwn(sceneScratch,sceneId))$("chat-scene-note").value=readSceneNotes()[sceneId]??"";
  $("chat-scene-status").textContent=Object.hasOwn(sceneScratch,sceneId)?"Saved note changed in another tab. Your unsaved changes were preserved.":"Saved note refreshed.";
 }
 renderSceneActions();
});
renderSceneActions();
const speech=installed&&globalThis.speechSynthesis&&globalThis.SpeechSynthesisUtterance?globalThis.speechSynthesis:null;
let localVoices=[],activeSpeech=null,latestReply="";
function renderVoiceActions(){
 const hasVoice=!!localVoices[Number($("chat-voice").value)]&&$("chat-voice").value!=="";
 $("chat-voice").disabled=!hasVoice;
 $("chat-voice-preview").disabled=!hasVoice||!!activeSpeech;
 $("chat-voice-read").disabled=manualDelivery()||!hasVoice||!latestReply||!!activeSpeech;
 $("chat-voice-stop").disabled=!activeSpeech;
}
function refreshLocalVoices(){
 const select=$("chat-voice"),previous=localVoices[Number(select.value)]?.voiceURI;
 try{localVoices=speech?localSpeechVoices(speech.getVoices()):[];}catch{localVoices=[];}
 select.replaceChildren();
 for(const [index,voice] of localVoices.entries()){const option=el("option",voice.name+" · "+voice.lang);option.value=String(index);select.append(option);}
 if(!localVoices.length){const option=el("option","No local device voice");option.value="";select.append(option);}
 else{const index=localVoices.findIndex(v=>v.voiceURI===previous);select.value=String(Math.max(0,index));}
 if(!activeSpeech)$("chat-voice-status").textContent=localVoices.length?"Choose a local voice. Preview or read a completed local-model reply.":"No local speech voices available on this device.";
 renderVoiceActions();
}
function stopLocalSpeech(){
 if(activeSpeech){activeSpeech=null;speech?.cancel();$("chat-voice-status").textContent="Voice stopped.";}
 renderVoiceActions();
}
function speakLocal(text){
 const voice=localVoices[Number($("chat-voice").value)];
 if(!speech||activeSpeech||!text||!voice||voice.localService!==true)return;
 try{
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.voice=voice;utterance.lang=voice.lang;activeSpeech=utterance;
  const done=(message)=>{if(activeSpeech!==utterance)return;activeSpeech=null;$("chat-voice-status").textContent=message;renderVoiceActions();};
  utterance.onend=()=>done("Voice playback finished.");utterance.onerror=()=>done("Local voice playback unavailable.");
  $("chat-voice-status").textContent="Playing local AI-generated speech…";renderVoiceActions();speech.speak(utterance);
 }catch{activeSpeech=null;$("chat-voice-status").textContent="Local voice playback unavailable.";renderVoiceActions();}
}
$("chat-voice").addEventListener("change",renderVoiceActions);
$("chat-voice-preview").addEventListener("click",()=>speakLocal("Hello. This is a Superior MI voice preview."));
$("chat-voice-read").addEventListener("click",()=>{if(!manualDelivery()&&!$("chat-voice-read").disabled)speakLocal(latestReply);});
$("chat-voice-stop").addEventListener("click",stopLocalSpeech);
speech?.addEventListener("voiceschanged",refreshLocalVoices);
window.addEventListener("pagehide",stopLocalSpeech);
refreshLocalVoices();
// Explicit input review; no registration as a bridge capability and no automatic send.
let textReviewEpoch=0,imageReviewEpoch=0,imageUrl=null,imageBlob=null,imageReady=false,dictationPhase="unchecked";
const reviewOpen=()=>installed&&currentView==="chat"&&$("chat-more").getAttribute("aria-expanded")==="true"&&$("chat-reviewed-inputs").open;
const canDictate=()=>reviewOpen()&&document.visibilityState==="visible"&&!$("chat-input").disabled;
const dictation=createDeviceDictation({
 Recognition:globalThis.SpeechRecognition??globalThis.webkitSpeechRecognition,
 language:navigator.language||"en-US",canListen:canDictate,
 onStatus:(phase,message)=>{dictationPhase=phase;$("chat-dictation-status").textContent=message;renderReviewedInputActions();},
 onTranscript:text=>{
  if(!canDictate())return;
  if($("chat-review-text").value.trim()){$("chat-review-status").textContent="Existing review text was kept. Clear it before dictating again.";return;}
  $("chat-review-text").value=text;$("chat-review-status").textContent="Transcript ready. Edit or discard before inserting. Nothing sent.";renderReviewedInputActions();
 }
});
function renderReviewedInputActions(){
 const editable=installed&&!$("chat-input").disabled,active=["starting","listening","stopping"].includes(dictationPhase);
 const review=$("chat-review-text").value;
 $("chat-review-file").disabled=!editable||active;
 $("chat-review-text").disabled=!editable||active;
 $("chat-review-insert").disabled=!editable||active||!review.trim();
 $("chat-review-clear").disabled=!installed||(!review&&!active);
 $("chat-dictation-check").disabled=!editable||active||dictationPhase==="checking";
 $("chat-dictation-start").disabled=!editable||active||dictationPhase!=="ready"||!!review.trim();
 $("chat-dictation-stop").disabled=!active||dictationPhase==="stopping";
 $("chat-image-file").disabled=!installed;
 $("chat-image-copy").disabled=!installed||!imageReady||!globalThis.ClipboardItem||!navigator.clipboard?.write;
 $("chat-image-clear").disabled=!installed||!imageUrl;
}
function clearReviewedText(){
 textReviewEpoch++;$("chat-review-file").value="";$("chat-review-text").value="";
 $("chat-review-status").textContent="Review cleared. Nothing sent.";dictation.discard();renderReviewedInputActions();
}
function clearReviewedImage(){
 imageReviewEpoch++;imageReady=false;imageBlob=null;
 $("chat-image-preview").hidden=true;$("chat-image-preview").removeAttribute("src");
 $("chat-image-preview").onload=null;$("chat-image-preview").onerror=null;
 if(imageUrl){URL.revokeObjectURL(imageUrl);imageUrl=null;}
 $("chat-image-file").value="";$("chat-image-status").textContent="Image preview removed. Copied clipboard contents are not changed.";renderReviewedInputActions();
}
function clearReviewedInputs(){clearReviewedText();clearReviewedImage();}
$("chat-reviewed-inputs").addEventListener("toggle",()=>{if(!$("chat-reviewed-inputs").open)clearReviewedInputs();});
$("chat-review-file").addEventListener("change",async()=>{
 const file=$("chat-review-file").files?.[0];$("chat-review-file").value="";
 if(!installed||!reviewOpen()||!file||$("chat-review-file").disabled)return;
 const turn=++textReviewEpoch;
 try{
  const text=await readReviewedText(file);
  if(turn!==textReviewEpoch||!reviewOpen()||$("chat-review-file").disabled)return;
  $("chat-review-text").value=text;$("chat-review-status").textContent="Text file opened for review. Nothing sent.";renderReviewedInputActions();
 }catch(e){if(turn===textReviewEpoch&&reviewOpen())$("chat-review-status").textContent=e.message;}
});
$("chat-review-text").addEventListener("input",()=>{textReviewEpoch++;renderReviewedInputActions();});
$("chat-review-clear").addEventListener("click",clearReviewedText);
$("chat-review-insert").addEventListener("click",()=>{
 if($("chat-review-insert").disabled||!reviewOpen())return;
 const input=$("chat-input"),next=appendReviewedText(input.value,$("chat-review-text").value);
 if(next===null){$("chat-review-status").textContent="Shorten the draft or reviewed text to fit within 4000 characters.";return;}
 input.value=next;clearReviewedText();$("chat-draft-feedback").textContent="Reviewed text inserted. Nothing sent.";renderDraftActions();input.focus();
});
$("chat-dictation-check").addEventListener("click",()=>{if(canDictate()&&!$("chat-dictation-check").disabled)void dictation.check();});
$("chat-dictation-start").addEventListener("click",()=>{if(canDictate()&&!$("chat-dictation-start").disabled){textReviewEpoch++;dictation.start();}});
$("chat-dictation-stop").addEventListener("click",()=>dictation.stop());
document.addEventListener("visibilitychange",()=>{if(document.visibilityState!=="visible"&&["checking","starting","listening","stopping"].includes(dictationPhase))dictation.discard();});
window.addEventListener("pagehide",clearReviewedInputs);
$("chat-image-file").addEventListener("change",async()=>{
 const file=$("chat-image-file").files?.[0];clearReviewedImage();
 if(!installed||!reviewOpen()||!file)return;
 const turn=imageReviewEpoch;
 try{
  const dimensions=await checkReviewedPng(file);
  if(turn!==imageReviewEpoch||!reviewOpen())return;
  const image=$("chat-image-preview");
  imageBlob=file.type==="image/png"?file:new Blob([file],{type:"image/png"});
  imageUrl=URL.createObjectURL(imageBlob);
  image.onload=()=>{if(turn!==imageReviewEpoch)return;if(image.naturalWidth!==dimensions.width||image.naturalHeight!==dimensions.height){clearReviewedImage();$("chat-image-status").textContent="PNG dimensions did not match. Image removed.";return;}imageReady=true;
   $("chat-image-status").textContent="PNG ready for review ("+dimensions.width+" × "+dimensions.height+"). "+(globalThis.ClipboardItem&&navigator.clipboard?.write?"Copy it explicitly or attach the original manually.":"Attach the original manually; image clipboard is unavailable.");
   renderReviewedInputActions();};
  image.onerror=()=>{if(turn===imageReviewEpoch){clearReviewedImage();$("chat-image-status").textContent="PNG could not be decoded. Image removed.";}};image.hidden=false;image.src=imageUrl;renderReviewedInputActions();
 }catch(e){if(turn===imageReviewEpoch&&reviewOpen())$("chat-image-status").textContent=e.message;}
});
$("chat-image-clear").addEventListener("click",clearReviewedImage);
$("chat-image-copy").addEventListener("click",async()=>{
 if($("chat-image-copy").disabled||!reviewOpen()||!imageBlob)return;
 const turn=imageReviewEpoch;
 try{
  await navigator.clipboard.write([new ClipboardItem({"image/png":imageBlob})]);
  if(turn===imageReviewEpoch)$("chat-image-status").textContent="PNG copied. Paste it manually into the chat you choose.";
 }catch{if(turn===imageReviewEpoch)$("chat-image-status").textContent="Image clipboard unavailable. Attach the original file manually.";}
});
function renderDraftActions(){
 const input=$("chat-input"),editable=installed&&!input.disabled,instructions=$("chat-profile-instructions").value.trim();
 const manual=manualDelivery(),copyAvailable=editable&&!!input.value.trim();
 $("chat-delivery").disabled=!editable;
 $("chat-delivery-status").textContent=!installed?"Install the extension to prepare a draft.":manual?"Copy your reviewed message and paste it into "+(setupProvider?("your "+setupProvider.name+" tab"):"your chosen chat")+". Nothing is sent automatically.":"Send only to your explicitly selected local model.";
 $("chat-draft-copy").disabled=!copyAvailable;
 $("chat-draft-copy").hidden=manual;
 $("chat-copy-primary").hidden=!manual;
 $("chat-copy-primary").disabled=!manual||!copyAvailable;
 $("chat-send").hidden=manual;
 $("chat-send").disabled=manual||!installed||!chat?.granted||!chat?.model||!!chat?.pending;
 $("chat-messages").hidden=manual;
 $("chat-clear").hidden=manual;
 $("chat-draft-clear").disabled=!editable||!input.value;
 $("chat-profile-insert").disabled=!editable||!instructions||instructions.length>MAX_INSTRUCTIONS;
 $("chat-profile-save").disabled=!installed||!instructions||instructions.length>MAX_INSTRUCTIONS;
 $("chat-profile-load").disabled=!installed||$("chat-profile-preset").value==="custom";
 renderSceneActions();
 renderReviewedInputActions();
 resizeDraft();
}
function renderChat(){
 const c=chat??normalizeChat(null),ready=installed&&!!chat,allowed=ready&&chat.granted,busy=!!c.pending;
 $("chat-summary").textContent=installed&&manualDelivery()?(setupProvider?setupProvider.name+" · manual draft":"Manual draft"):handoff?handoff.service.name+(handoff.pending?" · request waiting":" · handoff"):allowed&&c.model?c.model+(busy?" · generating":""):installed?"Connect your preferred AI":"Requires installed extension";
 renderHandoff();
 $("chat-status").textContent=!installed?"Preview only":!allowed?"Not connected":busy?"Generating…":c.model?"Model selected":"Discover and select a model";
 $("chat-connect").textContent=allowed?"Refresh models":"Connect";
 $("chat-connect").disabled=!ready||busy;
 $("chat-disconnect").disabled=!allowed;
 $("chat-origin").textContent=chat?.origin??"Install the extension to view its origin.";
 $("chat-error").textContent=c.error??"";
 const select=$("chat-model");select.replaceChildren();
 const empty=el("option","Select model");empty.value="";select.append(empty);
 for(const model of c.models){const option=el("option",model);option.value=model;select.append(option);}
 select.value=c.model??"";select.disabled=!allowed||busy||!c.models.length;
 $("chat-input").disabled=!installed||busy;
 renderDraftActions();
 $("chat-cancel").disabled=!allowed||!busy;
 $("chat-cancel").hidden=!busy;
 latestReply=c.messages.findLast(m=>m.role==="assistant")?.content??"";renderVoiceActions();
 $("chat-clear").disabled=!allowed||(!busy&&!c.messages.length&&!c.error);
 const log=$("chat-messages");log.replaceChildren();
 const messages=[...c.messages,...(c.pending?[{role:"user",content:c.pending.text},...(c.pending.partial?[{role:"assistant",content:c.pending.partial}]:[])]:[])];
 for(const m of messages){const row=el("div",undefined,"chat-message "+m.role);row.append(el("strong",m.role==="user"?"You":"Model"),el("div",m.content));log.append(row);}
 if(busy)log.append(el("p",c.pending.partial?"Generating response…":"Waiting for model response…"));
 if(!messages.length)log.append(el("p","Start a conversation after selecting a model."));
}
async function chatCommand(type,extra={}){
 const seq=++chatSeq,out=await chrome.runtime.sendMessage({type,...extra});if(out.error)throw Error(out.error);
 if(seq!==chatSeq)return;const changed=!chat||chat.granted!==out.chat.granted||chat.model!==out.chat.model;chat=out.chat;if(changed){render();if(lab)renderLinks();}else renderChat();
}
$("chat-connect").addEventListener("click",()=>safe(async()=>{
 const granted=await chrome.permissions.request({origins:[OLLAMA_ORIGIN]});
 if(!granted)throw Error("Local server access declined");
 await chatCommand("chat.models");
}));
$("chat-disconnect").addEventListener("click",()=>safe(()=>chatCommand("chat.disconnect")));
$("chat-model").addEventListener("change",()=>safe(async()=>{try{await chatCommand("chat.select",{model:$("chat-model").value});}finally{renderChat();}}));
$("chat-input").addEventListener("input",()=>{$("chat-draft-feedback").textContent="";renderDraftActions();});
$("chat-delivery").addEventListener("change",()=>{$("chat-draft-feedback").textContent="";if(manualDelivery())stopLocalSpeech();renderChat();});
async function copyDraft(){
 if($("chat-input").disabled||!$("chat-input").value.trim())return;
 const value=$("chat-input").value;
 try{await navigator.clipboard.writeText(value);$("chat-draft-feedback").textContent="Draft copied. Paste it into the chat you choose.";}
 catch{$("chat-input").focus();$("chat-input").select();$("chat-draft-feedback").textContent="Clipboard unavailable. Use your device’s copy command.";}
}
$("chat-draft-copy").addEventListener("click",()=>{if(!$("chat-draft-copy").disabled&&!manualDelivery())void copyDraft();});
$("chat-copy-primary").addEventListener("click",()=>{if(!$("chat-copy-primary").disabled&&manualDelivery())void copyDraft();});
$("chat-draft-clear").addEventListener("click",()=>{
 if($("chat-draft-clear").disabled)return;
 $("chat-input").value="";$("chat-draft-feedback").textContent="Draft cleared.";renderDraftActions();$("chat-input").focus();
});
$("chat-form").addEventListener("submit",e=>{e.preventDefault();if(manualDelivery()||$("chat-send").disabled)return;safe(async()=>{await chatCommand("chat.send",{text:$("chat-input").value});$("chat-input").value="";$("chat-draft-feedback").textContent="";renderDraftActions();});});
$("chat-cancel").addEventListener("click",()=>safe(()=>chatCommand("chat.cancel")));
$("chat-clear").addEventListener("click",()=>safe(()=>chatCommand("chat.clear")));
if(installed){
 safe(()=>chatCommand("chat.status"));
 chrome.storage.onChanged.addListener((changes,area)=>{if(area==="session"&&changes[CHAT_KEY])safe(()=>chatCommand("chat.status"));});
 chrome.permissions.onRemoved.addListener(()=>safe(()=>chatCommand("chat.status")));
}
function renderShield(){
 const c=shield??normalizeShield(null);
 $("shield-summary").textContent=shield?.active?shield.activeDomains+" blocked domains configured":installed?"Protection off":"Requires installed extension";
 $("shield-status").textContent=shield?.active?"Protection active":installed?(c.enabled?"No active blocking rule":"Protection off"):"Preview only";
 $("shield-count").textContent=shield?shield.selected+" selected domains · "+shield.exceptions.length+" site exceptions":"Install the extension to activate protection.";
 $("shield-error").textContent=shield?.error??"";
 $("shield-toggle").textContent=c.enabled?"Disable Shield":"Enable Shield";$("shield-toggle").disabled=!installed||!shield;
 $("shield-starter").checked=c.starter;$("shield-starter").disabled=!installed||!shield;
 for(const id of ["shield-domain-form","shield-exception-form","shield-import-form"])$(id).querySelector("button").disabled=!installed||!shield;
 $("shield-starter-list").replaceChildren(...STARTER_DOMAINS.map(d=>el("span",d)));
 for(const [id,values,op] of [["shield-domains",c.domains,"removeDomain"],["shield-exceptions",c.exceptions,"removeException"]]){
  const target=$(id);target.replaceChildren();
  const filtered=id==="shield-domains"?values.filter(d=>d.includes($("shield-domain-search").value.trim().toLowerCase())):values;
  const visible=filtered.slice(0,100);
  if(id==="shield-domains")$("shield-domain-visible").textContent=visible.length+" shown · "+filtered.length+" matching · "+values.length+" total"+(filtered.length>visible.length?" (refine your search)":"");
  if(!visible.length)target.append(el("p","No entries."));
  for(const d of visible){const row=el("div",undefined,"item");row.append(el("span",d),action("Remove",()=>shieldCommand("shield.configure",{action:op,value:d})));target.append(row);}
 }
}
async function shieldCommand(type,operation){
 const seq=++shieldSeq,out=await chrome.runtime.sendMessage({type,operation});if(out.error)throw Error(out.error);
 if(seq!==shieldSeq)return;shield=out.shield;render();
}
$("shield-domain-search").addEventListener("input",renderShield);
$("shield-import-form").addEventListener("submit",e=>{e.preventDefault();safe(async()=>{await shieldCommand("shield.configure",{action:"importDomains",value:$("shield-import").value});$("shield-import-form").reset();});});
$("shield-toggle").addEventListener("click",()=>safe(()=>shieldCommand("shield.configure",{action:"enabled",value:!shield?.enabled})));
$("shield-starter").addEventListener("change",()=>safe(async()=>{try{await shieldCommand("shield.configure",{action:"starter",value:$("shield-starter").checked});}finally{renderShield();}}));
for(const [form,field,actionName] of [["shield-domain-form","shield-domain","addDomain"],["shield-exception-form","shield-exception","addException"]]){
 $(form).addEventListener("submit",e=>{e.preventDefault();safe(async()=>{await shieldCommand("shield.configure",{action:actionName,value:$(field).value});$(form).reset();});});
}
if(installed){
 safe(()=>shieldCommand("shield.status"));
 chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&changes[SHIELD_KEY])safe(()=>shieldCommand("shield.status"));});
}
function visibleEndpoints(){const q=$("endpoint-search").value.trim().toLowerCase(),status=$("endpoint-status-filter").value;return (lab?.endpoints??[]).filter(e=>(status==="all"||e.status===status)&&[e.name,e.id,e.role,e.kind,...e.capabilities.map(c=>c.id+" "+c.name)].join(" ").toLowerCase().includes(q));}
function renderGraph(){
 const external=visibleEndpoints(),online=state.enabled.bridge,projection=atlasGraph(external,lab,online),host=$("graph"),focused=document.activeElement?.dataset?.atlasNode;
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");svg.setAttribute("viewBox","0 0 340 "+projection.height);svg.setAttribute("aria-label","Live bridge connection graph");
 function shape(tag,attrs,parent){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n;}
 const active=new Set((lab?.routes??[]).flatMap(r=>[r.source,r.target])),nodes=projection.nodes;
 const defs=shape("defs",{},svg);for(const [id,color] of [["atlas-arrow","#a78bfa"],["atlas-active-arrow","#65c7bb"]]){const marker=shape("marker",{id,viewBox:"0 0 10 10",refX:9,refY:5,markerWidth:5,markerHeight:5,orient:"auto-start-reverse"},defs);shape("path",{d:"M0 0 L10 5 L0 10 Z",fill:color},marker);}
 svg.style.width=$("graph-zoom").value+"%";
 if(!nodes.some(n=>n.id===selected))selected="bridge";
 for(const n of nodes.slice(1))shape("line",{x1:170,y1:105,x2:n.x,y2:n.y,stroke:n.status==="connected"?"#65c7bb":n.status==="pending"?"#d9ac64":"#64748b","stroke-width":active.has(n.id)?3.5:n.status==="connected"?2.5:1.5,"stroke-dasharray":active.has(n.id)?"7 5":n.status==="connected"?"":"5 5",class:active.has(n.id)?"traffic-edge":""},svg);
 for(const link of projection.links){
  const a=nodes.find(n=>n.id===link.from),b=nodes.find(n=>n.id===link.to),segment=arrowSegment(a,b,projection.links.some(d=>d.from===link.to&&d.to===link.from)?5:0);
  if(segment){const edge=shape("line",{...segment,stroke:link.active?"#65c7bb":"#a78bfa","stroke-width":link.active?3:2,"stroke-dasharray":link.active?"7 5":"",class:link.active?"traffic-edge":"", "marker-end":link.active?"url(#atlas-active-arrow)":"url(#atlas-arrow)","data-authorized-edge":"true"},svg);shape("title",{},edge).textContent=a.name+" → "+b.name+": "+link.capabilities.join(", ");}
 }
 for(const n of nodes){
  const g=shape("g",{tabindex:"0",role:"button","aria-label":n.name+" "+n.status,"aria-pressed":String(selected===n.id),"data-atlas-node":n.id},svg);
  shape("circle",{cx:n.x,cy:n.y,r:n.id==="bridge"?35:24,fill:n.status==="connected"?"#203f56":"#243040",stroke:selected===n.id?"#8cb9ff":"#52677f","stroke-width":selected===n.id?3:1.5},g);
  shape("text",{x:n.x,y:n.y+4,"text-anchor":"middle",style:"font-size:10px"},g).textContent=n.id==="bridge"?"Bridge":n.id==="echo"?"Echo":n.id==="alpha"?"Alpha":n.id==="beta"?"Beta":n.name.slice(0,8);
  const choose=()=>{selected=n.id;renderGraph()};g.addEventListener("click",choose);g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choose()}});
 }
 const left=host.scrollLeft,top=host.scrollTop;host.replaceChildren(svg);host.scrollLeft=left;host.scrollTop=top;
 if(focused)Array.from(svg.querySelectorAll("[data-atlas-node]")).find(g=>g.dataset.atlasNode===focused)?.focus({preventScroll:true});
 const n=nodes.find(n=>n.id===selected);$("inspector-title").textContent=n.name;
 $("inspector-detail").textContent=n.id==="bridge"?"Routes validated requests.":n.id==="echo"?"Local test endpoint, not an AI model.":n.status+" · "+(n.capabilities.map(c=>c.name).join(", ")||"No advertised capabilities")+" · "+(n.kind==="adapter"?"registered adapter":n.kind==="provider"?(n.mode==="handoff"?"Manual conversation handoff":"AI provider · "+n.model):"demo endpoint");
 $("node-controls").replaceChildren();
 if(n.id==="bridge"||n.id==="echo")$("node-controls").append(action(online?"Disable relay":"Enable relay",()=>request({type:"toggle",module:"bridge",enabled:!online})));
 else if(n.status!=="offline"){if(n.status==="pending")renderApproval($("node-controls"),n);else $("node-controls").append(action("Disconnect",()=>labCommand("lab.revoke",n)));}
 const relationships=$("node-relationships");relationships.replaceChildren();
 const related=endpointRelationships(lab,n.id);
 if(related.length){relationships.append(el("h3","Authorized relationships"));for(const d of related)relationships.append(el("p",d.from+" → "+d.to+" · "+d.capabilities.join(", ")));}
 $("send").disabled=!online;
}
$("graph-zoom").addEventListener("input",()=>{$("graph-zoom-value").textContent=$("graph-zoom").value+"%";renderGraph();});
$("graph-fit").addEventListener("click",()=>{$("graph-zoom").value="100";$("graph-zoom-value").textContent="100%";renderGraph();$("graph").scrollTo(0,0);});
const selections=new Map();
function renderApproval(parent,endpoint){
 if(endpoint.role==="client"){const button=action("Approve request-only client",()=>labCommand("lab.approve",endpoint,[]));button.disabled=!endpoint.described;parent.append(el("p",endpoint.internal?"Approve the local built-in echo diagnostic for 15 minutes. Other targets require separate links.":"Echo-only client · 15-minute approval"),button);return;}
 const key=endpoint.connection;
 const available=endpoint.capabilities.map(c=>c.id);
 let selected=selections.get(key);
 if(!selected||selected.signature!==available.join("|")){selected={signature:available.join("|"),ids:new Set(available)};selections.set(key,selected);}
 const group=el("div",undefined,"grant-controls");
 const controls=[];
 const approve=action("Approve selected",()=>labCommand("lab.approve",endpoint,[...selected.ids]));
 approve.disabled=!selected.ids.size;
 for(const cap of endpoint.capabilities){
  const label=el("label",undefined,"grant-choice"),input=el("input");input.type="checkbox";input.checked=selected.ids.has(cap.id);controls.push(input);
  input.addEventListener("change",()=>{if(input.checked)selected.ids.add(cap.id);else selected.ids.delete(cap.id);approve.disabled=!selected.ids.size;renderGraph();renderLab();});
  label.append(input,document.createTextNode(cap.name));group.append(label);
 }
 group.append(approve);parent.append(group);
}
function renderLab(){
 $("lab-install").hidden=!installed;
 $("adapter-panel").hidden=!installed;
 $("link-panel").hidden=!installed;
 const overview=connectionOverview(lab,installed);
 $("lab-summary").textContent=overview.summary;
 $("lab-guidance").textContent=overview.guidance;
 $("lab-last-check").textContent=labCheckedAt!==null?"Last registry check: "+new Date(labCheckedAt).toLocaleTimeString():"";
 $("lab-refresh").hidden=!installed;
 for(const key of selections.keys())if(!lab?.endpoints.some(e=>e.status==="pending"&&e.connection===key))selections.delete(key);
 $("lab-endpoints").replaceChildren();
 $("lab-events").replaceChildren();
 $("adapter-form").querySelector("button").disabled=!lab;
 if(!lab){$("endpoint-count").textContent=installed?"Registry unavailable":"Preview only";renderRoutes();renderLinks();return;}
 const visible=visibleEndpoints();$("endpoint-count").textContent=visible.length+" of "+lab.endpoints.length+" registered endpoints";
 if(!visible.length)$("lab-endpoints").append(el("p","No matching endpoints."));
 for(const e of visible){
  const row=el("div",undefined,"item"),info=el("div");info.append(el("strong",e.name),el("p",e.status+" · "+(e.capabilities.map(c=>c.name).join(", ")||"No capabilities")));row.append(info);
  if(e.kind==="adapter"){if(e.internal)info.append(el("p",e.role==="client"?"Integrated local connection · no remote access":"Built-in diagnostic · only integrated gateway may call"));else info.append(el("p",e.extensionId));if(e.role==="client")info.append(el("p","Request-only gateway · echo only"+(e.expiresAt?" · expires "+new Date(e.expiresAt).toLocaleTimeString():"")));}
  if(e.kind==="provider")info.append(el("p",e.mode==="handoff"?"Human-reviewed prompts and replies":"Model: "+e.model+" · isolated prompts only"));
  if(e.status==="pending")renderApproval(row,e);else if(e.status==="connected")row.append(action("Disconnect",()=>labCommand("lab.revoke",e)));
  if(e.kind==="adapter"&&!e.internal)row.append(action("Remove",()=>labCommand("lab.adapter.remove",e)));
  $("lab-endpoints").append(row);
 }
 for(const e of [...lab.events].reverse().slice(0,6))$("lab-events").append(el("p",e.source+" → "+e.target+" · "+e.capability+" · "+e.status));
 renderRoutes();
 renderLinks();
}
function renderRoutes(){
 const list=$("active-routes");list.replaceChildren();
 const routes=lab?.routes??[];
 if(!lab){list.append(el("p",installed?"Request status unavailable.":"Requires an installed extension."));return;}
 if(!routes.length){list.append(el("p","No active requests."));return;}
 const name=id=>lab.endpoints.find(e=>e.id===id)?.name??id;
 for(const route of routes){const row=el("div",undefined,"item"),info=el("div");info.append(el("strong",name(route.source)+" → "+name(route.target)),el("p",route.capability+" · started "+new Date(route.startedAt).toLocaleTimeString()+" · deadline "+new Date(route.deadline).toLocaleTimeString()));row.append(info,action("Cancel request",()=>labCommand("lab.cancelRoute",{},undefined,{route:route.route})));list.append(row);}
}
function refreshEndpointFilters(){renderGraph();renderLab();}
$("endpoint-search").addEventListener("input",refreshEndpointFilters);
$("endpoint-status-filter").addEventListener("change",refreshEndpointFilters);
$("endpoint-reset").addEventListener("click",()=>{$("endpoint-search").value="";$("endpoint-status-filter").value="all";refreshEndpointFilters();});
function renderLinks(){
 const peers=(lab?.endpoints??[]).filter(e=>["adapter","provider"].includes(e.kind)&&e.status==="connected");
 const provider=peers.find(e=>e.id==="provider-ollama");
 $("ai-endpoint-status").textContent=installed&&!lab?"Connection status unavailable.":provider?"Exposed: "+provider.model:chat?.granted&&chat?.model?"Selected: "+chat.model+" · not exposed":"Select a model in AI Chat Bridge first.";
 $("ai-endpoint-enable").disabled=!!provider||!lab?.enabled||!chat?.granted||!chat?.model;
 const options=lab?.linkOptions??[],first=$("link-from"),before=first.value;
 first.replaceChildren();
 for(const e of peers.filter(e=>options.some(o=>o.from===e.id||o.to===e.id))){const option=el("option",e.name);option.value=e.id;first.append(option);}
 if([...first.options].some(o=>o.value===before))first.value=before;
 renderLinkTargets();
 $("link-list").replaceChildren();
 for(const link of lab?.links??[]){
  const a=peers.find(e=>e.id===link.from),b=peers.find(e=>e.id===link.to);if(!a||!b)continue;
  const row=el("div",undefined,"item");row.append(el("span",a.role==="client"?a.name+" → "+b.name:b.role==="client"?b.name+" → "+a.name:a.kind==="provider"?b.name+" → "+a.name:b.kind==="provider"?a.name+" → "+b.name:a.name+" ↔ "+b.name),action("Unlink",()=>setLink(a,b,false)));$("link-list").append(row);
 }
}
function renderLinkTargets(){
 const from=$("link-from").value,select=$("link-to"),before=select.value;
 const options=(lab?.linkOptions??[]).filter(o=>o.from===from||o.to===from);
 const names=new Map((lab?.endpoints??[]).map(e=>[e.id,e.name]));
 select.replaceChildren();
 for(const pair of options){const id=pair.from===from?pair.to:pair.from,option=el("option",names.get(id)+(pair.linked?" (linked)":""));option.value=id;select.append(option);}
 if([...select.options].some(o=>o.value===before))select.value=before;
 renderLinkPreview();
}
function renderLinkPreview(){
 const from=$("link-from").value,to=$("link-to").value,pair=(lab?.linkOptions??[]).find(o=>o.from===from&&o.to===to||o.from===to&&o.to===from),names=new Map((lab?.endpoints??[]).map(e=>[e.id,e.name])),preview=$("link-preview");
 preview.replaceChildren();
 if(pair){for(const d of pair.directions)preview.append(el("p",names.get(d.from)+" → "+names.get(d.to)+": "+d.capabilities.join(", ")));if(pair.linked)preview.append(el("p","Already linked. Use Unlink below to revoke."));}
 else preview.append(el("p","Approve two compatible endpoints to create a link."));
 $("link-create").disabled=!pair||pair.linked;
}
$("link-from").addEventListener("change",renderLinkTargets);
$("link-to").addEventListener("change",renderLinkPreview);
function setLink(a,b,enabled){
 if(!a||!b||a===b)throw Error("Choose two different approved adapters");
 return labCommand("lab.link",{},undefined,{from:a.id,to:b.id,fromConnection:a.connection,toConnection:b.connection,enabled});
}
$("ai-endpoint-enable").addEventListener("click",()=>safe(()=>labCommand("lab.ai.enable",{},undefined,{model:chat?.model})));
$("link-form").addEventListener("submit",e=>{e.preventDefault();safe(()=>setLink(lab?.endpoints.find(p=>p.id===$("link-from").value),lab?.endpoints.find(p=>p.id===$("link-to").value),true));});
async function labCommand(type,endpoint={},capabilities,extra={}){
 const seq=++labSeq;
 try{
  const out=await chrome.runtime.sendMessage({type,endpoint:endpoint.id,connection:endpoint.connection,capabilities,...extra});
  if(!out?.lab||out.error)throw Error(out?.error??"Connection registry unavailable");
  if(seq!==labSeq)return;
  lab=out.lab;labCheckedAt=Date.now();handoff=out.handoff??null;$("extension-id").value=out.extensionId;render();renderLab();
 }catch(e){
  if(seq===labSeq&&type==="lab.status"){lab=null;labCheckedAt=null;handoff=null;render();renderLab();}
  throw e;
 }
}
$("adapter-form").addEventListener("submit",e=>{e.preventDefault();safe(async()=>{await labCommand("lab.adapter.add",{},undefined,{name:$("adapter-name").value,extensionId:$("adapter-id").value,role:$("adapter-role").value});$("adapter-form").reset();});});
$("lab-refresh").addEventListener("click",()=>safe(()=>labCommand("lab.status")));
renderLab();
if(installed){
 safe(()=>labCommand("lab.status"));
 chrome.runtime.onMessage.addListener((m,sender)=>{if(sender.id===chrome.runtime.id&&m?.type==="lab.changed")safe(()=>labCommand("lab.status"));});
}
for(const b of document.querySelectorAll("[data-view]"))b.addEventListener("click",()=>show(b.dataset.view,true));
for(const b of document.querySelectorAll("[data-go]"))b.addEventListener("click",()=>show(b.dataset.go,true));
$("send").addEventListener("click",()=>safe(async()=>{const result=await echoRequest($("echo").value);$("result").textContent=JSON.stringify(result,null,2);}));
$("version").textContent=installed?"Installed version: "+version:"Public preview — not an installed extension.";
$("back-top").hidden=true;$("back-top").addEventListener("click",()=>window.scrollTo(0,0));
if(installed){
 let accountSeq=0,receipt="Checking account…";
 const renderAccount=(account,now)=>{
  accountProjection=account;
  $("account-receipt").textContent=accountStateLabel(account,now)+" · "+receipt;
  $("account-workspace-expiry").textContent=account?accountExpiryLabel(account,now):"Session lifetime unavailable.";
  renderDiagnosticSummary();
 };
 const observer=watchAccountStatus(renderAccount);
 const accountReceipt=async()=>{
  const seq=++accountSeq;let result;
  try{result=await readAccountSummary();}catch{result="Last check unavailable.";}
  if(seq!==accountSeq)return;
  receipt=result;renderAccount(accountProjection,Date.now());
 };
 const refreshAccount=()=>{void observer.refresh();void accountReceipt();};
 refreshAccount();
 chrome.runtime.onMessage.addListener((m,s)=>{if(s.id===chrome.runtime.id&&m?.type==="account.changed")refreshAccount();});
 chrome.storage.onChanged.addListener((c,a)=>{if(a==="session"&&(c[ACCOUNT_CHECK_KEY]||c["smi.account.session.v1"]))refreshAccount();});
}
$("integrated-gateway").hidden=!installed;$("gateway-preview").hidden=installed;
$("open-workspace").hidden=true;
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
