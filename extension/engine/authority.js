import {decodeWorkspace,initialWorkspace,transition,samePlacement} from './windows.js';
import {decodeTheme,patchTheme} from './theme.js';
import {exportTheme,reviewTheme,addThemeCopy} from './theme-file.js';
import {decodeSettings,updateDisplay,changeSavedTheme} from './settings.js';
import {decodeInstalled,decodeDisabled,installedRegistry,changeInstallation,changeActivation} from './applications.js';
import {decodeAppData,encodeAppData} from './app-data.js';
import {decodeProfiles,changeProfile} from './workspaces.js';
import {decodeDesktops,changeDesktop} from './desktops.js';
import {validSnap,validRect} from './geometry.js';
import {decodeNotices,addNotice,changeNotices} from './notices.js';
import {permissionReport} from './permissions.js';
import {createServiceManager} from './services.js';
import {decodeSession,desktopAvailable,isSessionOperation,changeSession} from './session.js';
import {createBackup,validateBackup,MAX_BACKUP_CHARS} from './backup.js';
import {inspectStorage} from './health.js';
import {storedStateStatus,isRecoveryOperation,runRecovery,validEpoch} from './recovery.js';
export const STATE_KEY='smi.framework.v2';
export const LEGACY_KEY='smi.desktop.engine.v1';
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const error=message=>({ok:false,message});
const windowActions=new Set(['open','focus','task','minimize','maximize','close','rect','nudge','snap','unsnap','show','tile','cascade','reset','next','previous']);
export function decodeState(raw,registry,{fresh=false}={}){
  const legacy=raw?.schema===1;
  const installed=decodeInstalled(raw?.installed,registry,{legacy:legacy&&!Object.hasOwn(raw,'installed')});
  const disabled=decodeDisabled(raw?.disabled,registry,installed);
  const active=installedRegistry(registry,installed,disabled),all=installedRegistry(registry,installed);
  return {schema:2,revision:raw?.schema===2&&Number.isSafeInteger(raw.revision)&&raw.revision>=0?raw.revision:0,
    recoveryEpoch:raw?.schema===2&&validEpoch(raw.recoveryEpoch)?raw.recoveryEpoch:null,
    installed,disabled,appData:decodeAppData(raw?.appData,registry),workspace:decodeWorkspace(raw?.workspace,active)??initialWorkspace(active),
    theme:decodeTheme(raw?.theme),settings:decodeSettings(raw?.settings),profiles:decodeProfiles(raw?.profiles,all),desktops:decodeDesktops(raw?.desktops,active),notices:decodeNotices(raw?.notices),
    session:decodeSession(raw?.schema===2?raw.session:null,{fresh})};
}
function importLegacy(value,registry){
  try{const raw=typeof value==='string'&&value.length<=512000?JSON.parse(value):null;return raw?.schema===1?decodeState(raw,registry):decodeState(null,registry,{fresh:true});}
  catch{return decodeState(null,registry,{fresh:true});}
}
/** The only writer. Each request reads the durable snapshot, validates, commits,
 * then reconciles event-driven services. Serialized even across concurrent views. */
export function createAuthority({registry,repository,readGrants,services=createServiceManager(),connections,clock=Date.now,access=()=>true,mode='local'}){
  let tail=Promise.resolve();
  const revoked=()=>{services.suspend();return {...error('Workspace changed. Reload the desktop.'),code:'workspace-changed'};};
  const queue=fn=>{const job=tail.then(fn);tail=job.catch(()=>{});return job;};
  function run(message){
    return queue(async()=>{
      if(!access())return revoked();
      if(!plain(message)||typeof message.type!=='string')return error('Invalid framework request.');
      let state,grants,inventory,raw;
      try{
        raw=await repository.load();if(!access())return revoked();const status=storedStateStatus(raw);
        if(isRecoveryOperation(message.type)){
          if(status!=='ready')services.suspend();
          return await runRecovery({raw,message,registry,repository,makeState:(configuration,commit)=>{
            const fresh=decodeState(null,registry,{fresh:true});
            const recovered={...fresh,...(configuration??{})};
            if(!commit)return recovered;
            return {...addNotice(recovered,'storageRecovered','Recovered local configuration; original record preserved',clock()),
              revision:1,recoveryEpoch:crypto.randomUUID()};
          }});
        }
        if(raw===undefined){
          if(message.type!=='boot'){services.suspend();return error('Open the desktop to initialize its storage.');}
          state=mode==='account'?decodeState(null,registry):importLegacy(message.legacy,registry);await repository.save(state);
        }else{
          if(status!=='ready'){
            services.suspend();return {...error('Invalid or unsupported storage record; no changes made.'),code:status==='unsupported'?'storage-unsupported':'storage-damaged'};
          }
          state=decodeState(raw,registry);
        }
        try{grants=permissionReport(await readGrants());}catch{grants=permissionReport(null);}
        if(!access())return revoked();
        services.reconcile(state,grants);
        inventory=connections?await connections.inspect():null;
        if(!access())return revoked();
      }catch{services.suspend();return error('Framework storage or service unavailable. Try again.');}
      const respond=(result={ok:true})=>access()?({...result,state,diagnostics:{grants,services:services.report(state,grants),connections:inventory}}):revoked();
      if(message.type==='boot'||message.type==='read')return respond();
      if((message.recoveryEpoch??null)!==state.recoveryEpoch)return respond({...error('Desktop storage was recovered. Reload the desktop.'),code:'storage-epoch-changed'});
      if(!desktopAvailable(state.session)&&!isSessionOperation(message.type))return respond(error(state.session.entryRequired?'Enter the local workspace first.':'Resume the local workspace first.'));
      if(message.type==='health.inspect'){
        const inspection=await inspectStorage(raw,repository);
        return respond({ok:true,inspection:{...inspection,revision:state.revision}});
      }
      if(message.type.startsWith('theme.file.')){
        if(message.desktopId!==state.desktops.active.id||!state.workspace.windows.some(w=>w.id==='appearance'))
          return respond(error('Reopen Appearance on the current desktop.'));
        if(message.type==='theme.file.export')return respond({ok:true,file:exportTheme(state.theme)});
        if(message.type==='theme.file.review')return respond(reviewTheme(state,message.file));
      }
      if(message.type==='backup.export'){
        const backup=createBackup(state);
        return respond(backup.length<=MAX_BACKUP_CHARS?{ok:true,backup}:error('Desktop configuration exceeds backup size limit.'));
      }
      if(message.type==='backup.preview'){
        const result=validateBackup(message.backup,registry);
        return respond(result.ok?{ok:true,preview:{revision:state.revision,summary:result.summary}}:error(result.message));
      }
      if(state.revision===Number.MAX_SAFE_INTEGER)return respond(error('Storage revision limit reached; no changes made.'));
      // Prevent a delayed command or gesture from a switched-away desktop
      // mutating the new workspace. Every layout-scoped mutation must
      // identify its desktop; reload an older renderer after upgrading.
      if((message.type==='window'||message.type.startsWith('profile.')||message.type.startsWith('desktop.'))&&
        message.desktopId!==state.desktops.active.id)return respond(error('Desktop changed. Reopen or try again in the active desktop.'));
      const active=installedRegistry(registry,state.installed,state.disabled),all=installedRegistry(registry,state.installed);
      let next=null,event=null,detail='',reply={ok:true};
      switch(message.type){
        case 'window':{
          const a=message.action,b=message.bounds;
          if(!plain(a)||!windowActions.has(a.type)||!plain(b)||![b.w,b.h].every(n=>Number.isFinite(n)&&n>=1&&n<=20000))return respond(error('Invalid window request.'));
          if(a.type==='open'&&!active.has(a.id))return respond(error('Application is not installed or is disabled.'));
          if(a.type==='snap'&&!validSnap(a.zone)&&a.zone!=='maximize')return respond(error('Invalid window placement.'));
          if(a.type==='rect'&&!validRect(a.rect))return respond(error('Invalid window geometry.'));
          if(Object.hasOwn(a,'from')&&!samePlacement(state.workspace.windows.find(w=>w.id===a.id),a.from))return respond(error('Window placement changed. Try again.'));
          next={...state,workspace:transition(state.workspace,a,active,b)};break;
        }
        case 'theme':
          if(!plain(message.patch))return respond(error('Invalid theme.'));
          next={...state,theme:patchTheme(state.theme,message.patch)};break;
        case 'settings.display':{
          const result=updateDisplay(state,message.patch);if(!result.ok)return respond(result);next=result.state;break;
        }
        case 'theme.file.add':{
          const result=addThemeCopy(state,message);if(!result.ok)return respond(result);
          next=result.state;break;
        }
        case 'theme.save':case 'theme.apply':case 'theme.delete':{
          const result=changeSavedTheme(state,message);if(!result.ok)return respond(result);next=result.state;break;
        }
        case 'installation':{
          if(typeof message.install!=='boolean'||typeof message.id!=='string')return respond(error('Invalid installation request.'));
          const result=changeInstallation(state.installed,registry,message.id,message.install,state.disabled);
          if(!result.ok)return respond(result);
          const installed=result.installed,disabled=decodeDisabled(state.disabled,registry,installed),appData={...state.appData},available=installedRegistry(registry,installed,disabled),allInstalled=installedRegistry(registry,installed);
          if(!message.install&&message.erase===true)delete appData[message.id];
          next={...state,installed,disabled,appData,workspace:decodeWorkspace(state.workspace,available)??initialWorkspace(available),profiles:decodeProfiles(state.profiles,allInstalled),desktops:decodeDesktops(state.desktops,available)};
          if(state.installed.includes(message.id)!==message.install){event=message.install?'installed':'uninstalled';detail=registry.get(message.id).title;}
          break;
        }
        case 'backup.restore':{
          if(message.confirm!==true||message.expectedRevision!==state.revision)return respond(error('Desktop changed or restore was not confirmed. Review the backup again.'));
          const result=validateBackup(message.backup,registry);if(!result.ok)return respond(error(result.message));
          next={...state,...result.configuration};event='backupRestored';detail='Local configuration restored';break;
        }
        case 'activation':{
          if(typeof message.enabled!=='boolean'||typeof message.id!=='string')return respond(error('Invalid activation request.'));
          const result=changeActivation(state.installed,state.disabled,registry,message.id,message.enabled);
          if(!result.ok)return respond(result);
          if(state.disabled.includes(message.id)===!message.enabled)return respond();
          const disabled=result.disabled,available=installedRegistry(registry,state.installed,disabled);
          next={...state,disabled,workspace:decodeWorkspace(state.workspace,available)??initialWorkspace(available),
            desktops:decodeDesktops(state.desktops,available)};
          event=message.enabled?'enabled':'disabled';detail=registry.get(message.id).title;break;
        }
        case 'app.data':{
          if(!active.has(message.id))return respond(error('Application is not installed or is disabled.'));
          const data=encodeAppData(registry.get(message.id),message.value);
          if(!data)return respond(error('Invalid application data.'));
          next={...state,appData:{...state.appData,[message.id]:data}};break;
        }
        case 'desktop.create':case 'desktop.switch':case 'desktop.rename':case 'desktop.delete':{
          const result=changeDesktop(state,message,active);if(!result.ok)return respond(result);
          if(result.state===state)return respond();
          next=result.state;break;
        }
        case 'profile.save':case 'profile.restore':case 'profile.delete':{
          const result=changeProfile(state,message,active,all);if(!result.ok)return respond(result);
          next=result.state;event={'profile.save':'layoutSaved','profile.restore':'layoutRestored','profile.delete':'layoutDeleted'}[message.type];detail=message.name.trim();break;
        }
        case 'notice.readAll':case 'notice.dismiss':case 'notice.clear':next=changeNotices(state,message);break;
        case 'session.enter':case 'session.exit':case 'session.pause':case 'session.resume':{
          const result=changeSession(state.session,message);if(!result.ok)return respond(result);
          if(result.session===state.session)return respond();
          next={...state,session:result.session};break;
        }
        case 'service.probe':
          if(!access())return revoked();
          reply=services.probe(state,grants,message.app);if(!reply.ok)return respond(reply);
          next={...state};event='probe';detail=registry.get(message.app).title;break;
        default:return respond(error('Unknown framework operation.'));
      }
      if(event)next=addNotice(next,event,detail,clock());
      next={...next,revision:state.revision+1};
      if(!access())return revoked();
      try{await repository.save(next);}
      catch{return respond({...error('Could not save the change. Try again.'),code:'storage-write-failed'});}
      if(!access())return revoked();
      state=next;
      try{services.reconcile(state,grants);}catch{return respond({...error('Saved; local service reconciliation failed. Reopen the desktop.'),saved:true});}
      return respond({...reply,saved:true});
    });
  }
  return {run,suspend:()=>services.suspend()};
}
export function trustedSender(sender,id,url){
  return sender?.id===id&&[url('popup.html'),url('desktop.html')].includes(sender.url)&&
    (sender.origin===undefined||sender.origin===url('').replace(/\/$/,''));
}
