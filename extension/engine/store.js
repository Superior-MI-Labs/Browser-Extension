import {decodeWorkspace,initialWorkspace,transition} from './windows.js';
import {decodeTheme,patchTheme} from './theme.js';
import {decodeInstalled,installedRegistry,catalog,changeInstallation} from './applications.js';
import {decodeAppData,encodeAppData} from './app-data.js';
export const KEY='smi.desktop.engine.v1';
/** Local framework state. No account, credentials, website or browser data. */
export function createStore(storage,registry,eventTarget){
  const listeners=new Set();
  const available=installed=>installedRegistry(registry,installed);
  const defaults=()=>{
    const installed=decodeInstalled(undefined,registry);
    return {schema:1,installed,appData:decodeAppData(null,registry),workspace:initialWorkspace(available(installed)),theme:decodeTheme(null)};
  };
  function decode(value){
    try{
      const raw=JSON.parse(value);if(raw?.schema!==1)return defaults();
      const installed=decodeInstalled(raw.installed,registry,{legacy:!Object.hasOwn(raw,'installed')});
      const active=available(installed);
      return {schema:1,installed,appData:decodeAppData(raw.appData,registry),
        workspace:decodeWorkspace(raw.workspace,active)??initialWorkspace(active),theme:decodeTheme(raw.theme)};
    }catch{return defaults();}
  }
  let state=defaults(),persistent=true;
  function read(){try{return decode(storage.getItem(KEY));}catch{persistent=false;return state;}}
  state=read();
  function notify(){for(const l of [...listeners])if(listeners.has(l))l(state,persistent);}
  function mutate(fn){
    let current;
    try{current=decode(storage.getItem(KEY));}
    catch{
      // Continue only in memory when the durable installation record cannot be read.
      persistent=false;state=fn(state);notify();return state;
    }
    // Recover unsaved presentation without overwriting newer installation or app data.
    state=persistent?current:{...current,theme:state.theme,
      workspace:decodeWorkspace(state.workspace,available(current.installed))??initialWorkspace(available(current.installed))};
    state=fn(state);
    try{storage.setItem(KEY,JSON.stringify(state));persistent=true;}catch{persistent=false;}
    notify();return state;
  }
  // Installation and app-data changes are durable operations. Fail closed on
  // storage errors rather than claiming that a transient installation succeeded.
  function durable(fn){
    let current;
    try{current=decode(storage.getItem(KEY));}
    catch{persistent=false;notify();return {ok:false,message:'Local storage is unavailable.'};}
    const result=fn(current);
    if(!result.ok){state=current;notify();return result;}
    try{storage.setItem(KEY,JSON.stringify(result.state));}
    catch{persistent=false;state=current;notify();return {ok:false,message:'Could not save the change. Try again.'};}
    state=result.state;persistent=true;notify();return {ok:true};
  }
  const sync=e=>{
    if(e.key===KEY&&(e.storageArea===storage||!e.storageArea)){
      try{state=decode(storage.getItem(KEY));persistent=true;}catch{persistent=false;}notify();
    }
  };
  eventTarget?.addEventListener('storage',sync);
  return Object.freeze({
    get:()=>state, isPersistent:()=>persistent,
    catalog:()=>catalog(registry,state.installed),
    dispatch:(action,bounds)=>mutate(s=>({...s,workspace:transition(s.workspace,action,available(s.installed),bounds)})),
    theme:patch=>mutate(s=>({...s,theme:patchTheme(s.theme,patch)})),
    installation:(id,install,{erase=false}={})=>durable(s=>{
      if(typeof install!=='boolean')return {ok:false,message:'Invalid installation request.'};
      const result=changeInstallation(s.installed,registry,id,install);
      if(!result.ok)return result;
      const appData={...s.appData};
      if(!install&&erase===true)delete appData[id];
      const installed=result.installed;
      return {ok:true,state:{...s,installed,appData,workspace:decodeWorkspace(s.workspace,available(installed))??initialWorkspace(available(installed))}};
    }),
    appData:id=>state.installed.includes(id)&&Object.hasOwn(state.appData,id)?structuredClone(state.appData[id].value):null,
    saveAppData:(id,value)=>durable(s=>{
      if(!s.installed.includes(id))return {ok:false,message:'Application is not installed.'};
      const data=encodeAppData(registry.get(id),value);
      if(!data)return {ok:false,message:'Invalid application data.'};
      return {ok:true,state:{...s,appData:{...s.appData,[id]:data}}};
    }),
    subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},
    dispose:()=>{eventTarget?.removeEventListener('storage',sync);listeners.clear();}
  });
}
