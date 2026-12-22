import {APPS,getApp,findApps} from "./catalog.js";
import {activeId,displayRect,transition} from "./window-state.js";
import {applyTheme,normalizeTheme} from "./appearance.js";
import {readTheme,saveTheme,welcomeSeen,saveWelcome,readLayout,saveLayout,THEME_KEY,WELCOME_KEY} from "./preferences.js";
import {node,button,text} from "./dom.js";
import {mountBrowser} from "./apps/browser.js";
import {mountShield} from "./apps/shield.js";
import {mountAppearance} from "./apps/appearance.js";
import {mountAccount} from "./apps/account.js";
import {createAccountStatusObserver,accountStateLabel,accountPhase} from "../account-status.js";

const $=id=>document.getElementById(id),root=$("desktop"),stage=$("stage"),layer=$("windows"),tasks=$("tasks"),shortcuts=$("shortcuts"),launcher=$("launcher"),welcome=$("welcome");
const surface=new URLSearchParams(location.search).get("surface")==="popup"?"popup":"full";
document.documentElement.dataset.surface=surface;
$("surface-name").textContent=surface==="popup"?"Mini Desktop":"Desktop";
$("expand").hidden=surface==="full";
$("classic").textContent=surface==="popup"?"Classic toolbar":"Classic workspace";
const storage=localStorage;
let layout=readLayout(storage,surface),theme=applyTheme(root,readTheme(storage)),accountValue=null;
const views=new Map(),themeListeners=new Set(),accountListeners=new Set(),taskButtons=new Map(),launchButtons=new Map();
let taskSignature="",notificationTimer,disposed=false;
function notify(message){
 const notice=$("notice");notice.textContent=message;notice.hidden=false;clearTimeout(notificationTimer);
 notificationTimer=setTimeout(()=>{notice.hidden=true;},3800);
}
function persist(){if(!saveLayout(storage,surface,layout))notify("Layout could not be saved in this browser.");}
// Only fixed, packaged targets from the app registry or the named owner actions.
const allowedPages=new Set([...APPS.filter(a=>a.kind==="page").map(a=>a.path),"desktop.html","index.html#shield","index.html#modules","gateway.html","browser-workbench.html"]);
async function openPage(path){
 if(!allowedPages.has(path)){notify("This application destination is unavailable.");return;}
 try{await chrome.tabs.create({url:chrome.runtime.getURL(path)});}catch{notify("Could not open the application.");}
}
const appearance={
 subscribe(fn){themeListeners.add(fn);fn(theme);return ()=>themeListeners.delete(fn);},
 set(value){theme=applyTheme(root,normalizeTheme(value));if(!saveTheme(storage,theme))notify("Appearance could not be saved.");for(const fn of themeListeners)fn(theme);},
 patch(patch){appearance.set({...readTheme(storage),...patch});}
};
const account={subscribe(fn){accountListeners.add(fn);fn(accountValue);return ()=>accountListeners.delete(fn);}};
function publishAccount(value){
 accountValue=value;$("welcome-account").textContent=accountStateLabel(value);
 $("welcome-continue").textContent=accountPhase(value)==="signed-in"?"Enter desktop":"Continue locally";
 $("task-account").textContent=accountPhase(value)==="signed-in"?"Account ✓":"Account";
 for(const fn of accountListeners)fn(value);
}
const observer=createAccountStatusObserver(publishAccount);
const refreshAccount=()=>{if(document.visibilityState==="visible")void observer.refresh();};
const accountMessage=(message,sender)=>{if(sender?.id===chrome.runtime.id&&message?.type==="account.changed")refreshAccount();};
const accountChanged=(changes,area)=>{if(area==="session"&&(changes["smi.account.session.v1"]||changes["smi.account.check.v1"]))refreshAccount();};
chrome.runtime.onMessage.addListener(accountMessage);chrome.storage.onChanged.addListener(accountChanged);
window.addEventListener("focus",refreshAccount);document.addEventListener("visibilitychange",refreshAccount);
chrome.permissions.onAdded.addListener(refreshAccount);chrome.permissions.onRemoved.addListener(refreshAccount);
const storageChanged=e=>{if(e.key===THEME_KEY){theme=applyTheme(root,readTheme(storage));for(const fn of themeListeners)fn(theme);}if(e.key===WELCOME_KEY&&welcomeSeen(storage)&&!welcome.hidden)showWelcome(false);};
window.addEventListener("storage",storageChanged);
void observer.refresh();

const mounts=Object.freeze({shield:mountShield,browser:mountBrowser,appearance:mountAppearance,account:mountAccount});
const context={openPage,appearance,account,surface,resetLayout:()=>{dispatch("reset");notify("Desktop layout reset.");}};
const bounds=()=>({width:stage.clientWidth,height:stage.clientHeight});
function dispatch(type,id,rect,save=true){
 const next=transition(layout,{type,id,rect},bounds());
 if(next===layout){if(type==="tile")notify("There is not enough room to tile these windows.");return;}
 layout=next;renderWindows();if(save)persist();
}
function appIcon(app){return node("span",{className:"app-icon","aria-hidden":"true",text:app.icon,"data-icon":app.id});}
function launch(id){
 const app=getApp(id);if(!app)return;
 closeMenu(false);
 if(app.kind==="page"){void openPage(app.path);return;}
 dispatch("open",id);focusWindow(id);
}
function focusWindow(id){requestAnimationFrame(()=>views.get(id)?.title.focus({preventScroll:true}));}
function focusAfterClose(id){requestAnimationFrame(()=>{if(taskButtons.has(id))taskButtons.get(id).focus();else if(launchButtons.has(id))launchButtons.get(id).focus();else $("start").focus();});}
function chromeButton(label,symbol,fn){return button(symbol,fn,{"aria-label":label,title:label,className:"window-action"});}
function createView(app){
 const body=node("div",{className:"window-content"});
 const title=button(app.title,()=>dispatch("focus",app.id),{className:"window-title",title:"Drag or use arrow keys to move","aria-label":"Move "+app.title});
 const bar=node("header",{className:"window-bar"},appIcon(app),title);
 const actions=node("div",{className:"window-actions"});
 const minimize=chromeButton("Minimize "+app.title,"−",()=>{dispatch("minimize",app.id);focusAfterClose(app.id);});
 const maximize=chromeButton("Maximize "+app.title,"□",()=>dispatch("maximize",app.id));
 const close=chromeButton("Close "+app.title,"×",()=>{dispatch("close",app.id);focusAfterClose(app.id);});
 actions.append(minimize,maximize,close);bar.append(actions);
 const grip=button("◢",()=>{},{"aria-label":"Resize "+app.title,title:"Drag or use arrow keys to resize",className:"window-resize"});
 const el=node("section",{className:"app-window",role:"region","aria-label":app.title,"data-app":app.id},bar,body,grip);
 let gesture=null;
 const watch=(target,mode)=>{
  target.addEventListener("pointerdown",e=>{
   if(e.button!==0||layout.maximized.includes(app.id))return;
   dispatch("focus",app.id,undefined,false);gesture={mode,x:e.clientX,y:e.clientY,rect:displayRect(layout,app.id,bounds())};
   target.setPointerCapture(e.pointerId);
  });
  target.addEventListener("pointermove",e=>{
   if(!gesture||gesture.mode!==mode||!target.hasPointerCapture(e.pointerId))return;
   const {x,y,rect}=gesture,dx=e.clientX-x,dy=e.clientY-y;
   dispatch("geometry",app.id,mode==="move"?{...rect,x:rect.x+dx,y:rect.y+dy}:{...rect,w:rect.w+dx,h:rect.h+dy},false);
  });
  target.addEventListener("lostpointercapture",()=>{if(gesture){gesture=null;persist();}});
  target.addEventListener("keydown",e=>{
   const delta={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,-12],ArrowDown:[0,12]}[e.key];
   if(!delta||layout.maximized.includes(app.id))return;
   e.preventDefault();const r=displayRect(layout,app.id,bounds());
   dispatch("geometry",app.id,mode==="move"?{...r,x:r.x+delta[0],y:r.y+delta[1]}:{...r,w:r.w+delta[0],h:r.h+delta[1]});
  });
 };
 watch(title,"move");watch(grip,"resize");title.addEventListener("dblclick",()=>dispatch("maximize",app.id));
 const focus=()=>{if(activeId(layout)!==app.id)dispatch("focus",app.id);};
 el.addEventListener("focusin",focus);el.addEventListener("pointerdown",focus);
 layer.append(el);
 let cleanup=()=>{};
 try{cleanup=mounts[app.id](body,context)??cleanup;}catch{body.append(text("This application is unavailable.","error"));}
 return {el,title,maximize,grip,cleanup};
}
function removeView(id){const view=views.get(id);if(!view)return;view.cleanup();view.el.remove();views.delete(id);}
function renderTasks(){
 const signature=JSON.stringify([layout.order,layout.minimized,activeId(layout)]);
 if(signature===taskSignature)return;
 taskSignature=signature;
 // Focused task buttons survive unrelated geometry updates.
 const focused=document.activeElement?.dataset?.task;
 tasks.replaceChildren();taskButtons.clear();
 for(const id of layout.order){
  const app=getApp(id),active=activeId(layout)===id;
  const b=button("",()=>{dispatch("task",id);if(!layout.minimized.includes(id))focusWindow(id);else focusAfterClose(id);},{"data-task":id,"aria-label":"Restore "+app.title,"aria-pressed":String(active),className:"task"+(active?" active":"")});
  b.append(appIcon(app),node("span",{text:app.title}));b.dataset.state=active?"active":layout.minimized.includes(id)?"minimized":"inactive";tasks.append(b);taskButtons.set(id,b);
 }
 if(focused&&taskButtons.has(focused))taskButtons.get(focused).focus({preventScroll:true});
}
function renderWindows(){
 if(disposed||!stage.clientWidth||!stage.clientHeight)return;
 for(const id of [...views.keys()])if(!layout.order.includes(id)||layout.minimized.includes(id)||!welcome.hidden)removeView(id);
 if(!welcome.hidden){renderTasks();return;}
 for(const [index,id] of layout.order.entries()){
  if(layout.minimized.includes(id))continue;
  if(!views.has(id))views.set(id,createView(getApp(id)));
  const view=views.get(id),rect=displayRect(layout,id,bounds()),max=layout.maximized.includes(id),active=activeId(layout)===id;
  Object.assign(view.el.style,{left:rect.x+"px",top:rect.y+"px",width:rect.w+"px",height:rect.h+"px",zIndex:String(10+index)});
  view.el.dataset.active=String(active);view.el.dataset.maximized=String(max);
  view.title.setAttribute("aria-disabled",String(max));
  view.maximize.textContent=max?"❐":"□";view.maximize.setAttribute("aria-label",(max?"Restore size of ":"Maximize ")+getApp(id).title);view.maximize.setAttribute("aria-pressed",String(max));
  view.grip.hidden=max;
 }
 renderTasks();
}
function renderShortcuts(){
 for(const app of APPS.filter(a=>a.shortcut)){
  const b=button("",()=>launch(app.id),{className:"shortcut","aria-label":"Open "+app.title,title:app.description});
  b.append(appIcon(app),node("span",{text:app.title+(app.kind==="page"?" ↗":"")}));shortcuts.append(b);launchButtons.set(app.id,b);
 }
}
function renderLauncher(){
 const result=$("app-results"),items=findApps($("app-search").value);
 result.replaceChildren(...items.map(app=>{const b=button("",()=>launch(app.id),{className:"launcher-item","aria-label":"Launch "+app.title});b.append(appIcon(app),node("span",{},node("strong",{text:app.title}),node("small",{text:app.description})),node("span",{className:"launch-kind","aria-hidden":"true",text:app.kind==="page"?"↗":"▣"}));return b;}));
 if(!items.length)result.append(text("No matching applications.","small"));
}
function closeMenu(focus=true){launcher.hidden=true;$("start").setAttribute("aria-expanded","false");if(focus)$("start").focus();}
function openMenu(){if(!welcome.hidden)return;if(!launcher.hidden){closeMenu();return;}launcher.hidden=false;$("start").setAttribute("aria-expanded","true");$("app-search").value="";renderLauncher();$("app-search").focus();}
function showWelcome(show){
 closeMenu(false);welcome.hidden=!show;
 shortcuts.inert=show;layer.inert=show;tasks.inert=show;
 $("start").disabled=show;$("task-account").disabled=show;
 if(show){renderWindows();$("welcome-continue").focus();}
 else{renderWindows();$("start").focus();}
}
$("welcome-open").addEventListener("click",()=>showWelcome(true));
$("welcome-sign-in").addEventListener("click",()=>openPage("gateway.html"));
$("welcome-continue").addEventListener("click",()=>{if(!saveWelcome(storage,true))notify("Welcome preference could not be saved.");showWelcome(false);});
$("start").addEventListener("click",openMenu);$("launcher-close").addEventListener("click",()=>closeMenu());
$("app-search").addEventListener("input",renderLauncher);
$("show-desktop").addEventListener("click",()=>{dispatch("showDesktop");closeMenu();});
$("tile-windows").addEventListener("click",()=>{dispatch("tile");closeMenu();});
$("reset-layout").addEventListener("click",()=>{context.resetLayout();closeMenu();});
$("task-account").addEventListener("click",()=>launch("account"));
$("expand").addEventListener("click",()=>openPage("desktop.html"));
$("classic").addEventListener("click",async()=>{
 if(surface==="full"){await openPage("index.html");return;}
 try{await chrome.action.setPopup({popup:"popup.html"});notify("Classic toolbar restored. Reopen the extension icon.");$("classic").textContent="Classic restored";}catch{notify("Could not restore the classic toolbar.");}
});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!launcher.hidden){e.preventDefault();closeMenu();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&welcome.hidden){e.preventDefault();openMenu();}});
document.addEventListener("pointerdown",e=>{if(!launcher.hidden&&!launcher.contains(e.target)&&!$("start").contains(e.target))closeMenu(false);});
const resize=new ResizeObserver(renderWindows);resize.observe(stage);
const clock=()=>{$("clock").textContent=new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});};
clock();const clockTimer=setInterval(clock,30000);
window.addEventListener("pagehide",e=>{
 if(e.persisted)return;disposed=true;resize.disconnect();clearInterval(clockTimer);clearTimeout(notificationTimer);observer.stop();
 chrome.runtime.onMessage.removeListener(accountMessage);chrome.storage.onChanged.removeListener(accountChanged);chrome.permissions.onAdded.removeListener(refreshAccount);chrome.permissions.onRemoved.removeListener(refreshAccount);
 document.removeEventListener("visibilitychange",refreshAccount);window.removeEventListener("focus",refreshAccount);window.removeEventListener("storage",storageChanged);
 for(const id of [...views.keys()])removeView(id);
});
renderShortcuts();showWelcome(!welcomeSeen(storage));renderWindows();
