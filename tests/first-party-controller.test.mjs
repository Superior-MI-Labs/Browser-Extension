import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {registry} from '../extension/catalog.js';
import {createAuthority,STATE_KEY} from '../extension/engine/authority.js';
import {createWorkspaceRouter,WORKSPACE_SELECTION_KEY,ACCOUNT_STATE_PREFIX} from '../extension/engine/workspace-router.js';
import {createFirstPartySession,DURABLE_KEY,VOLATILE_KEY} from '../qualification/first-party-desktop/session.js';
import {createFirstPartyController,ACCOUNT_CHANNEL} from '../qualification/first-party-desktop/controller.js';
import {ORIGIN,PROTOCOL,fault} from '../qualification/first-party-desktop/client.js';
function fixture(){
 const disk=new Map(),volatile=new Map(),server=new Map(),calls=[],alarms=[],reads=[];
 let now=1700000000000,subject='user_A',offline=false,pending=false,permission=true,block=null,wrongSubject=false,saveFault=null,refuse=false;
 const repo=(m,k)=>({load:async()=>{reads.push(k);return structuredClone(m.get(k))},save:async v=>{if(saveFault===k)throw Error('storage fault');m.set(k,structuredClone(v))}});
 const client={
  signIn:async({remember})=>{calls.push('interactive');if(offline)throw fault('unavailable');const handle=randomBytes(32).toString('base64url'),r={protocol:PROTOCOL,issuer:ORIGIN,subject,email:subject.toLowerCase()+"@example.test",handle,remember,expiresAt:now+300000,idleExpiresAt:now+86400000,absoluteExpiresAt:now+604800000};server.set(handle,r);if(block)await block;return {...r,expiresAt:now+120000,confirmation:true}},
  accept:async h=>{const r=server.get(h);if(refuse||!r)throw fault('denied');return r},
  renew:async h=>{calls.push('renew');if(offline)throw fault('unavailable');const r=server.get(h);if(!r)throw fault('denied');return {...r,subject:wrongSubject?'user_B':r.subject,expiresAt:now+300000,idleExpiresAt:Math.min(now+86400000,r.absoluteExpiresAt)}},
  revoke:async h=>{calls.push('revoke');if(offline)throw fault('unavailable');if(pending)return {revoked:true,providerRevoked:false};server.delete(h);return {revoked:true,providerRevoked:true}}
 };
 const worker=()=>{
  const session=createFirstPartySession({client,durable:repo(disk,DURABLE_KEY),volatile:repo(volatile,VOLATILE_KEY),now:()=>now,hasPermission:async()=>permission,onExpiry:async v=>alarms.push(v)});
  const router=createWorkspaceRouter({selectionRepository:repo(disk,WORKSPACE_SELECTION_KEY),localRepository:repo(disk,STATE_KEY),accountRepository:k=>repo(disk,k),accountSession:session,makeAuthority:({repository,access,mode})=>createAuthority({registry,repository,access,mode,readGrants:async()=>({permissions:['storage'],origins:[]})})});
  const notifications=[];
  const controller=createFirstPartyController({session,router,hasPermission:async()=>permission,notify:()=>notifications.push(true)});
  const rawCmd=(op,fields={},full=true)=>controller.run({channel:ACCOUNT_CHANNEL,op,...fields},{full});
  const cmd=async(op,fields={},full=true)=>op==='status'?rawCmd(op,fields,full):
   rawCmd(op,{actionRevision:(await rawCmd('status')).actionRevision,...fields},full);
  return {session,router,controller,notifications,rawCmd,cmd,boot:async()=>{await controller.restoreForBoot();return router.run({type:'boot'})}};
 };
 return {refuse:v=>refuse=v,disk,volatile,server,calls,alarms,reads,worker,advance:v=>now+=v,choose:v=>subject=v,offline:v=>offline=v,pending:v=>pending=v,permission:v=>permission=v,block:v=>block=v,wrongSubject:v=>wrongSubject=v,saveFault:v=>saveFault=v,...worker()};
}
const theme=(w,b,preset)=>w.router.run({type:'theme',workspaceEpoch:b.workspace.epoch,patch:{preset}});
test('actual first-party controller and router: one remembered grant, A/B/A, lock and stale scope fencing',async()=>{
 const f=fixture();assert.equal((await f.cmd('signOut')).ok,false);
 assert.equal((await f.cmd('signIn',{remember:true},false)).notice,'open-full');
 assert.equal((await f.cmd('signIn',{subject:'user_B'})).notice,'invalid');
 assert.ok((await f.cmd('signIn',{remember:true})).ok);const a=await f.boot();
 assert.equal((await f.cmd('status')).status,'signed-in');assert.equal((await f.cmd('status')).remembered,true);
 assert.ok((await theme(f,a,'forest')).ok);
 assert.ok((await f.cmd('lock')).ok);assert.equal(f.disk.get(WORKSPACE_SELECTION_KEY).mode,'locked');
 const lock=f.worker();assert.equal((await lock.boot()).code,'workspace-locked');assert.deepEqual(f.calls,['interactive']);
 assert.ok((await lock.cmd('recheck')).ok);assert.equal((await lock.boot()).state.theme.preset,'forest');
 assert.equal((await lock.cmd('signIn')).notice,'same-account');
 assert.equal((await lock.boot()).code,'workspace-locked');assert.ok((await lock.cmd('recheck')).ok);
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
 for(const fullRestart of [false,true]){
  if(fullRestart)f.volatile.clear();const next=f.worker(),n=f.calls.length;
  assert.equal((await next.cmd('status')).status,'verification-required');assert.equal(f.calls.length,n);
  const [a,b]=await Promise.all([next.boot(),next.boot()]);assert.equal(a.state.theme.preset,'forest');assert.equal(b.state.theme.preset,'forest');assert.deepEqual(f.calls.slice(n),['renew']);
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
test('same-account selection keeps A locked and offers explicit same-account recovery',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await theme(f,await f.boot(),'forest');
 assert.equal((await f.cmd('signIn')).notice,'same-account');
 assert.equal((await f.cmd('status')).status,'verification-required');
 assert.equal((await f.boot()).code,'workspace-locked');
 assert.equal((await f.cmd('signIn')).notice,'same-account');
 assert.ok((await f.cmd('recheck')).ok);
 assert.equal((await f.cmd('status')).status,'signed-in');
 assert.equal((await f.boot()).state.theme.preset,'forest');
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
 for(const op of ['signOut','lock','useLocal','signIn','recheck','restore','retryRevocation','cancel']){
  assert.deepEqual(await f.rawCmd(op,{actionRevision:old.actionRevision}),{ok:false,notice:'state-changed'});
 }
 assert.deepEqual(await f.rawCmd('signOut'),{ok:false,notice:'state-changed'});
 assert.equal((await f.cmd('status')).accountLabel,'user_b@example.test');assert.equal(f.calls.length,n);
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
 assert.deepEqual(await w.cmd('recheck'),{ok:false,notice:'unlock-denied'}); // B cannot unlock A
 const locked=await w.cmd('status');
 assert.equal(locked.notice,'unlock-denied');assert.equal(locked.accountLabel,undefined);
 assert.ok(locked.canRecheck&&locked.canSignIn&&locked.canSignOut);
 assert.equal((await w.boot()).code,'workspace-locked');
 f.choose('user_A');assert.ok((await w.cmd('recheck')).ok);
 assert.ok(!f.calls.includes('renew'));assert.equal(f.calls.at(-1),'interactive');
 assert.ok((await w.cmd('status')).remembered);
 assert.equal((await w.boot()).state.theme.preset,'forest');
});

test('cancelled switch ignores late candidate, retains locked A and permits sign-out without unlock',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 const old=f.disk.get(DURABLE_KEY);let finish;f.block(new Promise(r=>finish=r));
 f.choose('user_B');const login=f.cmd('signIn');
 while(f.calls.filter(x=>x==='interactive').length<2)await new Promise(r=>setTimeout(r,1));
 assert.equal((await f.router.run({type:'boot'})).code,'workspace-locked');
 assert.ok((await f.cmd('cancel')).ok);assert.equal((await f.cmd('status')).canSignOut,true);
 assert.deepEqual(f.disk.get(DURABLE_KEY),old);
 assert.ok((await f.cmd('signOut')).ok);finish();assert.equal((await login).notice,'cancelled');
 assert.equal((await f.cmd('status')).status,'signed-out');
 assert.equal((await f.worker().boot()).code,'workspace-locked');assert.equal(f.server.size,0);
});

test('ordinary lease expires consistently across sleeping and running workers, no automatic manual unlock',async()=>{
 for(const restart of [false,true]){
  const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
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
