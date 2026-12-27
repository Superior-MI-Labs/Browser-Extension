import {registry} from './catalog.js';
import {createAuthority,STATE_KEY,trustedSender} from './engine/authority.js';
import {createConnectionInventory,INSTALLATION_KEY} from './engine/connections.js';
import {RECOVERY_KEY} from './engine/recovery.js';
import {createWorkspaceRouter,WORKSPACE_SELECTION_KEY,ACCOUNT_STATE_PREFIX} from './engine/workspace-router.js';
const restricted=chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const read=async key=>{await restricted;return (await chrome.storage.local.get(key))[key];};
const write=async(key,value)=>{await restricted;await chrome.storage.local.set({[key]:value});};
const connections=createConnectionInventory({repository:{
  load:()=>read(INSTALLATION_KEY),save:record=>write(INSTALLATION_KEY,record)
}});
const router=createWorkspaceRouter({
  selectionRepository:{load:()=>read(WORKSPACE_SELECTION_KEY),save:value=>write(WORKSPACE_SELECTION_KEY,value)},
  localRepository:{
    load:()=>read(STATE_KEY),save:state=>write(STATE_KEY,state),
    loadArchive:()=>read(RECOVERY_KEY),
    async saveArchive(record){
      if(await read(RECOVERY_KEY)!==undefined)throw Error('Archive slot is occupied.');
      await write(RECOVERY_KEY,record);
    }
  },
  // This repository factory accepts an internal, verified-principal-derived
  // namespace only. It is unreachable without an installed account adapter.
  accountRepository:key=>{
    if(!key.startsWith(ACCOUNT_STATE_PREFIX)||!/^[0-9a-f]{64}$/.test(key.slice(ACCOUNT_STATE_PREFIX.length)))throw Error('Invalid account partition');
    return {load:()=>read(key),save:state=>write(key,state)};
  },
  makeAuthority:({repository,access,mode})=>createAuthority({registry,repository,access,mode,connections,
    readGrants:()=>chrome.permissions.getAll()})
  // No provider binding is installed. There is no sign-in, account selector,
  // live network route, new grant, or synthetic account in this build.
});
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(!trustedSender(sender,chrome.runtime.id,path=>chrome.runtime.getURL(path))||message?.channel!=='smi.framework.v2')return false;
  router.run(message).then(reply,()=>reply({ok:false,message:'Framework operation failed.'}));
  return true;
});
