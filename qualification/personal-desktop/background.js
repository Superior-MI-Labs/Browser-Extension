import {registry} from './catalog.js';
import {createAuthority,STATE_KEY,trustedSender} from './engine/authority.js';
import {createConnectionInventory,INSTALLATION_KEY} from './engine/connections.js';
import {validWorkspaceRequest} from './engine/permissions.js';
import {RECOVERY_KEY} from './engine/recovery.js';
import {createWorkspaceRouter,WORKSPACE_SELECTION_KEY,ACCOUNT_STATE_PREFIX} from './engine/workspace-router.js';
import {createPersonalAccountSession} from './account/personal-session.js';
import {binding} from './account/personal-desktop/binding.js';
import {createProvider} from './account/personal-desktop/provider.js';
import {createRememberedAccount,REMEMBERED_KEY,AUTO_ATTEMPT_KEY} from './account/personal-desktop/remembered.js';
import {createAccountController,ACCOUNT_CHANNEL} from './account/personal-desktop/controller.js';
const restricted=chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const sessionRestricted=chrome.storage.session.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const read=async key=>{await restricted;return (await chrome.storage.local.get(key))[key];};
const write=async(key,value)=>{await restricted;await chrome.storage.local.set({[key]:value});};
const storage={
 get:async key=>{await sessionRestricted;return chrome.storage.session.get(key);},
 set:async value=>{await sessionRestricted;await chrome.storage.session.set(value);},
 remove:async key=>{await sessionRestricted;await chrome.storage.session.remove(key);}
};
const alarm='smi-personal-account-expiry';
const provider=createProvider({api:chrome});
const session=createPersonalAccountSession({issuer:binding.issuer,storage,...provider,
 onExpiry:async expires=>{if(expires===null)await chrome.alarms.clear(alarm);else await chrome.alarms.create(alarm,{when:expires});}});
const connections=createConnectionInventory({repository:{load:()=>read(INSTALLATION_KEY),save:record=>write(INSTALLATION_KEY,record)}});
const router=createWorkspaceRouter({
 selectionRepository:{load:()=>read(WORKSPACE_SELECTION_KEY),save:value=>write(WORKSPACE_SELECTION_KEY,value)},
 localRepository:{load:()=>read(STATE_KEY),save:state=>write(STATE_KEY,state),loadArchive:()=>read(RECOVERY_KEY),
  async saveArchive(record){if(await read(RECOVERY_KEY)!==undefined)throw Error('Archive slot is occupied.');await write(RECOVERY_KEY,record);}},
 accountSession:session,
 accountRepository:key=>{
  if(!key.startsWith(ACCOUNT_STATE_PREFIX)||!/^[0-9a-f]{64}$/.test(key.slice(ACCOUNT_STATE_PREFIX.length)))throw Error('Invalid account partition');
  return {load:()=>read(key),save:state=>write(key,state)};
 },
 makeAuthority:({repository,access,mode})=>createAuthority({registry,repository,access,mode,connections,readGrants:()=>chrome.permissions.getAll()})
});
const remembered=createRememberedAccount({
 repository:{load:()=>read(REMEMBERED_KEY),save:value=>write(REMEMBERED_KEY,value)},
 attempts:{load:async()=> (await storage.get(AUTO_ATTEMPT_KEY))[AUTO_ATTEMPT_KEY],mark:()=>storage.set({[AUTO_ATTEMPT_KEY]:true}),reset:()=>storage.remove(AUTO_ATTEMPT_KEY)}
});
const controller=createAccountController({session,router,remembered,enabled:()=>binding.status==='controlled-test',notify:()=>{void chrome.runtime.sendMessage({channel:'smi.personal-account.changed'}).catch(()=>{});}});
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(!trustedSender(sender,chrome.runtime.id,path=>chrome.runtime.getURL(path)))return false;
 const full=sender.url===chrome.runtime.getURL('desktop.html');
 if(message?.channel===ACCOUNT_CHANNEL){
  controller.run(message,{full}).then(reply,()=>reply({ok:false,notice:'unavailable'}));return true;
 }
 // The integrated gate uses the account lane to cancel provider work before
 // returning local. Do not expose a second, racing return-local path.
 if(message?.channel!=='smi.framework.v2'||message.type==='workspace.useLocal')return false;
 if(!validWorkspaceRequest(message)){reply({ok:false,message:'Invalid workspace request.'});return false;}
 (async()=>{if(message.type==='boot')await controller.restoreForBoot();return router.run(message);})().then(reply,()=>reply({ok:false,message:'Framework operation failed.'}));return true;
});
chrome.alarms.onAlarm.addListener(a=>{if(a.name===alarm)void controller.expire().catch(()=>{});});
chrome.permissions.onRemoved.addListener(()=>{void (async()=>{
 if((await read(WORKSPACE_SELECTION_KEY))?.mode==='account'&&!await provider.hasPermission())await controller.stop();
 })().catch(()=>{});});
