import {catalog,enabledIds} from './applications.js';
import {healthReport} from './health.js';
import {STATE_KEY,LEGACY_KEY} from './authority.js';
import {WORKSPACE_SELECTION_KEY,ACCOUNT_STATE_PREFIX} from './workspace-router.js';
export {LEGACY_KEY as KEY};
/** Renderer proxy. Window and app data writes all go through one background owner. */
export async function createStore(api,registry,legacyStorage,{onInvalidated=()=>{},accountInvalidationKeys={}}={}){
  let state,diagnostics,inspection,workspace,persistent=true,disposed=false,reachable=false,responseReceived=false,writeStatus='not-observed';
  let sent=0,observed=0,writeObserved=0,version='unknown',manifest;
  try{manifest=api.runtime.getManifest?.();version=manifest?.version;}catch{}
  const health=()=>healthReport({state,diagnostics,inspection,reachable,responseReceived,writeStatus,version,manifest});
  const listeners=new Set();
  let sync=null,permissionsChanged=null;
  function dispose(){
    if(disposed)return;disposed=true;
    if(sync)api.storage.onChanged.removeListener(sync);
    if(permissionsChanged){api.permissions?.onAdded?.removeListener(permissionsChanged);api.permissions?.onRemoved?.removeListener(permissionsChanged);}
    listeners.clear();
  }
  const notify=()=>{for(const fn of [...listeners])if(listeners.has(fn)){try{fn(state,persistent);}catch{console.warn('Desktop subscriber failed.');}}};
  function invalidate(){if(disposed)return {ok:false,message:'Desktop closed.'};dispose();state=diagnostics=inspection=undefined;reachable=responseReceived=persistent=false;try{onInvalidated();}catch{}return {ok:false,message:'Workspace changed. Reload the desktop.'};}
  async function send(request){
    if(disposed)return {ok:false,message:'Desktop closed.'};
    const sequence=++sent;let result,received=false;
    try{result=await api.runtime.sendMessage({channel:'smi.framework.v2',...request,recoveryEpoch:state?.recoveryEpoch??null,workspaceEpoch:workspace?.epoch});received=typeof result?.ok==='boolean';}
    catch{result={ok:false,message:'Background service unavailable.'};}
    if(disposed)return {ok:false,message:'Desktop closed.'};
    if(state&&(['workspace-changed','workspace-locked','workspace-unavailable','account-storage-unavailable'].includes(result?.code)||
      (workspace&&result?.workspace&& (result.workspace.epoch!==workspace.epoch||result.workspace.mode!==workspace.mode))||
      (workspace?.mode==='account'&&(!received||!result?.state))))return invalidate();
    if(!workspace&&result?.workspace)workspace=Object.freeze({...result.workspace});
    if(state&&(['storage-damaged','storage-unsupported','storage-epoch-changed'].includes(result?.code)||
      (result?.state&&(result.state.recoveryEpoch??null)!==(state.recoveryEpoch??null))))return invalidate();
    // A delayed response cannot restore stale health or clear a newer failure.
    // A later healthy read is not evidence that a failed save was retried.
    if(sequence>=writeObserved&&(result?.saved===true||result?.code==='storage-write-failed')){
      writeObserved=sequence;writeStatus=result.saved===true?'saved':'failed';
    }
    // State revisions remain monotonic even if the browser delivers replies
    // in a different order from the requests.
    const newer=!!result?.state&&(!state||result.state.revision>state.revision);
    if(result?.state&&(newer||(sequence>=observed&&result.state.revision===state?.revision)))state=result.state;
    if(sequence>=observed){
      observed=sequence;responseReceived=received;reachable=Boolean(result?.state&&result.diagnostics&&result.state.revision===state.revision);
      diagnostics=reachable?result.diagnostics:undefined;
      if(reachable&&result.inspection?.revision===state.revision)inspection=result.inspection;
    }else if(newer){
      reachable=false;diagnostics=undefined;
    }
    if(!reachable||inspection?.revision!==state?.revision)inspection=undefined;
    persistent=reachable&&writeStatus!=='failed';
    if(state)notify();
    return result??{ok:false,message:'No framework response.'};
  }
  let legacy=null;
  try{legacy=legacyStorage?.getItem(LEGACY_KEY)??null;}catch{}
  const boot=await send({type:'boot',legacy});if(!boot.ok||!state)throw Object.assign(new Error(boot.message??'Unable to initialize framework.'),{code:boot.code,workspace:boot.workspace});
  // Keep the old record as a migration backup; the worker never imports it again once initialized.
  sync=(changes,area)=>{
    if(area==='local'&&Object.hasOwn(changes,WORKSPACE_SELECTION_KEY)){invalidate();return;}
    if(workspace?.mode==='account'&&((area==='session'&&Object.hasOwn(changes,'smi.account.personal-session.v2'))||
      (accountInvalidationKeys[area]??[]).some(key=>Object.hasOwn(changes,key)))){invalidate();return;}
    if(area==='local'&&(workspace?.mode==='account'?Object.keys(changes).some(key=>key.startsWith(ACCOUNT_STATE_PREFIX)):Object.hasOwn(changes,STATE_KEY)))void send({type:'read'});
  };
  api.storage.onChanged.addListener(sync);
  permissionsChanged=()=>{if(workspace?.mode==='account')invalidate();else void send({type:'read'});};
  api.permissions?.onAdded?.addListener(permissionsChanged);api.permissions?.onRemoved?.addListener(permissionsChanged);
  // Re-read after listener registration to cover a write during boot.
  await send({type:'read'});
  if(disposed)throw Object.assign(new Error('Workspace changed during startup.'),{code:'workspace-changed',workspace});
  return Object.freeze({
    get:()=>state,workspaceEpoch:()=>disposed?null:workspace?.epoch??null,workspaceMode:()=>disposed?'unavailable':workspace?.mode??'local',isActive:()=>!disposed,isPersistent:()=>persistent,diagnostics:()=>diagnostics,health,
    inspectHealth:()=>send({type:'health.inspect'}),
    catalog:()=>catalog(registry,state.installed,state.disabled),
    enabled:()=>enabledIds(state.installed,state.disabled),
    dispatch:(action,bounds,desktopId=state.desktops.active.id)=>send({type:'window',action,bounds,desktopId}),
    theme:patch=>send({type:'theme',patch}),
    settings:()=>structuredClone(state.settings),
    display:patch=>send({type:'settings.display',patch}),
    savedTheme:(type,name,replace=false)=>send({type:'theme.'+type,name,replace}),
    exportThemeFile:desktopId=>send({type:'theme.file.export',desktopId}),
    reviewThemeFile:(desktopId,file)=>send({type:'theme.file.review',desktopId,file}),
    addThemeFile:(desktopId,file,name,expectedRevision)=>send({type:'theme.file.add',desktopId,file,name,expectedRevision,confirm:true}),
    installation:(id,install,{erase=false}={})=>send({type:'installation',id,install,erase}),
    activation:(id,enabled)=>send({type:'activation',id,enabled}),
    exportBackup:()=>send({type:'backup.export'}),previewBackup:backup=>send({type:'backup.preview',backup}),
    restoreBackup:(backup,expectedRevision)=>send({type:'backup.restore',backup,expectedRevision,confirm:true}),
    appData:id=>state.installed.includes(id)&&!state.disabled.includes(id)&&Object.hasOwn(state.appData,id)?structuredClone(state.appData[id].value):null,
    saveAppData:(id,value)=>send({type:'app.data',id,value}),
    profile:(type,name,replace=false,desktopId=state.desktops.active.id)=>send({type:'profile.'+type,name,replace,desktopId}),
    desktop:(type,id,name,desktopId=state.desktops.active.id)=>send({type:'desktop.'+type,id,name,desktopId}),
    notices:(type,id)=>send({type:'notice.'+type,id}),
    enterLocal:()=>send({type:'session.enter',mode:'local'}),exitLocal:()=>send({type:'session.exit'}),
    pause:()=>send({type:'session.pause'}),resume:()=>send({type:'session.resume'}),
    probe:app=>send({type:'service.probe',app}),
    refresh:()=>send({type:'read'}),
    subscribe:fn=>{if(disposed)return ()=>{};listeners.add(fn);return()=>listeners.delete(fn);},
    dispose
  });
}
