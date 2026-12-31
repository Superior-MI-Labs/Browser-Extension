// Shared desktop contracts only. No record values,
// credentials, network client or cryptographic operations in the renderer.
export const DURABLE_KEY='smi.desktop-auth.continuation.v8';
export const VOLATILE_KEY='smi.desktop-auth.browser-session.v8';

// The manifest can already report a new version while Chromium still runs
// cached worker code. Both modules must independently load the same stamp.
// This only establishes compatibility. It grants no account or desktop access.
export const ACCOUNT_BUILD='0.41.0';
export const BUILD_CHANNEL='smi.desktop.build.v1';
export async function compatibleBuild(runtime){
 let timer;
 try{
  if(runtime.getManifest().version!==ACCOUNT_BUILD)return false;
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),5000)});
  const reply=await Promise.race([runtime.sendMessage({channel:BUILD_CHANNEL}),timeout]);
  return reply===ACCOUNT_BUILD;
 }catch{return false}
 finally{clearTimeout(timer)}
}
