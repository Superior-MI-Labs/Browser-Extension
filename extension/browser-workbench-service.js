import {TABS_PERMISSION,WORKBENCH_TYPES,TAB_OPERATIONS,WINDOW_OPERATIONS,normalUrl} from "./browser-workbench-contract.js";
import {exact} from "./site-settings-contract.js";
export {WORKBENCH_TYPES};
const MAX_TABS=200;
const validId=v=>Number.isSafeInteger(v)&&v>=0;
const number=(v,min,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=min&&v<=max;
export function authorizedWorkbenchSender(sender,runtime){
 return sender?.id===runtime.id&&sender.url===runtime.getURL("browser-workbench.html")&&sender.frameId===0&&sender.tab?.incognito===false&&validId(sender.tab.windowId);
}
function tabOrigin(tab){
 if(!validId(tab?.id)||!validId(tab?.windowId)||tab.incognito===true)return null;
 try{return normalUrl(tab.url).origin;}catch{return null;}
}
function summary(tab){
 const origin=tabOrigin(tab);if(!origin)return null;
 return {id:tab.id,windowId:tab.windowId,origin,title:typeof tab.title==="string"?tab.title.slice(0,160):"",index:validId(tab.index)?tab.index:0,active:tab.active===true,pinned:tab.pinned===true,muted:tab.mutedInfo?.muted===true,groupId:validId(tab.groupId)?tab.groupId:null};
}
export function createBrowserWorkbench(api){
 const granted=()=>api.permissions.contains(TABS_PERMISSION);
 const access=async()=>{if(!await granted())throw Error("Grant optional browser tab access first.");};
 async function resolve(target){
  if(!exact(target,["tabId","windowId","origin"])||!validId(target.tabId)||!validId(target.windowId)||normalUrl(target.origin).origin!==target.origin)throw Error("Invalid selected tab.");
  const tab=await api.tabs.get(target.tabId);
  if(tabOrigin(tab)!==target.origin||tab.windowId!==target.windowId)throw Error("The selected tab changed; refresh the list.");
  const window=await api.windows.get(target.windowId);
  if(window.id!==target.windowId||window.incognito||window.type!=="normal")throw Error("Only ordinary browser windows are supported.");
  return {tab,window};
 }
 async function dispatch(message,sourceWindowId){
  if(exact(message,["type"])&&message.type==="workbench.status")return {granted:await granted()};
  if(exact(message,["type"])&&message.type==="workbench.list"){
   await access();
   const eligible=(await api.tabs.query({windowType:"normal"})).map(summary).filter(Boolean).sort((a,b)=>a.windowId-b.windowId||a.index-b.index);
   await access();return {tabs:eligible.slice(0,MAX_TABS),truncated:eligible.length>MAX_TABS};
  }
  if(exact(message,["type","kind","url"])&&message.type==="workbench.create"){
   if(!["tab","window"].includes(message.kind))throw Error("Unknown create operation.");
   const url=normalUrl(message.url).href;await access();
   if(message.kind==="tab"){
    if(!validId(sourceWindowId))throw Error("Open the workbench in an ordinary browser window.");
    const window=await api.windows.get(sourceWindowId);
    if(window.id!==sourceWindowId||window.incognito||window.type!=="normal")throw Error("Only ordinary browser windows are supported.");
    await access();await api.tabs.create({url,active:true,windowId:sourceWindowId});
   }
   else await api.windows.create({url,type:"normal",incognito:false,focused:true});
   await access();return {done:true};
  }
  if(exact(message,["type","target","operation","value"])&&message.type==="workbench.tab"){
   const op=message.operation,value=message.value;
   if(!TAB_OPERATIONS.includes(op))throw Error("Unknown tab operation.");
   if(op==="zoom"){if(!number(value,.5,2))throw Error("Zoom must be 50–200%.");}
   else if(op==="move"){if(!Number.isSafeInteger(value)||value<0||value>1000)throw Error("Invalid tab position.");}
   else if(op==="navigate"){normalUrl(value);}
   else if(value!==null)throw Error("Unexpected tab operation argument.");
   await access();const {tab}=await resolve(message.target);await access();
   switch(op){
    case "activate":await api.tabs.update(tab.id,{active:true});await api.windows.update(tab.windowId,{focused:true});break;
    case "reload":await api.tabs.reload(tab.id);break;
    case "back":await api.tabs.goBack(tab.id);break;
    case "forward":await api.tabs.goForward(tab.id);break;
    case "duplicate":await api.tabs.duplicate(tab.id);break;
    case "pin":case "unpin":await api.tabs.update(tab.id,{pinned:op==="pin"});break;
    case "mute":case "unmute":await api.tabs.update(tab.id,{muted:op==="mute"});break;
    case "zoom":await api.tabs.setZoomSettings(tab.id,{mode:"automatic",scope:"per-tab"});await access();await resolve(message.target);await api.tabs.setZoom(tab.id,value);break;
    case "move":await api.tabs.move(tab.id,{index:value,windowId:tab.windowId});break;
    case "navigate":await api.tabs.update(tab.id,{url:normalUrl(value).href});break;
    case "group":await api.tabs.group({tabIds:[tab.id]});break;
    case "ungroup":await api.tabs.ungroup([tab.id]);break;
    case "close":await api.tabs.remove(tab.id);break;
   }
   await access();return {done:true};
  }
  if(exact(message,["type","target","operation","value"])&&message.type==="workbench.window"){
   const op=message.operation,value=message.value;
   if(!WINDOW_OPERATIONS.includes(op))throw Error("Unknown window operation.");
   if(op==="resize"){
    if(!exact(value,["width","height"])||!Number.isSafeInteger(value.width)||!Number.isSafeInteger(value.height)||!number(value.width,320,3200)||!number(value.height,320,2400))throw Error("Window size is out of range.");
   }else if(value!==null)throw Error("Unexpected window operation argument.");
   await access();const {window}=await resolve(message.target);await access();
   if(op==="close"){
    // Never close a window that includes an internal/non-web tab or one
    // whose contents changed outside the reviewed eligible browser set.
    const tabs=await api.tabs.query({windowId:window.id});
    if(tabs.length!==1||!tabOrigin(tabs[0])||tabs[0].id!==message.target.tabId||tabOrigin(tabs[0])!==message.target.origin)throw Error("Only a window with exactly one reviewed ordinary tab can be closed here.");
    await access();await api.windows.remove(window.id);
   }else if(op==="focus")await api.windows.update(window.id,{focused:true});
   else if(op==="resize"){
    if(window.state!=="normal"){await api.windows.update(window.id,{state:"normal"});await access();await resolve(message.target);}
    await api.windows.update(window.id,{width:value.width,height:value.height});
   }
   else await api.windows.update(window.id,{state:{maximize:"maximized",restore:"normal",minimize:"minimized"}[op]});
   await access();return {done:true};
  }
  throw Error("Unsupported browser operation.");
 }
 let queue=Promise.resolve();
 return {handle(message,sourceWindowId){const task=queue.then(()=>dispatch(message,sourceWindowId));queue=task.catch(()=>{});return task;}};
}
