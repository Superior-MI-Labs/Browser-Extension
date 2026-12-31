import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {registry} from '../extension/catalog.js';
import {createAuthority,STATE_KEY} from '../extension/engine/authority.js';
import {createWorkspaceRouter,WORKSPACE_SELECTION_KEY,ACCOUNT_STATE_PREFIX} from '../extension/engine/workspace-router.js';
import {createFirstPartySession,DURABLE_KEY,VOLATILE_KEY} from '../qualification/first-party-desktop/session.js';
import {createFirstPartyController,ACCOUNT_CHANNEL} from '../qualification/first-party-desktop/controller.js';
import {ORIGIN,PROTOCOL,fault} from '../qualification/first-party-desktop/client.js';
function fixture({lifetime=604800000,trace=false,noDesktopViews}={}){
 const ledgerId=randomBytes(32).toString('base64url'),disk=new Map(),volatile=new Map(),server=new Map(),calls=[],alarms=[],reads=[];
 let elapsed=0,now=1700000000000,removeFault=null,expiryHook=null,subject='user_A',offline=false,pending=false,permission=true,block=null,wrongSubject=false,saveFault=null,refuse=false;
 const cuts=[];
 let stop=null,stopFault=null;
 const interruptions={
  load:async()=>{if(stopFault==='read')throw Error('unavailable');return structuredClone(stop)},
  replace:async(before,after)=>{
   assert.deepEqual(before,stop);
   if(stopFault==='write'||stopFault==='clear'&&!after)throw Error('interruption store unavailable');
   stop=structuredClone(after);checkpoint();
  }
 };
 const checkpoint=()=>{if(trace)cuts.push(structuredClone({disk,volatile,server,stop}))};
 const repo=(m,k)=>({
  load:async()=>{reads.push(k);return structuredClone(m.get(k))},
  save:async v=>{
   if(saveFault instanceof Set&&saveFault.has(k)||saveFault===k||saveFault==='all'||saveFault==='local'&&m===disk)throw Error('storage fault');
   m.set(k,structuredClone(v));checkpoint();
  },
  remove:async()=>{
   if(removeFault instanceof Set&&removeFault.has(k)||removeFault==='all'||removeFault==='local'&&m===disk)throw Error('removal fault');
   m.delete(k);checkpoint();
  }
 });
 const client={
  signIn:async({remember,prior,intent})=>{calls.push('interactive');if(offline)throw fault('unavailable');
   const old=server.get(prior),same=old?.subject===subject;
   if(same)remember=old.remember;
   else if(intent==='unlock')remember=false;
   const handle=randomBytes(32).toString('base64url'),absoluteExpiresAt=same?old.absoluteExpiresAt:now+lifetime;
   const r={protocol:PROTOCOL,ledgerId,issuer:ORIGIN,subject,email:subject.toLowerCase()+"@example.test",handle,remember,
    expiresAt:Math.min(now+300000,absoluteExpiresAt),idleExpiresAt:Math.min(now+86400000,absoluteExpiresAt),absoluteExpiresAt};
   server.set(handle,r);if(block)await block;return {...r,expiresAt:Math.min(now+120000,absoluteExpiresAt),confirmation:true}},
  accept:async h=>{const r=server.get(h);if(refuse||!r)throw fault('denied');return r},
  renew:async h=>{calls.push('renew');if(offline)throw fault('unavailable');const r=server.get(h);if(!r)throw fault('denied');return {...r,subject:wrongSubject?'user_B':r.subject,expiresAt:Math.min(now+300000,r.absoluteExpiresAt),idleExpiresAt:Math.min(now+86400000,r.absoluteExpiresAt)}},
  revoke:async h=>{calls.push('revoke');if(offline)throw fault('unavailable');if(pending)return {revoked:true,providerRevoked:false};server.delete(h);return {revoked:true,providerRevoked:true}}
 };
 const worker=()=>{
  const session=createFirstPartySession({client,interruptions,offers:repo(volatile,'offer'),durable:repo(disk,DURABLE_KEY),volatile:repo(volatile,VOLATILE_KEY),now:()=>now,elapsedNow:()=>elapsed,hasPermission:async()=>permission,onExpiry:async v=>{alarms.push(v);expiryHook?.()}});
  const router=createWorkspaceRouter({selectionRepository:repo(disk,WORKSPACE_SELECTION_KEY),localRepository:repo(disk,STATE_KEY),accountRepository:k=>repo(disk,k),accountSession:session,makeAuthority:({repository,access,mode})=>createAuthority({registry,repository,access,mode,readGrants:async()=>({permissions:['storage'],origins:[]})})});
  const notifications=[];
  const controller=createFirstPartyController({session,router,noDesktopViews,hasPermission:async()=>permission,notify:()=>notifications.push(true)});
  const rawCmd=(op,fields={},full=true)=>controller.run({channel:ACCOUNT_CHANNEL,op,...fields},{full});
  const cmd=async(op,fields={},full=true)=>op==='status'?rawCmd(op,fields,full):
   rawCmd(op,{actionRevision:(await rawCmd('status')).actionRevision,...fields},full);
  const boot=(id='test-view')=>controller.workspace({type:'boot'},id);
  const close=async(id='test-view',epoch)=>controller.run({channel:ACCOUNT_CHANNEL,op:'closeView',
   workspaceEpoch:epoch??(await router.inspectAccount()).epoch},{documentId:id});
  return {session,router,controller,notifications,rawCmd,cmd,boot,close};
 };
 return {cuts,stop:()=>structuredClone(stop),setStop:v=>stop=v,stopFault:v=>stopFault=v,refuse:v=>refuse=v,disk,volatile,server,calls,alarms,reads,worker,advance:v=>{elapsed+=v;now+=v},shift:v=>now+=v,tick:v=>elapsed+=v,
  onAlarm:v=>expiryHook=v,removeFault:v=>removeFault=v,choose:v=>subject=v,offline:v=>offline=v,pending:v=>pending=v,permission:v=>permission=v,block:v=>block=v,wrongSubject:v=>wrongSubject=v,saveFault:v=>saveFault=v,...worker()};
}
const theme=(w,b,preset)=>w.router.run({type:'theme',workspaceEpoch:b.workspace.epoch,patch:{preset}});
test('actual first-party controller and router: one remembered grant, A/B/A, lock and stale scope fencing',async()=>{
 const f=fixture();assert.equal((await f.cmd('signOut')).ok,false);
 assert.equal((await f.cmd('signIn',{remember:true,subject:'user_A'},false)).notice,'invalid');
 assert.equal((await f.cmd('signIn',{subject:'user_B'})).notice,'invalid');
 assert.ok((await f.cmd('signIn',{remember:true})).ok);const a=await f.boot();
 assert.equal((await f.cmd('status')).status,'signed-in');assert.equal((await f.cmd('status')).remembered,true);
 assert.ok((await theme(f,a,'forest')).ok);
 assert.ok((await f.cmd('lock')).ok);assert.equal(f.disk.get(WORKSPACE_SELECTION_KEY).mode,'locked');
 const lock=f.worker();assert.equal((await lock.boot()).code,'workspace-locked');assert.deepEqual(f.calls,['interactive']);
 assert.ok((await lock.cmd('recheck')).ok);assert.equal((await lock.boot()).state.theme.preset,'forest');
 assert.ok((await lock.cmd('signIn')).ok);
 assert.equal((await lock.cmd('status')).remembered,true);
 assert.equal((await lock.boot()).state.theme.preset,'forest');
 assert.equal((await lock.cmd('status')).accountLabel,'user_a@example.test');
 assert.ok(!JSON.stringify(f.disk.get(DURABLE_KEY)).includes('@example.test'));
 f.choose('user_B');assert.ok((await lock.cmd('signIn')).ok);const b=await lock.boot();assert.equal(b.state.theme.preset,'harbor');assert.ok((await theme(lock,b,'azure')).ok);
 assert.equal((await f.router.run({type:'read',workspaceEpoch:a.workspace.epoch})).ok,false);
 f.choose('user_A');assert.ok((await lock.cmd('signIn',{remember:true})).ok);assert.equal((await lock.boot()).state.theme.preset,'forest');
 assert.equal([...f.disk.keys()].filter(k=>k.startsWith(ACCOUNT_STATE_PREFIX)).length,2);
 const status=JSON.stringify(await lock.cmd('status'));assert.ok(!status.includes('user_A')&&!status.includes('handle')&&!status.includes('partition'));
});
test('worker restart and browser restart renew exactly once on boot, not status, and without OAuth',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await theme(f,await f.boot(),'forest');
 assert.ok((await f.close()).ok);assert.equal(f.stop(),null);
 for(const fullRestart of [false,true]){
  if(fullRestart)f.volatile.clear();const next=f.worker(),n=f.calls.length;
  assert.equal((await next.cmd('status')).status,'verification-required');assert.equal(f.calls.length,n);
  const [a,b]=await Promise.all([next.boot(),next.boot()]);assert.equal(a.state.theme.preset,'forest');assert.equal(b.state.theme.preset,'forest');assert.deepEqual(f.calls.slice(n),['renew']);
  assert.ok((await next.close()).ok);assert.equal(f.stop(),null);
 }
 const next=f.worker();await next.boot();assert.ok((await next.cmd('signOut')).ok);f.volatile.clear();const w=f.worker();assert.equal((await w.boot()).code,'workspace-locked');assert.equal((await w.cmd('status')).status,'signed-out');assert.equal((await w.cmd('signOut')).ok,false);
});
test('nonremembered restart does not restore, expiry fences and deliberate retry after outage preserves settings',async()=>{
 const f=fixture();await f.cmd('signIn');await theme(f,await f.boot(),'forest');f.volatile.clear();
 const w=f.worker();assert.equal((await w.boot()).code,'workspace-locked');assert.deepEqual(f.calls,['interactive']);assert.equal((await w.cmd('status')).status,'signed-out');
 await w.cmd('signIn',{remember:true});assert.equal((await w.boot()).state.theme.preset,'forest');
 const alarm=f.alarms.at(-1);assert.equal(typeof alarm,'number');f.advance(300001);const n=f.calls.length;
 await w.controller.expire();assert.equal((await w.router.run({type:'boot'})).code,'workspace-locked');assert.equal(f.calls.length,n);
 f.offline(true);assert.equal((await w.cmd('recheck')).ok,false);assert.equal((await w.cmd('status')).canRecheck,true);
 f.offline(false);assert.ok((await w.cmd('recheck')).ok);assert.equal((await w.boot()).state.theme.preset,'forest');
});
test('remote logout pending is local denial and a dedicated retry, never a restoration or misleading sign-out',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();f.pending(true);
 assert.deepEqual(await f.cmd('signOut'),{ok:false,notice:'revocation-pending'});const s=await f.cmd('status');assert.equal(s.status,'signed-out');assert.equal(s.canRetryRevocation,true);assert.equal(s.canSignOut,false);
 f.volatile.clear();const next=f.worker();assert.equal((await next.boot()).code,'workspace-locked');assert.equal((await next.cmd('status')).canRecheck,false);assert.equal((await next.cmd('signIn')).ok,false);
 f.pending(false);assert.ok((await next.cmd('retryRevocation')).ok);assert.equal((await next.cmd('status')).canRetryRevocation,false);assert.ok((await next.cmd('signIn')).ok);
});
test('a new staging window on the same installation needs fresh consent and keeps each desktop separate',async()=>{
 for(const remember of [false,true])for(const scenario of ['active','offer','revocation']){
  const f=fixture({lifetime:60000});
  assert.ok((await f.cmd('signIn',{remember},false)).ok);
  const first=await f.boot();
  assert.ok((await theme(f,first,'forest')).ok);
  f.choose('user_B');
  if(scenario==='offer'){
   assert.ok((await f.cmd('lock')).ok);
   assert.equal((await f.cmd('recheck')).notice,'switch-offered');
  }else if(scenario==='revocation'){
   f.pending(true);
   assert.equal((await f.cmd('signOut')).notice,'revocation-pending');
  }
  f.advance(59999);
  const before=await f.cmd('status');
  assert.equal(before.status==='signed-in',scenario==='active');
  assert.equal(before.switchOffered,scenario==='offer');
  assert.equal(before.canRetryRevocation,scenario==='revocation');
  // Drop the staging ledger exactly at the cutoff. Keep this profile's
  // storage, including any proposal. No alarm or browser exit helps cleanup.
  f.advance(1);
  f.server.clear();
  f.pending(false);
  const reads=f.reads.length,calls=f.calls.length;
  assert.equal((await f.router.run({type:'read',workspaceEpoch:first.workspace.epoch})).ok,false);
  const next=f.worker();
  assert.equal((await next.boot()).code,'workspace-locked');
  const s=await next.cmd('status');
  assert.equal(s.status,'signed-out');
  assert.equal(s.accountLabel,undefined);
  assert.equal(s.canSignIn,true);
  assert.ok(!s.switchOffered&&!s.canRecheck&&!s.canRetryRevocation&&!s.remembered);
  assert.equal((await next.rawCmd('confirmSwitch',{actionRevision:before.actionRevision})).notice,'state-changed');
  assert.ok(!f.reads.slice(reads).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
  assert.ok((await next.cmd('signIn',{remember:!remember},false)).ok);
  assert.equal((await next.cmd('status')).remembered,!remember);
  assert.equal((await next.boot()).state.theme.preset,'harbor');
  f.choose('user_A');
  assert.ok((await next.cmd('signIn',{remember})).ok);
  assert.equal((await next.boot()).state.theme.preset,'forest');
  assert.deepEqual(f.calls.slice(calls),['interactive','interactive']);
 }
});
test('permission removal, changed record and failed durable cleanup never open new account authority',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});const a=await f.boot();f.permission(false);
 assert.equal((await f.router.run({type:'read',workspaceEpoch:a.workspace.epoch})).ok,false);await f.controller.permissionLost();assert.equal((await f.boot()).code,'workspace-locked');
 f.permission(true);await f.cmd('signIn',{remember:true});const old=await f.boot();
 f.volatile.set(VOLATILE_KEY,{...f.volatile.get(VOLATILE_KEY),subject:'user_B'});
 assert.equal((await f.router.run({type:'read',workspaceEpoch:old.workspace.epoch})).ok,false);
 const n=f.reads.length;assert.equal((await f.worker().boot()).code,'workspace-locked');assert.ok(!f.reads.slice(n).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
 const g=fixture();await g.cmd('signIn',{remember:true});await g.boot();g.saveFault(DURABLE_KEY);
 assert.equal((await g.cmd('signOut')).ok,false);assert.equal(g.disk.get(WORKSPACE_SELECTION_KEY).mode,'signed-out');assert.equal((await g.worker().boot()).code,'workspace-locked');
});
test('cancel during interactive login does not attach late response, and pending revoke is visible',async()=>{
 const f=fixture();let finish;f.block(new Promise(r=>finish=r));
 const login=f.cmd('signIn',{remember:true});while(!f.calls.includes('interactive'))await new Promise(r=>setTimeout(r,1));
 assert.ok((await f.cmd('cancel')).ok);f.pending(true);finish();
 assert.equal((await login).notice,'cancelled');assert.equal((await f.boot()).code,'workspace-locked');assert.equal((await f.cmd('status')).canRetryRevocation,true);assert.equal(await f.session.acquireScope(),null);
});

test('failed account hydration is not signed in; deliberate retry opens only that account',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await theme(f,await f.boot(),'forest');
 f.choose('user_B');
 // B's partition is new; storage failure must be observed before readiness.
 const bKey=ACCOUNT_STATE_PREFIX+Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([ORIGIN,'user_B'])))).toString('hex');
 f.saveFault(bKey);assert.equal((await f.cmd('signIn')).ok,false);
 assert.equal((await f.cmd('status')).status,'signed-out');
 assert.equal((await f.boot()).code,'workspace-locked');
 f.saveFault(null);assert.ok((await f.cmd('signIn')).ok);
 assert.equal((await f.boot()).state.theme.preset,'harbor');
 f.choose('user_A');assert.ok((await f.cmd('signIn')).ok);
 assert.equal((await f.boot()).state.theme.preset,'forest');
 assert.equal((await f.rawCmd('confirm',{confirmationId:crypto.randomUUID()})).ok,false);
});
test('popup starts login, same choice needs one interaction and preserves consent, and logout fences both views',async()=>{
 for(const remember of [true,false]){
  const f=fixture();
  assert.ok((await f.cmd('signIn',{remember},false)).ok);
  const a=await f.boot();await theme(f,a,'forest');
  const stale=await f.cmd('status');
  assert.ok((await f.cmd('signIn',{remember:!remember},false)).ok);
  assert.equal((await f.cmd('status')).remembered,remember);
  assert.equal((await f.boot()).state.theme.preset,'forest');
  assert.deepEqual(f.calls,['interactive','interactive']);
  assert.equal((await f.rawCmd('signOut',{actionRevision:stale.actionRevision},false)).notice,'state-changed');
  assert.ok((await f.cmd('signOut',{},false)).ok);
  assert.equal((await f.boot()).code,'workspace-locked');
 }
});

test('alternate during unlock stays sealed until a current explicit confirmation, including worker restart',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await theme(f,await f.boot(),'forest');
 assert.ok((await f.cmd('lock',{},false)).ok);f.choose('user_B');
 const before=await f.cmd('status');
 assert.equal((await f.cmd('recheck',{},false)).notice,'switch-offered');
 assert.equal((await f.boot()).code,'workspace-locked');
 const shown=await f.cmd('status');
 assert.ok(shown.switchOffered);assert.ok(!JSON.stringify(shown).match(/user_[AB]|@|handle|partition/));
 assert.equal((await f.rawCmd('confirmSwitch',{actionRevision:before.actionRevision})).notice,'state-changed');
 const w=f.worker();assert.equal((await w.boot()).code,'workspace-locked');
 assert.equal((await w.rawCmd('confirmSwitch',{actionRevision:shown.actionRevision})).notice,'state-changed');
 assert.ok((await w.cmd('confirmSwitch',{},false)).ok);
 const next=await w.cmd('status');assert.equal(next.remembered,false);
 assert.equal(next.accountLabel,'user_b@example.test');
 assert.equal((await w.boot()).state.theme.preset,'harbor');
 assert.equal((await w.cmd('confirmSwitch')).ok,false);
 assert.deepEqual(f.calls,['interactive','interactive']);
});
test('decline, expiry, logout and guest entry cannot activate a proposed account',async()=>{
 for(const op of ['declineSwitch','expire','signOut','useLocal']){
  const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();await f.cmd('lock');f.choose('user_B');
  await f.cmd('recheck');const before=await f.cmd('status');assert.ok(before.switchOffered);
  if(op==='expire'){f.advance(120001);await f.controller.expire()}
  else assert.ok((await f.cmd(op)).ok);
  assert.equal((await f.cmd('confirmSwitch')).ok,false);
  const s=await f.cmd('status');assert.ok(!s.switchOffered);assert.equal(s.accountLabel,undefined);
  if(op==='declineSwitch'||op==='expire'){
   assert.equal(s.status,'verification-required');f.choose('user_A');assert.ok((await f.cmd('recheck')).ok);
   assert.equal((await f.cmd('status')).remembered,true);
  }else assert.equal(s.status,'signed-out');
 }
});

test('an alternate choice expires at the deadline even if the browser has not delivered the alarm',async()=>{
 for(const remember of [true,false]){
  const f=fixture();
  assert.ok((await f.cmd('signIn',{remember},false)).ok);
  const original=await f.boot();
  assert.ok((await theme(f,original,'forest')).ok);
  assert.ok((await f.cmd('lock')).ok);
  f.choose('user_B');
  assert.equal((await f.cmd('recheck',{},false)).notice,'switch-offered');
  f.advance(119999);
  const offer=await f.cmd('status');
  assert.equal(offer.switchOffered,true);
  const reads=f.reads.length;
  f.advance(1);
  // Simulate a click in the other view before the scheduled alarm runs.
  assert.equal((await f.rawCmd('confirmSwitch',{actionRevision:offer.actionRevision})).ok,false);
  assert.equal((await f.boot()).code,'workspace-locked');
  assert.equal((await f.cmd('status')).switchOffered,false);
  assert.equal(f.volatile.get('offer'),null);
  assert.ok(!f.reads.slice(reads).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
  assert.deepEqual(f.calls,['interactive','interactive']);
  f.choose('user_A');
  assert.ok((await f.cmd('recheck')).ok);
  assert.equal((await f.boot()).state.theme.preset,'forest');
  assert.equal((await f.cmd('status')).remembered,remember);
 }
});

test('a full browser restart discards a switch offer without silently unlocking either desktop',async()=>{
 for(const remember of [true,false]){
  const f=fixture();
  assert.ok((await f.cmd('signIn',{remember})).ok);
  assert.ok((await f.cmd('lock',{},false)).ok);
  f.choose('user_B');
  assert.equal((await f.cmd('recheck')).notice,'switch-offered');
  const {actionRevision}=await f.cmd('status');
  f.volatile.clear();
  const reads=f.reads.length,next=f.worker();
  assert.equal((await next.boot()).code,'workspace-locked');
  const s=await next.cmd('status');
  assert.equal(s.switchOffered,false);
  assert.equal(s.accountLabel,undefined);
  assert.equal(s.canRecheck,remember);
  assert.equal(s.status,remember?'verification-required':'signed-out');
  assert.equal((await next.rawCmd('confirmSwitch',{actionRevision},false)).notice,'state-changed');
  assert.equal((await next.cmd('confirmSwitch')).ok,false);
  assert.deepEqual(f.calls,['interactive','interactive']);
  assert.ok(!f.reads.slice(reads).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
 }
});

test('explicit guest entry from either surface hydrates only local state in one transaction; prior account stays fenced',async()=>{
 const f=fixture(),fresh=await f.boot();
 assert.equal(fresh.state.session.entryRequired,true);
 assert.ok((await f.cmd('useLocal',{},false)).ok);
 const local=await f.boot();assert.equal(local.workspace.mode,'local');assert.equal(local.state.session.entryRequired,false);
 assert.equal((await f.router.run({type:'session.pause',workspaceEpoch:local.workspace.epoch,recoveryEpoch:local.state.recoveryEpoch})).ok,true);
 assert.ok((await f.cmd('useLocal')).ok);assert.equal((await f.boot()).state.session.paused,false);
 assert.ok((await f.cmd('signIn',{remember:true})).ok);const a=await f.boot();await theme(f,a,'forest');
 assert.equal((await f.cmd('useLocal',{},false)).notice,'open-full');
 f.pending(true);const n=f.reads.length;
 assert.deepEqual(await f.cmd('useLocal'),{ok:true,notice:'revocation-pending'});
 const next=await f.boot();assert.equal(next.workspace.mode,'local');assert.equal(next.state.session.entryRequired,false);assert.equal(next.state.theme.preset,'harbor');
 assert.ok(!f.reads.slice(n).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
 assert.equal((await f.router.run({type:'read',workspaceEpoch:a.workspace.epoch})).ok,false);
 const status=await f.cmd('status');assert.equal(status.canRetryRevocation,true);assert.equal(status.canSignIn,false);
 assert.equal((await f.cmd('signOut')).ok,false);
});

test('verified attachment clears obsolete entry or pause bits in its own account only',async()=>{
 for(const stage of ['entry','paused']){
  const f=fixture();assert.ok((await f.cmd('signIn',{remember:true})).ok);
  const a=await f.boot();await theme(f,a,'forest');assert.ok((await f.cmd('signOut')).ok);
  const key=[...f.disk.keys()].find(k=>k.startsWith(ACCOUNT_STATE_PREFIX));
  const old=f.disk.get(key);f.disk.set(key,{...old,session:{mode:'local',entryRequired:stage==='entry',paused:stage==='paused'}});
  assert.ok((await f.cmd('signIn')).ok);
  const restored=await f.boot();assert.equal(restored.state.session.entryRequired,false);assert.equal(restored.state.session.paused,false);
  assert.equal(restored.state.theme.preset,'forest');assert.equal((await f.cmd('status')).status,'signed-in');
 }
});

test('stale account commands and worker revisions never act on a replacement account',async()=>{
 const f=fixture();assert.ok((await f.cmd('signIn',{remember:true})).ok);
 const old=await f.cmd('status');f.choose('user_B');assert.ok((await f.cmd('signIn',{remember:true})).ok);
 const b=await f.cmd('status'),n=f.calls.length;
 assert.notEqual(b.actionRevision,old.actionRevision);
 for(const op of ['signOut','lock','useLocal','signIn','recheck','restore','retryStorage','retryRevocation','cancel']){
  assert.deepEqual(await f.rawCmd(op,{actionRevision:old.actionRevision}),{ok:false,notice:'state-changed'});
 }
 assert.deepEqual(await f.rawCmd('signOut'),{ok:false,notice:'state-changed'});
 assert.equal((await f.cmd('status')).accountLabel,'user_b@example.test');assert.equal(f.calls.length,n);
 await f.boot();assert.ok((await f.close()).ok);
 const w=f.worker();await w.boot();const after=await w.cmd('status'),count=f.calls.length;
 assert.notEqual(after.actionRevision,b.actionRevision);
 assert.deepEqual(await w.rawCmd('signOut',{actionRevision:b.actionRevision}),{ok:false,notice:'state-changed'});
 assert.equal((await w.cmd('status')).accountLabel,'user_b@example.test');assert.equal(f.calls.length,count);
 assert.ok((await w.cmd('signOut')).ok);assert.equal((await w.cmd('status')).status,'signed-out');
});
test('a delayed cancel from a previous interactive transaction cannot cancel a new one',async()=>{
 const f=fixture();let first,second;f.block(new Promise(r=>first=r));
 const login=f.cmd('signIn');while(f.calls.length<1)await new Promise(r=>setTimeout(r,1));
 const old=await f.cmd('status');assert.ok(old.cancellable);assert.ok((await f.cmd('cancel')).ok);
 first();await login;
 f.block(new Promise(r=>second=r));f.choose('user_B');
 const next=f.cmd('signIn');while(f.calls.filter(x=>x==='interactive').length<2)await new Promise(r=>setTimeout(r,1));
 assert.deepEqual(await f.rawCmd('cancel',{actionRevision:old.actionRevision}),{ok:false,notice:'state-changed'});
 second();assert.ok((await next).ok);assert.equal((await f.cmd('status')).accountLabel,'user_b@example.test');
});

test('failed switch preserves locked A and requires deliberate matching interactive verification after restart',async()=>{
 const f=fixture();
 await f.cmd('signIn',{remember:true});await theme(f,await f.boot(),'forest');
 const old=f.disk.get(DURABLE_KEY);f.choose('user_B');f.offline(true);
 assert.equal((await f.cmd('signIn')).ok,false);
 assert.deepEqual(f.disk.get(DURABLE_KEY),old);assert.equal(f.calls.includes('revoke'),false);
 f.volatile.clear();const w=f.worker();f.offline(false);
 assert.equal((await w.boot()).code,'workspace-locked');
 assert.ok((await w.cmd('status')).canSignOut);
 assert.equal((await w.cmd('recheck')).notice,'switch-offered');
 assert.ok((await w.cmd('declineSwitch')).ok);
 assert.equal((await w.cmd('status')).accountLabel,undefined);
 assert.equal((await w.boot()).code,'workspace-locked');
 f.choose('user_A');assert.ok((await w.cmd('recheck')).ok);
 assert.ok(!f.calls.includes('renew'));assert.equal(f.calls.at(-1),'interactive');
 assert.ok((await w.cmd('status')).remembered);
 assert.equal((await w.boot()).state.theme.preset,'forest');
});

test('cancelled open switch revives only the live prior scope and ignores late candidate',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 const old=f.disk.get(DURABLE_KEY);let finish;f.block(new Promise(r=>finish=r));
 f.choose('user_B');const login=f.cmd('signIn');
 while(f.calls.filter(x=>x==='interactive').length<2)await new Promise(r=>setTimeout(r,1));
 assert.equal((await f.router.run({type:'boot'})).code,'workspace-locked');
 assert.ok((await f.cmd('cancel')).ok);assert.equal((await f.cmd('status')).accountLabel,'user_a@example.test');
 assert.deepEqual(f.disk.get(DURABLE_KEY),old);
 assert.ok((await f.cmd('signOut')).ok);finish();assert.equal((await login).notice,'cancelled');
 assert.equal((await f.cmd('status')).status,'signed-out');
 assert.equal((await f.worker().boot()).code,'workspace-locked');assert.equal(f.server.size,0);
});

test('ordinary lease expires consistently across sleeping and running workers, no automatic manual unlock',async()=>{
 for(const restart of [false,true]){
  const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
  if(restart)assert.ok((await f.close()).ok);
  f.advance(300001);await f.controller.expire();assert.equal(f.calls.length,1);
  const w=restart?f.worker():f;
  assert.equal((await w.boot()).workspace.mode,'account');
  assert.deepEqual(f.calls,['interactive','renew']);
  await w.cmd('lock');await w.controller.expire();
  assert.equal((await w.boot()).code,'workspace-locked');
  assert.equal((await f.worker().boot()).code,'workspace-locked');
  assert.deepEqual(f.calls,['interactive','renew']);
 }
});

test('definitive replacement refusal preserves previous consent without restoring access',async()=>{
 for(const remember of [true,false]){
  const f=fixture();await f.cmd('signIn',{remember});await f.boot();
  const old=f.disk.get(DURABLE_KEY);
  f.choose('user_B');f.refuse(true);
  assert.equal((await f.cmd('signIn',{remember:!remember})).notice,'denied');
  assert.deepEqual(f.disk.get(DURABLE_KEY),old);
  const w=f.worker();assert.equal((await w.boot()).code,'workspace-locked');
  f.choose('user_A');f.refuse(false);
  assert.ok((await w.cmd('recheck')).ok);assert.equal((await w.cmd('status')).remembered,remember);
 }
});

test('cancel cannot restore a locked desktop or an expired prior lease',async()=>{
 for(const locked of [false,true]){
  const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
  if(locked)await f.cmd('lock');
  let release;f.block(new Promise(r=>release=r));
  f.choose('user_B');const op=f.cmd(locked?'recheck':'signIn');
  while(f.calls.length<2)await new Promise(r=>setTimeout(r,1));
  if(!locked)f.advance(300001);
  await f.cmd('cancel');release();await op;
  assert.equal((await f.boot()).code,'workspace-locked');
  assert.equal((await f.cmd('status')).status,'verification-required');
 }
});

for(const remember of [false,true])for(const op of ['lock','signIn','signOut','useLocal']){
 test('a failed selection write during '+op+' cannot restore on restart, Remember '+remember,async()=>{
  const f=fixture();assert.ok((await f.cmd('signIn',{remember})).ok);await theme(f,await f.boot(),'forest');
  f.saveFault(WORKSPACE_SELECTION_KEY);
  assert.equal((await f.cmd(op,{...(op==='signIn'?{remember}:{})})).ok,false);
  assert.equal(await f.session.acquireScope(),null);
  f.saveFault(null);
  if(remember)f.volatile.clear();
  const w=f.worker(),n=f.reads.length;
  assert.equal((await w.boot()).code,'workspace-locked');
  assert.ok(!f.reads.slice(n).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
  const s=await w.cmd('status');
  assert.ok(!s.accountLabel);assert.equal(f.calls.includes('renew'),false);
  if(op==='lock'||op==='signIn'){
   assert.equal(s.status,'verification-required');assert.equal(s.workspaceMode,'locked');
   assert.equal(f.server.size,1);assert.deepEqual(f.calls,['interactive']);
   await assert.rejects(w.session.recheck(),{code:'denied'});
   assert.ok((await w.cmd('recheck')).ok);assert.deepEqual(f.calls,['interactive','interactive']);
   assert.equal((await w.boot()).state.theme.preset,'forest');
   assert.equal((await w.cmd('status')).remembered,remember);
  }else{
   assert.equal(s.status,'signed-out');assert.equal(f.server.size,0);
   assert.deepEqual(f.calls,['interactive','revoke']);
  }
 });
}
for(const key of [DURABLE_KEY,VOLATILE_KEY,WORKSPACE_SELECTION_KEY,'local']){
 test('sign-out attempts exact provider cleanup even if storage rejects writes to '+key,async()=>{
  const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
  f.saveFault(key);
  assert.equal((await f.cmd('signOut')).ok,false);
  assert.deepEqual(f.calls,['interactive','revoke']);assert.equal(f.server.size,0);
  assert.equal((await f.cmd('status')).canRetryRevocation,false);
  assert.equal(await f.session.acquireScope(),null);
  f.saveFault(null);f.volatile.clear();const w=f.worker();
  assert.equal((await w.boot()).code,'workspace-locked');
  assert.equal((await w.cmd('status')).status,'signed-out');
  assert.equal(f.calls.includes('renew'),false);
 });
}
for(const op of ['lock','signOut']){
 test('local writes refused plus outage during '+op+' keeps only restricted browser-session recovery',async()=>{
  const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
  f.saveFault('local');f.offline(true);
  assert.equal((await f.cmd(op)).ok,false);
  assert.equal(f.disk.has(DURABLE_KEY),false);
  const w=f.worker();assert.equal((await w.boot()).code,'workspace-locked');
  const s=await w.cmd('status');assert.ok(!s.accountLabel&&!s.remembered);
  assert.equal(f.calls.includes('renew'),false);
  f.saveFault(null);f.offline(false);
  if(op==='signOut'){
   assert.ok(s.canRetryRevocation&&!s.canRecheck);
   assert.ok((await w.cmd('retryRevocation')).ok);assert.equal(f.server.size,0);
  }else{
   assert.equal(s.workspaceMode,'locked');assert.deepEqual(f.calls,['interactive']);
  }
  f.volatile.clear();
  const another=f.worker();assert.equal((await another.boot()).code,'workspace-locked');
  assert.equal((await another.cmd('status')).status,'signed-out');
 });
}
for(const remember of [true,false])test('both stores full, removal available, Remember '+remember,async()=>{
 const f=fixture();await f.cmd('signIn',{remember});await f.boot();
 f.saveFault('all');
 assert.deepEqual(await f.cmd('lock'),{ok:false,notice:'storage-interrupted'});
 assert.equal(await f.session.acquireScope(),null);
 assert.equal(f.disk.get(DURABLE_KEY)?.handle,undefined);assert.equal(f.volatile.get(VOLATILE_KEY)?.handle,undefined);
 f.saveFault(null);const w=f.worker();
 assert.equal((await w.boot()).code,'workspace-locked');assert.deepEqual(f.calls,['interactive']);
 assert.equal((await w.cmd('status')).status,'signed-out');
});
test('a lock-only record also fences a suspended lease and an already attached view',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 const resume=f.session.suspend(),record=f.disk.get(DURABLE_KEY);
 f.disk.set(DURABLE_KEY,{...record,kind:'locked'});assert.equal(await resume(),false);
 f.disk.set(DURABLE_KEY,record);await f.session.recheck();
 const scope=await f.session.acquireScope();assert.ok(scope);
 f.disk.set(DURABLE_KEY,{...record,kind:'locked'});
 assert.equal(await f.session.acquireScope(),null);
 assert.equal(f.session.scopeIsCurrent(scope),false);
});

// Re-open a new worker at every completed storage operation. The browser
// variant also loses session storage. No pending async task is resumed.
async function replay(f,cut,browser){
 f.setStop(structuredClone(cut.stop));
 for(const name of ['disk','volatile','server']){
  f[name].clear();
  if(name==='volatile'&&browser)continue;
  for(const [k,v] of cut[name])f[name].set(k,structuredClone(v));
 }
 const worker=f.worker();
 await worker.boot();
 return worker.cmd('status');
}
for(const remember of [false,true])for(const op of ['lock','signOut','useLocal','signIn']){
 test('restart after each committed write during '+op+', Remember '+remember,async()=>{
  const f=fixture({trace:true});
  await f.cmd('signIn',{remember});await f.boot();f.choose('user_B');
  f.cuts.length=0;
  assert.ok((await f.cmd(op,op==='signIn'?{remember}:{})).ok);
  const cuts=f.cuts.slice();assert.ok(cuts.length);
  for(const cut of cuts)for(const browser of [false,true]){
   const calls=f.calls.length,reads=f.reads.length;
   const state=await replay(f,cut,browser);
   const mode=cut.disk.get(WORKSPACE_SELECTION_KEY).mode;
   assert.ok(!f.calls.slice(calls).includes('interactive'));
   if(state.status==='signed-in'){
    assert.equal(op,'signIn');assert.equal(mode,'account');
    assert.equal(state.accountLabel,'user_b@example.test');
    if(browser)assert.ok(remember);
   }else{
    assert.ok(!state.accountLabel);
    assert.ok(!f.reads.slice(reads).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
   }
   if(op!=='signIn')assert.equal(f.calls.length,calls);
   if(['signed-out','local'].includes(mode)){
    const prior=cut.disk.get(DURABLE_KEY)?.kind==='active'||!browser&&cut.volatile.get(VOLATILE_KEY)?.kind==='active';
    if(prior)assert.ok(state.canRetryRevocation&&!state.canSignIn);
   }
  }
 });
}
const emptyRecord=r=>r===undefined||JSON.stringify(r)==='{"schema":1,"kind":"disabled"}';
for(const remember of [false,true])for(const mode of ['active','locked','offer','pending']){
 test('hard expiry removes '+mode+' references, Remember '+remember,async()=>{
  const f=fixture({lifetime:600000});
  await f.cmd('signIn',{remember});await theme(f,await f.boot(),'forest');
  const account=[...f.disk].find(([key])=>key.startsWith(ACCOUNT_STATE_PREFIX));
  assert.ok(account);
  if(mode==='locked'||mode==='offer')await f.cmd('lock');
  if(mode==='pending'){f.pending(true);await f.cmd('signOut')}
  f.advance(540000);
  if(mode==='offer'){f.choose('user_B');assert.equal((await f.cmd('recheck')).notice,'switch-offered')}
  f.advance(59999);
  const w=f.worker();await w.boot();
  const before=await w.cmd('status'),calls=f.calls.length;
  assert.equal(before.switchOffered,mode==='offer');
  assert.equal(before.canRetryRevocation,mode==='pending');
  assert.equal(f.alarms.at(-1),1700000600000);
  f.advance(1);await w.controller.expire();
  assert.equal(f.calls.length,calls);
  assert.ok(emptyRecord(f.disk.get(DURABLE_KEY)));
  assert.ok(emptyRecord(f.volatile.get(VOLATILE_KEY)));assert.ok(!f.volatile.get('offer'));
  assert.equal(f.alarms.at(-1),null);
  const after=await w.cmd('status');
  assert.equal(after.status,'signed-out');assert.ok(after.canSignIn&&!after.canRetryRevocation&&!after.remembered);
  assert.deepEqual(f.disk.get(account[0]),account[1]);
  f.pending(false);f.choose('user_A');
  assert.ok((await w.cmd('signIn')).ok);
  assert.equal((await w.boot()).state.theme.preset,'forest');
 });
}
test('lease and preview expiry re-arm the remaining deadline without a provider call',async()=>{
 const f=fixture({lifetime:900000});
 await f.cmd('signIn',{remember:true});await f.boot();
 assert.equal(f.alarms.at(-1),1700000300000);
 f.advance(300000);await f.controller.expire();
 assert.equal(f.alarms.at(-1),1700000900000);assert.deepEqual(f.calls,['interactive']);
 assert.ok((await f.cmd('status')).canRecheck);
 assert.ok((await f.cmd('recheck')).ok);await f.cmd('lock');f.choose('user_B');
 await f.cmd('recheck');assert.equal(f.alarms.at(-1),1700000420000);
 f.advance(120000);const n=f.calls.length;
 await f.controller.expire();
 assert.equal(f.calls.length,n);assert.equal(f.alarms.at(-1),1700000900000);
 assert.equal((await f.cmd('status')).status,'verification-required');
});
test('startup cleans expired references without an alarm or a visible desktop',async()=>{
 for(const pending of [true,false]){
  const f=fixture({lifetime:60000});await f.cmd('signIn',{remember:true});await f.boot();
  if(pending){f.pending(true);await f.cmd('signOut')}else await f.cmd('lock');
  f.advance(60001);const calls=f.calls.length;f.volatile.clear();
  await f.worker().controller.restoreForBoot();
  assert.ok(emptyRecord(f.disk.get(DURABLE_KEY)));assert.equal(f.calls.length,calls);
 }
});
const minimalRetry=['absoluteExpiresAt','handle','kind','ledgerId','schema'];
for(const remember of [false,true])test('pending cleanup carries no identity or consent fields, Remember '+remember,async()=>{
 const f=fixture();await f.cmd('signIn',{remember});await f.boot();
 const prior=f.volatile.get(VOLATILE_KEY);f.pending(true);
 assert.equal((await f.cmd('signOut')).notice,'revocation-pending');
 assert.deepEqual(Object.keys(f.disk.get(DURABLE_KEY)).sort(),minimalRetry);
 assert.ok(emptyRecord(f.volatile.get(VOLATILE_KEY)));
 // 0.28.0 wrote a full continuation as its retry marker.
 f.disk.set(DURABLE_KEY,{...prior,kind:'revoke'});
 f.volatile.set(VOLATILE_KEY,prior);
 const w=f.worker(),n=f.calls.length;await w.boot();
 assert.deepEqual(Object.keys(f.disk.get(DURABLE_KEY)).sort(),minimalRetry);
 assert.equal(f.disk.get(DURABLE_KEY).handle,prior.handle);
 assert.ok(emptyRecord(f.volatile.get(VOLATILE_KEY)));assert.equal(f.calls.length,n);
 assert.ok((await w.cmd('status')).canRetryRevocation);
 f.pending(false);assert.ok((await w.cmd('retryRevocation')).ok);
 assert.ok(emptyRecord(f.disk.get(DURABLE_KEY)));assert.equal(f.server.size,0);
});
test('idle cutoff retains only revocation until the final deadline and never renews',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 f.advance(86400000);const w=f.worker();await w.boot();
 const s=await w.cmd('status');
 assert.ok(!s.remembered&&!s.canRecheck&&!s.accountLabel&&s.canRetryRevocation);
 assert.deepEqual(Object.keys(f.disk.get(DURABLE_KEY)).sort(),minimalRetry);
 assert.ok(emptyRecord(f.volatile.get(VOLATILE_KEY)));assert.deepEqual(f.calls,['interactive']);
 f.advance(6*86400000);await w.controller.expire();
 assert.ok(emptyRecord(f.disk.get(DURABLE_KEY)));assert.deepEqual(f.calls,['interactive']);
});
test('unknown records never get rewritten as pending cleanup or silently erased',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 const original=f.disk.get(DURABLE_KEY),bad={...original,kind:'revoke',unrecognized:true};
 f.disk.set(DURABLE_KEY,bad);f.advance(604800001);
 const w=f.worker();await w.controller.restoreForBoot();
 assert.equal((await w.cmd('status')).ok,false);
 assert.deepEqual(f.disk.get(DURABLE_KEY),bad);
 assert.deepEqual(f.calls,['interactive']);
});
test('a late alarm cannot leave a stale Retry prompt after the cleanup deadline',async()=>{
 const f=fixture({lifetime:60000});await f.cmd('signIn',{remember:true});await f.boot();
 f.pending(true);await f.cmd('signOut');f.advance(60000);
 for(const alarm of [false,true]){
  if(alarm)await f.controller.expire();
  const s=await f.cmd('status');
  assert.equal(s.notice,'revocation-expired');assert.ok(s.canSignIn&&!s.canRetryRevocation);
 }
 assert.deepEqual(f.calls,['interactive','revoke']);
 assert.equal((await f.cmd('retryRevocation')).ok,false);
 assert.ok(emptyRecord(f.disk.get(DURABLE_KEY)));
});

// Vary elapsed and calendar time separately. A browser may wake before its
// alarm, and reading the router must enforce expiry without waiting for UI.
for(const remember of [true,false]){
 for(const change of ['backwards','elapsed','sleep']){
  test('open view stops on '+change+' before alarm, Remember '+remember,async()=>{
   const f=fixture();await f.cmd('signIn',{remember});const a=await f.boot();
   const scope=await f.session.acquireScope();assert.ok(scope);
   if(change==='backwards'){f.advance(120000);assert.ok(f.session.scopeIsCurrent(scope));f.shift(-60000)}
   if(change==='elapsed')f.tick(300000);
   if(change==='sleep')f.shift(300000);
   assert.equal(f.session.scopeIsCurrent(scope),false);
   if(change==='sleep')f.shift(-300000);
   assert.equal(f.session.scopeIsCurrent(scope),false);
   const n=f.reads.length;
   assert.equal((await theme(f,a,'forest')).ok,false);
   const s=await f.cmd('status');
   assert.equal(s.accountLabel,undefined);assert.equal(s.canRecheck,true);
   assert.ok(!f.reads.slice(n).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
   assert.deepEqual(f.calls,['interactive']);
   assert.ok((await f.cmd('recheck')).ok);assert.deepEqual(f.calls,['interactive','renew']);
   assert.equal((await f.boot()).state.theme.preset,'harbor');
   assert.equal((await f.cmd('status')).remembered,remember);
  });
 }
 test('cancel cannot revive a suspended lease after a clock adjustment, Remember '+remember,async()=>{
  const f=fixture();await f.cmd('signIn',{remember});await f.boot();
  const resume=f.session.suspend();f.shift(-30000);
  assert.equal(await resume(),false);assert.equal(await f.session.acquireScope(),null);
 });
 for(const mode of ['active','locked','offer','pending']){
  test('wake after hard expiry, then rewind, '+mode+', Remember '+remember,async()=>{
   const f=fixture({lifetime:90000});await f.cmd('signIn',{remember});await f.boot();
   if(mode==='locked'||mode==='offer')await f.cmd('lock');
   if(mode==='offer'){f.choose('user_B');assert.equal((await f.cmd('recheck')).notice,'switch-offered')}
   if(mode==='pending'){f.pending(true);await f.cmd('signOut')}
   const n=f.calls.length;
   f.shift(88200000);f.offline(true);await f.worker().controller.restoreForBoot();
   assert.ok(emptyRecord(f.disk.get(DURABLE_KEY))&&emptyRecord(f.volatile.get(VOLATILE_KEY))&&!f.volatile.get('offer'));
   f.shift(-88200000);f.offline(false);
   const w=f.worker();await w.boot();
   const s=await w.cmd('status');assert.equal(s.status,'signed-out');
   assert.ok(!s.accountLabel&&!s.canRetryRevocation&&!s.switchOffered);assert.equal(f.calls.length,n);
  });
 }
}
test('expiry while awaiting the alarm cannot return a signed-in label',async()=>{
 const f=fixture();await f.cmd('signIn');await f.boot();
 f.onAlarm(()=>{f.onAlarm(null);f.advance(300000)});
 const s=await f.session.status({alarmFired:true});
 assert.equal(s.status,'verification-required');assert.ok(!s.accountLabel);
 assert.equal(await f.session.acquireScope(),null);
});
test('a small clock correction keeps the lease but cannot extend it',async()=>{
 const f=fixture();await f.cmd('signIn');await f.boot();
 const scope=await f.session.acquireScope();f.advance(299999);f.shift(-200);
 assert.ok(f.session.scopeIsCurrent(scope));f.advance(1);
 assert.equal(f.session.scopeIsCurrent(scope),false);
});

for(const fault of ['local','all'])for(const op of ['lock','signIn','signOut','useLocal']){
 test('storage rejects '+fault+' writes and removals with gateway offline during '+op,async()=>{
  const f=fixture();await f.cmd('signIn',{remember:true});await theme(f,await f.boot(),'forest');
  const original=f.disk.get(DURABLE_KEY),n=f.reads.length;
  f.saveFault(fault);f.removeFault(fault);f.offline(true);
  const logout=['signOut','useLocal'].includes(op);
  assert.equal((await f.cmd(op)).ok,false);
  assert.equal(await f.session.acquireScope(),null);
  assert.deepEqual(f.disk.get(DURABLE_KEY),original);
  assert.deepEqual(f.calls,logout?['interactive','revoke']:['interactive']);
  assert.equal(f.alarms.at(-1),1700000060000); // no follow-up UI request needed
  const w=fault==='local'?f.worker():f;
  const interrupted=await w.cmd('status');
  assert.ok(!interrupted.accountLabel);
  assert.equal(interrupted.notice,'storage-interrupted');
  assert.equal(f.alarms.at(-1),1700000060000);
  assert.equal((await w.boot()).code,fault==='all'?'workspace-unavailable':'workspace-locked');
  assert.equal(f.calls.includes('renew'),false);
  f.removeFault(null);f.saveFault(null);f.advance(60000);
  await w.controller.expire();
  const marker=f.disk.get(DURABLE_KEY);assert.equal(marker.kind,logout?'revoke':'locked');
  assert.equal(marker.handle,original.handle);
  if(logout)assert.deepEqual(Object.keys(marker).sort(),minimalRetry);
  f.volatile.clear();f.offline(false);
  const next=f.worker();assert.equal((await next.boot()).code,'workspace-locked');
  const s=await next.cmd('status');assert.ok(!s.accountLabel);
  assert.equal(f.calls.includes('renew'),false);
  assert.ok(!f.reads.slice(n).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
  if(logout){
   assert.ok(s.canRetryRevocation&&!s.canRecheck);
   assert.ok((await next.cmd('retryRevocation')).ok);
   assert.equal(f.server.size,0);assert.deepEqual(f.calls,['interactive','revoke','revoke']);
  }else{
   assert.equal(s.workspaceMode,'locked');assert.ok(s.remembered);
   assert.ok((await next.cmd('recheck')).ok);assert.equal((await next.boot()).state.theme.preset,'forest');
   assert.deepEqual(f.calls,['interactive','interactive']);
  }
 });
}
for(const op of ['lock','signOut'])test('recovery after total outage preserves session-only consent for '+op,async()=>{
 const f=fixture();await f.cmd('signIn',{remember:false});await f.boot();
 f.saveFault('all');f.removeFault('all');f.offline(true);
 assert.equal((await f.cmd(op)).ok,false);
 f.saveFault(null);f.removeFault(null);await f.cmd('status');
 if(op==='lock'){
  assert.ok(emptyRecord(f.disk.get(DURABLE_KEY)));
  assert.equal(f.volatile.get(VOLATILE_KEY).kind,'locked');
 }else assert.deepEqual(Object.keys(f.disk.get(DURABLE_KEY)).sort(),minimalRetry);
 f.volatile.clear();f.offline(false);
 const next=f.worker();await next.boot();const s=await next.cmd('status');
 assert.ok(!s.remembered&&!s.accountLabel&&!s.canRecheck);assert.equal(s.canRetryRevocation,op==='signOut');
 assert.equal(f.calls.includes('renew'),false);
});
test('a delayed repair cannot change the next account or a conflicting pair',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 f.saveFault('all');f.removeFault('all');f.offline(true);
 assert.equal((await f.cmd('signOut')).ok,false);
 const other=fixture();other.choose('user_B');await other.cmd('signIn',{remember:true});await other.boot();
 const replacement=other.disk.get(DURABLE_KEY);
 f.disk.set(DURABLE_KEY,replacement);f.saveFault(null);f.removeFault(null);
 assert.equal((await f.cmd('status')).ok,false);
 assert.deepEqual(f.disk.get(DURABLE_KEY),replacement);
 f.volatile.clear();await f.controller.expire();
 assert.equal((await f.cmd('status')).canRetryRevocation,false);
 assert.deepEqual(f.disk.get(DURABLE_KEY),replacement);
 assert.deepEqual(f.calls,['interactive','revoke']);
});
test('when temporary storage recovers first it carries the sign-out over a worker restart',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 f.saveFault('all');f.removeFault('all');f.offline(true);
 assert.equal((await f.cmd('signOut')).ok,false);
 f.saveFault('local');f.removeFault('local');await f.controller.expire();
 assert.deepEqual(Object.keys(f.volatile.get(VOLATILE_KEY)).sort(),minimalRetry);
 const w=f.worker();assert.equal((await w.boot()).code,'workspace-locked');
 f.saveFault(null);f.removeFault(null);await w.controller.expire();
 assert.ok(emptyRecord(f.volatile.get(VOLATILE_KEY)));
 assert.deepEqual(Object.keys(f.disk.get(DURABLE_KEY)).sort(),minimalRetry);
 assert.deepEqual(f.calls,['interactive','revoke']);
});

for(const remember of [true,false])for(const mode of ['active','locked','pending']){
 test('clock correction during a failed hard-expiry removal cannot recover '+mode+', Remember '+remember,async()=>{
  const f=fixture({lifetime:90000});await f.cmd('signIn',{remember});await f.boot();
  if(mode==='locked')await f.cmd('lock');
  if(mode==='pending'){f.pending(true);await f.cmd('signOut')}
  const n=f.calls.length;
  f.shift(90000);f.saveFault('all');f.removeFault('all');f.offline(true);
  await f.controller.expire();
  assert.equal(await f.session.acquireScope(),null);
  f.shift(-90000);f.saveFault(null);f.removeFault(null);
  const s=await f.cmd('status');assert.equal(s.status,'signed-out');
  assert.ok(!s.canRecheck&&!s.canRetryRevocation&&!s.accountLabel);
  assert.ok(emptyRecord(f.disk.get(DURABLE_KEY))&&emptyRecord(f.volatile.get(VOLATILE_KEY)));
  f.offline(false);
  const w=f.worker();await w.boot();
  assert.equal((await w.cmd('status')).status,'signed-out');assert.equal(f.calls.length,n);
 });
}

// Exit immediately after the failed operation. No status, alarm or repair
// runs in the original worker after the storage error.
for(const fault of ['local','all'])for(const op of ['lock','signIn','signOut','useLocal'])for(const browser of [false,true]){
 test('exit before recovery, '+fault+' storage unavailable, '+op+', browser exit '+browser,async()=>{
  const f=fixture();await f.cmd('signIn',{remember:true});await theme(f,await f.boot(),'forest');
  const prior=f.disk.get(DURABLE_KEY),logout=op==='signOut'||op==='useLocal';
  f.saveFault(fault);f.removeFault(fault);f.offline(true);
  assert.deepEqual(await f.cmd(op),{ok:false,notice:'storage-interrupted'});
  assert.deepEqual(f.disk.get(DURABLE_KEY),prior);
  const stop=f.stop(),n=f.reads.length;
  if(browser)f.volatile.clear();
  f.saveFault(null);f.removeFault(null);f.offline(false);
  const next=f.worker();assert.equal((await next.boot()).code,'workspace-locked');
  const s=await next.cmd('status');
  assert.equal(f.calls.includes('renew'),false);assert.ok(!s.accountLabel);
  assert.ok(!f.reads.slice(n).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
  assert.deepEqual(Object.keys(stop).sort(),['kind','schema','tag']);
  assert.equal(stop.kind,logout?'revoke':'locked');assert.equal(stop.schema,1);
  assert.match(stop.tag,/^[A-Za-z0-9_-]{43}$/);
  assert.ok(![prior.handle,prior.ledgerId,prior.subject].includes(stop.tag));
  assert.equal(f.stop(),null);
  if(logout){
   assert.ok(!s.canRecheck&&s.canRetryRevocation&&!s.remembered);
   assert.deepEqual(Object.keys(f.disk.get(DURABLE_KEY)).sort(),minimalRetry);
   assert.ok((await next.cmd('retryRevocation')).ok);assert.equal(f.server.size,0);
  }else{
   assert.equal(s.workspaceMode,'locked');assert.ok(s.remembered);
   assert.ok((await next.cmd('recheck')).ok);
   assert.deepEqual(f.calls,['interactive','interactive']);
   assert.equal((await next.boot()).state.theme.preset,'forest');
  }
 });
}
for(const op of ['lock','signOut'])test('restricted record survives repeated outages before '+op+' can be saved',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 f.saveFault('all');f.removeFault('all');f.offline(true);
 assert.equal((await f.cmd(op)).ok,false);
 const saved=f.stop();assert.ok(saved);
 for(let i=0;i<3;i++){
  f.volatile.clear();const w=f.worker();await w.boot();
  assert.equal((await w.cmd('status')).notice,'storage-interrupted');
  assert.deepEqual(f.stop(),saved);assert.ok(!f.calls.includes('renew'));
 }
 f.saveFault(null);f.removeFault(null);f.stopFault('clear');
 const w=f.worker();await w.boot();
 assert.equal(f.disk.get(DURABLE_KEY).kind,saved.kind);
 assert.deepEqual(f.stop(),saved);assert.equal(await w.session.acquireScope(),null);
 f.stopFault(null);await w.cmd('status');assert.equal(f.stop(),null);
});
test('an unreadable or unrecognized interruption cannot silently renew or rewrite a grant',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 const prior=f.disk.get(DURABLE_KEY);f.volatile.clear();
 for(const value of [null,{schema:2,kind:'locked',tag:prior.handle},{schema:1,kind:'active',tag:prior.handle},{schema:1,kind:'revoke',tag:prior.handle,extra:true}]){
  f.stopFault(value?null:'read');f.setStop(value);
  const w=f.worker();assert.equal((await w.boot()).code,'workspace-locked');
  assert.ok(!(await w.cmd('status')).ok);assert.equal(await w.session.acquireScope(),null);
  assert.deepEqual(f.disk.get(DURABLE_KEY),prior);assert.deepEqual(f.stop(),value);
  assert.deepEqual(f.calls,['interactive']);
 }
 f.setStop(null);assert.ok((await f.worker().boot()).ok);
});
test('a failed interruption write leaves the live worker closed and warns the operator',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 f.saveFault('all');f.removeFault('all');f.stopFault('write');f.offline(true);
 assert.deepEqual(await f.cmd('signOut'),{ok:false,notice:'storage-interrupted'});
 assert.equal(f.stop()?.kind,'locked');assert.equal(await f.session.acquireScope(),null);
 assert.equal((await f.cmd('status')).notice,'storage-interrupted');
 f.stopFault(null);await f.controller.expire();assert.equal(f.stop()?.kind,'revoke');
 f.saveFault(null);f.removeFault(null);await f.controller.expire();
 assert.equal(f.stop(),null);assert.equal(f.disk.get(DURABLE_KEY).kind,'revoke');assert.deepEqual(f.calls,['interactive','revoke']);
});
test('a restriction for one grant cannot block or revoke another login',async()=>{
 const a=fixture();await a.cmd('signIn',{remember:true});await a.boot();
 a.saveFault('all');a.removeFault('all');a.offline(true);await a.cmd('signOut');
 assert.ok(a.stop());
 const b=fixture();b.choose('user_B');await b.cmd('signIn',{remember:true});await b.boot();
 b.setStop(a.stop());b.volatile.clear();
 const w=b.worker();assert.ok((await w.boot()).ok);assert.equal((await w.cmd('status')).accountLabel,'user_b@example.test');
 assert.deepEqual(b.calls,['interactive','renew']);assert.equal(b.stop()?.kind,'locked');assert.notDeepEqual(b.stop(),a.stop());
});
test('a hard expiry survives failed removal, browser exit and clock correction',async()=>{
 const f=fixture({lifetime:60000});await f.cmd('signIn',{remember:true});await f.boot();
 f.advance(60000);f.saveFault('all');f.removeFault('all');await f.controller.expire();
 f.volatile.clear();f.shift(-60000);f.saveFault(null);f.removeFault(null);
 const w=f.worker();await w.boot();
 assert.equal((await w.cmd('status')).status,'signed-out');assert.equal(f.stop(),null);
 assert.ok(emptyRecord(f.disk.get(DURABLE_KEY)));assert.deepEqual(f.calls,['interactive']);
});

// Exercise independent refusals of three writes and two removals with and
// without network access. A switch with a working selection is a separate
// interactive flow, so only interrupt it at the initial selection here.
for(const exit of ['before','after'])for(const op of ['lock','signIn','signOut','useLocal']){
 test('partial storage recovery matrix, exit '+exit+' repair during '+op,async()=>{
  let count=0;
  for(const remember of [false,true])for(const offline of [false,true])for(let mask=0;mask<32;mask++){
   if(op==='signIn'&&!(mask&1))continue;
   const f=fixture();assert.ok((await f.cmd('signIn',{remember})).ok);await f.boot();
   f.offline(offline);
   f.saveFault(new Set([WORKSPACE_SELECTION_KEY,DURABLE_KEY,VOLATILE_KEY].filter((_,i)=>mask&(1<<i))));
   f.removeFault(new Set([DURABLE_KEY,VOLATILE_KEY].filter((_,i)=>mask&(8<<i))));
   await f.cmd(op);
   if(exit==='before')f.volatile.clear();
   f.saveFault(null);f.removeFault(null);f.offline(false);
   if(exit==='after'){await f.controller.expire();await f.cmd('status');f.volatile.clear()}
   const w=f.worker();await w.boot();const s=await w.cmd('status');
   const context=JSON.stringify({remember,offline,mask});
   assert.ok(!s.accountLabel&&!f.calls.includes('renew'),context);
   assert.equal(await w.session.acquireScope(),null,context);
   if(!remember)assert.ok(!s.remembered,context);
   count++;
  }
  assert.equal(count,op==='signIn'?64:128);
 });
}

for(const remember of [false,true])for(const op of ['lock','signIn','signOut','useLocal']){
 test('no storage accepts '+op+' until local retry, Remember '+remember,async()=>{
  const f=fixture(),logout=['signOut','useLocal'].includes(op);
  await f.cmd('signIn',{remember});await theme(f,await f.boot(),'forest');
  f.saveFault('all');f.removeFault('all');f.stopFault('write');f.offline(true);
  assert.deepEqual(await f.cmd(op),{ok:false,notice:'storage-interrupted'});
  const calls=[...f.calls],s=await f.cmd('status');
  assert.equal(s.pendingSave,logout?'signOut':'lock');assert.equal(s.backupSaved,!logout);if(logout)assert.ok(s.lockProtected);
  assert.ok(!s.canRecheck&&!s.canSignIn&&!s.accountLabel&&!s.switchOffered);
  assert.equal(await f.session.acquireScope(),null);
  assert.deepEqual(await f.cmd('retryStorage',{},false),{ok:false,notice:'storage-interrupted'});
  assert.equal((await f.cmd('recheck')).ok,false);
  assert.equal((await f.cmd('signIn')).ok,false);
  assert.deepEqual(f.calls,calls);
  f.stopFault(null);await f.controller.expire();
  const protectedState=await f.cmd('status');
  assert.equal(protectedState.pendingSave,s.pendingSave);assert.equal(protectedState.backupSaved,true);
  assert.equal(f.stop()?.kind,logout?'revoke':'locked');
  const before=f.notifications.length;
  f.saveFault(null);f.removeFault(null);
  const retry=await f.rawCmd('retryStorage',{actionRevision:protectedState.actionRevision},false);
  assert.ok(retry.ok);assert.ok(f.notifications.length>before);
  assert.equal((await f.rawCmd('retryStorage',{actionRevision:protectedState.actionRevision})).notice,'state-changed');
  const repaired=await f.cmd('status');
  assert.ok(!repaired.pendingSave&&!repaired.accountLabel);assert.equal(f.stop(),null);
  assert.equal(repaired.notice,logout?'revocation-pending':'verification-required');
  assert.equal(repaired.canRecheck,!logout);assert.equal(repaired.canRetryRevocation,logout);
  assert.equal(repaired.remembered,remember&&!logout);assert.deepEqual(f.calls,calls);
  if(!logout&&!remember)assert.ok(emptyRecord(f.disk.get(DURABLE_KEY)));
  f.offline(false);
  if(logout)assert.ok((await f.cmd('retryRevocation')).ok);
  else {assert.ok((await f.cmd('recheck')).ok);assert.equal((await f.boot()).state.theme.preset,'forest')}
 });
}
for(const browser of [false,true])for(const op of ['lock','signOut']){
 test('restart while all writes still fail skips renewal and requires proof, '+op+', browser exit '+browser,async()=>{
  const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
  f.saveFault('all');f.removeFault('all');f.stopFault('write');f.offline(true);
  await f.cmd(op);assert.equal(f.stop()?.kind,'locked');
  f.offline(false);if(browser)f.volatile.clear();
  const w=f.worker(),n=f.reads.length;
  assert.equal((await w.boot()).code,'workspace-locked');
  assert.ok(!f.calls.includes('renew'));assert.ok(!f.reads.slice(n).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
  const s=await w.cmd('status');assert.equal(s.pendingSave,'lock');assert.equal(s.backupSaved,true);
  assert.ok(!s.canRecheck&&!s.accountLabel&&!s.canRetryRevocation);
  f.saveFault(null);f.removeFault(null);f.stopFault(null);
  const recovered=await w.cmd('status');
  assert.ok(!recovered.pendingSave&&recovered.canRecheck);assert.equal(recovered.workspaceMode,'locked');
  assert.equal(recovered.notice,'verification-required');
  f.volatile.clear();const next=f.worker();assert.equal((await next.boot()).code,'workspace-locked');
  assert.equal((await next.cmd('status')).workspaceMode,'locked');assert.ok(!f.calls.includes('renew'));
 });
}
for(const remember of [true,false])test('a refused session write before renewal keeps consent and requires fresh proof, Remember '+remember,async()=>{
 const f=fixture();await f.cmd('signIn',{remember});await theme(f,await f.boot(),'forest');
 const old=await f.cmd('status');assert.ok((await f.close()).ok);
 f.saveFault(VOLATILE_KEY);
 const w=f.worker();assert.equal((await w.boot()).code,'workspace-locked');
 assert.equal(await w.session.acquireScope(),null);assert.deepEqual(f.calls,['interactive']);
 assert.equal((await w.rawCmd('retryStorage',{actionRevision:old.actionRevision})).notice,'state-changed');
 assert.equal((await w.cmd('retryStorage',{kind:'active'})).notice,'invalid');
 if(remember)assert.equal(f.disk.get(DURABLE_KEY).kind,'locked');
 else {assert.ok(emptyRecord(f.disk.get(DURABLE_KEY)));assert.equal(f.stop()?.kind,'locked')}
 f.saveFault(null);
 const s=await w.cmd('status');
 assert.ok(!s.pendingSave&&!s.accountLabel&&s.canRecheck);
 assert.equal(s.remembered,remember);assert.equal(s.workspaceMode,'locked');
 assert.ok((await w.cmd('recheck')).ok);assert.equal((await w.boot()).state.theme.preset,'forest');
 assert.deepEqual(f.calls,['interactive','interactive']);
});

for(const op of ['lock','signOut'])for(const remember of [false,true]){
 test('a still-open desktop can '+op+' after the worker stops, Remember '+remember,async()=>{
  const f=fixture();await f.cmd('signIn',{remember});const initial=await f.boot();
  const seen=await f.cmd('status'),w=f.worker();
  // The original action revision cannot cross a worker boundary.
  assert.equal((await w.rawCmd(op,{actionRevision:seen.actionRevision})).notice,'state-changed');
  const now=await w.cmd('status');
  assert.equal(now.workspaceEpoch,initial.workspace.epoch);
  assert.equal(now.status,'verification-required');assert.ok(!now.accountLabel);
  assert.ok((await w.rawCmd(op,{actionRevision:now.actionRevision})).ok);
  const next=f.worker();
  assert.equal((await next.boot()).code,'workspace-locked');
  assert.equal((await next.cmd('status')).status,op==='lock'?'verification-required':'signed-out');
  assert.deepEqual(f.calls,op==='lock'?['interactive']:['interactive','revoke']);
 });
}

for(const remember of [false,true])for(const browser of [false,true]){
 test('last clean document close controls restoration, Remember '+remember+', browser exit '+browser,async()=>{
  const f=fixture();assert.ok((await f.cmd('signIn',{remember})).ok);
  const a=await f.boot('popup'),b=await f.boot('full');
  assert.ok(a.ok&&b.ok);assert.equal(a.workspace.epoch,b.workspace.epoch);
  const marker=f.stop();assert.equal(marker.kind,'locked');
  assert.deepEqual(Object.keys(marker).sort(),['kind','schema','tag']);
  assert.ok(!(await f.close('other')).ok);assert.ok(!(await f.close('popup','other')).ok);
  assert.ok((await f.close('popup')).ok);assert.deepEqual(f.stop(),marker);
  assert.ok(!(await f.close('popup')).ok);
  assert.ok((await f.close('full')).ok);assert.equal(f.stop(),null);
  // A warm reopen must protect the workspace again, without a provider trip.
  assert.ok((await f.boot('third')).ok);assert.deepEqual(f.calls,['interactive']);
  assert.deepEqual(f.stop(),marker);assert.ok(!(await f.close('full')).ok);
  assert.ok((await f.close('third')).ok);assert.equal(f.stop(),null);
  if(browser)f.volatile.clear();
  const w=f.worker(),boot=await w.boot();
  assert.equal(boot.ok,remember||!browser);
  if(boot.ok){assert.equal(f.stop()?.kind,'locked');assert.deepEqual(f.calls,['interactive','renew'])}
  else assert.deepEqual(f.calls,['interactive']);
 });
}
for(const remember of [false,true])for(const failure of ['lost','write','late','overlap']){
 test('uncertain close never counts as clean, '+failure+', Remember '+remember,async()=>{
  const f=fixture();await f.cmd('signIn',{remember});const page=await f.boot('first');
  const marker=f.stop();
  if(failure==='write'){
   f.stopFault('clear');assert.equal((await f.close('first')).ok,false);f.stopFault(null);
  }else if(failure==='late'){
   const stale=f.worker();
   assert.equal((await stale.close('first',page.workspace.epoch)).ok,false);
  }else if(failure==='overlap'){
   const [close,boot]=await Promise.all([f.close('first',page.workspace.epoch),f.boot('next')]);
   assert.ok(close.ok&&boot.ok);
  }
  assert.deepEqual(f.stop(),marker);
  const w=f.worker(),n=f.reads.length;
  assert.equal((await w.boot()).code,'workspace-locked');assert.equal(await w.session.acquireScope(),null);
  assert.deepEqual(f.calls,['interactive']);assert.ok(!f.reads.slice(n).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
  const state=await w.cmd('status');assert.ok(state.canRecheck&&!state.accountLabel);
  assert.equal(state.workspaceMode,'locked');assert.equal(state.remembered,remember);
  assert.ok((await w.cmd('recheck')).ok);assert.equal((await w.cmd('status')).remembered,remember);
  assert.deepEqual(f.calls,['interactive','interactive']);
 });
}
async function freshToolbarSignIn(f,remember){
 const {actionRevision}=await f.cmd('status');
 return f.controller.run({channel:ACCOUNT_CHANNEL,op:'signIn',actionRevision,remember},{toolbar:true});
}
for(const remember of [false,true]){
 test('completed toolbar sign-in with no waiting view can renew after worker idle, Remember '+remember,async()=>{
  const f=fixture({noDesktopViews:async()=>true});
  assert.ok((await freshToolbarSignIn(f,remember)).ok);
  assert.equal(f.stop(),null);
  const next=f.worker();
  assert.ok((await next.boot()).ok);
  assert.equal((await next.cmd('status')).remembered,remember);
  assert.deepEqual(f.calls,['interactive','renew']);
  assert.equal(f.stop()?.kind,'locked');
  // A display has now been issued. Losing it must not reopen it.
  assert.equal((await f.worker().boot()).code,'workspace-locked');
  assert.deepEqual(f.calls,['interactive','renew']);
 });
}
for(const reason of ['visible','unknown','clear failed','full view']){
 test('toolbar completion keeps protection for '+reason,async()=>{
  const f=fixture({noDesktopViews:async()=>{
   if(reason==='unknown')throw Error('Inventory unavailable');
   return reason!=='visible';
  }});
  if(reason==='clear failed')f.stopFault('clear');
  const result=reason==='full view'?await f.cmd('signIn',{remember:true}):await freshToolbarSignIn(f,true);
  assert.ok(result.ok);
  f.stopFault(null);
  assert.equal(f.stop()?.kind,'locked');
  assert.equal((await f.worker().boot()).code,'workspace-locked');
  assert.deepEqual(f.calls,['interactive']);
 });
}
test('renderer cannot claim toolbar provenance and a switch cannot release a displayed view',async()=>{
 const f=fixture({noDesktopViews:async()=>true});
 assert.equal((await f.cmd('signIn',{remember:true,toolbar:true})).notice,'invalid');
 assert.ok((await f.cmd('signIn',{remember:true})).ok);
 assert.ok((await f.boot()).ok);
 f.choose('user_B');
 assert.ok((await freshToolbarSignIn(f,true)).ok);
 assert.equal(f.stop()?.kind,'locked');
 assert.equal((await f.worker().boot()).code,'workspace-locked');
 assert.ok(!f.calls.includes('renew'));
});

test('initial lock must commit before private hydration and after every warm reopen',async()=>{
 const f=fixture();f.stopFault('write');
 assert.equal((await f.cmd('signIn',{remember:true})).ok,false);
 assert.equal(await f.session.acquireScope(),null);
 assert.ok(!f.reads.some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
 assert.ok(!(await f.cmd('status')).accountLabel);
 f.stopFault(null);assert.ok((await f.cmd('signIn',{remember:true})).ok);
 assert.ok((await f.boot()).ok);assert.ok((await f.close()).ok);
 f.stopFault('write');const denied=await f.boot('blocked');
 assert.equal(denied.ok,false);assert.ok(!denied.state);assert.equal(await f.session.acquireScope(),null);
 assert.ok(!(await f.cmd('status')).accountLabel);
});
test('close acknowledgments cannot clear a pending stop or a replacement account',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});const a=await f.boot('first');
 f.choose('user_B');await f.cmd('signIn',{remember:true});const b=await f.boot('second');
 const current=f.stop();assert.equal((await f.close('first',a.workspace.epoch)).ok,false);
 assert.ok(!(await f.close('first',b.workspace.epoch)).ok);
 assert.ok(!(await f.rawCmd('closeView',{workspaceEpoch:b.workspace.epoch,documentId:'second'})).ok);
 assert.deepEqual(f.stop(),current);
 f.offline(true);f.saveFault('all');f.removeFault('all');f.stopFault('write');
 await f.cmd('signOut');assert.ok(!(await f.close('second',b.workspace.epoch)).ok);
 assert.deepEqual(f.stop(),current);
 f.saveFault(null);f.removeFault(null);f.stopFault(null);f.offline(false);
 const w=f.worker();assert.equal((await w.boot()).code,'workspace-locked');assert.ok(!f.calls.includes('renew'));
});
test('interrupted reconnect protects a later unsaved sign-out without guessing a revocation',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();assert.ok((await f.close()).ok);
 assert.equal(f.stop(),null);
 f.offline(true);const w=f.worker();
 assert.equal((await w.boot()).code,'workspace-locked');
 const reconnect=await w.cmd('status');
 assert.equal(reconnect.workspaceMode,'account');assert.equal(reconnect.notice,'restore-unavailable');
 assert.equal(f.stop()?.kind,'locked');
 f.saveFault('all');f.removeFault('all');f.stopFault('write');
 assert.equal((await w.cmd('signOut')).ok,false);
 f.saveFault(null);f.removeFault(null);f.stopFault(null);f.offline(false);f.volatile.clear();
 const next=f.worker(),n=f.calls.length;
 assert.equal((await next.boot()).code,'workspace-locked');assert.equal(f.calls.length,n);
 assert.equal((await next.cmd('status')).workspaceMode,'locked');
});

test('closed and unregistered views cannot change a warm account desktop',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});const a=await f.boot('first');
 const change=id=>f.controller.workspace({type:'theme',workspaceEpoch:a.workspace.epoch,patch:{preset:'forest'}},id);
 assert.ok(!(await change('unknown')).ok);
 assert.ok((await f.close('first')).ok);
 assert.ok(!(await change('first')).ok);
 assert.equal(f.stop(),null);
 assert.equal((await f.boot('new')).state.theme.preset,'harbor');
 assert.ok((await change('new')).ok);
 assert.equal((await f.boot('new')).state.theme.preset,'forest');
});

// Run the critical failure timing in ordinary branch CI, even when the
// separate checkout needed for the paired release suite is unavailable.
for(const remember of [false,true])for(const browser of [false,true])for(const op of ['lock','signOut']){
 test('writes recover before the next boot, '+op+', browser exit '+browser+', Remember '+remember,async()=>{
  const f=fixture();assert.ok((await f.cmd('signIn',{remember})).ok);
  const popup=await f.boot('popup'),full=await f.boot('full');
  assert.ok(popup.ok&&full.ok);
  assert.ok((await f.close('popup')).ok);
  assert.ok((await theme(f,full,'forest')).ok);
  f.saveFault('all');f.removeFault('all');f.stopFault('write');f.offline(true);
  assert.deepEqual(await f.cmd(op),{ok:false,notice:'storage-interrupted'});
  // No status, cleanup or retry between the failed stop and worker loss.
  const calls=[...f.calls],reads=f.reads.length;
  if(browser)f.volatile.clear();
  f.saveFault(null);f.removeFault(null);f.stopFault(null);f.offline(false);
  const w=f.worker();
  const [a,b]=await Promise.all([w.boot('full'),w.boot('popup')]);
  assert.ok(!a.ok&&!b.ok&&!a.state&&!b.state);
  const state=await w.cmd('status');
  assert.ok(!state.accountLabel&&!state.canRetryRevocation);
  assert.equal(state.status,browser&&!remember?'signed-out':'verification-required');
  assert.equal(state.canRecheck,!browser||remember);
  assert.ok(!f.reads.slice(reads).some(k=>k.startsWith(ACCOUNT_STATE_PREFIX)));
  assert.deepEqual(f.calls,calls);
  assert.equal(await w.session.acquireScope(),null);
  // Re-enter only after an explicit action. The stored theme must survive.
  assert.ok((await w.cmd(state.canRecheck?'recheck':'signIn')).ok);
  assert.deepEqual(f.calls.slice(calls.length),['interactive']);
  assert.equal((await w.boot('fresh')).state.theme.preset,'forest');
 });
}
