// No user-selectable issuer, client, callback or resource. No token outside the worker.
import {createTransaction,boundedJson} from '../oauth-core.js';
import {binding} from './binding.js';
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const singleton=(v,x)=>Array.isArray(v)&&v.length===1&&v[0]===x;
export const metadataUrl=new URL('/.well-known/oauth-protected-resource'+new URL(binding.resource).pathname,binding.resource).href;
export function metadataMatches(m){
 const b=m?.smi_personal_account;
 return exact(m,['resource','authorization_servers','scopes_supported','bearer_methods_supported','smi_personal_account'])&&
 m.resource===binding.resource&&singleton(m.authorization_servers,binding.issuer)&&singleton(m.scopes_supported,'openid')&&singleton(m.bearer_methods_supported,'header')&&
 exact(b,['version','client_id','redirect_uri'])&&b.version===1&&b.client_id===binding.clientId&&b.redirect_uri===binding.redirect;
}
export function createProvider({api,fetchImpl=fetch,now=Date.now}){
 const pinned=()=>api.runtime.id===binding.extensionId&&api.identity.getRedirectURL(binding.redirectPath)===binding.redirect;
 async function hasPermission(){
  return binding.status==='controlled-test'&&pinned()&&await api.permissions.contains({permissions:['identity','alarms','storage'],origins:[binding.issuer+'/*',new URL(binding.resource).origin+'/*']});
 }
 async function get(url,{token,signal,until=now()+10000}={}){
  const controller=new AbortController(),abort=()=>controller.abort(),timer=setTimeout(abort,Math.max(1,Math.min(10000,until-now())));
  try{
   signal?.addEventListener('abort',abort,{once:true});
   if(signal?.aborted||now()>=until)throw Error('Cancelled');
   const res=await fetchImpl(url,{method:'GET',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',
    headers:{accept:'application/json',...(token?{authorization:'Bearer '+token}:{})},signal:controller.signal});
   if(res.status!==200)throw Error('Account service denied');
   return await boundedJson(res,{url,limit:8192,signal:controller.signal,live:()=>now()<until});
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.abort();}
 }
 async function verify(credential,{signal}={}){
  if(!await hasPermission()||signal?.aborted||credential.expiresAt<=now())throw Error('Account verification unavailable');
  return get(binding.resource,{token:credential.accessToken,until:credential.expiresAt,signal});
 }
 async function authenticate({signal,interactive=true}={}){
  if(!await hasPermission()||signal?.aborted)throw Error('Account binding unavailable');
  if(!metadataMatches(await get(metadataUrl,{signal})))throw Error('Account service not qualified');
  if(signal?.aborted)throw Error('Cancelled');
  const tx=await createTransaction({...binding,authorizationEndpoint:binding.issuer+'/oauth2/authorize',tokenEndpoint:binding.issuer+'/oauth2/token',now},binding.extensionId,binding,interactive?{prompt:"select_account"}:{});
  const cancel=()=>tx.close();signal?.addEventListener('abort',cancel,{once:true});
  try{
   if(signal?.aborted)throw Error('Cancelled');
   const callback=await api.identity.launchWebAuthFlow({url:tx.authorizationUrl,interactive, ...(interactive?{}:{abortOnLoadForNonInteractive:false,timeoutMsForNonInteractive:10000})});
   if(signal?.aborted)throw Error('Cancelled');
   const credential=await tx.exchange(callback,{fetchImpl,signal});
   const result=await verify(credential,{signal});
   return {...credential,result};
  }finally{signal?.removeEventListener('abort',cancel);tx.close();}
 }
 return Object.freeze({hasPermission,authenticate,verify});
}
