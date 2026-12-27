import test from 'node:test';
import assert from 'node:assert/strict';
import {registry} from '../extension/catalog.js';
import {createAuthority,STATE_KEY} from '../extension/engine/authority.js';
import {createWorkspaceRouter,WORKSPACE_SELECTION_KEY,ACCOUNT_STATE_PREFIX,DEFAULT_LOCAL_EPOCH} from '../extension/engine/workspace-router.js';
import {createPersonalAccountSession} from '../qualification/account-session.js';
import {createStore} from '../extension/engine/store.js';
const issuer='https://identity.example.invalid';
const receipt=subject=>({version:1,status:'ok',authenticated:true,issuer,subject,deviceEnrolled:false,browserBridge:'not-connected'});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve}};
function harness({noAdapter=false}={}){
  const durable=new Map(),sessionData={},accesses=[];
  let selected='user_a',now=1000000,allowed=true,saveHook=null,loadHook=null,selectionFailure=false;
  const sessionOptions={issuer,now:()=>now,hasPermission:async()=>allowed,
    storage:{get:async key=>({[key]:structuredClone(sessionData[key])}),set:async v=>Object.assign(sessionData,structuredClone(v)),remove:async key=>{delete sessionData[key]}},
    authenticate:async()=>({accessToken:'fixture.header.signature',expiresAt:now+300000,result:receipt(selected)}),
    verify:async()=>receipt(selected)};
  const repo=key=>({
    async load(){accesses.push(['read',key]);await loadHook?.(key);return structuredClone(durable.get(key));},
    async save(value){accesses.push(['save',key]);await saveHook?.(key,value);if(key===WORKSPACE_SELECTION_KEY&&selectionFailure)throw Error('disk');durable.set(key,structuredClone(value));}
  });
  const createSession=()=>createPersonalAccountSession(sessionOptions);
  const makeRouter=(session=noAdapter?null:createSession())=>{
    const router=createWorkspaceRouter({selectionRepository:repo(WORKSPACE_SELECTION_KEY),localRepository:repo(STATE_KEY),accountRepository:repo,accountSession:session,
      makeAuthority:({repository,access,mode})=>createAuthority({registry,repository,access,mode,readGrants:async()=>({permissions:['storage'],origins:[]})})});
    return {router,session};
  };
  const instance=makeRouter();
  return {...instance,makeRouter,durable,accesses,choose:subject=>{selected=subject},advance:ms=>{now+=ms},revoke:()=>{allowed=false},
    blockSelection:value=>{selectionFailure=value},onSave:fn=>{saveHook=fn},onLoad:fn=>{loadHook=fn}};
}
const boot=(router,legacy)=>router.run({type:'boot',legacy});
const op=(router,workspace,type,fields={})=>router.run({type,workspaceEpoch:workspace.epoch,...fields});
async function enterLocal(f){
 const b=await boot(f.router);assert.ok(b.ok);assert.equal(b.workspace.mode,'local');
 assert.ok((await op(f.router,b.workspace,'session.enter',{mode:'local'})).ok);return b.workspace;
}
async function switchAccount(f,subject){
 f.choose(subject);assert.ok((await f.router.beginAccount()).ok);await f.session.signIn();
 assert.ok((await f.router.attachAccount()).ok);
 const b=await boot(f.router);assert.ok(b.ok);assert.equal(b.workspace.mode,'account');return b;
}
const personalKeys=f=>[...f.durable.keys()].filter(k=>k.startsWith(ACCOUNT_STATE_PREFIX));

test('storage-only worker retains original local namespace and rejects unavailable account activation',async()=>{
 const f=harness({noAdapter:true}),ticket=await enterLocal(f);
 assert.equal(ticket.epoch,DEFAULT_LOCAL_EPOCH);
 assert.ok((await op(f.router,ticket,'theme',{patch:{preset:'frost'}})).ok);
 assert.equal((await f.router.beginAccount()).ok,false);
 assert.equal((await boot(f.router)).state.theme.preset,'frost');
 assert.equal((await f.router.run({type:'theme',patch:{preset:'forest'}})).code,'workspace-changed');
 assert.equal((await op(f.router,ticket,'account.signIn',{subject:'user_a'})).ok,false);
 assert.equal(f.durable.has(WORKSPACE_SELECTION_KEY),false);
 assert.equal(personalKeys(f).length,0);
});

test('verified accounts never import local state, have separate durable partitions and fence old views',async()=>{
 const f=harness(),local=await enterLocal(f);
 await op(f.router,local,'theme',{patch:{preset:'frost'}});
 const a=await switchAccount(f,'user_a');
 assert.equal(a.state.theme.preset,'harbor');
 assert.equal(a.state.session.entryRequired,false);
 assert.equal((await op(f.router,local,'theme',{patch:{preset:'arcade'}})).code,'workspace-changed');
 assert.ok((await op(f.router,a.workspace,'theme',{patch:{preset:'forest'}})).ok);
 await op(f.router,a.workspace,'installation',{id:'lab',install:true});
 assert.ok((await op(f.router,a.workspace,'app.data',{id:'lab',value:{label:'Private A'}})).ok);
 assert.equal((await op(f.router,a.workspace,'backup.export')).ok,false);
 assert.equal((await op(f.router,a.workspace,'recovery.inspect')).ok,false);
 const b=await switchAccount(f,'user_b');
 assert.equal(b.state.theme.preset,'harbor');assert.equal(Object.keys(b.state.appData).length,0);
 assert.equal((await op(f.router,a.workspace,'read')).code,'workspace-changed');
 assert.ok((await op(f.router,b.workspace,'theme',{patch:{preset:'azure'}})).ok);
 const a2=await switchAccount(f,'user_a');
 assert.equal(a2.state.theme.preset,'forest');assert.equal(a2.state.appData.lab.value.label,'Private A');
 assert.notEqual(a2.workspace.epoch,a.workspace.epoch);
 assert.equal((await op(f.router,a.workspace,'app.data',{id:'lab',value:{label:'Stale'}})).ok,false);
 assert.equal(personalKeys(f).length,2);
 assert.equal(f.durable.get(STATE_KEY).theme.preset,'frost');
 assert.ok(personalKeys(f).every(k=>/^smi\.framework\.personal\.v1\.[a-f0-9]{64}$/.test(k)));
 assert.equal(JSON.stringify(a2).includes('user_a'),false);
 assert.equal(JSON.stringify(a2).includes('fixture.header.signature'),false);
});

test('worker restart locks an account partition until trusted recheck and explicit attachment',async()=>{
 const f=harness();await enterLocal(f);
 const a=await switchAccount(f,'user_a');
 await op(f.router,a.workspace,'theme',{patch:{preset:'forest'}});
 const before=f.accesses.length;
 const next=f.makeRouter(),gate=await boot(next.router);
 assert.equal(gate.code,'workspace-locked');assert.equal(gate.state,undefined);
 assert.equal(f.accesses.slice(before).some(([,key])=>key===STATE_KEY||key.startsWith(ACCOUNT_STATE_PREFIX)),false);
 assert.equal((await next.session.status()).status,'verification-required');
 assert.equal((await next.router.attachAccount()).ok,false);
 await next.session.recheck();assert.ok((await next.router.attachAccount()).ok);
 const fresh=await boot(next.router);assert.equal(fresh.state.theme.preset,'forest');
 assert.notEqual(fresh.workspace.epoch,a.workspace.epoch);
 assert.equal((await op(next.router,a.workspace,'read')).code,'workspace-changed');
});

test('denied or expired account scope locks, never automatically reveals local or cached account data',async()=>{
 for(const failure of ['expiry','permission','signout']){
  const f=harness();const local=await enterLocal(f);
  await op(f.router,local,'theme',{patch:{preset:'frost'}});
  const a=await switchAccount(f,'user_a');
  if(failure==='expiry')f.advance(300000);
  if(failure==='permission')f.revoke();
  if(failure==='signout')await f.session.signOut();
  const denied=await op(f.router,a.workspace,'read');assert.equal(denied.code,'workspace-locked');assert.equal(denied.state,undefined);
  assert.equal((await boot(f.router)).code,'workspace-locked');
  assert.equal((await op(f.router,local,'workspace.useLocal')).ok,false);
  const localChoice=await op(f.router,denied.workspace,'workspace.useLocal');assert.ok(localChoice.ok);
  const fresh=await boot(f.router);assert.equal(fresh.workspace.mode,'local');assert.notEqual(fresh.workspace.epoch,local.epoch);
  assert.equal(fresh.state.theme.preset,'frost');assert.equal((await op(f.router,local,'read')).code,'workspace-changed');
 }
});

test('a switching request fences an old in-flight write; never reroutes to the next partition',async()=>{
 const f=harness();await enterLocal(f);const a=await switchAccount(f,'user_a');
 const [oldKey]=personalKeys(f),gate=deferred(),started=deferred();
 f.onSave(async(key,value)=>{if(key===oldKey&&value.theme?.preset==='forest'){started.resolve();await gate.promise}});
 const running=op(f.router,a.workspace,'theme',{patch:{preset:'forest'}});await started.promise;
 const switching=f.router.beginAccount();gate.resolve();
 const old=await running;assert.equal(old.code,'workspace-changed');assert.equal(old.state,undefined);
 assert.ok((await switching).ok);
 f.choose('user_b');await f.session.signIn();assert.ok((await f.router.attachAccount()).ok);
 const b=await boot(f.router);assert.equal(b.state.theme.preset,'harbor');
 assert.equal(f.durable.get(oldKey).theme.preset,'forest');assert.equal(personalKeys(f).length,2);
});

test('damaged selection or write failure does not fall through to another workspace',async()=>{
 const f=harness();await enterLocal(f);f.blockSelection(true);
 assert.equal((await f.router.beginAccount()).code,'workspace-unavailable');
 assert.equal((await boot(f.router)).code,'workspace-unavailable');
 assert.equal(personalKeys(f).length,0);
 const g=harness();g.durable.set(WORKSPACE_SELECTION_KEY,{schema:99,mode:'local'});
 assert.equal((await boot(g.router)).code,'workspace-unavailable');
 assert.equal(g.durable.has(STATE_KEY),false);
});

test('renderer store discards account state when workspace changes or background is unavailable',async()=>{
 for(const event of ['selection','transport','continuation','browser-session']){
  const f=harness();await enterLocal(f);await switchAccount(f,'user_a');let invalidate=0,sync,fail=false;
  const api={runtime:{sendMessage:m=>fail?Promise.reject(Error('offline')):f.router.run(m)},storage:{onChanged:{addListener:fn=>{sync=fn},removeListener(){}}}};
  const store=await createStore(api,registry,null,{onInvalidated:()=>invalidate++,accountInvalidationKeys:{local:['smi.desktop-auth.continuation.v4'],session:['smi.desktop-auth.browser-session.v4']}});
  assert.ok(store.get());
  if(event==='selection')sync({[WORKSPACE_SELECTION_KEY]:{}},'local');
  else if(event==='continuation')sync({'smi.desktop-auth.continuation.v4':{}},'local');
  else if(event==='browser-session')sync({'smi.desktop-auth.browser-session.v4':{}},'session');
  else {fail=true;await store.refresh();}
  assert.equal(invalidate,1);assert.equal(store.isActive(),false);assert.equal(store.get(),undefined);
  assert.equal((await store.theme({preset:'forest'})).ok,false);
 }
});

test('a locked-screen local choice survives worker suspension, without reopening account data',async()=>{
 const f=harness();await enterLocal(f);const a=await switchAccount(f,'user_a');
 await op(f.router,a.workspace,'theme',{patch:{preset:'forest'}});
 const firstRestart=f.makeRouter(),gate=await boot(firstRestart.router);
 assert.equal(gate.code,'workspace-locked');
 // The next worker has never served boot; it independently reads the marker.
 const idleRestart=f.makeRouter();
 const choice=await op(idleRestart.router,gate.workspace,'workspace.useLocal');
 assert.ok(choice.ok);
 assert.equal((await boot(idleRestart.router)).workspace.mode,'local');
 assert.equal(personalKeys(f).length,1);
});

test('selection read failure drops the attached account until a deliberate reattachment',async()=>{
 const f=harness();await enterLocal(f);const a=await switchAccount(f,'user_a');
 f.onLoad(key=>{if(key===WORKSPACE_SELECTION_KEY)throw Error('temporary storage unavailable')});
 const failure=await op(f.router,a.workspace,'read');
 assert.equal(failure.code,'workspace-unavailable');assert.equal(failure.state,undefined);
 f.onLoad(null);
 assert.equal((await boot(f.router)).code,'workspace-locked');
});
