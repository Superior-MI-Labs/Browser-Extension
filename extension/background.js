import {registry} from './catalog.js';
import {createAuthority,STATE_KEY,trustedSender} from './engine/authority.js';
const restricted=chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const authority=createAuthority({registry,
  repository:{
    async load(){await restricted;return (await chrome.storage.local.get(STATE_KEY))[STATE_KEY]??null;},
    async save(state){await restricted;await chrome.storage.local.set({[STATE_KEY]:state});}
  },
  readGrants:()=>chrome.permissions.getAll()
});
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(!trustedSender(sender,chrome.runtime.id,path=>chrome.runtime.getURL(path))||message?.channel!=='smi.framework.v2')return false;
  authority.run(message).then(reply,()=>reply({ok:false,message:'Framework operation failed.'}));
  return true;
});
