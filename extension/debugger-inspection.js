import {normalUrl,TABS_PERMISSION} from "./browser-workbench-contract.js";
import {exact} from "./site-settings-contract.js";
export const DEBUG_INSPECTION_TYPES=Object.freeze(["debugInspection.status","debugInspection.inspect","debugInspection.cancel"]);
const DEBUG_PERMISSION={permissions:["debugger"]};
const METRICS=["Documents","Frames","Nodes","LayoutCount","RecalcStyleCount","TaskDuration","JSHeapUsedSize","JSHeapTotalSize"];
const finite=value=>typeof value==="number"&&Number.isFinite(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER;
const id=value=>Number.isSafeInteger(value)&&value>=0;
export function sanitizeDiagnostic(layout,performance){
 const viewport=layout?.cssLayoutViewport,content=layout?.cssContentSize;
 const dimensions={};
 for(const [name,value] of [["viewportWidth",viewport?.clientWidth],["viewportHeight",viewport?.clientHeight],["contentWidth",content?.width],["contentHeight",content?.height]])if(finite(value))dimensions[name]=value;
 const metrics={};
 for(const item of Array.isArray(performance?.metrics)?performance.metrics.slice(0,200):[])if(METRICS.includes(item?.name)&&finite(item.value))metrics[item.name]=item.value;
 return {dimensions,metrics};
}
// No externally supplied CDP method/parameters, page contents, screenshot,
// network data, expression evaluation or persistent sessions.
export function createDebuggerInspection(api,timeoutMs=6000){
 let active=null,cleanupFault=false;
 async function available(){
  return Boolean(api.debugger?.attach&&api.debugger?.sendCommand&&api.debugger?.detach&&await api.permissions.contains(DEBUG_PERMISSION));
 }
 async function access(){if(!await available()||!await api.permissions.contains(TABS_PERMISSION))throw Error("The debugger candidate and optional browser tab access are required.");}
 async function resolve(target){
  if(!exact(target,["tabId","windowId","origin"])||!id(target.tabId)||!id(target.windowId)||normalUrl(target.origin).origin!==target.origin)throw Error("Invalid selected tab.");
  const tab=await api.tabs.get(target.tabId),win=await api.windows.get(target.windowId);
  if(tab.id!==target.tabId||tab.incognito||tab.windowId!==target.windowId||normalUrl(tab.url).origin!==target.origin||win.id!==target.windowId||win.incognito||win.type!=="normal")throw Error("Selected tab changed.");
  return tab;
 }
 async function inspect(target,owner){
  if(cleanupFault)throw Error("A prior debugger detach was not confirmed. Stop the debugger in the browser and reload the extension.");
  if(active)throw Error("A debugger inspection is already running.");
  await access();const tab=await resolve(target);
  if(active)throw Error("A debugger inspection is already running.");
  const debuggee={tabId:target.tabId},controller=new AbortController();
  let attached=false,attachSettled=false,cleaning=false,timer,attachPromise;
  const job={owner,cancel:reason=>{if(!controller.signal.aborted)controller.abort(Error(reason));}};
  active=job;
  // One abort promise for a bounded, one-shot session; losing commands are
  // still observed so rejecting after cancellation cannot become unhandled.
  const aborted=new Promise((_,reject)=>controller.signal.addEventListener("abort",()=>reject(controller.signal.reason),{once:true}));
  aborted.catch(()=>{});
  const race=promise=>Promise.race([promise,aborted]);
  const changed=(tabId,change)=>{if(tabId===tab.id&&(change.url!==undefined||change.status==="loading"))job.cancel("Target navigated; debugger inspection cancelled.");};
  const removed=tabId=>{if(tabId===tab.id)job.cancel("Target closed.");};
  const revoked=p=>{if(p.permissions?.some(v=>v==="tabs"||v==="debugger"))job.cancel("Debugger permission revoked.");};
  const detached=source=>{if(source.tabId===tab.id){attached=false;if(!cleaning)job.cancel("Debugger detached by the browser.");}};
  api.tabs.onUpdated.addListener(changed);api.tabs.onRemoved.addListener(removed);api.permissions.onRemoved.addListener(revoked);api.debugger.onDetach.addListener(detached);
  const clear=()=>{clearTimeout(timer);api.tabs.onUpdated.removeListener(changed);api.tabs.onRemoved.removeListener(removed);api.permissions.onRemoved.removeListener(revoked);api.debugger.onDetach.removeListener(detached);if(active===job)active=null;};
  async function detach(){
   cleaning=true;
   if(attached){
    let deadline;
    try{
     await Promise.race([api.debugger.detach(debuggee),new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error("Debugger detach was not confirmed. Use the browser's stop control.")),2000);})]);
     attached=false;
    }catch(e){if(attached){cleanupFault=true;throw Error("Debugger detach was not confirmed. Use the browser's stop control.");}}
    finally{clearTimeout(deadline);}
   }
  }
  async function recheck(){
   if(controller.signal.aborted)throw controller.signal.reason;
   await access();const current=await resolve(target);
   if(current.url!==tab.url)throw Error("Target navigated; debugger inspection cancelled.");
   if(controller.signal.aborted)throw controller.signal.reason;
  }
  async function command(method,params={}){
   await race(recheck());
   return race(api.debugger.sendCommand(debuggee,method,params));
  }
  timer=setTimeout(()=>job.cancel("Debugger inspection timed out."),timeoutMs);
  try{
   await race(recheck());
   attachPromise=Promise.resolve(api.debugger.attach(debuggee,"1.3")).then(()=>{attachSettled=true;attached=true;},e=>{attachSettled=true;throw e;});
   await race(attachPromise);
   const layout=await command("Page.getLayoutMetrics");
   await command("Performance.enable");
   const performance=await command("Performance.getMetrics");
   await race(recheck());
   const output=sanitizeDiagnostic(layout,performance);
   await detach();
   if(controller.signal.aborted)throw controller.signal.reason;
   return {origin:target.origin,...output};
  }finally{
   // If attach resolves after the deadline, retain the job lock and detach
   // that late attachment rather than allowing a second session to race it.
   if(attachPromise&&!attachSettled){attachPromise.then(()=>detach(),()=>{}).catch(()=>{}).finally(clear);}
   else{try{await detach();}finally{clear();}}
  }
 }
 return {async handle(message,owner){
  if(exact(message,["type"])&&message.type==="debugInspection.status")return {available:await available(),tabsGranted:await api.permissions.contains(TABS_PERMISSION),cleanupFault,pending:active!==null};
  if(exact(message,["type"])&&message.type==="debugInspection.cancel"){
   if(active?.owner===owner){active.cancel("Debugger inspection cancelled.");return {cancelled:true};}
   return {cancelled:false};
  }
  if(exact(message,["type","target"])&&message.type==="debugInspection.inspect")return inspect(message.target,owner);
  throw Error("Unsupported debugger inspection.");
 }};
}
