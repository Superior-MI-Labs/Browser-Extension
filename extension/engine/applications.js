/** Installation is a local activation record, not code download. Pure policy and reconciliation. */
export function decodeInstalled(raw,registry,{legacy=false}={}){
  const descriptors=registry.list();
  const requested=new Set(Array.isArray(raw)?raw:raw===undefined?
    descriptors.filter(d=>legacy?d.legacyInstalled:d.defaultInstalled).map(d=>d.id):[]);
  const installed=new Set(descriptors.filter(d=>d.system||requested.has(d.id)).map(d=>d.id));
  // Remove optional apps with unmet dependencies; system dependencies were validated at registration.
  let changed;
  do{
    changed=false;
    for(const d of descriptors)if(installed.has(d.id)&&d.requires.some(id=>!installed.has(id))){
      installed.delete(d.id);changed=true;
    }
  }while(changed);
  return descriptors.filter(d=>installed.has(d.id)).map(d=>d.id);
}
/** Disabled is independent of installed. Normalize dependency closure on load,
 * while interactive changes reject dependency conflicts explicitly. */
export function decodeDisabled(raw,registry,installed){
  const ids=new Set(installed),requested=new Set(Array.isArray(raw)?raw:[]),disabled=new Set();
  const descriptors=registry.list().filter(d=>ids.has(d.id)&&!d.system);
  for(const d of descriptors)if(requested.has(d.id))disabled.add(d.id);
  let changed;
  do{
    changed=false;
    for(const d of descriptors)if(!disabled.has(d.id)&&d.requires.some(id=>disabled.has(id))){
      disabled.add(d.id);changed=true;
    }
  }while(changed);
  return descriptors.filter(d=>disabled.has(d.id)).map(d=>d.id);
}
export const enabledIds=(installed,disabled=[])=>installed.filter(id=>!disabled.includes(id));
export function installedRegistry(registry,installed,disabled=[]){
  const ids=new Set(enabledIds(installed,disabled));
  return {has:id=>ids.has(id)&&registry.has(id),get:id=>ids.has(id)?registry.get(id):undefined,list:()=>registry.list().filter(d=>ids.has(d.id))};
}
export function catalog(registry,installed,disabled=[]){
  const ids=new Set(installed),active=new Set(enabledIds(installed,disabled));
  return registry.list().map(({id,title,description,icon,version,category,system,requires,data})=>({
    id,title,description,icon,version,category,system,installed:ids.has(id),enabled:active.has(id),storesData:Boolean(data),
    missing:requires.filter(dep=>!ids.has(dep)).map(dep=>registry.get(dep).title),
    disabledRequirements:requires.filter(dep=>ids.has(dep)&&!active.has(dep)).map(dep=>registry.get(dep).title),
    dependents:registry.list().filter(d=>ids.has(d.id)&&d.requires.includes(id)).map(d=>d.title),
    activeDependents:registry.list().filter(d=>active.has(d.id)&&d.requires.includes(id)).map(d=>d.title)
  }));
}
export function changeInstallation(installed,registry,id,install,disabled=[]){
  const d=registry.get(id),ids=new Set(installed);
  if(!d)return {ok:false,message:'Application is not packaged.'};
  if(install){
    if(ids.has(id))return {ok:true,installed};
    if(d.requires.some(dep=>!ids.has(dep)))return {ok:false,message:'Install the required applications first.'};
    if(d.requires.some(dep=>disabled.includes(dep)))return {ok:false,message:'Enable the required applications first.'};
    ids.add(id);
  }else{
    if(d.system)return {ok:false,message:'System applications cannot be uninstalled.'};
    if(registry.list().some(a=>ids.has(a.id)&&a.requires.includes(id)))return {ok:false,message:'Uninstall dependent applications first.'};
    ids.delete(id);
  }
  return {ok:true,installed:decodeInstalled([...ids],registry)};
}
export function changeActivation(installed,disabled,registry,id,enable){
  const d=registry.get(id),ids=new Set(installed),off=new Set(decodeDisabled(disabled,registry,installed));
  if(!d||!ids.has(id))return {ok:false,message:'Application is not installed.'};
  if(!enable){
    if(d.system)return {ok:false,message:'System applications cannot be disabled.'};
    if(registry.list().some(a=>ids.has(a.id)&&!off.has(a.id)&&a.requires.includes(id)))return {ok:false,message:'Disable active dependent applications first.'};
    off.add(id);
  }else{
    if(d.requires.some(dep=>!ids.has(dep)||off.has(dep)))return {ok:false,message:'Enable the required applications first.'};
    off.delete(id);
  }
  return {ok:true,disabled:decodeDisabled([...off],registry,installed)};
}
