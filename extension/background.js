import {registry} from './catalog.js';
import {createAuthority,STATE_KEY,trustedSender} from './engine/authority.js';
import {createConnectionInventory,INSTALLATION_KEY} from './engine/connections.js';
const restricted=chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const authority=createAuthority({registry,
  repository:{
    async load(){await restricted;return (await chrome.storage.local.get(STATE_KEY))[STATE_KEY]??null;},
    async save(state){await restricted;await chrome.storage.local.set({[STATE_KEY]:state});}
  },
  connections:createConnectionInventory({repository:{
    async load(){await restricted;return (await chrome.storage.local.get(INSTALLATION_KEY))[INSTALLATION_KEY];},
    async save(record){await restricted;await chrome.storage.local.set({[INSTALLATION_KEY]:record});}
  }}),
  readGrants:()=>chrome.permissions.getAll()
});
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(!trustedSender(sender,chrome.runtime.id,path=>chrome.runtime.getURL(path))||message?.channel!=='smi.framework.v2')return false;
  authority.run(message).then(reply,()=>reply({ok:false,message:'Framework operation failed.'}));
  return true;
});
