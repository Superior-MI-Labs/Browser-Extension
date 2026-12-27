// Qualification-only MV3 composition. The separate fixture owns its synthetic
// provider; this module contains no live transport or account/device authority.
// Do not import it into extension/ or the live staging sign-in fixture.
import {createAccountSession} from "./account-session.js";
import {createInstallationQualification} from "./installation-qualification.js";

export const QUALIFICATION_EXPIRY_ALARM="fixture-expiry";
const fixturePath="fixture.html";
const requiredPermissions=Object.freeze(["storage","alarms"]);
const plain=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);

export function registerAccountInstallationWorker({
 browser,provider,storage=browser.storage.session,
 installation=createInstallationQualification(),now=Date.now
}){
 const incarnation=crypto.randomUUID(),runtime=browser.runtime;
 // Browser 'trusted contexts' includes extension pages. This is a restriction
 // against untrusted/content-script contexts, not worker-exclusive isolation.
 // The desktop must never directly read or project the account session record.
 const ready=Promise.resolve().then(()=>browser.storage.session.setAccessLevel({accessLevel:"TRUSTED_CONTEXTS"}))
  .then(()=>true,()=>false);
 const requireReady=async()=>{if(!await ready)throw Error("Session storage unavailable")};
 const hasPermission=async()=>{
  await requireReady();
  return await browser.permissions.contains({permissions:[...requiredPermissions]})===true;
 };
 const session=createAccountSession({
  storage:{
   get:async key=>{await requireReady();return storage.get(key)},
   set:async value=>{await requireReady();return storage.set(value)},
   remove:async key=>{await requireReady();return storage.remove(key)}
  },
  hasPermission,authenticate:provider.authenticate,verify:provider.verify,now,
  onExpiry:async at=>{
   if(at===null)await browser.alarms.clear(QUALIFICATION_EXPIRY_ALARM);
   else await browser.alarms.create(QUALIFICATION_EXPIRY_ALARM,{when:at});
  }
 });
 // Separate lanes: account authentication never occupies the installation
 // operation queue or the desktop durable mutation queue. Local preparation
 // is not account ownership and cannot issue an enrollment or lease.
 const operations=Object.freeze({
  status:session.status,signIn:session.signIn,recheck:session.recheck,
  signOut:session.signOut,cancel:session.cancel,
  installationStatus:installation.status,prepareInstallation:installation.prepare
 });
 function request(msg,sender,reply){
  if(sender?.id!==runtime.id||sender.url!==runtime.getURL(fixturePath)||
    (sender.origin!==undefined&&sender.origin!==runtime.getURL("").replace(/\/$/,""))||
    !plain(msg)||Object.keys(msg).length!==1||!Object.hasOwn(msg,"op")||
    typeof msg.op!=="string"||!Object.hasOwn(operations,msg.op))return false;
  // Extract only the fixed operation. No request-supplied URLs, key material,
  // credentials, identifiers or arbitrary arguments are passed to a service.
  const op=operations[msg.op];
  (async()=>{await requireReady();return op()})().then(
   state=>reply({ok:true,incarnation,state}),
   ()=>reply({ok:false,incarnation})
  );
  return true;
 }
 const onAlarm=alarm=>{
  if(alarm?.name===QUALIFICATION_EXPIRY_ALARM)void requireReady().then(()=>session.status()).catch(()=>{});
 };
 const onRemoved=removed=>{
  if(removed?.permissions?.some(p=>requiredPermissions.includes(p)))
   void requireReady().then(()=>session.signOut()).catch(()=>{});
 };
 runtime.onMessage.addListener(request);
 browser.alarms.onAlarm.addListener(onAlarm);
 browser.permissions.onRemoved.addListener(onRemoved);
}
