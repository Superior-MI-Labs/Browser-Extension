import {decodeWorkspace,initialWorkspace,transition} from './windows.js';
import {decodeTheme,patchTheme} from './theme.js';
export const KEY='smi.desktop.engine.v1';
/** Presentation state only. No account, credentials, website or browser data. */
export function createStore(storage,registry,eventTarget){
  const listeners=new Set();
  const defaults=()=>({schema:1,workspace:initialWorkspace(registry),theme:decodeTheme(null)});
  function decode(value){
    try{const raw=JSON.parse(value);if(raw?.schema!==1)return defaults();
      return {schema:1,workspace:decodeWorkspace(raw.workspace,registry)??initialWorkspace(registry),theme:decodeTheme(raw.theme)};
    }catch{return defaults();}
  }
  let state=defaults(),persistent=true;
  function read(){try{return decode(storage.getItem(KEY));}catch{persistent=false;return state;}}
  state=read();
  function notify(){for(const l of listeners)l(state,persistent);}
  function mutate(fn){
    if(persistent)state=read();
    state=fn(state);
    try{storage.setItem(KEY,JSON.stringify(state));persistent=true;}catch{persistent=false;}
    notify();return state;
  }
  const sync=e=>{if(e.key===KEY&&(e.storageArea===storage||!e.storageArea)){state=decode(e.newValue);notify();}};
  eventTarget?.addEventListener('storage',sync);
  return Object.freeze({
    get:()=>state, isPersistent:()=>persistent,
    dispatch:(action,bounds)=>mutate(s=>({...s,workspace:transition(s.workspace,action,registry,bounds)})),
    theme:patch=>mutate(s=>({...s,theme:patchTheme(s.theme,patch)})),
    subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn);},
    dispose:()=>{eventTarget?.removeEventListener('storage',sync);listeners.clear();}
  });
}
