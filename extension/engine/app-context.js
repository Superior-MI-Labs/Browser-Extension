import {APP_API_VERSION} from './contract.js';
import {desktopList} from './desktops.js';
import {desktopAvailable} from './session.js';
const stateful=new Set(['appearance','settings','manage-apps','app-storage','workspace-profiles','workspace-desktops','system-view']);
const unavailable=()=>({ok:false,message:'Application is no longer open.'});
const invalid=()=>({ok:false,message:'Invalid application operation.'});

/** A single mounted window owns one revocable, capability-shaped context.
 * Results and notifications do not expose the broad worker state envelope. */
export function createAppContext({app,registry,store,desktopId,bounds,open}){
  const ctx={apiVersion:APP_API_VERSION},caps=new Set(app.capabilities),subscriptions=new Set();
  let active=true;
  const live=()=>{
    const state=store.get();
    return active&&store.isActive()&&desktopAvailable(state.session)&&state.desktops.active.id===desktopId&&
      state.installed.includes(app.id)&&!state.disabled.includes(app.id)&&state.workspace.windows.some(w=>w.id===app.id);
  };
  async function command(fn,extra=null){
    if(!live())return unavailable();
    try{
      const result=await fn();
      if(typeof result?.ok!=='boolean')return {ok:false,message:'Application operation unavailable.'};
      const out={ok:result.ok};
      if(typeof result.message==='string')out.message=result.message;
      if(result.ok&&extra){
        if(!live())return unavailable();
        if(Object.hasOwn(result,extra))out[extra]=structuredClone(result[extra]);
      }
      return out;
    }catch{return {ok:false,message:'Application operation failed.'};}
  }
  if(caps.has('catalog'))ctx.apps=()=>live()?registry.list().filter(a=>store.enabled().includes(a.id)).map(({id,title,description,icon})=>({id,title,description,icon})):[];
  if(caps.has('launch'))ctx.open=id=>command(()=>open(id));
  if(caps.has('arrange'))ctx.arrange=type=>['tile','cascade','show','reset'].includes(type)?command(()=>store.dispatch({type},bounds(),desktopId)):Promise.resolve(invalid());
  if(caps.has('appearance'))Object.assign(ctx,{setTheme:patch=>command(()=>store.theme(patch)),getTheme:()=>live()?structuredClone(store.get().theme):null});
  if(caps.has('settings'))ctx.settings=Object.freeze({get:()=>live()?store.settings():null,
    exportFile:()=>command(()=>store.exportThemeFile(desktopId),'file'),
    reviewFile:file=>command(()=>store.reviewThemeFile(desktopId,file),'preview'),
    addFile:(file,name,revision)=>command(()=>store.addThemeFile(desktopId,file,name,revision)),
    display:patch=>command(()=>store.display(patch)),
    theme:(type,name,replace)=>['save','apply','delete'].includes(type)?command(()=>store.savedTheme(type,name,replace)):Promise.resolve(invalid())});
  if(caps.has('manage-apps'))Object.assign(ctx,{
    catalog:()=>live()?store.catalog():[],
    installation:(id,install,options)=>command(()=>store.installation(id,install,options)),
    activation:(id,enabled)=>command(()=>store.activation(id,enabled))
  });
  if(caps.has('app-storage'))ctx.storage=Object.freeze({
    get:()=>live()?store.appData(app.id):null,save:value=>command(()=>store.saveAppData(app.id,value))
  });
  if(caps.has('workspace-profiles'))ctx.profiles=Object.freeze({
    list:()=>live()?structuredClone(store.get().profiles):[],
    action:(type,name,replace)=>['save','restore','delete'].includes(type)?command(()=>store.profile(type,name,replace,desktopId)):Promise.resolve(invalid())
  });
  if(caps.has('workspace-desktops'))ctx.desktops=Object.freeze({
    list:()=>live()?desktopList(store.get().desktops):[],
    action:(type,id,name)=>['create','switch','rename','delete'].includes(type)?command(()=>store.desktop(type,id,name,desktopId)):Promise.resolve(invalid())
  });
  if(caps.has('system-view'))ctx.system=Object.freeze({
    get:()=>live()?{health:store.health(),workspaceMode:store.workspaceMode(),notices:structuredClone(store.get().notices),diagnostics:structuredClone({grants:store.diagnostics()?.grants,services:store.diagnostics()?.services}),
      apps:registry.list().filter(a=>store.get().installed.includes(a.id)).map(({id,title,capabilities})=>({id,title,enabled:!store.get().disabled.includes(id),capabilities:[...capabilities]}))}:null,
    notices:(type,id)=>['readAll','dismiss','clear'].includes(type)?command(()=>store.notices(type,id)):Promise.resolve(invalid()),
    checkHealth:()=>command(()=>store.inspectHealth()),
    ...(store.workspaceMode()==='local'?{pause:()=>command(()=>store.pause()),exit:()=>command(()=>store.exitLocal())}:{})
  });
  if(caps.has('backup')&&store.workspaceMode()==='local')ctx.backup=Object.freeze({
    export:()=>command(()=>store.exportBackup(),'backup'),preview:text=>command(()=>store.previewBackup(text),'preview'),
    restore:(text,revision)=>command(()=>store.restoreBackup(text,revision))
  });
  if(caps.has('service-probe'))ctx.probe=()=>command(()=>store.probe(app.id));
  if([...caps].some(cap=>stateful.has(cap)))ctx.onChange=fn=>{
    if(!live()||typeof fn!=='function')return ()=>{};
    // A notification is a signal to re-read only this context's own getters.
    // Never pass the worker snapshot or diagnostics as callback arguments.
    const off=store.subscribe(()=>{if(live())fn();});
    subscriptions.add(off);return ()=>{off();subscriptions.delete(off);};
  };
  return Object.freeze({context:Object.freeze(ctx),revoke(){
    if(!active)return;active=false;
    for(const off of subscriptions)off();subscriptions.clear();
  }});
}
