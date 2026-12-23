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
export function installedRegistry(registry,installed){
  const ids=new Set(installed);
  return {has:id=>ids.has(id)&&registry.has(id),get:id=>ids.has(id)?registry.get(id):undefined,list:()=>registry.list().filter(d=>ids.has(d.id))};
}
export function catalog(registry,installed){
  const ids=new Set(installed);
  return registry.list().map(({id,title,description,icon,version,category,system,requires,data})=>({
    id,title,description,icon,version,category,system,installed:ids.has(id),storesData:Boolean(data),
    missing:requires.filter(dep=>!ids.has(dep)).map(dep=>registry.get(dep).title),
    dependents:registry.list().filter(d=>ids.has(d.id)&&d.requires.includes(id)).map(d=>d.title)
  }));
}
export function changeInstallation(installed,registry,id,install){
  const d=registry.get(id),ids=new Set(installed);
  if(!d)return {ok:false,message:'Application is not packaged.'};
  if(install){
    if(d.requires.some(dep=>!ids.has(dep)))return {ok:false,message:'Install the required applications first.'};
    ids.add(id);
  }else{
    if(d.system)return {ok:false,message:'System applications cannot be uninstalled.'};
    if(registry.list().some(a=>ids.has(a.id)&&a.requires.includes(id)))return {ok:false,message:'Uninstall dependent applications first.'};
    ids.delete(id);
  }
  return {ok:true,installed:decodeInstalled([...ids],registry)};
}
