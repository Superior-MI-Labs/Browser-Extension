// Run manually with a verified Platform checkout. No URL or live provider.
// node tests/paired-connections.mjs ../Superior-MI-Platform [--postgres]
import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {fileTrial} from './fixtures/file-connection.mjs';
import {exportTheme,reviewTheme,addThemeCopy} from '../extension/engine/theme-file.js';
import {decodeTheme} from '../extension/engine/theme.js';
import {decodeSettings} from '../extension/engine/settings.js';

const [, , platform,flag]=process.argv,postgres=flag==='--postgres';
assert.ok(platform&&process.argv.length<=4&&(flag===undefined||postgres));
const root=mkdtempSync(join(tmpdir(),'smi-file-test-'));
after(()=>rmSync(root,{recursive:true,force:true}));
const hash=b=>createHash('sha256').update(b).digest('hex');
async function reviewed(src,expected,name){
  const bytes=readFileSync(join(platform,'experiments',src));
  assert.equal(hash(bytes),expected,'Review Platform bytes for '+src);
  if(name)writeFileSync(join(root,name),bytes);
}
// Superior-MI-Platform e12768e83373328a73a3c8d9436ae5ab5d85df04
await reviewed('delegation/model.mjs','f53a4be79f69642d1d0080ae863ed66a77eded96f44b2c8566f8ff7c97554c0b','model.mjs');
mkdirSync(join(root,'postgres'));
for(const [name,digest] of Object.entries({
  contract:'664a6ff3bd69975517504d46f4a2e144b1b0a301a81910568081f616384a455f',
  'ledger-codec':'8c5a68b816618a5708fd475f360dc26330f58bbc156d89af6ee095fc945b0633',
  ledger:'4414819ea2326a0346f2873ae236a245dca1195a8213ebc19ae5d2561d3ce25f',
  ...postgres?{'postgres/ledger':'bdb5928ad2e7ef59a80c1cce5308675ab0daf1522a15ee04fd543d191e00b461',
    'postgres/test-cluster':'f6eeca53500505e46301909332ace5f87fa7e1fe5a69aa2e35078d69b99cfef7'}:{}
}))await reviewed('desktop-auth/'+name+'.mjs',digest,name+'.mjs');
const load=name=>import(pathToFileURL(join(root,name+'.mjs')).href);
const policy=await load('model');
const {provisionRetainedLedger,openRetainedLedger}=await load('ledger');
let pg;
if(postgres){
  const dir='desktop-auth/postgres/';
  await reviewed(dir+'package.json','b021e4b5269a22b23bf4dbcce84936ff6206ebc5c4b78fb8866d5b2a3219d18a');
  await reviewed(dir+'package-lock.json','2566d64aa73f7bf972314a53388ac6a069d6f462cacd4b2075679d236e30506e');
  const base=join(platform,'experiments',dir,'node_modules/pg');
  assert.equal(JSON.parse(readFileSync(join(base,'package.json'))).version,'8.23.1');
  const {Client}=await import(pathToFileURL(join(base,'esm/index.mjs')).href);
  const {createTestCluster}=await load('postgres/test-cluster');
  pg=t=>createTestCluster(t,Client);
}
function sqlite(){
  const dir=mkdtempSync(join(root,'pair-'));
  mkdirSync(join(dir,'local'));mkdirSync(join(dir,'retained'));
  const path=join(dir,'local','db'),checkpointPath=join(dir,'retained','checkpoint');
  return {
    interrupt(phase,secret,current){
      const runner=new URL('./fixtures/file-interruption.mjs',import.meta.url);
      const result=spawnSync(process.execPath,[fileURLToPath(runner)],{cwd:root,timeout:8000,windowsHide:true,
        input:JSON.stringify({phase,path,checkpointPath,current,secret:secret.toString('hex')})});
      assert.equal(result.status,phase==='create'?71:72,'worker must reach the requested cut point');
    },
    open({secret,now,provision}){
      const opts={secret,now,path,checkpointPath};
      return provision?provisionRetainedLedger(opts):openRetainedLedger(opts,'independent-checkpoint');
    },
    snapshot(){copyFileSync(path,join(dir,'older'))},
    restoreOlder(){copyFileSync(path,join(dir,'latest'));copyFileSync(join(dir,'older'),path)},
    restoreLatest(){copyFileSync(join(dir,'latest'),path)}
  };
}
const sample=exportTheme({preset:'azure',wall:'stars'});
function context(overrides={}){
  return {environment:'test',subject:'person-A',client:'desktop',audience:'files',
    consent:'grant-A',session:'first',workspace:'desk',app:'appearance',provider:'memory',
    account:'drive-X',resource:'theme',action:'open',revision:'r1',decision:'request-A',
    expires:900,tokenExpiresAt:1000,confirmed:true,active:true,recent:true,
    authority:{identity:true,consent:true,clientPolicy:true,accountActive:true,membership:true,ownerPermission:true},
    ...overrides};
}
const create={action:'create',revision:'absent',file:sample};
const other={subject:'person-B',session:'second',account:'drive-Y',consent:'grant-B',decision:'request-B'};
const asleep=()=>{let wake;const wait=new Promise(done=>{wake=done});return {wait,wake}};
async function setup(t,options={}){
  const cluster=pg?pg(t):sqlite(),secret=randomBytes(32),calls=[];
  const source={time:100,observed:context(options),fault:false,offline:false};
  const clock=()=>source.time;
  const adapter={
    revocationMode:'exact-idempotent',
    open:async ref=>{calls.push(['open',ref]);return {status:'ok',file:sample,revision:'r1'}},
    create:async (ref,body)=>{calls.push(['create',ref]);assert.equal(body,sample);return {status:'ok',revision:'r2'}},
    revoke:async ref=>{calls.push(['revoke',ref]);return true}
  };
  let writer;
  async function start(provision=false){
    writer=await cluster.open({secret,now:clock,provision});
    const ledger={run:fn=>writer.run(async tx=>{
      if(source.offline)throw Error('offline');
      const result=await fn(tx);
      if(source.fault)throw Error('forced rollback');
      return result;
    })};
    source.trial=fileTrial({ledger,policy,adapter,now:clock,current:()=>source.observed});
    if(provision)await source.trial.provision();
  }
  await start(true);
  const close=async()=>{await writer.close()};
  t.after(close);
  return Object.assign(source,{cluster,calls,adapter,start,close,
    interrupt:phase=>cluster.interrupt(phase,secret,source.observed),
    restart:async()=>{await close();await start()},
    inspect:()=>writer.run(tx=>tx.get('flow','fixture:appearance-transfers:v1')),
    set:fields=>Object.assign(source.observed,fields)
  });
}
const denied=fn=>assert.rejects(async()=>fn());
const stopped={ok:false,status:'stopped'},uncertain={ok:false,status:'check-destination'};

test('a reviewed read survives writer restart once and still needs separate local confirmation',async t=>{
  const f=await setup(t),id=await f.trial.approve();
  await f.restart();
  const r=await f.trial.send(id);
  assert.deepEqual(r,{ok:true,status:'preview',file:sample});
  const state={theme:decodeTheme({}),settings:decodeSettings(),revision:9};
  const {preview}=reviewTheme(state,r.file);
  assert.equal(preview.incoming.wall,'stars');
  const copy={file:r.file,name:'Borealis',expectedRevision:preview.revision};
  assert.equal(addThemeCopy(state,copy).ok,false);
  const saved=addThemeCopy(state,{...copy,confirm:true});
  assert.equal(saved.state.settings.savedThemes.length,1);
  assert.deepEqual(saved.state.theme,state.theme);
  await f.restart();
  assert.deepEqual(await f.trial.send(id),stopped);
  await denied(()=>f.trial.approve());
  assert.equal(f.calls.length,1);
});

test('login alone, unconfirmed choices, wildcard scope, forged actions and invalid uploads never queue',async t=>{
  const f=await setup(t);
  for(const bad of [{active:false},{recent:false},{confirmed:false},{consent:undefined},{account:'*'},
    {decision:null},{provider:'drive'},{expires:100},{revision:'absent'},{action:'sync'},
    {action:'update'},{action:'publish'},{...create,file:'{}'},{app:'other'},{file:sample}]){
    f.observed=context(bad);await denied(()=>f.trial.approve());
  }
  for(const k of Object.keys(context().authority)){
    f.observed=context();f.observed.authority[k]=false;
    await denied(()=>f.trial.approve());
  }
  assert.deepEqual((await f.inspect()).jobs,[]);
  assert.deepEqual(f.calls,[]);
});

test('an ID cannot substitute for any verified owner or selected file dimension',async t=>{
  const f=await setup(t),id=await f.trial.approve();
  for(const key of ['environment','subject','session','client','audience','provider','consent','account','workspace',
    'app','resource','action','revision']){
    f.observed=context({[key]:'different'});
    assert.deepEqual(await f.trial.send(id),stopped,key);
  }
  f.observed=context({tokenExpiresAt:100});
  assert.deepEqual(await f.trial.send(id),stopped);
  assert.deepEqual(f.calls,[]);
});

test('every independent authority is checked again before selection use',async t=>{
  const f=await setup(t);
  for(const key of Object.keys(f.observed.authority)){
    f.observed=context({decision:'test-'+key});
    const id=await f.trial.approve();
    f.observed.authority[key]=false;
    assert.deepEqual(await f.trial.send(id),stopped);
    f.observed.authority[key]=true;
    assert.deepEqual(await f.trial.send(id),stopped);
  }
  assert.deepEqual(f.calls,[]);
});

test('two concurrent requests for the same reviewed payload can only dispatch once',async t=>{
  const f=await setup(t,create);
  const grants=await Promise.allSettled([f.trial.approve(),f.trial.approve()]);
  assert.deepEqual(grants.map(x=>x.status),['fulfilled','rejected']);
  const id=grants[0].value;
  for(const wrong of [undefined,'{}',exportTheme({preset:'forest'})])assert.deepEqual(await f.trial.send(id,wrong),stopped);
  const results=await Promise.all([f.trial.send(id,sample),f.trial.send(id,sample)]);
  assert.equal(results.filter(x=>x.ok).length,1);
  assert.equal(f.calls.length,1);
  const journal=await f.inspect();
  assert.equal(JSON.stringify(journal).includes('superior-mi-theme'),false);
  assert.deepEqual(journal.jobs[0].events.map(e=>e[0]),['approved','sent','created']);
});

test('revoke is atomic with the audit event, rejects a stale session and never revokes before commit',async t=>{
  const f=await setup(t);await f.trial.approve();
  await denied(()=>f.trial.disconnect(false));
  f.set({recent:false});await denied(()=>f.trial.disconnect(true));f.set({recent:true});
  const request=f.trial.disconnect(true);f.set({session:'different'});
  await assert.rejects(request);f.set({session:'first'});
  const before=await f.inspect();
  f.fault=true;await denied(()=>f.trial.disconnect(true));f.fault=false;
  assert.deepEqual(await f.inspect(),before);assert.deepEqual(f.calls,[]);
  await Promise.all([f.trial.disconnect(true),f.trial.disconnect(true)]);
  const {jobs:[job],links:[link]}=await f.inspect();
  assert.equal(job.grant.version,2);assert.equal(job.grant.revoked,true);
  assert.equal(link.status,'pending');assert.equal(job.state,'stopped');
  assert.deepEqual(job.events.map(e=>e[0]),['approved','revoked']);assert.deepEqual(f.calls,[]);
});

test('disconnect stops both workspaces immediately and leaves the other account alone',async t=>{
  const f=await setup(t),a=await f.trial.approve();
  f.set({workspace:'two',decision:'request-2',...create});const b=await f.trial.approve();
  f.observed=context(other);const c=await f.trial.approve();
  f.observed=context();assert.equal(await f.trial.disconnect(true),'pending');
  assert.equal((await f.trial.status()).transfers.length,1);
  await f.restart();
  assert.deepEqual(await f.trial.send(a),stopped);
  f.set({workspace:'two',decision:'request-2',...create});
  assert.deepEqual(await f.trial.send(b,sample),stopped);
  assert.deepEqual((await f.trial.status()).transfers,[{action:'create',state:'stopped'}]);
  assert.deepEqual(f.calls,[]);
  f.observed=context({...other,account:'drive-X',consent:'grant-A'});
  assert.equal((await f.trial.status()).connection,'absent');
  await denied(()=>f.trial.disconnect(true));
  f.observed=context(other);assert.equal((await f.trial.send(c)).ok,true);
  assert.equal(f.calls.length,1);
});

test('lost provider acknowledgement survives restart, retry targets only the old consent',async t=>{
  const f=await setup(t);
  const id=await f.trial.approve();
  const remote=new Set(),requests=[];
  f.adapter.revoke=async ref=>{
    requests.push(ref);remote.add(ref.consent);
    if(requests.length===1)throw Error('lost');
    return true;
  };
  await f.trial.disconnect(true);await f.trial.reconcile();
  await f.restart();
  assert.equal((await f.trial.status()).connection,'pending');
  f.set({decision:'new',consent:'replacement'});
  await denied(()=>f.trial.approve());
  f.observed=context(other);
  await Promise.all([f.trial.reconcile(),f.trial.reconcile()]);
  assert.deepEqual(requests,[0,1].map(()=>({provider:'memory',account:'drive-X',consent:'grant-A'})));
  assert.equal(remote.size,1);
  await f.restart();f.observed=context();
  assert.equal((await f.trial.status()).connection,'revoked');
  await f.trial.reconcile();assert.equal(requests.length,2);
  assert.deepEqual(await f.trial.send(id),stopped);
  f.set({decision:'new'});await denied(()=>f.trial.approve());
  f.set({consent:'replacement',decision:id});await denied(()=>f.trial.approve());
  f.set({decision:'new'});assert.equal(await f.trial.approve(),'new');
  assert.deepEqual(await f.trial.send(id),stopped);
  assert.equal((await f.trial.send('new')).ok,true);
});

test('late reads are discarded on disconnect and in-flight creates stay uncertain',async t=>{
  for(const action of ['open','create']){
    const f=await setup(t,action==='open'?{}:create);
    const id=await f.trial.approve(),entered=asleep(),reply=asleep();
    f.adapter[action]=async()=>{entered.wake();return reply.wait};
    const sending=f.trial.send(id,action==='create'?sample:undefined);
    await entered.wait;await f.trial.disconnect(true);
    reply.wake({status:'ok',file:sample,revision:'r1'});
    assert.deepEqual(await sending,action==='create'?uncertain:stopped);
    await f.restart();
    assert.equal((await f.trial.status()).transfers[0].state,action==='create'?'check-destination':'stopped');
    assert.deepEqual(await f.trial.send(id,action==='create'?sample:undefined),stopped);
  }
});

test('a changed viewer, a lost membership or expiry prevents late disclosure',async t=>{
  const f=await setup(t);
  for(const change of [()=>f.set({session:'new'}),()=>{f.observed.authority.membership=false},()=>{f.time=900}]){
    f.observed=context({decision:'request-'+(await f.inspect()).jobs.length});
    const id=await f.trial.approve();
    f.adapter.open=async()=>{change();return {status:'ok',revision:'r1',file:sample}};
    assert.deepEqual(await f.trial.send(id),stopped);
  }
});

test('closed storage and a clock rollback deny reads and writes, expiry cannot be undone',async t=>{
  const f=await setup(t),id=await f.trial.approve();
  f.offline=true;
  assert.deepEqual(await f.trial.send(id),stopped);
  await denied(()=>f.trial.disconnect(true));await denied(()=>f.trial.status());
  f.offline=false;
  f.time=900;assert.equal((await f.trial.status()).transfers[0].state,'expired');
  await f.restart();f.time=800;
  assert.deepEqual(await f.trial.send(id),stopped);
  await denied(()=>f.trial.status());
  f.time=901;assert.deepEqual(await f.trial.send(id),stopped);
  assert.deepEqual(f.calls,[]);
});

test('lost receipt after create is never replayed, even after a writer restart',async t=>{
  const f=await setup(t,create);let sent=0;
  f.adapter.create=async()=>{sent++;f.fault=true;return {status:'ok',revision:'r2'}};
  const id=await f.trial.approve();
  assert.deepEqual(await f.trial.send(id,sample),uncertain);
  f.fault=false;await f.restart();
  assert.equal((await f.trial.status()).transfers[0].state,'check-destination');
  assert.deepEqual(await f.trial.send(id,sample),stopped);
  assert.equal(sent,1);
});

test('restoring an older authorization snapshot cannot resurrect a revoked selection',async t=>{
  const f=await setup(t),id=await f.trial.approve();
  await f.close();await f.cluster.snapshot();await f.start();
  await f.trial.disconnect(true);await f.close();
  await f.cluster.restoreOlder();
  await denied(()=>f.start());
  await f.cluster.restoreLatest();await f.start();
  assert.equal((await f.trial.status()).connection,'pending');
  assert.deepEqual(await f.trial.send(id),stopped);
  assert.deepEqual(f.calls,[]);
});

if(!postgres)for(const phase of ['create','disconnect']){
  test('independent process exits without saving a receipt during '+phase,async t=>{
    const f=await setup(t,create),id=await f.trial.approve();
    await f.close();f.interrupt(phase);f.time=102;await f.start();
    const status=await f.trial.status();
    assert.equal(status.connection,phase==='create'?'connected':'pending');
    assert.equal(status.transfers[0].state,phase==='create'?'check-destination':'stopped');
    assert.deepEqual(await f.trial.send(id,sample),stopped);
    assert.deepEqual(f.calls,[]);
    if(phase==='disconnect'){
      await f.trial.reconcile();await f.restart();
      assert.equal((await f.trial.status()).connection,'revoked');
      assert.deepEqual(f.calls.map(([k])=>k),['revoke']);
    }
  });
}

test('one person can disconnect a single provider account without losing the other one',async t=>{
  const f=await setup(t);await f.trial.approve();
  f.set({decision:'choice-2',consent:'second-consent',account:'drive-Y'});
  const id=await f.trial.approve();
  f.observed=context();await f.trial.disconnect(true);await f.trial.reconcile();
  await f.restart();
  f.set({decision:'choice-2',consent:'second-consent',account:'drive-Y'});
  assert.equal((await f.trial.status()).connection,'connected');
  assert.equal((await f.trial.send(id)).status,'preview');
  assert.deepEqual(f.calls.map(([key,ref])=>[key,ref.account]),[['revoke','drive-X'],['open','drive-Y']]);
  f.observed.authority.membership=false;
  await denied(()=>f.trial.status());
});

test('provider revision changes and malformed bodies stay out of the saved library',async t=>{
  const f=await setup(t);
  for(const [revision,file,expected] of [['r2',sample,'choose-again'],['r1','private','invalid']]){
    f.set({decision:expected});
    const id=await f.trial.approve();
    f.adapter.open=async()=>({status:'ok',revision,file});
    assert.deepEqual(await f.trial.send(id),{ok:false,status:expected});
    await f.restart();
    assert.deepEqual(await f.trial.send(id),stopped);
  }
});

test('a provider success followed by a lost local receipt stays denied until reconciliation',async t=>{
  const f=await setup(t),id=await f.trial.approve();
  await f.trial.disconnect(true);
  f.adapter.revoke=async()=>{f.fault=true;return true};
  await denied(()=>f.trial.reconcile());
  f.fault=false;await f.restart();
  assert.equal((await f.trial.status()).connection,'pending');
  assert.deepEqual(await f.trial.send(id),stopped);
  f.adapter.revoke=async()=>true;
  await f.trial.reconcile();
  assert.equal((await f.trial.status()).connection,'revoked');
});

test('unknown or project-wide revocation blocks locally without calling a broader provider operation',async t=>{
  for(const mode of [undefined,'project-wide']){
    const f=await setup(t);f.adapter.revocationMode=mode;
    const id=await f.trial.approve();
    assert.equal(await f.trial.disconnect(true),'review-required');
    await f.restart();await f.trial.reconcile();
    assert.equal((await f.trial.status()).connection,'review-required');
    assert.deepEqual(await f.trial.send(id),stopped);
    f.set({consent:'new',decision:'new'});
    await denied(()=>f.trial.approve());
    assert.deepEqual(f.calls,[]);
  }
});

test('provider capabilities are rechecked when draining an earlier pending disconnect',async t=>{
  const f=await setup(t);await f.trial.approve();
  await f.trial.disconnect(true);
  f.adapter.revocationMode='project-wide';await f.restart();await f.trial.reconcile();
  assert.equal((await f.trial.status()).connection,'pending');
  assert.deepEqual(f.calls,[]);
});

test('capacity rejects additional selections without preventing revocation',async t=>{
  const f=await setup(t,create);
  for(let i=0;i<12;i++){
    f.set({decision:'request-'+i});
    await f.trial.approve();
  }
  f.set({decision:'overflow'});await denied(()=>f.trial.approve());
  await f.trial.disconnect(true);await f.trial.reconcile();await f.restart();
  const status=await f.trial.status();
  assert.equal(status.connection,'revoked');
  assert.equal(status.transfers.filter(x=>x.state==='stopped').length,12);
});
