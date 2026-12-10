// Local installation preparation only. No account association, signing route,
// enrollment, remote reset or grant. This worker never retains a loaded signer.
import {loadInstallation,createInstallation} from "./installation-store.js";
import {STAGING_GATEWAY} from "./sdk/oauth-preflight.js";
const options=Object.freeze({resource:STAGING_GATEWAY+"/companion"});
export function createInstallationService({load=loadInstallation,create=createInstallation}={}){
 let queue=Promise.resolve();
 function handle(message){
  if(!message||Object.keys(message).length!==1||!["installation.status","installation.prepare"].includes(message.type))return Promise.resolve({error:"Invalid installation request"});
  const task=queue.then(async()=>{
   let key=null;
   try{
    key=await (message.type==="installation.prepare"?create(options):load(options));
    return {installation:{status:key?"prepared":"not-prepared",deviceEnrolled:false,remoteAccess:false}};
   }catch{return {installation:{status:"unavailable",deviceEnrolled:false,remoteAccess:false}}}
   finally{key?.close();}
  });
  queue=task.catch(()=>{});
  return task;
 }
 return Object.freeze({handle});
}
