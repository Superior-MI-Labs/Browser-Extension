/** All executable applications are trusted, packaged descriptors. Never remote modules. */
const idPattern=/^[a-z][a-z0-9-]{0,31}$/;
const versionPattern=/^\d+\.\d+\.\d+$/;
const allowed=new Set(['catalog','launch','arrange','appearance','settings','backup','manage-apps','app-storage','workspace-profiles','workspace-desktops','system-view','service-probe','connection-view']);
export function createRegistry(descriptors) {
  const map=new Map();
  for(const d of descriptors){
    if(!d||typeof d.id!=='string'||!idPattern.test(d.id)||Object.hasOwn(Object.prototype,d.id)||map.has(d.id)||typeof d.title!=='string'||!d.title||
      typeof d.description!=='string'||typeof d.icon!=='string'||typeof d.mount!=='function'||
      typeof d.version!=='string'||!versionPattern.test(d.version)||typeof d.category!=='string'||!d.category||
      typeof d.system!=='boolean'||typeof d.defaultInstalled!=='boolean'||typeof d.legacyInstalled!=='boolean'||
      !Array.isArray(d.requires)||!d.requires.every(id=>typeof id==='string'&&idPattern.test(id))||
      !Array.isArray(d.capabilities)||!d.capabilities.every(c=>allowed.has(c))||
      !Array.isArray(d.min)||d.min.length!==2||!d.min.every(n=>Number.isFinite(n)&&n>0)||
      (d.capabilities.includes('settings')&&(!d.system||d.id!=='appearance'))||
      (d.capabilities.includes('manage-apps')&&(!d.system||d.id!=='apps'))||
      (d.capabilities.includes('backup')&&(!d.system||d.id!=='system'))||
      (d.capabilities.includes('system-view')&&(!d.system||d.id!=='system'))||
      (d.capabilities.includes('connection-view')&&(!d.system||d.id!=='connections'))||
      ((d.capabilities.includes('workspace-profiles')||d.capabilities.includes('workspace-desktops'))&&(!d.system||d.id!=='workspace'))||
      (d.capabilities.includes('app-storage')!==Boolean(d.data))||
      (d.data&&(!Number.isSafeInteger(d.data.version)||d.data.version<1||typeof d.data.decode!=='function')))
      throw new Error('Invalid or duplicate application descriptor');
    map.set(d.id,Object.freeze({...d,min:Object.freeze([...d.min]),requires:Object.freeze([...new Set(d.requires)]),
      capabilities:Object.freeze([...new Set(d.capabilities)]),data:d.data?Object.freeze({...d.data}):undefined}));
  }
  const checking=new Set(),checked=new Set();
  function check(id){
    if(checking.has(id))throw new Error('Circular application dependency');
    if(checked.has(id))return;
    const d=map.get(id);checking.add(id);
    for(const dep of d.requires){
      if(!map.has(dep)||(d.system&&!map.get(dep).system))throw new Error('Invalid application dependency');
      check(dep);
    }
    checking.delete(id);checked.add(id);
  }
  for(const id of map.keys())check(id);
  return Object.freeze({get:id=>map.get(id),has:id=>map.has(id),list:()=>[...map.values()]});
}
