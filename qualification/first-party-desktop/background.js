import {registry} from './catalog.js';
import {createAuthority,STATE_KEY,trustedSender} from './engine/authority.js';
import {createConnectionInventory,INSTALLATION_KEY} from './engine/connections.js';
import {validWorkspaceRequest} from './engine/permissions.js';
import {RECOVERY_KEY} from './engine/recovery.js';
import {createWorkspaceRouter,WORKSPACE_SELECTION_KEY,ACCOUNT_STATE_PREFIX} from './engine/workspace-router.js';
import {createFirstPartyClient,ORIGIN} from './account/client.js';
import {ACCOUNT_BUILD,BUILD_CHANNEL} from './account/record-keys.js';
import {profileKeys,interruptions} from './account/profile-key.js';
import {createFirstPartySession,pruneExpiredV7,DURABLE_KEY,VOLATILE_KEY} from './account/session.js';
import {createFirstPartyController,ACCOUNT_CHANNEL} from './account/controller.js';
import {acceptPopup} from './account/popup-view.js';
const restricted=chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const sessionRestricted=chrome.storage.session.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const read=async key=>{await restricted;return (await chrome.storage.local.get(key))[key]};
const write=async(key,value)=>{await restricted;await chrome.storage.local.set({[key]:value})};
const durable={load:()=>read(DURABLE_KEY),save:v=>write(DURABLE_KEY,v),
 remove:async()=>{await restricted;await chrome.storage.local.remove(DURABLE_KEY)}};
const volatile={load:async()=>{await sessionRestricted;return (await chrome.storage.session.get(VOLATILE_KEY))[VOLATILE_KEY]},
 save:async v=>{await sessionRestricted;await chrome.storage.session.set({[VOLATILE_KEY]:v})},
 remove:async()=>{await sessionRestricted;await chrome.storage.session.remove(VOLATILE_KEY)}};
// No preview in persistent storage. Losing it never activates an account.
const offerKey=VOLATILE_KEY+'.offer';
const offers={load:async()=>{await sessionRestricted;return (await chrome.storage.session.get(offerKey))[offerKey]},
 save:async v=>{await sessionRestricted;await (v?chrome.storage.session.set({[offerKey]:v}):chrome.storage.session.remove(offerKey))}};
const alarm='smi-first-party-account-expiry';
const hasPermission=()=>chrome.permissions.contains({permissions:['storage','alarms'],origins:[ORIGIN+'/*']});
const client=createFirstPartyClient({api:chrome,keys:profileKeys});
const session=createFirstPartySession({client,durable,volatile,offers,interruptions,hasPermission,
 onExpiry:async expires=>{
  if(expires===null){await chrome.alarms.clear(alarm);return}
  // A restarted worker may have lost an in-memory lease. Preserve an
  // earlier wakeup for already-open views until it has been processed.
  const pending=await chrome.alarms.get(alarm);
  if(pending&&pending.scheduledTime>Date.now()&&pending.scheduledTime<=expires)return;
  await chrome.alarms.create(alarm,{when:expires});
 }});
const connections=createConnectionInventory({repository:{load:()=>read(INSTALLATION_KEY),save:v=>write(INSTALLATION_KEY,v)}});
const router=createWorkspaceRouter({
 selectionRepository:{load:()=>read(WORKSPACE_SELECTION_KEY),save:v=>write(WORKSPACE_SELECTION_KEY,v)},
 localRepository:{load:()=>read(STATE_KEY),save:v=>write(STATE_KEY,v),loadArchive:()=>read(RECOVERY_KEY),
  async saveArchive(v){if(await read(RECOVERY_KEY)!==undefined)throw Error('Archive slot is occupied.');await write(RECOVERY_KEY,v);}},
 accountSession:session,
 accountRepository:key=>{
  if(!key.startsWith(ACCOUNT_STATE_PREFIX)||!/^[a-f0-9]{64}$/.test(key.slice(ACCOUNT_STATE_PREFIX.length)))throw Error('Invalid account partition');
  return {load:()=>read(key),save:v=>write(key,v)};
 },
 makeAuthority:({repository,access,mode})=>createAuthority({registry,repository,access,mode,connections,readGrants:()=>chrome.permissions.getAll()})
});
// The browser can dismiss a toolbar popup when opening the account chooser.
// Only an affirmative, empty browser inventory can confirm no display exists.
async function noDesktopViews(){
 const contexts=await chrome.runtime.getContexts({contextTypes:['TAB','POPUP']});
 return Array.isArray(contexts)&&contexts.length===0;
}
const controller=createFirstPartyController({session,router,hasPermission,noDesktopViews,notify:()=>{void chrome.runtime.sendMessage({channel:'smi.personal-account.changed'}).catch(()=>{})}});
chrome.runtime.onConnect.addListener(port=>acceptPopup(port,{
 runtime:chrome.runtime,trustedSender,validWorkspaceRequest,controller,accountChannel:ACCOUNT_CHANNEL
}));
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(!trustedSender(sender,chrome.runtime.id,path=>chrome.runtime.getURL(path)))return false;
 if(chrome.runtime.getManifest().version!==ACCOUNT_BUILD)return false;
 if(message?.channel===BUILD_CHANNEL){
  if(Object.keys(message).length!==1)return false;
  reply(ACCOUNT_BUILD);return false;
 }
 const full=sender.url===chrome.runtime.getURL('desktop.html');
 const toolbar=!sender.tab&&sender.url===chrome.runtime.getURL('popup.html');
 if(message?.channel===ACCOUNT_CHANNEL){controller.run(message,{full,toolbar,documentId:sender.documentId,source:full&&sender.tab?{tabId:sender.tab.id,windowId:sender.tab.windowId}:undefined}).then(reply,()=>reply({ok:false,notice:'unavailable'}));return true}
 if(message?.channel!=='smi.framework.v2'||message.type==='workspace.useLocal')return false;
 if(!validWorkspaceRequest(message)){reply({ok:false,message:'Invalid workspace request.'});return false}
 controller.workspace(message,sender.documentId).then(reply,()=>reply({ok:false,message:'Framework operation failed.'}));return true;
});
// Every service-worker start also covers browser restarts and extension
// updates. Restore deadlines and prune expired data without signing in.
void session.status().catch(()=>{session.lock()});
// A failed legacy removal can be retried on the next worker start.
void pruneExpiredV7({read,remove:key=>chrome.storage.local.remove(key)}).catch(()=>{});
chrome.alarms.onAlarm.addListener(a=>{if(a.name===alarm)void controller.expire().catch(()=>{})});
chrome.permissions.onRemoved.addListener(()=>{session.lock();void controller.permissionLost().catch(()=>{})});
