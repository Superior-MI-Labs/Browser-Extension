import {UPDATE_KEY,UPDATE_ORIGIN,UPDATE_ALARM,UPDATE_INTERVAL,normalizeUpdate,updateStatus,fetchRelease,successfulCheck,failedCheck} from "./updates.js";
const version=chrome.runtime.getManifest().version;
let queue=Promise.resolve();
function enqueue(fn){const run=queue.then(fn);queue=run.catch(()=>{});return run;}
async function load(){return normalizeUpdate((await chrome.storage.local.get(UPDATE_KEY))[UPDATE_KEY]);}
async function granted(){return chrome.permissions.contains({origins:[UPDATE_ORIGIN]});}
async function badge(s){const v=updateStatus(s,version,await granted());await chrome.action.setBadgeText({text:v.available?"UP":""});if(v.available)await chrome.action.setBadgeBackgroundColor({color:"#315c96"});return v;}
async function save(s){await chrome.storage.local.set({[UPDATE_KEY]:s});return badge(s);}
async function check(s){
 if(!await granted())return badge(s);
 try{s=successfulCheck(s,await fetchRelease());}catch(e){s=failedCheck(s,e);}
 return save(s);
}
async function schedule(s,runDue=false){
 if(!s.automatic||!await granted()){await chrome.alarms.clear(UPDATE_ALARM);return badge(s);}
 if(!await chrome.alarms.get(UPDATE_ALARM))await chrome.alarms.create(UPDATE_ALARM,{periodInMinutes:UPDATE_INTERVAL,delayInMinutes:UPDATE_INTERVAL});
 if(runDue&&(!s.lastSuccess||Date.now()-s.lastSuccess>=UPDATE_INTERVAL*60000))return check(s);
 return badge(s);
}
export function handleUpdate(message){return enqueue(async()=>{
 const s=await load();
 switch(message.type){
  case "updates.status":return schedule(s);
  case "updates.check":await schedule(s);return check(s);
  case "updates.configure":
   if(typeof message.automatic!=="boolean")throw Error("Invalid update setting");
   s.automatic=message.automatic;await save(s);return schedule(s,s.automatic);
  default:throw Error("Unknown update operation");
 }
});}
function background(fn){enqueue(fn).catch(e=>console.warn("Update manager:",e.message));}
chrome.runtime.onInstalled.addListener(()=>background(async()=>schedule(await load(),true)));
chrome.runtime.onStartup.addListener(()=>background(async()=>schedule(await load(),true)));
chrome.alarms.onAlarm.addListener(alarm=>{if(alarm.name===UPDATE_ALARM)background(async()=>{const s=await load();if(s.automatic&&await granted())await check(s);else await schedule(s);});});
chrome.permissions.onAdded.addListener(()=>background(async()=>schedule(await load(),true)));
chrome.permissions.onRemoved.addListener(()=>background(async()=>schedule(await load())));
