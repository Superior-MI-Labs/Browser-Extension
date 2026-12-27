// Qualification-only local possession service. No message dispatch, network,
// account association, enrollment, signing, reset or capability grants.
import {loadInstallation,createInstallation} from "./installation-store.js";
import {INSTALLATION_FIXTURE_RESOURCE} from "./installation-proof.js";
const options=Object.freeze({resource:INSTALLATION_FIXTURE_RESOURCE});
const projection=status=>Object.freeze({status,deviceEnrolled:false,remoteAccess:false});
export function createInstallationQualification({load=loadInstallation,create=createInstallation}={}){
 let queue=Promise.resolve();
 function run(operation){
  const task=queue.then(async()=>{
   let signer=null;
   try{
    signer=await operation(options);
    return projection(signer?"prepared":"not-prepared");
   }catch{return projection("unavailable")}
   finally{signer?.close();}
  });
  queue=task.catch(()=>{});
  return task;
 }
 // Status never generates a key. Preparation is explicit and local.
 return Object.freeze({status:()=>run(load),prepare:()=>run(create)});
}
