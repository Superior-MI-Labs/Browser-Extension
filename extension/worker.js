import {createDebuggerInspection,DEBUG_INSPECTION_TYPES} from "./debugger-inspection.js";
import {createBrowserWorkbench,WORKBENCH_TYPES,authorizedWorkbenchSender} from "./browser-workbench-service.js";
import {createSiteSettingsService,SITE_SETTINGS_TYPES,authorizedSiteSettingsSender} from "./site-settings-service.js";
import {createInstallationService} from "./installation-service.js";
import {createAccountService} from "./account-service.js";
import {createLocalService,LOCAL_MESSAGE_TYPES} from "./local-service.js";
import {inspectActivePage} from "./browser-tools.js";
import {handleChat} from "./chat-service.js";
import {handleShield} from "./shield-service.js";
import {COMPANION_SHIELD_TYPES,companionShield} from "./companion-shield.js";
import {labCommand,setLabEnabled} from "./bridge-service.js";
import {handleUpdate} from "./update-service.js";
import {apply,initialState} from "./core.js";
const KEY="smi.state.v1";
const localService=createLocalService(chrome);
const siteSettings=createSiteSettingsService(chrome);
const workbench=createBrowserWorkbench(chrome);
const debugInspection=createDebuggerInspection(chrome);
const accountService=createAccountService(chrome);
const installationService=createInstallationService();
let queue=Promise.resolve();
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 const page=sender.url?.split(/[?#]/,1)[0],local=sender.id===chrome.runtime.id;
 if(DEBUG_INSPECTION_TYPES.includes(message?.type)){
  if(!authorizedWorkbenchSender(sender,chrome.runtime)){reply({error:"Unauthorized sender"});return false;}
  debugInspection.handle(message,sender.tab.id).then(reply,e=>reply({error:e.message}));return true;
 }
 if(WORKBENCH_TYPES.includes(message?.type)){
  if(!authorizedWorkbenchSender(sender,chrome.runtime)){reply({error:"Unauthorized sender"});return false;}
  workbench.handle(message,sender.tab.windowId).then(reply,e=>reply({error:e.message}));return true;
 }
 if(SITE_SETTINGS_TYPES.includes(message?.type)){
  if(!authorizedSiteSettingsSender(sender,chrome.runtime)){reply({error:"Unauthorized sender"});return false;}
  siteSettings.handle(message).then(reply,e=>reply({error:e.message}));return true;
 }
 if(COMPANION_SHIELD_TYPES.includes(message?.type)){
  companionShield(message,sender,chrome.runtime,handleShield).then(reply,()=>reply({error:"Shield unavailable"}));return true;
 }
 if(["installation.status","installation.prepare"].includes(message?.type)){
  if(!local||page!==chrome.runtime.getURL("gateway.html")||sender.frameId!==0||sender.tab?.incognito===true){reply({error:"Unauthorized sender"});return false;}
  installationService.handle(message).then(reply,()=>reply({error:"Installation service unavailable"}));return true;
 }
 if(["account.status","account.signIn","account.signOut","account.cancel","account.recheck"].includes(message?.type)){
  const gateway=page===chrome.runtime.getURL("gateway.html")&&sender.frameId===0;
  // Only the top-level gateway tab may mutate account state. A toolbar
  // popup can lack tab/frame metadata; permit only its read-only status.
  const statusSurface=message.type==="account.status"&&[chrome.runtime.getURL("index.html"),chrome.runtime.getURL("popup.html")].includes(page)&&
   (sender.frameId===0||(sender.frameId===undefined&&sender.tab===undefined));
  if(!local||sender.tab?.incognito===true||!(gateway||statusSurface)){reply({error:"Unauthorized sender"});return false;}
  accountService.handle(message).then(reply,()=>reply({error:"Account service unavailable"}));return true;
 }
 if(!local||![chrome.runtime.getURL("index.html"),chrome.runtime.getURL("popup.html")].includes(page)){reply({error:"Unauthorized sender"});return false;}
 if(LOCAL_MESSAGE_TYPES.includes(message?.type)){
  if(sender.tab?.incognito===true||!(sender.frameId===0||(sender.frameId===undefined&&sender.tab===undefined))){reply({error:"Unauthorized sender"});return false;}
  localService.handle(message).then(reply,e=>reply({error:e.message}));return true;
 }
 if(message?.type==="browser.inspect"){
  if(sender.url?.split(/[?#]/,1)[0]!==chrome.runtime.getURL("popup.html")){reply({error:"Open the toolbar on the page to inspect it."});return false;}
  inspectActivePage(chrome,message.mode).then(page=>reply({page}),e=>reply({error:e.message}));return true;
 }
 if(["chat.status","chat.models","chat.select","chat.send","chat.cancel","chat.clear","chat.disconnect"].includes(message?.type)){handleChat(message).then(reply,e=>reply({error:e.message}));return true;}
 if(["shield.status","shield.configure"].includes(message?.type)){handleShield(message).then(reply,e=>reply({error:e.message}));return true;}
 if(["updates.status","updates.check","updates.configure"].includes(message?.type)){handleUpdate(message).then(update=>reply({update}),e=>reply({error:e.message}));return true;}
 if(["lab.status","lab.approve","lab.revoke","lab.cancelRoute","lab.adapter.add","lab.adapter.remove","lab.link","lab.ai.enable","lab.handoff.enable","lab.handoff.reply","lab.handoff.decline"].includes(message?.type)){labCommand(message).then(reply,e=>reply({error:e.message}));return true;}
 const run=queue.then(async()=>{
  const stored=await chrome.storage.local.get(KEY);
  const out=apply(stored[KEY]??initialState(),message);
  if(message.type!=="state")await chrome.storage.local.set({[KEY]:out.state});
  if(message.type==="toggle"&&message.module==="bridge")await setLabEnabled(out.state.enabled.bridge);
  return out;
 });
 queue=run.catch(()=>{});
 run.then(reply,e=>reply({error:e.message}));
 return true;
});
