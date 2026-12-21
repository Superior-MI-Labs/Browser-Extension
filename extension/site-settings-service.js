import {SITE_PERMISSIONS,sitePermission} from "./site-permission-catalog.js";
import {SITE_SETTINGS_PERMISSION,SITE_SETTINGS_TYPES,siteOrigin,exact} from "./site-settings-contract.js";
export {SITE_SETTINGS_TYPES};
export function authorizedSiteSettingsSender(sender,runtime){
 return sender?.id===runtime.id&&sender.url===runtime.getURL("site-permissions.html")&&sender.frameId===0&&sender.tab?.incognito!==true;
}
export function createSiteSettingsService(api){
 const granted=()=>api.permissions.contains(SITE_SETTINGS_PERMISSION);
 const access=async()=>{if(!await granted())throw Error("Grant the optional site-settings permission first.");};
 const backend=row=>row?.api?api.contentSettings?.[row.api]:null;
 const read=async(row,target)=>{
  const content=backend(row);
  if(!content||typeof content.get!=="function")return {id:row.id,state:"unsupported"};
  try{
   const details={primaryUrl:target.origin+"/",incognito:false};
   if(row.id==="location")details.secondaryUrl=target.origin+"/";
   const result=await content.get(details);
   return {id:row.id,state:row.values.includes(result?.setting)?result.setting:"unavailable"};
  }catch{return {id:row.id,state:"unavailable"};}
 };
 // Serialize mutation and observation. The browser is always authoritative;
 // no local shadow copy of its site settings, history, or grants is persisted.
 let queue=Promise.resolve();
 async function dispatch(message){
  if(exact(message,["type"])&&message.type==="siteSettings.status")return {granted:await granted()};
  if(exact(message,["type","origin"])&&message.type==="siteSettings.inspect"){
   const target=siteOrigin(message.origin);await access();
   const rows=await Promise.all(SITE_PERMISSIONS.filter(row=>row.api).map(row=>read(row,target)));
   await access();return {origin:target.origin,rows};
  }
  if(exact(message,["type","origin","id","setting"])&&message.type==="siteSettings.change"){
   const target=siteOrigin(message.origin),row=sitePermission(message.id);
   if(!row?.changes.includes(message.setting))throw Error("That setting change is not supported. Use the browser's permission controls.");
   await access();const content=backend(row);
   if(!content||typeof content.set!=="function")throw Error("The browser does not expose this setting.");
   // Location is paired with the top-level origin: no permission expansion
   // into unrelated embedded sites. All changes have exact scheme/host/port.
   const rule={primaryPattern:target.pattern,setting:message.setting,scope:"regular"};
   if(row.id==="location")rule.secondaryPattern=target.pattern;
   await content.set(rule);
   await access();
   const result=await read(row,target);
   await access();
   return {origin:target.origin,result,matched:result.state===message.setting};
  }
  if(exact(message,["type"])&&message.type==="siteSettings.clearAll"){
   await access();
   for(const row of SITE_PERMISSIONS.filter(r=>r.changes.length)){
    const content=backend(row);
    if(content&&typeof content.clear==="function"){
     await access();
     await content.clear({scope:"regular"});
    }
   }
   await access();return {cleared:true};
  }
  if(exact(message,["type","id"])&&message.type==="siteSettings.clear"){
   const row=sitePermission(message.id);
   if(!row?.changes.length)throw Error("Unknown setting.");
   await access();const content=backend(row);
   if(!content||typeof content.clear!=="function")throw Error("The browser does not expose this setting.");
   // The API only offers clearing this extension's entire category, not a
   // per-pattern delete. The UI must clearly review this scope.
   await content.clear({scope:"regular"});await access();return {cleared:row.id};
  }
  throw Error("Unsupported site settings request.");
 }
 return {handle(message){const task=queue.then(()=>dispatch(message));queue=task.catch(()=>{});return task;}};
}
