import {authorizeService} from './permissions.js';
/** Event-driven packaged service handlers; never a persistent process or arbitrary dispatch. */
export const descriptors=Object.freeze([Object.freeze({
  id:'lab-probe',app:'lab',title:'Window Lab probe',permissions:Object.freeze([]),origins:Object.freeze([]),
  start(){return {probe:()=>({ok:true,message:'Local background service responded.'}),dispose(){}};}
})]);
export function createServiceManager(definitions=descriptors){
  const instances=new Map(),faults=new Set();
  function stop(id){
    const instance=instances.get(id);
    instances.delete(id); // Remove dispatch authority BEFORE cleanup, even if cleanup throws.
    if(instance)try{instance.dispose();}catch{faults.add(id);}
  }
  function suspend(){for(const id of [...instances.keys()])stop(id);}
  function reconcile(state,grants){
    for(const [id] of instances){
      const d=definitions.find(v=>v.id===id);
      if(!authorizeService(state,d,grants))stop(id);
    }
    for(const d of definitions){
      if(!authorizeService(state,d,grants)||instances.has(d.id)||faults.has(d.id))continue;
      try{
        const instance=d.start();
        if(!instance||typeof instance.probe!=='function'||typeof instance.dispose!=='function'){
          if(typeof instance?.dispose==='function')instance.dispose();
          throw Error('Invalid local service');
        }
        instances.set(d.id,instance);
      }catch{faults.add(d.id);}
    }
  }
  function report(state,grants){
    return definitions.map(d=>({id:d.id,title:d.title,app:d.app,
      available:authorizeService(state,d,grants)&&instances.has(d.id)&&!faults.has(d.id),
      faulted:faults.has(d.id),mode:'Event-driven',permissions:[...d.permissions],origins:[...d.origins]}));
  }
  function probe(state,grants,app){
    reconcile(state,grants);
    const d=definitions.find(v=>v.app===app);
    if(!d||!authorizeService(state,d,grants)||faults.has(d.id)||!instances.has(d.id))return {ok:false,message:'Service is unavailable.'};
    try{
      const result=instances.get(d.id).probe();
      if(typeof result?.ok!=='boolean'||typeof result.message!=='string')throw Error('Invalid probe result');
      return {ok:result.ok,message:result.message};
    }catch{
      faults.add(d.id);stop(d.id);return {ok:false,message:'Local service failed.'};
    }
  }
  return {reconcile,report,probe,suspend};
}
