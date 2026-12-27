import {catalog,enabledIds} from './applications.js';
import {STATE_KEY,LEGACY_KEY} from './authority.js';
export {LEGACY_KEY as KEY};
/** Renderer proxy. Window and app data writes all go through one background owner. */
export async function createStore(api,registry,legacyStorage){
  let state,diagnostics,persistent=true,disposed=false;
  const listeners=new Set();
  const notify=()=>{for(const fn of [...listeners])if(listeners.has(fn))fn(state,persistent);};
  async function send(request){
    if(disposed)return {ok:false,message:'Desktop closed.'};
    let result;
    try{result=await api.runtime.sendMessage({channel:'smi.framework.v2',...request});}
    catch{result={ok:false,message:'Background service unavailable.'};}
    if(disposed)return {ok:false,message:'Desktop closed.'};
    if(result?.state&&(!state||result.state.revision>=state.revision)){
      state=result.state;diagnostics=result.diagnostics;
    }
    if(!result?.state)diagnostics=undefined;
    persistent=Boolean(result?.state)&&!String(result?.message??'').startsWith('Could not save');
    if(state)notify();
    return result??{ok:false,message:'No framework response.'};
  }
  let legacy=null;
  try{legacy=legacyStorage?.getItem(LEGACY_KEY)??null;}catch{}
  const boot=await send({type:'boot',legacy});if(!boot.ok||!state)throw new Error(boot.message??'Unable to initialize framework.');
  // Keep the old record as a migration backup; the worker never imports it again once initialized.
  const sync=(changes,area)=>{if(area==='local'&&Object.hasOwn(changes,STATE_KEY))void send({type:'read'});};
  api.storage.onChanged.addListener(sync);
  const permissionsChanged=()=>void send({type:'read'});
  api.permissions?.onAdded?.addListener(permissionsChanged);api.permissions?.onRemoved?.addListener(permissionsChanged);
  // Re-read after listener registration to cover a write during boot.
  await send({type:'read'});
  return Object.freeze({
    get:()=>state,isPersistent:()=>persistent,diagnostics:()=>diagnostics,
    catalog:()=>catalog(registry,state.installed,state.disabled),
    enabled:()=>enabledIds(state.installed,state.disabled),
    dispatch:(action,bounds,desktopId=state.desktops.active.id)=>send({type:'window',action,bounds,desktopId}),
    theme:patch=>send({type:'theme',patch}),
    settings:()=>structuredClone(state.settings),
    display:patch=>send({type:'settings.display',patch}),
    savedTheme:(type,name,replace=false)=>send({type:'theme.'+type,name,replace}),
    installation:(id,install,{erase=false}={})=>send({type:'installation',id,install,erase}),
    activation:(id,enabled)=>send({type:'activation',id,enabled}),
    exportBackup:()=>send({type:'backup.export'}),previewBackup:backup=>send({type:'backup.preview',backup}),
    restoreBackup:(backup,expectedRevision)=>send({type:'backup.restore',backup,expectedRevision,confirm:true}),
    appData:id=>state.installed.includes(id)&&!state.disabled.includes(id)&&Object.hasOwn(state.appData,id)?structuredClone(state.appData[id].value):null,
    saveAppData:(id,value)=>send({type:'app.data',id,value}),
    profile:(type,name,replace=false)=>send({type:'profile.'+type,name,replace,desktopId:state.desktops.active.id}),
    desktop:(type,id,name,desktopId=state.desktops.active.id)=>send({type:'desktop.'+type,id,name,desktopId}),
    notices:(type,id)=>send({type:'notice.'+type,id}),
    enterLocal:()=>send({type:'session.enter',mode:'local'}),exitLocal:()=>send({type:'session.exit'}),
    pause:()=>send({type:'session.pause'}),resume:()=>send({type:'session.resume'}),
    probe:app=>send({type:'service.probe',app}),
    refresh:()=>send({type:'read'}),
    subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},
    dispose(){disposed=true;api.storage.onChanged.removeListener(sync);api.permissions?.onAdded?.removeListener(permissionsChanged);api.permissions?.onRemoved?.removeListener(permissionsChanged);listeners.clear();}
  });
}
