// Integrate the real controller, session core, router, remembered preference,
// and desktop authority with an offline, synthetic provider. No live authority.
import test from 'node:test';
import assert from 'node:assert/strict';
import {registry} from '../extension/catalog.js';
import {createAuthority,STATE_KEY} from '../extension/engine/authority.js';
import {createWorkspaceRouter,WORKSPACE_SELECTION_KEY,ACCOUNT_STATE_PREFIX} from '../extension/engine/workspace-router.js';
import {createPersonalAccountSession} from '../qualification/personal-session.js';
import {createAccountController,ACCOUNT_CHANNEL} from '../qualification/personal-desktop/controller.js';
import {createRememberedAccount,REMEMBERED_KEY,AUTO_ATTEMPT_KEY,REMEMBER_MS} from '../qualification/personal-desktop/remembered.js';
import {validWorkspaceRequest,workspaceOperationAllowed} from '../extension/engine/permissions.js';
const issuer='https://identity.example.invalid',token='fixture.header.signature';
const receipt=subject=>({version:1,status:'ok',authenticated:true,issuer,subject,deviceEnrolled:false,browserBridge:'not-connected'});
const names=record=>[...record.keys()].filter(k=>k.startsWith(ACCOUNT_STATE_PREFIX));
function fixture(){
 const local=new Map(),volatile=new Map(),operations=[],accesses=[];
 let subject='user_a',now=1700000000000,allow=true,offline=false,failRemember=false,failSessionCleanup=false;
 const repo=(map,key)=>({load:async()=>{accesses.push(['read',key]);return structuredClone(map.get(key));},save:async v=>{accesses.push(['write',key]);if(key===REMEMBERED_KEY&&failRemember)throw Error('preference unavailable');map.set(key,structuredClone(v));}});
 const newWorker=()=>{
  const session=createPersonalAccountSession({issuer,now:()=>now,hasPermission:async()=>allow,
   storage:{get:async key=>({[key]:structuredClone(volatile.get(key))}),set:async v=>{for(const [k,x] of Object.entries(v)){if(failSessionCleanup&&x?.invalidated===true)throw Error('write unavailable');volatile.set(k,structuredClone(x));}},remove:async k=>{if(failSessionCleanup&&k==='smi.account.personal-session.v2')throw Error('remove unavailable');volatile.delete(k);}},
   authenticate:async({interactive})=>{operations.push(interactive?'interactive':'silent');if(offline)throw Error('offline');return {accessToken:token,expiresAt:now+300000,result:receipt(subject)};},
   verify:async()=>{operations.push('verify');if(offline)throw Error('offline');return receipt(subject);}
  });
  const router=createWorkspaceRouter({selectionRepository:repo(local,WORKSPACE_SELECTION_KEY),localRepository:repo(local,STATE_KEY),accountRepository:key=>repo(local,key),accountSession:session,
   makeAuthority:({repository,access,mode})=>createAuthority({registry,repository,access,mode,readGrants:async()=>({permissions:['storage'],origins:[]})})});
  const remembered=createRememberedAccount({repository:repo(local,REMEMBERED_KEY),attempts:{load:async()=>volatile.get(AUTO_ATTEMPT_KEY),mark:async()=>volatile.set(AUTO_ATTEMPT_KEY,true),reset:async()=>volatile.delete(AUTO_ATTEMPT_KEY)},now:()=>now});
  const controller=createAccountController({router,session,remembered});
  const cmd=(op,fields={})=>controller.run({channel:ACCOUNT_CHANNEL,op,...fields},{full:true});
  const boot=async()=>{await controller.restoreForBoot();return router.run({type:'boot'});};
  return {session,router,remembered,controller,cmd,boot};
 };
 return {newWorker,local,volatile,operations,accesses,choose:v=>subject=v,advance:v=>now+=v,revoke:()=>allow=false,offline:()=>offline=true,failRemember:()=>failRemember=true,failSessionCleanup:()=>failSessionCleanup=true,...newWorker()};
}
const theme=(f,boot,preset)=>f.router.run({type:'theme',workspaceEpoch:boot.workspace.epoch,patch:{preset}});
test('a credential is not a signed-in desktop until the routed workspace attaches; signed-out cannot sign out',async()=>{
 const f=fixture();assert.equal((await f.cmd('signOut')).ok,false);
 assert.ok((await f.router.beginAccount()).ok);await f.session.signIn();
 assert.equal((await f.cmd('status')).status,'verification-required');
 assert.equal((await f.router.run({type:'boot'})).code,'workspace-locked');
 assert.ok((await f.router.attachAccount()).ok);
 const status=await f.cmd('status');assert.equal(status.status,'signed-in');assert.equal(status.notice,'verified');
 assert.equal(JSON.stringify(status).includes('user_a'),false);
 assert.equal(JSON.stringify(status).includes(token),false);
 assert.ok((await f.cmd('signOut')).ok);assert.equal((await f.cmd('status')).status,'signed-out');
 assert.equal((await f.cmd('signOut')).ok,false);
});
test('worker restart automatically rechecks on desktop boot, never on status, and restores the exact account',async()=>{
 const f=fixture();assert.ok((await f.cmd('signIn')).ok);const a=await f.boot();await theme(f,a,'forest');
 const next=f.newWorker(),before=f.operations.length;
 assert.equal((await next.cmd('status')).status,'verification-required');assert.equal(f.operations.length,before);
 const [one,two]=await Promise.all([next.boot(),next.boot()]);
 assert.equal(one.state.theme.preset,'forest');assert.equal(two.state.theme.preset,'forest');
 assert.deepEqual(f.operations.slice(before),['verify']);
 assert.equal((await next.cmd('status')).status,'signed-in');
 assert.equal((await f.cmd('signOut')).ok,false); // old worker's workspace no longer current
});
test('remember opt-in restores via a fresh silent provider flow after full browser restart; no persistent credential',async()=>{
 const f=fixture();assert.ok((await f.cmd('signIn',{remember:true})).ok);const a=await f.boot();
 assert.ok((await theme(f,a,'forest')).ok);
 const saved=f.local.get(REMEMBERED_KEY);assert.equal(saved.partition,names(f.local)[0]);assert.equal(saved.expiresAt,1700000000000+REMEMBER_MS);
 assert.equal(JSON.stringify([...f.local]).includes(token),false);assert.equal(JSON.stringify([...f.local]).includes('user_a'),false);
 f.volatile.clear();const next=f.newWorker();assert.equal((await next.boot()).state.theme.preset,'forest');
 assert.deepEqual(f.operations,['interactive','silent']);assert.deepEqual(f.local.get(REMEMBERED_KEY),saved);
 assert.ok((await next.cmd('signOut')).ok);f.volatile.clear();const restart=f.newWorker();
 assert.equal((await restart.boot()).code,'workspace-locked');assert.equal(f.operations.length,2);
 assert.equal(await restart.remembered.read(),null);
});
test('silent provider returning the wrong account never reads or initializes its partition',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 f.volatile.clear();f.choose('user_b');const newWorker=f.newWorker();
 const n=f.accesses.length;assert.equal((await newWorker.boot()).code,'workspace-locked');
 assert.equal(names(f.local).length,1);
 assert.equal(f.accesses.slice(n).some(([,key])=>key.startsWith(ACCOUNT_STATE_PREFIX)),false);
 assert.equal((await newWorker.cmd('status')).status,'verification-required');
 assert.equal((await newWorker.cmd('status')).notice,'restore-mismatch');
 assert.equal(await newWorker.session.acquireScope(),null);
 // Each browser session gets at most one automatic retry, including across worker restart.
 await f.newWorker().boot();assert.deepEqual(f.operations,['interactive','silent']);
});
test('without opt-in, after bounded preference expiry, or with unavailable provider, account stays locked',async()=>{
 for(const kind of ['no-opt-in','expired','offline','revoked']){
  const f=fixture();await f.cmd('signIn',{remember:kind!=='no-opt-in'});await f.boot();f.volatile.clear();
  if(kind==='expired')f.advance(REMEMBER_MS);
  if(kind==='offline')f.offline();
  if(kind==='revoked')f.revoke();
  const next=f.newWorker();assert.equal((await next.boot()).code,'workspace-locked');
  assert.equal((await next.cmd('status')).status,['offline','revoked'].includes(kind)?'verification-required':'signed-out');
  assert.equal(f.operations.length,kind==='offline'?2:1);
  assert.equal((await next.cmd('useLocal')).ok,true);assert.equal((await next.boot()).workspace.mode,'local');
 }
});
test('same-account SSO is reported honestly, explicit switching isolates markers and invalidates the prior remember grant',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});const a=await f.boot();await theme(f,a,'forest');
 const reads=f.accesses.length;
 assert.deepEqual(await f.cmd('signIn'),{ok:false,notice:'same-account'});assert.equal((await f.cmd('status')).notice,'same-account');
 assert.equal((await f.boot()).code,'workspace-locked');
 assert.equal(await f.session.acquireScope(),null);
 assert.equal(f.accesses.slice(reads).some(([,key])=>key.startsWith(ACCOUNT_STATE_PREFIX)),false);
 assert.equal(await f.remembered.read(),null);
 f.choose('user_b');await f.cmd('signIn');const b=await f.boot();assert.equal(b.state.theme.preset,'harbor');await theme(f,b,'azure');
 f.choose('user_a');await f.cmd('signIn');assert.equal((await f.boot()).state.theme.preset,'forest');
 assert.equal(names(f.local).length,2);
});
test('Security Core workspace policy rejects renderer authority injection and denies account backup/local exit',()=>{
 for(const key of ['principal','subject','issuer','partition','storageKey','accountKey','scope','credential','accessToken','refreshToken']){
  assert.equal(validWorkspaceRequest({type:'boot',[key]:'injected'}),false);
 }
 assert.equal(validWorkspaceRequest({type:'boot'}),true);
 assert.equal(workspaceOperationAllowed('account','backup.export').ok,false);
 assert.equal(workspaceOperationAllowed('account','recovery.inspect').ok,false);
 assert.equal(workspaceOperationAllowed('account','session.exit').ok,false);
 assert.equal(workspaceOperationAllowed('account','session.pause').ok,false);
 assert.equal(workspaceOperationAllowed('account','session.resume').ok,true); // old paused account can recover
 assert.equal(workspaceOperationAllowed('local','session.enter').ok,true);
 assert.equal(workspaceOperationAllowed('other','boot').ok,false);
});

test('deliberate lock persists across worker restart and requires an explicit fresh verification',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});const a=await f.boot();await theme(f,a,'forest');
 assert.ok((await f.cmd('lock')).ok);
 assert.equal(f.local.get(WORKSPACE_SELECTION_KEY).mode,'locked');
 const next=f.newWorker();assert.equal((await next.boot()).code,'workspace-locked');
 assert.equal((await next.cmd('status')).status,'verification-required');
 assert.deepEqual(f.operations,['interactive']);
 assert.ok((await next.cmd('recheck')).ok);
 assert.equal((await next.boot()).state.theme.preset,'forest');
 assert.deepEqual(f.operations,['interactive','verify']);
});
test('durable signed-out marker prevents restoration even when both credential and remember cleanup fail',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 f.failRemember();f.failSessionCleanup();
 assert.equal((await f.cmd('signOut')).ok,false);
 assert.equal(f.local.get(WORKSPACE_SELECTION_KEY).mode,'signed-out');
 const restarted=f.newWorker();assert.equal((await restarted.boot()).code,'workspace-locked');
 assert.equal((await restarted.cmd('status')).status,'signed-out');
 assert.equal((await restarted.cmd('restore')).ok,false);
 assert.equal((await restarted.cmd('recheck')).ok,false);
 assert.deepEqual(f.operations,['interactive']);
});

test('account System app consumes the routed workspace mode and cannot expose guest actions or account backup',async()=>{
 const {createStore}=await import('../extension/engine/store.js');
 const {createAppContext}=await import('../extension/engine/app-context.js');
 const {commands}=await import('../extension/engine/commands.js');
 const f=fixture();await f.cmd('signIn');const boot=await f.boot();
 await f.router.run({type:'window',workspaceEpoch:boot.workspace.epoch,desktopId:'main',action:{type:'open',id:'system'},bounds:{w:800,h:600}});
 const api={runtime:{sendMessage:m=>f.router.run(m)},storage:{onChanged:{addListener(){},removeListener(){}}}};
 const store=await createStore(api,registry,null);
 const mounted=createAppContext({app:registry.get('system'),registry,store,desktopId:'main',bounds:()=>({w:800,h:600}),open:()=>{}});
 assert.equal(mounted.context.system.get().workspaceMode,'account');
 assert.equal(mounted.context.system.pause,undefined);assert.equal(mounted.context.system.exit,undefined);
 assert.equal(mounted.context.backup,undefined);
 assert.equal(commands(registry,store.enabled(),'pause',{workspaceMode:store.workspaceMode()}).length,0);
 assert.equal((await store.pause()).ok,false);
 assert.equal((await store.exportBackup()).ok,false);
 mounted.revoke();store.dispose();
});

test('failed silent restore can be explicitly forgotten without exposing the remembered desktop',async()=>{
 const f=fixture();await f.cmd('signIn',{remember:true});await f.boot();
 f.volatile.clear();f.offline();const next=f.newWorker();
 assert.equal((await next.boot()).code,'workspace-locked');
 const status=await next.cmd('status');
 assert.equal(status.notice,'restore-unavailable');assert.equal(status.canRecheck,false);
 assert.equal(status.canSignOut,true);assert.equal(status.status,'verification-required');
 assert.ok((await next.cmd('signOut')).ok);
 assert.equal((await next.cmd('status')).canSignOut,false);
 assert.equal((await next.cmd('signOut')).ok,false);
 assert.equal(await next.remembered.read(),null);
 assert.equal((await f.newWorker().boot()).code,'workspace-locked');
});
