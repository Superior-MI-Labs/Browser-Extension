import {authorizeService} from './permissions.js';
/** Event-driven packaged service handlers; never a persistent process or arbitrary dispatch. */
export const descriptors=Object.freeze([Object.freeze({
  id:'lab-probe',app:'lab',title:'Window Lab probe',permissions:Object.freeze([]),origins:Object.freeze([]),
  start(){return {probe:()=>({ok:true,message:'Local background service responded.'}),dispose(){}};}
})]);
export function createServiceManager(definitions=descriptors){
  const instances=new Map();
  function reconcile(state,grants){
    for(const [id,instance] of instances){
      const d=definitions.find(v=>v.id===id);
      if(!authorizeService(state,d,grants)){try{instance.dispose();}finally{instances.delete(id);}}
    }
    for(const d of definitions)if(authorizeService(state,d,grants)&&!instances.has(d.id))instances.set(d.id,d.start());
  }
  function report(state,grants){
    return definitions.map(d=>({id:d.id,title:d.title,app:d.app,available:authorizeService(state,d,grants),
      mode:'Event-driven',permissions:[...d.permissions],origins:[...d.origins]}));
  }
  function probe(state,grants,app){
    reconcile(state,grants);
    const d=definitions.find(v=>v.app===app);
    if(!d||!authorizeService(state,d,grants))return {ok:false,message:'Service is unavailable.'};
    return instances.get(d.id).probe();
  }
  return {reconcile,report,probe};
}
