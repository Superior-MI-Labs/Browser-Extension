// Staging identity only. Worker-only; no renderer message entrypoint,
// arbitrary signing/export, provider credentials or delegated capability.
export const ORIGIN='https://superior-mi-desktop-account-staging.onrender.com';
export const PROTOCOL='smi.desktop-auth.v8';
export const EXTENSION_ID='koibgedlmiccjjjoccjeabhppokdhkpo';
export const CALLBACK=ORIGIN+'/desktop-auth/return';
export const CLIENT_ID='client_01MAW4ZCZMYD1D23ZV2Q90CJ4Z';
const PROVIDER_CALLBACK=ORIGIN+'/desktop-auth/callback';
const AUTHORIZE='https://api.workos.com/user_management/authorize';
const utf8=new TextEncoder();
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export const exact=(v,keys)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export const opaque=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)&&encode(Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)))===v;
export const accountEmail=v=>typeof v==='string'&&v.length<=254&&/^[^@\s\x00-\x1f\x7f]+@[^@\s\x00-\x1f\x7f]+$/.test(v)?v.toLowerCase():null;
export const subjectOk=v=>typeof v==='string'&&/^user_[A-Za-z0-9]{1,128}$/.test(v);
export const fault=code=>Object.assign(Error('Desktop authentication '+code),{code});
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const hash=async v=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(v))));
// Correlate an interrupted stop with one random grant. Never send the tag.
export const stopTag=({ledgerId,handle,absoluteExpiresAt})=>hash(JSON.stringify([PROTOCOL,'stop',ledgerId,handle,absoluteExpiresAt]));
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
 if(!exact(v,['protocol','ledgerId','handle','issuer','subject','email','expiresAt','absoluteExpiresAt','idleExpiresAt','remember'])||v.protocol!==PROTOCOL||!opaque(v.ledgerId)||v.issuer!==ORIGIN||!opaque(v.handle)||!subjectOk(v.subject)||!accountEmail(v.email)||accountEmail(v.email)!==v.email||typeof v.remember!=='boolean'||
 ![v.expiresAt,v.absoluteExpiresAt,v.idleExpiresAt].every(Number.isSafeInteger)||
 !(now<v.expiresAt&&v.expiresAt<=now+330000&&v.expiresAt<=v.idleExpiresAt&&v.idleExpiresAt<=now+86405000&&v.idleExpiresAt<=v.absoluteExpiresAt&&v.absoluteExpiresAt<=now+604805000))throw fault('denied');
 return Object.freeze({...v});
}
export function validatePending(v,now=Date.now()){
 if(v?.confirmation!==true)throw fault('denied');
 const {confirmation,...r}=v,checked=validateReceipt(r,now);
 if(checked.expiresAt>now+125000)throw fault('denied');
 return Object.freeze({...checked,confirmation:true});
}
function validAuthorize(v,replacing){
 if(typeof v!=='string'||v.length>2048)return false;
 try{
  const u=new URL(v),p=u.searchParams;
  const route={provider:'GoogleOAuth','provider_query_params[prompt]':'select_account',
   ...(replacing?{max_age:'0'}:{})};
  const expected={...route,client_id:CLIENT_ID,redirect_uri:PROVIDER_CALLBACK,response_type:'code',code_challenge_method:'S256'};
  return u.origin+u.pathname===AUTHORIZE&&!u.hash&&!u.username&&!u.password&&p.size===Object.keys(expected).length+2&&Object.entries(expected).every(([k,v])=>p.getAll(k).length===1&&p.get(k)===v)&&
   p.getAll('state').length===1&&opaque(p.get('state'))&&p.getAll('code_challenge').length===1&&opaque(p.get('code_challenge'));
 }catch{return false}
}
// Normal browser tab: use the profile's real cookie context, with no cookie,
 // identity, history, or broad tab permissions. Only this created tab is observed.
export async function browserReturn(api,url,signal,source){
 let id,finish,fail,interval,timeout,done=false;
 const promise=new Promise((resolve,reject)=>{finish=resolve;fail=reject});
 // A rejection may precede the resolution of tabs.create.
 void promise.catch(()=>{});
 const settle=(code)=>{if(done)return;done=true;code?fail(fault(code)):finish()};
 const inspect=href=>{
  if(href===CALLBACK)settle();
  else if(href===CALLBACK+'-mismatch')settle('same-account');
  else if(href===CALLBACK+'-denied')settle('denied');
  else if(href===CALLBACK+'-unavailable')settle('unavailable');
 };
 const update=(tabId,change,tab)=>{if(tabId===id)inspect(change.url??tab.url)};
 const remove=tabId=>{if(tabId===id)settle('cancelled')};
 const abort=()=>settle('cancelled');
 const check=async()=>{if(done||id===undefined)return;try{inspect((await api.tabs.get(id)).url)}catch{settle('cancelled')}};
 try{
  if(signal?.aborted)throw fault('cancelled');
  api.tabs.onUpdated.addListener(update);api.tabs.onRemoved.addListener(remove);
  signal?.addEventListener('abort',abort,{once:true});
  timeout=setTimeout(()=>settle('timeout'),230000);
  const tab=await api.tabs.create({url,active:true,...(Number.isInteger(source?.tabId)&&Number.isInteger(source?.windowId)?{windowId:source.windowId,openerTabId:source.tabId}:{})});id=tab.id;
  if(!Number.isInteger(id))throw fault('unavailable');
  if(!done){inspect(tab.url);void check();}
  // Local browser API only, not a network poll; also keeps the bounded MV3 event alive.
  interval=setInterval(()=>void check(),10000);
  // A terminal landing page is just a signal. Only the tab this operation
  // created, still at the exact expected return, can be dismissed.
  const closeAt=async href=>{
   try{
    const tab=await api.tabs.get(id);
    if(tab.url===href&&(!tab.pendingUrl||tab.pendingUrl===href))await api.tabs.remove(id);
   }catch{/* already closed or unavailable */}
  };
  try{await promise}
  catch(error){
   const suffix={'same-account':'-mismatch',denied:'-denied',unavailable:'-unavailable'}[error.code];
   if(suffix)await closeAt(CALLBACK+suffix);
   throw error;
  }
  return ()=>closeAt(CALLBACK);
 }finally{
  done=true;clearTimeout(timeout);clearInterval(interval);
  api.tabs.onUpdated.removeListener(update);api.tabs.onRemoved.removeListener(remove);
  signal?.removeEventListener('abort',abort);
 }
}
export function createFirstPartyClient({api,keys,fetchImpl=fetch,now=Date.now}){
 if(api?.runtime?.id!==EXTENSION_ID||!api.tabs?.create)throw fault('configuration');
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
 async function generation(){
  const m=await request('metadata');
  if(!exact(m,['protocol','ledgerId','namespace','clientId','callback','providerCallback'])||!opaque(m.ledgerId)||
    m.protocol!==PROTOCOL||m.namespace!==ORIGIN||m.clientId!==CLIENT_ID||m.callback!==CALLBACK||m.providerCallback!==PROVIDER_CALLBACK)throw fault('denied');
  return m.ledgerId;
 }
 async function signIn({remember=false,signal,source,prior=null,ledgerId=null,intent=null}={}){
  const recovery=intent==='recover';
  if(prior===null?(intent!==null&&!recovery)||ledgerId!==null:!opaque(prior)||!opaque(ledgerId)||!['switch','unlock'].includes(intent))throw fault('denied');
  if(signingIn)throw fault('busy');if(typeof remember!=='boolean')throw fault('denied');
  signingIn=true;
  try{
   if(signal?.aborted)throw fault('cancelled');
   const current=await generation();
   if(prior&&current!==ledgerId)throw fault('ledger-changed');
   const {jwk,prove}=await key(prior===null),state=random(),verifier=random(),challenge=await hash(verifier);
   const r=await request('start',{state,challenge,remember,key:jwk,...(prior?{prior,intent}:recovery?{intent}:{}),proof:await prove('start',[state,challenge,remember,jwk.x,jwk.y,...(prior?[prior,intent]:recovery?[intent]:[])])});
   if(!exact(r,['protocol','authorizationUrl'])||r.protocol!==PROTOCOL||!validAuthorize(r.authorizationUrl,prior!==null||recovery))throw fault('denied');
   const closeReturn=await browserReturn(api,r.authorizationUrl,signal,source);
   try{
    if(signal?.aborted)throw fault('cancelled');
    const ticket=state;
    const receipt=validatePending(await request('complete',{ticket,verifier,proof:await prove('complete',[ticket,verifier])}),now());
    if(receipt.ledgerId!==current||(!prior&&receipt.remember!==remember)){await revoke(receipt.handle).catch(()=>{});throw fault('denied')}
    return receipt;
   }finally{await closeReturn()}
  }finally{signingIn=false}
 }
 async function accept(handle,confirmSwitch=false){
  if(!opaque(handle))throw fault('denied');const {prove}=await key(false);
  if(typeof confirmSwitch!=='boolean')throw fault('denied');
  const fields=confirmSwitch?[handle,'switch']:[handle];
  const r=validateReceipt(await request('accept',{handle,...(confirmSwitch?{decision:'switch'}:{}),proof:await prove('accept',fields)}),now());
  if(r.handle!==handle)throw fault('denied');return r;
 }
 async function renew(handle){
  if(!opaque(handle))throw fault('denied');const {prove}=await key(false);
  const r=validateReceipt(await request('renew',{handle,proof:await prove('renew',[handle])}),now());
  if(r.handle!==handle)throw fault('denied');return r;
 }
 async function revoke(handle,ledgerId=null){
  if(!opaque(handle)||(ledgerId!==null&&!opaque(ledgerId)))throw fault('denied');
  const {prove}=await key(false),proof=await prove('revoke',[handle]);
  let r;
  try{r=await request('revoke',{handle,proof})}
  catch(error){
   // Neither rejection alone nor an outage confirms loss of the old store.
   if(ledgerId&&error.code==='denied'&&await generation()!==ledgerId)throw fault('ledger-changed');
   throw error;
  }
  if(!exact(r,['protocol','revoked','providerRevoked'])||r.protocol!==PROTOCOL||r.revoked!==true||typeof r.providerRevoked!=='boolean')throw fault('denied');return Object.freeze({...r});
 }
 return Object.freeze({signIn,accept,renew,revoke});
}
