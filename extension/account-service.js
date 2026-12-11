// Installed-extension worker adapter. All credential handling stays in the
// trusted extension process; no UI message accepts or returns OAuth tokens.
import {createAccountSession} from "./account-session.js";
import {ACCOUNT_FAILURES,saveAccountCheck} from "./account-status.js";
import {CALLBACK_PATH,verifyRedirect,prepareCompanionAccountCheck,verifyCompanionCredential,STAGING_GATEWAY} from "./sdk/oauth-preflight.js";
export const STAGING_ISSUER="https://organic-school-43-staging.authkit.app";
export const ACCOUNT_HOSTS=Object.freeze({origins:[STAGING_GATEWAY+"/*",STAGING_ISSUER+"/*"]});
export const ACCOUNT_PERMISSIONS=Object.freeze({permissions:["identity"],...ACCOUNT_HOSTS});
const ALARM="smi.account.expiry.v1";
const fail=code=>Object.assign(Error("Account operation failed"),{code});
export function createAccountService(api=chrome){
 const hasPermission=async()=>{try{return await api.permissions.contains(ACCOUNT_PERMISSIONS);}catch{return false;}};
 const changed=()=>{try{void api.runtime.sendMessage({type:"account.changed"}).catch(()=>{});}catch{}};
 const session=createAccountSession({
  storage:api.storage.session,hasPermission,
  onExpiry:async expiresAt=>{if(expiresAt===null)await api.alarms.clear(ALARM);else await api.alarms.create(ALARM,{when:expiresAt});},
  authenticate:async({signal})=>{
   if(typeof api.identity?.getRedirectURL!=="function"||typeof api.identity?.launchWebAuthFlow!=="function")throw fail("identity_unavailable");
   try{verifyRedirect(api.identity.getRedirectURL(CALLBACK_PATH),api.runtime.id);}catch{throw fail("callback_mismatch");}
   const check=await prepareCompanionAccountCheck({expectedId:api.runtime.id,signal});
   if(check.issuer!==STAGING_ISSUER||signal.aborted||!await hasPermission()||signal.aborted)throw fail("metadata_mismatch");
   let verified;
   const result=await check.run({signal,onVerified:credential=>{verified=credential;},launch:async url=>{
    const endpoint=new URL(url);
    if(signal.aborted||!await hasPermission()||signal.aborted||endpoint.origin!==STAGING_ISSUER||endpoint.pathname!=="/oauth2/authorize")throw fail("provider_launch_failed");
    return new Promise((resolve,reject)=>{
     api.identity.launchWebAuthFlow({url,interactive:true},callback=>{
      if(api.runtime.lastError||typeof callback!=="string")reject(fail("provider_launch_failed"));else resolve(callback);
     });
    });
   }});
   if(signal.aborted||!verified)throw fail("cancelled");
   return {...verified,result};
  },
  verify:async(v,options)=>{try{return await verifyCompanionCredential(v,options);}catch(error){throw fail(["gateway_credential_rejected","gateway_unavailable"].includes(error?.code)?error.code:"gateway_verification_failed");}}
 });
 const receipt=async(status,code=null)=>{try{await saveAccountCheck(status,code,api);}catch{}};
 async function handle(message){
  if(!message||Object.keys(message).length!==1)return {error:"Invalid account request"};
  const type=message.type;
  if(type==="account.status")return {account:await session.status()};
  if(type==="account.cancel"||type==="account.signOut"){
   try{return {account:await (type==="account.cancel"?session.cancel():session.signOut())};}finally{changed();}
  }
  if(type!=="account.signIn"&&type!=="account.recheck")throw fail("local_setup_failed");
  let pending;
  try{
   pending=type==="account.signIn"?session.signIn():session.recheck();
   changed();
  }catch{return {account:await session.status(),errorCode:"busy"};}
  try{
   const account=await pending;
   if(account.status==="signed-in")await receipt("passed");
   return {account};
  }catch(error){
   const code=error?.code==="cancelled"?"cancelled":ACCOUNT_FAILURES.includes(error?.code)?error.code:"local_setup_failed";
   if(code!=="cancelled")await receipt("failed",code);
   return {account:await session.status(),errorCode:code};
  }finally{changed();}
 }
 api.permissions.onRemoved.addListener(p=>{if(p.permissions?.includes("identity")||p.origins?.some(o=>ACCOUNT_HOSTS.origins.includes(o)))void session.signOut().catch(()=>{}).finally(changed);});
 api.alarms.onAlarm.addListener(a=>{if(a.name===ALARM)void session.status().catch(()=>{}).finally(changed);});
 return Object.freeze({handle});
}
