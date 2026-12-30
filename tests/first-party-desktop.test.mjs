import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublicKey,verify,createHash,randomBytes} from 'node:crypto';
import {createFirstPartyClient,ORIGIN,PROTOCOL,EXTENSION_ID,CALLBACK,CLIENT_ID,fault,validatePair} from '../qualification/first-party-desktop/client.js';
import {createFirstPartySession,pruneExpiredV7} from '../qualification/first-party-desktop/session.js';
import {compatibleBuild,ACCOUNT_BUILD,BUILD_CHANNEL} from '../qualification/first-party-desktop/record-keys.js';

test('unpacked desktop startup requires a matching running worker, even with a current manifest',async()=>{
 const calls=[];
 const runtime={getManifest:()=>({version:ACCOUNT_BUILD}),sendMessage:async message=>{calls.push(message);return ACCOUNT_BUILD}};
 assert.equal(await compatibleBuild(runtime),true);
 assert.deepEqual(calls,[{channel:BUILD_CHANNEL}]);
 for(const reply of [undefined,null,false,'0.26.0','0.34.0',{version:ACCOUNT_BUILD}]){
  assert.equal(await compatibleBuild({...runtime,sendMessage:async()=>reply}),false);
 }
 assert.equal(await compatibleBuild({...runtime,sendMessage:async()=>{throw Error('worker unavailable')}}),false);
 assert.equal(await compatibleBuild({...runtime,getManifest:()=>({version:'0.26.0'})}),false);
 assert.equal(calls.length,1);
});

const at=Date.now(),clock=()=>at;
const random=()=>randomBytes(32).toString('base64url');
const pair=()=>crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
const ledgerId=random();
const receipt=(remember=true,subject='user_A',handle=random())=>({protocol:PROTOCOL,ledgerId,issuer:ORIGIN,subject,email:subject.toLowerCase()+"@example.test",handle,remember,expiresAt:at+300000,idleExpiresAt:at+86400000,absoluteExpiresAt:at+604800000});
function fixture(){
 let p=null,start=null,active=null,ticket=random(),calls=[],closed=[],flowPatch=v=>v,routePatch=v=>v,metaPatch=v=>v,renewPatch=v=>v;
 const prove=(op,b,fields)=>{
  assert.ok(verify('sha256',Buffer.from(JSON.stringify([PROTOCOL,ORIGIN,op,b.proof.issuedAt,b.proof.nonce,...fields])),{key:createPublicKey({key:start.key,format:'jwk'}),dsaEncoding:'ieee-p1363'},Buffer.from(b.proof.signature,'base64url')));
 };
 let denyRevoke=0;
 const fetchImpl=async(url,init)=>{
  assert.equal(init.credentials,'omit');assert.equal(init.redirect,'error');assert.ok(url.startsWith(ORIGIN+'/desktop-auth/'));
  const op=url.split('/').at(-1),b=init.body?JSON.parse(init.body):null;calls.push(op);
  if(op==='metadata')return Response.json(metaPatch({protocol:PROTOCOL,ledgerId,namespace:ORIGIN,clientId:CLIENT_ID,callback:CALLBACK,providerCallback:ORIGIN+'/desktop-auth/callback'}));
  if(op==='start'){
   start=b;prove(op,b,[b.state,b.challenge,b.remember,b.key.x,b.key.y,...(b.prior?[b.prior,b.intent]:b.intent==='recover'?['recover']:[])]);
   const params=new URLSearchParams({provider:'GoogleOAuth','provider_query_params[prompt]':'select_account',...(b.intent?{max_age:'0'}:{}),client_id:CLIENT_ID,redirect_uri:ORIGIN+'/desktop-auth/callback',response_type:'code',state:random(),code_challenge:random(),code_challenge_method:'S256'});
   return Response.json({protocol:PROTOCOL,authorizationUrl:'https://api.workos.com/user_management/authorize?'+routePatch(params)});
  }
  if(op==='complete'){assert.equal(b.ticket,start.state);assert.equal(createHash('sha256').update(b.verifier).digest('base64url'),start.challenge);prove(op,b,[b.ticket,b.verifier]);active=receipt(start.remember);return Response.json({...active,expiresAt:at+120000,confirmation:true})}
  if(op==='revoke'&&denyRevoke)return Response.json({error:'denied'},{status:denyRevoke});
  prove(op,b,b.decision==='switch'?[b.handle,'switch']:[b.handle]);assert.equal(b.handle,active.handle);
  return Response.json(op==='accept'?active:op==='renew'?renewPatch(active):{protocol:PROTOCOL,revoked:true,providerRevoked:true});
 };
 const event=()=>{const listeners=new Set();return {addListener:f=>listeners.add(f),removeListener:f=>listeners.delete(f),emit:(...args)=>{for(const f of listeners)f(...args)}}};
 const onUpdated=event(),onRemoved=event();
 const api={runtime:{id:EXTENSION_ID},tabs:{onUpdated,onRemoved,
  create:async v=>{assert.equal(v.active,true);const p=new URL(v.url).searchParams;assert.equal(p.get('provider'),'GoogleOAuth');assert.equal(p.get('provider_query_params[prompt]'),'select_account');assert.equal(p.get('max_age'),start.intent?'0':null);return {id:42,url:v.url}},
  remove:async id=>closed.push(id),
  get:async()=>{const url=flowPatch(CALLBACK);if(url!==CALLBACK&&!url.startsWith(CALLBACK+'-')){queueMicrotask(()=>onRemoved.emit(42));return {id:42,url}}return {id:42,url}}}};
 const keys={load:async()=>p,create:async()=>p??=await pair()};
 return {client:createFirstPartyClient({api,keys,fetchImpl,now:clock}),calls,closed,rejectRevoke:code=>denyRevoke=code,meta:f=>metaPatch=f,flow:f=>flowPatch=f,route:f=>routePatch=f,renew:f=>renewPatch=f,keys};
}
test('fixed binding, real P-256 proof on all five operations, one interactive window only',async()=>{
 const f=fixture(),r=await f.client.signIn({remember:true});
 assert.equal(r.subject,'user_A');assert.equal(r.remember,true);assert.equal(r.confirmation,true);assert.deepEqual(f.closed,[42]);assert.equal((await f.client.accept(r.handle)).handle,r.handle);
 assert.equal((await f.client.renew(r.handle)).handle,r.handle);
 assert.equal((await f.client.revoke(r.handle)).providerRevoked,true);
 assert.deepEqual(f.calls,['metadata','start','complete','accept','renew','revoke']);
 assert.equal((await f.keys.load()).privateKey.extractable,false);
});
test('reject bad binding, callback origin, state, duplicate keys, receipt subject or handle',async()=>{
 const f=fixture();f.meta(v=>({...v,clientId:'wrong'}));await assert.rejects(f.client.signIn({}),{code:'denied'});assert.deepEqual(f.calls,['metadata']);
 for(const patch of [v=>v.replace(ORIGIN,'https://other.invalid'),v=>v+'?state='+random(),v=>v+'?extra=1']){
  const g=fixture();g.flow(patch);await assert.rejects(g.client.signIn({}),{code:'cancelled'});assert.deepEqual(g.calls,['metadata','start']);
 }
 const g=fixture(),r=await g.client.signIn({});g.renew(v=>({...v,handle:random()}));await assert.rejects(g.client.renew(r.handle),{code:'denied'});
 g.renew(v=>({...v,subject:'invalid subject'}));await assert.rejects(g.client.renew(r.handle),{code:'denied'});
 await assert.rejects(validatePair({privateKey:(await pair()).privateKey,publicKey:(await pair()).publicKey}),{code:'storage'});
});
const port=()=>{let v;return {load:async()=>structuredClone(v),save:async x=>{v=structuredClone(x)}}};
function sessions(){
 const durable=port();let volatile=port(),r=null,down=false,pending=false,subject='user_A',renewPatch=v=>v;
 const calls=[];
 const client={
  signIn:async({remember})=>{calls.push('signIn');r=receipt(remember,subject);return {...r,expiresAt:at+120000,confirmation:true}},
  accept:async h=>{assert.equal(h,r.handle);return r},
  renew:async h=>{calls.push('renew');assert.equal(h,r.handle);if(down)throw fault('unavailable');return renewPatch(r)},
  revoke:async h=>{calls.push('revoke');assert.equal(h,r.handle);return {revoked:true,providerRevoked:!pending}}
 };
 return {durable,get volatile(){return volatile},client,calls,newBrowser:()=>volatile=port(),
  session:()=>createFirstPartySession({client,durable,volatile,now:clock}),down:v=>down=v,pending:v=>pending=v,subject:v=>subject=v,renewPatch:f=>renewPatch=f};
}
const enterSession=(s,options)=>s.signIn(options);
test('remember requires deliberate commit; browser restart renews, never opens OAuth; nonremember expires locally',async()=>{
 const f=sessions(),s=f.session();await enterSession(s,{remember:true});
 assert.equal((await f.durable.load()).kind,'disabled'); 
 await s.remember();assert.equal((await f.durable.load()).kind,'active');
 f.newBrowser();const re=f.session();assert.equal((await re.status()).status,'verification-required');assert.equal(await re.acquireScope(),null);
 const scope=await re.restore();assert.equal(scope.subject,'user_A');assert.deepEqual(f.calls,['signIn','renew']);assert.equal(re.scopeIsCurrent(scope),true);
 await re.signOut();f.newBrowser();assert.equal((await f.session().status()).status,'signed-out');
 const no=f.session();await enterSession(no,{remember:false});await assert.rejects(no.remember(),{code:'denied'});
 f.newBrowser();assert.equal((await f.session().status()).status,'signed-out');
});
test('temporary service failure retains a locked restoration record; subject mismatch and logout fence',async()=>{
 const f=sessions(),s=f.session(),scope=await enterSession(s,{remember:true});await s.remember();s.lock();assert.equal(s.scopeIsCurrent(scope),false);
 f.down(true);await assert.rejects(s.restore(),{code:'unavailable'});assert.equal((await s.status()).status,'verification-required');assert.equal(await s.acquireScope(),null);
 f.down(false);await s.restore();f.renewPatch(r=>({...r,subject:'user_B'}));await assert.rejects(s.recheck(),{code:'denied'});assert.equal((await s.status()).status,'signed-out');
});
test('failed remote logout is non-authorizing and survives browser restart; retry only exact prior grant',async()=>{
 const f=sessions(),s=f.session(),scope=await enterSession(s,{remember:true});await s.remember();
 f.pending(true);const op=s.signOut();assert.equal(s.scopeIsCurrent(scope),false);assert.equal((await op).providerRevoked,false);
 f.newBrowser();const re=f.session();assert.deepEqual(await re.status(),{status:'signed-out',revocationPending:true});await assert.rejects(re.restore(),{code:'denied'});
 await assert.rejects(re.signIn({remember:true}),{code:'unavailable'});f.pending(false);assert.equal(await re.retryRevocation(),true);f.subject('user_B');assert.equal((await enterSession(re,{remember:false})).subject,'user_B');
});
test('logout during interactive sign-in cannot attach a late reply; failed cleanup stays revocation-only',async()=>{
 const durable=port(),volatile=port(),r=receipt(true);
 let finish,entered;const started=new Promise(resolve=>entered=resolve),waiting=new Promise(resolve=>finish=resolve);
 const client={signIn:async()=>{entered();return waiting},renew:async()=>{throw Error('must not renew')},revoke:async h=>{assert.equal(h,r.handle);return {revoked:true,providerRevoked:false}}};
 const s=createFirstPartySession({client,durable,volatile,now:clock});
 const signin=s.signIn({remember:true});const rejected=assert.rejects(signin,{code:'cancelled'});await started;await s.signOut();finish({...r,expiresAt:at+120000,confirmation:true});await rejected;
 assert.equal(await s.acquireScope(),null);assert.equal((await durable.load()).kind,'revoke');assert.equal((await s.status()).revocationPending,true);
});
test('no restore or automatic repair of contradictory profile records',async()=>{
 const f=sessions(),s=f.session();await enterSession(s,{remember:true});await s.remember();
 await f.volatile.save({...await f.volatile.load(),subject:'user_B'});
 const next=f.session();await assert.rejects(next.restore(),{code:'storage'});assert.equal(await next.acquireScope(),null);assert.deepEqual(f.calls,['signIn']);
});
test('new session port drives existing workspace router: A/B/A themes persist independently; no renderer credential',async()=>{
 const {createWorkspaceRouter,WORKSPACE_SELECTION_KEY,ACCOUNT_STATE_PREFIX}=await import('../extension/engine/workspace-router.js');
 const {createAuthority,STATE_KEY}=await import('../extension/engine/authority.js');
 const {registry}=await import('../extension/catalog.js');
 const f=sessions(),disk=new Map(),accesses=[];
 const repo=k=>({load:async()=>{accesses.push(k);return structuredClone(disk.get(k))},save:async v=>disk.set(k,structuredClone(v))});
 const make=session=>createWorkspaceRouter({selectionRepository:repo(WORKSPACE_SELECTION_KEY),localRepository:repo(STATE_KEY),accountRepository:repo,accountSession:session,makeAuthority:({repository,access,mode})=>createAuthority({registry,repository,access,mode,readGrants:async()=>({permissions:['storage'],origins:[]})})});
 const s=f.session(),router=make(s),boot=r=>r.run({type:'boot'}),op=(r,b,type,fields={})=>r.run({type,workspaceEpoch:b.workspace.epoch,...fields});
 async function enter(r,session,subject,remember=false){
  f.subject(subject);assert.ok((await r.beginAccount()).ok);await enterSession(session,{remember});assert.ok((await r.attachAccount()).ok);if(remember)await session.remember();
  return boot(r);
 }
 const a=await enter(router,s,'user_A',true);assert.ok(a.ok);assert.equal(a.state.theme.preset,'harbor');assert.ok((await op(router,a,'theme',{patch:{preset:'forest'}})).ok);
 const b=await enter(router,s,'user_B');assert.equal(b.state.theme.preset,'harbor');assert.ok((await op(router,b,'theme',{patch:{preset:'azure'}})).ok);
 assert.equal((await op(router,a,'read')).code,'workspace-changed');
 const a2=await enter(router,s,'user_A',true);assert.equal(a2.state.theme.preset,'forest');assert.equal([...disk.keys()].filter(k=>k.startsWith(ACCOUNT_STATE_PREFIX)).length,2);
 assert.equal(JSON.stringify(a2).includes('user_A'),false);assert.equal(JSON.stringify(a2).includes('handle'),false);
 f.newBrowser();const next=f.session(),r2=make(next),before=accesses.length;
 assert.equal((await boot(r2)).code,'workspace-locked');assert.ok(!accesses.slice(before).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
 await next.restore();assert.ok((await r2.attachAccount()).ok);assert.equal((await boot(r2)).state.theme.preset,'forest');
 await r2.signOutAccount();assert.equal((await boot(r2)).code,'workspace-locked');assert.equal((await next.status()).status,'signed-out');
});
test('provider denial from browser return denies without redeeming; cancellation releases listeners',async()=>{
 const f=fixture();f.flow(()=>CALLBACK+'-denied');
 await assert.rejects(f.client.signIn({}),{code:'denied'});
 assert.deepEqual(f.calls,['metadata','start']);assert.deepEqual(f.closed,[42]);
 f.flow(()=>CALLBACK);
 assert.equal((await f.client.signIn({})).email,'user_a@example.test');
 const g=fixture();
 const abort=new AbortController();abort.abort();
 await assert.rejects(g.client.signIn({signal:abort.signal}),{code:'cancelled'});
});

test('pending candidate cannot restore after worker loss; acceptance failure revokes without authority',async()=>{
 const f=sessions(),durable=f.durable,volatile=f.volatile;
 let release,entered;const waiting=new Promise(r=>release=r),started=new Promise(r=>entered=r);
 const client={...f.client,accept:async()=>{entered();await waiting;throw fault('denied')}};
 const s=createFirstPartySession({client,durable,volatile,now:clock});
 const login=s.signIn({remember:true});const denied=assert.rejects(login,{code:'denied'});await started;
 assert.equal((await durable.load()).kind,'revoke');assert.ok(!JSON.stringify(await durable.load()).includes('@'));
 const re=f.session();assert.equal(await re.acquireScope(),null);assert.equal((await re.status()).revocationPending,true);
 release();await denied;assert.equal(await s.acquireScope(),null);
 assert.equal((await durable.load()).kind,'disabled');
});

test('V8 requires explicit Google selection for every intent and fresh authentication on replacement',async()=>{
 const f=fixture(),a=await f.client.signIn({remember:true});
 await f.client.signIn({remember:true,prior:a.handle,ledgerId,intent:'unlock'});
 await f.client.signIn({remember:false,prior:a.handle,ledgerId,intent:'switch'});
 for(const [intent,patch] of [
  ['switch',p=>p.delete('provider_query_params[prompt]')],
  ['switch',p=>p.set('provider','authkit')],
  ['switch',p=>p.append('provider_query_params[prompt]','none')],
  ['switch',p=>p.set('screen_hint','sign-in')],
  ['unlock',p=>p.set('max_age','3600')],
  ['unlock',p=>p.delete('max_age')],
  ['unlock',p=>p.set('provider','authkit')],
  ['unlock',p=>p.delete('provider_query_params[prompt]')],
  ['unlock',p=>p.set('provider_query_params[prompt]','none')],
  ['unlock',p=>{p.set('provider','authkit');p.delete('provider_query_params[prompt]');p.set('screen_hint','sign-in')}],
  ['unlock',p=>p.append('max_age','0')],
  ['switch',p=>p.delete('max_age')],
 ]){
  f.route(p=>{patch(p);return p});
  await assert.rejects(f.client.signIn({prior:a.handle,ledgerId,intent}),{code:'denied'});
 }
 assert.equal(f.calls.filter(op=>op==='complete').length,3);
});
test('dismiss only the exact owned terminal tab and never redeem an error',async()=>{
 for(const [suffix,code] of [['-denied','denied'],['-mismatch','same-account'],['-unavailable','unavailable']]){
  const f=fixture();f.flow(u=>u+suffix);
  await assert.rejects(f.client.signIn({}),{code});assert.deepEqual(f.closed,[42]);assert.deepEqual(f.calls,['metadata','start']);
  let n=0;const g=fixture();g.flow(u=>++n===1?u+suffix:'https://unrelated.invalid/');
  await assert.rejects(g.client.signIn({}),{code});assert.deepEqual(g.closed,[]);
 }
});

test('a confirmed alternate signs the switch decision with its exact handle',async()=>{
 const f=fixture(),a=await f.client.signIn({});
 await assert.rejects(f.client.accept(a.handle,'true'),{code:'denied'});
 assert.equal((await f.client.accept(a.handle,true)).handle,a.handle);
});

test('recovery requires an explicit, signed fresh sign-in and a matching generation',async()=>{
 const f=fixture(),a=await f.client.signIn({remember:true});
 assert.equal(a.ledgerId,ledgerId);
 await assert.rejects(f.client.signIn({intent:'recover',prior:a.handle,ledgerId}),{code:'denied'});
 await assert.rejects(f.client.signIn({intent:'unlock',prior:a.handle}),{code:'denied'});
 f.meta(m=>({...m,ledgerId:random()}));
 await assert.rejects(f.client.signIn({prior:a.handle,ledgerId,intent:'unlock'}),{code:'ledger-changed'});
 assert.equal(f.calls.filter(x=>x==='start').length,1);
 await assert.rejects(f.client.signIn({intent:'recover'}),{code:'denied'});
 f.meta(m=>m);
 f.route(p=>p.delete('max_age'));
 await assert.rejects(f.client.signIn({intent:'recover'}),{code:'denied'});
 f.route(p=>p);
 const recovered=await f.client.signIn({intent:'recover'});
 assert.ok(!recovered.remember&&recovered.ledgerId===ledgerId);
});

test('denials, offline sign-out and invalid metadata keep cleanup pending until loss is confirmed',async()=>{
 const f=fixture(),durable=port(),volatile=port();
 const session=()=>createFirstPartySession({client:f.client,durable,volatile,now:clock});
 const s=session();await s.signIn({remember:true});await s.remember();
 const replacement=random();
 f.rejectRevoke(503);f.meta(m=>({...m,ledgerId:replacement}));
 assert.equal((await s.signOut()).providerRevoked,false);
 assert.equal(f.calls.at(-1),'revoke');assert.equal((await s.status()).revocationPending,true);
 f.rejectRevoke(401);
 for(const patch of [m=>m,m=>({...m,ledgerId:'bad'}),m=>({...m,ledgerId:replacement,clientId:'wrong'})]){
  f.meta(patch);assert.equal(await s.retryRevocation(),false);
  assert.equal((await s.status()).revocationPending,true);
  assert.equal((await durable.load()).kind,'revoke');
  await assert.rejects(s.signIn(),{code:'unavailable'});
 }
 f.meta(m=>({...m,ledgerId:replacement}));
 assert.equal(await s.retryRevocation(),false);
 assert.deepEqual(await durable.load(),{schema:1,kind:'detached'});
 const next=session();
 assert.deepEqual(await next.status(),{status:'signed-out',recoveryRequired:true,revocationPending:false});
 assert.equal((await next.signOut()).providerRevoked,false);
 assert.equal(await next.acquireScope(),null);
 await assert.rejects(next.recheck(),{code:'denied'});
});

test('a changed ledger while locked cannot open a chooser, auto-restore or retain consent',async()=>{
 const f=fixture(),durable=port(),volatile=port();
 const session=()=>createFirstPartySession({client:f.client,durable,volatile,now:clock});
 const s=session();const scope=await s.signIn({remember:true});await s.remember();s.lock();
 const oldVolatile=await volatile.load();
 const replacement=random();f.meta(m=>({...m,ledgerId:replacement}));
 await assert.rejects(s.signIn({unlock:true}),{code:'ledger-changed'});
 assert.equal(f.calls.at(-1),'metadata');
 assert.equal(s.scopeIsCurrent(scope),false);
 await volatile.save(oldVolatile); // Simulate interruption just after the durable fence.
 const next=session();
 assert.equal((await next.status()).recoveryRequired,true);assert.equal(await next.acquireScope(),null);
 f.flow(()=> 'https://cancel.invalid/');
 await assert.rejects(next.signIn(),{code:'cancelled'});
 assert.equal((await next.status()).recoveryRequired,true);
});

test('a renewal from a different ledger cannot be installed as a previous scope',async()=>{
 const f=sessions(),s=f.session();await s.signIn({remember:true});await s.remember();
 f.renewPatch(v=>({...v,ledgerId:random()}));
 await assert.rejects(s.recheck(),{code:'denied'});
 assert.equal(await s.acquireScope(),null);assert.equal((await s.status()).status,'signed-out');
});

test('only an exact expired 0.26.0 continuation can be removed from the historical key',async()=>{
 const key='smi.desktop-auth.continuation.v7',removed=[];
 const old={schema:1,kind:'active',handle:random(),subject:'user_A',remember:true,idleExpiresAt:at,absoluteExpiresAt:at};
 const run=async v=>pruneExpiredV7({now:clock,read:async k=>{assert.equal(k,key);return v},remove:async k=>removed.push(k)});
 for(const v of [null,undefined,{},...[
  {schema:2},{kind:'future'},{ledgerId},{remember:1},{subject:'invalid'},{handle:'bad'},
  {absoluteExpiresAt:at+1},{idleExpiresAt:at+1},{idleExpiresAt:0},{absoluteExpiresAt:NaN}
 ].map(extra=>({...old,...extra}))])await run(v);
 assert.deepEqual(removed,[]);
 await run(old);await run({...old,kind:'revoke',remember:false});
 assert.deepEqual(removed,[key,key]);
});

for(const blocked of [false,true])test('cleanup retries a rejected removal with an inert write, write rejected '+blocked,async()=>{
 const f=sessions(),s=f.session();
 await s.signIn({remember:true});await s.remember();
 const deadline=(await f.durable.load()).absoluteExpiresAt;
 const operations=[];
 let fail=blocked;
 const durable={load:f.durable.load,remove:async()=>{operations.push('remove');throw fault('storage')},
  save:async value=>{operations.push('save');if(fail)throw fault('storage');await f.durable.save(value)}};
 const next=createFirstPartySession({client:f.client,durable,volatile:f.volatile,now:()=>deadline});
 if(blocked){
  await assert.rejects(next.status(),{code:'storage'});assert.equal(await next.acquireScope(),null);
  assert.equal((await f.volatile.load()).kind,'disabled');fail=false;
 }
 assert.equal((await next.status()).status,'signed-out');
 assert.deepEqual(await f.durable.load(),{schema:1,kind:'disabled'});
 assert.deepEqual(operations,blocked?['remove','save','remove','save']:['remove','save']);
 assert.deepEqual(f.calls,['signIn']);
});
