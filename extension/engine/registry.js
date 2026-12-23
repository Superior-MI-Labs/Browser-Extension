/** App descriptors are packaged, trusted code, registered explicitly at boot. */
export function createRegistry(descriptors) {
  const map=new Map();
  const allowed=new Set(['catalog','launch','arrange','appearance']);
  for(const d of descriptors){
    if(!/^[a-z][a-z0-9-]{0,31}$/.test(d.id)||map.has(d.id)||typeof d.title!=='string'||typeof d.mount!=='function'||
      !Array.isArray(d.capabilities)||!d.capabilities.every(c=>allowed.has(c))||!Array.isArray(d.min)||d.min.length!==2||!d.min.every(n=>Number.isFinite(n)&&n>0)||typeof d.description!=='string')
      throw new Error('Invalid or duplicate application descriptor');
    map.set(d.id,Object.freeze({...d,min:Object.freeze([...d.min]),capabilities:Object.freeze([...new Set(d.capabilities)])}));
  }
  return Object.freeze({get:id=>map.get(id),has:id=>map.has(id),list:()=>[...map.values()]});
}
