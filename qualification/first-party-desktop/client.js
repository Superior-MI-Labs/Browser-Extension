// Staging identity only. No runtime import, renderer message entrypoint,
// arbitrary signing/export, provider credentials or delegated capability.
export const ORIGIN='https://superior-mi-desktop-account-staging.onrender.com';
export const PROTOCOL='smi.desktop-auth.v1';
export const EXTENSION_ID='koibgedlmiccjjjoccjeabhppokdhkpo';
export const CALLBACK='https://'+EXTENSION_ID+'.chromiumapp.org/oauth/desktop-auth-v1';
export const CLIENT_ID='client_01MAW4ZCZMYD1D23ZV2Q90CJ4Z';
const PROVIDER_CALLBACK=ORIGIN+'/desktop-auth/callback';
const AUTHORIZE='https://api.workos.com/user_management/authorize';
const utf8=new TextEncoder();
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export const opaque=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)&&encode(Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)))===v;
export const subjectOk=v=>typeof v==='string'&&/^user_[A-Za-z0-9]{1,128}$/.test(v);
export const fault=code=>Object.assign(Error('Desktop authentication '+code),{code});
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const hash=async v=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(v))));
const proofAlgorithm={name:'ECDSA',hash:'SHA-256'};
export async function validatePair(pair){
 const {privateKey,publicKey}=pair??{};
 if(!exact(pair,['privateKey','publicKey'])||privateKey?.type!=='private'||privateKey.extractable!==false||privateKey.algorithm?.name!=='ECDSA'||privateKey.algorithm?.namedCurve!=='P-256'||privateKey.usages.length!==1||privateKey.usages[0]!=='sign'||
 publicKey?.type!=='public'||publicKey.algorithm?.name!=='ECDSA'||publicKey.algorithm?.namedCurve!=='P-256'||publicKey.usages.length!==1||publicKey.usages[0]!=='verify')throw fault('storage');
 const check=crypto.getRandomValues(new Uint8Array(32));
 const sig=await crypto.subtle.sign(proofAlgorithm,privateKey,check);
 if(!await crypto.subtle.verify(proofAlgorithm,publicKey,sig,check))throw fault('storage');
 const {kty,crv,x,y}=await crypto.subtle.exportKey('jwk',publicKey);
 if(kty!=='EC'||crv!=='P-256'||!opaque(x)||!opaque(y))throw fault('storage');
 return Object.freeze({kty,crv,x,y});
}
export function validateReceipt(v,now=Date.now()){
 if(!exact(v,['protocol','handle','issuer','subject','expiresAt','absoluteExpiresAt','idleExpiresAt','remember'])||v.protocol!==PROTOCOL||v.issuer!==ORIGIN||!opaque(v.handle)||!subjectOk(v.subject)||typeof v.remember!=='boolean'||
 ![v.expiresAt,v.absoluteExpiresAt,v.idleExpiresAt].every(Number.isSafeInteger)||
 !(now<v.expiresAt&&v.expiresAt<=now+330000&&v.expiresAt<=v.idleExpiresAt&&v.idleExpiresAt<=now+86405000&&v.idleExpiresAt<=v.absoluteExpiresAt&&v.absoluteExpiresAt<=now+604805000))throw fault('denied');
 return Object.freeze({...v});
}
function validAuthorize(v){
 if(typeof v!=='string'||v.length>2048)return false;
 try{
  const u=new URL(v),p=u.searchParams;
  const expected={provider:'authkit',client_id:CLIENT_ID,redirect_uri:PROVIDER_CALLBACK,response_type:'code',code_challenge_method:'S256',max_age:'0',screen_hint:'sign-in'};
  return u.origin+u.pathname===AUTHORIZE&&!u.hash&&!u.username&&!u.password&&p.size===9&&Object.entries(expected).every(([k,v])=>p.getAll(k).length===1&&p.get(k)===v)&&
   p.getAll('state').length===1&&opaque(p.get('state'))&&p.getAll('code_challenge').length===1&&opaque(p.get('code_challenge'));
 }catch{return false}
}
function ticketFrom(href,state){
 if(typeof href!=='string'||href.length>2048)throw fault('denied');
 let u;try{u=new URL(href)}catch{throw fault('denied')}
 if(u.origin+u.pathname!==CALLBACK||u.hash||u.username||u.password||u.searchParams.size!==2||u.searchParams.getAll('state').length!==1||u.searchParams.get('state')!==state||u.searchParams.getAll('ticket').length!==1||!opaque(u.searchParams.get('ticket')))throw fault('denied');
 return u.searchParams.get('ticket');
}
export function createFirstPartyClient({api,keys,fetchImpl=fetch,now=Date.now}){
 if(api?.runtime?.id!==EXTENSION_ID||api.identity?.getRedirectURL('oauth/desktop-auth-v1')!==CALLBACK)throw fault('configuration');
 let signingIn=false;
 async function request(op,body){
  const url=ORIGIN+'/desktop-auth/'+op,signal=AbortSignal.timeout(12000);
  try{
   const res=await fetchImpl(url,{method:body?'POST':'GET',headers:{accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),credentials:'omit',redirect:'error',cache:'no-store',signal});
   if(res.redirected||(res.url&&res.url!==url))throw fault('denied');
   if(!res.ok){if(res.status===401||res.status===403)throw fault('denied');if(res.status===429)throw fault('busy');throw fault('unavailable')}
   if(res.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json'||!res.body)throw fault('denied');
   const reader=res.body.getReader();let size=0,parts=[];
   try{while(true){signal.throwIfAborted();const p=await reader.read();if(p.done)break;size+=p.value.byteLength;if(size>8192)throw fault('denied');parts.push(p.value)}}finally{void reader.cancel().catch(()=>{});reader.releaseLock()}
   signal.throwIfAborted();const bytes=new Uint8Array(size);let at=0;for(const p of parts){bytes.set(p,at);at+=p.length}
   try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))}catch{throw fault('denied')}
  }catch(e){if(['denied','unavailable','busy'].includes(e?.code))throw e;throw fault('unavailable')}
 }
 async function key(create){
  const pair=await (create?keys.create():keys.load());
  const jwk=await validatePair(pair);
  const prove=async(op,fields)=>{
   const issuedAt=now(),nonce=random();
   const signature=encode(new Uint8Array(await crypto.subtle.sign(proofAlgorithm,pair.privateKey,utf8.encode(JSON.stringify([PROTOCOL,ORIGIN,op,issuedAt,nonce,...fields])))));
   return {issuedAt,nonce,signature};
  };
  return {jwk,prove};
 }
 async function signIn({remember=false}={}){
  if(signingIn)throw fault('busy');if(typeof remember!=='boolean')throw fault('denied');
  signingIn=true;
  try{
   const m=await request('metadata');
   if(!exact(m,['protocol','namespace','clientId','callback','providerCallback'])||m.protocol!==PROTOCOL||m.namespace!==ORIGIN||m.clientId!==CLIENT_ID||m.callback!==CALLBACK||m.providerCallback!==PROVIDER_CALLBACK)throw fault('denied');
   const {jwk,prove}=await key(true),state=random(),verifier=random(),challenge=await hash(verifier);
   const r=await request('start',{state,challenge,remember,key:jwk,proof:await prove('start',[state,challenge,remember,jwk.x,jwk.y])});
   if(!exact(r,['protocol','authorizationUrl'])||r.protocol!==PROTOCOL||!validAuthorize(r.authorizationUrl))throw fault('denied');
   const href=await api.identity.launchWebAuthFlow({url:r.authorizationUrl,interactive:true});
   const ticket=ticketFrom(href,state);
   const receipt=validateReceipt(await request('complete',{ticket,verifier,proof:await prove('complete',[ticket,verifier])}),now());
   if(receipt.remember!==remember){await revoke(receipt.handle).catch(()=>{});throw fault('denied')}
   return receipt;
  }finally{signingIn=false}
 }
 async function renew(handle){
  if(!opaque(handle))throw fault('denied');const {prove}=await key(false);
  const r=validateReceipt(await request('renew',{handle,proof:await prove('renew',[handle])}),now());
  if(r.handle!==handle)throw fault('denied');return r;
 }
 async function revoke(handle){
  if(!opaque(handle))throw fault('denied');const {prove}=await key(false);
  const r=await request('revoke',{handle,proof:await prove('revoke',[handle])});
  if(!exact(r,['protocol','revoked','providerRevoked'])||r.protocol!==PROTOCOL||r.revoked!==true||typeof r.providerRevoked!=='boolean')throw fault('denied');return Object.freeze({...r});
 }
 return Object.freeze({signIn,renew,revoke});
}
