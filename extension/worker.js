import {apply,initialState} from "./core.js";
const KEY="smi.state.v1";
let queue=Promise.resolve();
chrome.runtime.onInstalled.addListener(()=>{chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true}).catch(console.error);});
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(sender.id!==chrome.runtime.id||!sender.url?.startsWith(chrome.runtime.getURL("index.html"))){reply({error:"Unauthorized sender"});return false;}
 const run=queue.then(async()=>{
  const stored=await chrome.storage.local.get(KEY);
  const out=apply(stored[KEY]??initialState(),message);
  if(message.type!=="state")await chrome.storage.local.set({[KEY]:out.state});
  return out;
 });
 queue=run.catch(()=>{});
 run.then(reply,e=>reply({error:e.message}));
 return true;
});
