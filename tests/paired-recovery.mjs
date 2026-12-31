// Standalone qualification only. Run after building the staging archive:
// node tests/paired-recovery.mjs /path/to/Superior-MI-Platform [--retained | --postgres] [--release-check] [0.28.0.zip] [0.29.0.zip] [0.30.0.zip] [0.31.0.zip] [0.32.0.zip] [0.33.0.zip] [0.34.0.zip] [0.35.0.zip] [0.36.0.zip] [0.37.0.zip] [0.38.0.zip] [0.39.0.zip] [0.40.0.zip]
// Use Node 24 and Python 3. No hosted services, credentials or runtime imports
// from a sibling checkout. Copy only reviewed gateway bytes into a disposable root.
import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,copyFileSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {request} from 'node:http';
import {execFileSync} from 'node:child_process';

const platform=process.argv[2];
const args=process.argv.slice(3);
const retained=args.includes('--retained'),release=args.includes('--release-check');
const postgres=args.includes('--postgres');
assert.ok(!(postgres&&retained),'Choose one storage backend');
const archives=args.filter(v=>!['--retained','--postgres','--release-check'].includes(v));
assert.ok(platform,'Pass the reviewed Platform checkout as the first argument');
const root=mkdtempSync(join(tmpdir(),'desktop-pair-'));
after(()=>rmSync(root,{recursive:true,force:true}));
const sha256=b=>createHash('sha256').update(b).digest('hex');
if(postgres)mkdirSync(join(root,'postgres'));
const files={
 'ledger-codec':'8c5a68b816618a5708fd475f360dc26330f58bbc156d89af6ee095fc945b0633',
 ...postgres?{'postgres/ledger':'bdb5928ad2e7ef59a80c1cce5308675ab0daf1522a15ee04fd543d191e00b461','postgres/test-cluster':'f6eeca53500505e46301909332ace5f87fa7e1fe5a69aa2e35078d69b99cfef7'}:{},
 contract:'664a6ff3bd69975517504d46f4a2e144b1b0a301a81910568081f616384a455f',
 diagnostic:'1312b56cf5316d07cca953a92bb3a045dc644125970a0d352daf4b76c4fb6bdd',
 broker:'7f8299fa4a7224b27ecb0bfa44d9cbb88ddf8f31ae3a50cccb2e8dd7ffdcccee',
 ledger:'4414819ea2326a0346f2873ae236a245dca1195a8213ebc19ae5d2561d3ce25f',
 http:'1828659953b610779a68641c620156b7a4c28922efda667e5be74806fa9d2a08'
};
for(const [name,hash] of Object.entries(files)){
 const bytes=readFileSync(join(platform,'experiments','desktop-auth',name+'.mjs'));
 assert.equal(sha256(bytes),hash,'Review Platform source before updating the pin for '+name);
 writeFileSync(join(root,name+'.mjs'),bytes);
}
let Client;
if(postgres){
 const pgDir=join(platform,'experiments','desktop-auth','postgres');
 for(const [name,hash] of Object.entries({'package.json':'b021e4b5269a22b23bf4dbcce84936ff6206ebc5c4b78fb8866d5b2a3219d18a','package-lock.json':'2566d64aa73f7bf972314a53388ac6a069d6f462cacd4b2075679d236e30506e'})){
  assert.equal(sha256(readFileSync(join(pgDir,name))),hash,'Review the PostgreSQL test dependency lock');
 }
 // Only the npm ci test dependency runs outside the reviewed copy.
 ({Client}=await import(pathToFileURL(join(pgDir,'node_modules/pg/esm/index.mjs')).href));
}
const dist=fileURLToPath(new URL('../dist/',import.meta.url));
const receipt=JSON.parse(readFileSync(join(dist,'first-party-test-receipt.json')));
assert.equal(receipt.gatewayCommit,'e12768e83373328a73a3c8d9436ae5ab5d85df04');
assert.equal(receipt.gatewayCI,52988389823);
const binding=JSON.parse(readFileSync(new URL('../qualification/first-party-desktop-binding.json',import.meta.url)));
assert.equal(receipt.gatewayCommit,binding.gatewayCommit);
assert.equal(receipt.gatewayCI,binding.gatewayCI);
assert.equal(receipt.version,'0.41.0');
assert.equal(receipt.release,false);
const zip=join(dist,'superior-mi-desktop-first-party-test.zip');
assert.equal(sha256(readFileSync(zip)),receipt.sha256);
writeFileSync(join(root,'package.json'),'{"type":"module"}');
execFileSync('python3',['-m','zipfile','-e',zip,join(root,'package')]);
const load=name=>import(pathToFileURL(join(root,name)).href);
const {createTestCluster}=postgres?await load('postgres/test-cluster.mjs'):{};
const {createBroker}=await load('broker.mjs');
const {createLedger,provisionRetainedLedger,openRetainedLedger}=await load('ledger.mjs');
const {createDesktopAuthHttp}=await load('http.mjs');
const {createFirstPartyClient,EXTENSION_ID,ORIGIN,PROTOCOL}=await load('package/account/client.js');
const {createFirstPartySession}=await load('package/account/session.js');
const {createFirstPartyController,ACCOUNT_CHANNEL}=await load('package/account/controller.js');
const {stopDisplayedAccount}=await load('package/account/entry-view.js');
const {createWorkspaceRouter}=await load('package/engine/workspace-router.js');
const {createAuthority}=await load('package/engine/authority.js');
const {registry}=await load('package/catalog.js');
const contract=await load('contract.mjs');
assert.equal(PROTOCOL,contract.PROTOCOL);assert.equal(EXTENSION_ID,contract.EXTENSION_ID);
assert.equal(ORIGIN,contract.ORIGIN);

// Optional, explicitly pinned old archive. Exercise the same persistent
// profile through both overlays without shipping either as a test dependency.
const currentBuild={createFirstPartyClient,createFirstPartySession,createFirstPartyController};
const pins=new Map([
 ['67c8c12fa382387f2b55582ece3dd28744f6baadf28353741c7c74bc7b5e2b42','0.28.0'],
 ['7ec16045ac0e77a97535824ae9d6cec940b4c68d7c6069fd9dfce37a1441f21f','0.29.0'],
 ['893f97cabbdea0fe7270cc4cbed85e2a51923eeb023bb0fe2f636d7b93cabfdc','0.30.0'],
 ['5d2cb3ff7cede6c7c6afca204ff6fded0808fe2e76c664a691a03ea68360064a','0.31.0'],
 ['a75518d181c7e94f7f499920d364a730a0eb360eb8abb0e84cf2b853e59873d4','0.32.0'],
 ['9dba7a1caa293538cad0deb25b62bd8d3f65ae2d15e9b93367fdff41430edab9','0.33.0'],
 ['43c03e7ad489f56671d52919a93be47bfe7aa4dc21bd5cfd7f28fd16960a8f3a','0.34.0'],
 ['27f0ab5e1510925ba1cd40cc51170f0584df9ec6e18a8e751127d7a50e6b5d82','0.35.0'],
 ['50ff2e28738ae019ef92fdba6fd621f3d0175d0d3fdc82224a693a305f5c49a0','0.36.0'],
 ['01d752c9b82a0d1d293ea4fbe771165a94185131089298c096bf04fff7e4e1d4','0.37.0'],
 ['e4a6c926fba7bb6000617b8bf8b6ca27c2c26b25409c098778c25ba68b5672c0','0.38.0'],
 ['0a0bff5c68671341cc6448372494956ad05fb1863de4a864d612324881ec2989','0.39.0'],
 ['6792eda43f1109b9412e81a1a275f8e069ff9fb67c84720f23bad2a89c096d72','0.40.0'],
]);
const previousBuilds=new Map();
for(const path of archives){
 const bytes=readFileSync(path),version=pins.get(sha256(bytes));
 assert.ok(version&&!previousBuilds.has(version),'Unknown or duplicate upgrade archive');
 const file=join(root,version+'.zip');
 writeFileSync(file,bytes);
 execFileSync('python3',['-m','zipfile','-e',file,join(root,version)]);
 previousBuilds.set(version,{
  createFirstPartyClient:(await load(version+'/account/client.js')).createFirstPartyClient,
  createFirstPartySession:(await load(version+'/account/session.js')).createFirstPartySession,
  createFirstPartyController:(await load(version+'/account/controller.js')).createFirstPartyController,
 });
}

function port(){
 let value,blocked=false;
 return {load:async()=>structuredClone(value),save:async v=>{
  if(blocked)throw new Error('simulated storage write failure');
  value=structuredClone(v);
 },remove:async()=>{
  if(blocked)throw new Error('simulated storage removal failure');
  value=undefined;
 },block:v=>{blocked=v}};
}
async function fixture(t,build=currentBuild,development=false){
 const seedDigest=contract.random();
 const dir=mkdtempSync(join(root,'case-'));
 let secret=randomBytes(32),stopRecord;
 let time=Date.now(),now=()=>time,expiresAt=time+(development?60*86400000:1800000),subject='user_A';
 const local=join(dir,'local'),separate=join(dir,'separate');
 mkdirSync(local);mkdirSync(separate);
 let ledger,pgCluster,server,db=join(local,'original.db'),checkpointPath=join(separate,'original.db'),scheduled=[],visits=0;
 const sessions=new Map(),revoked=[],operations=[];
 const diagnostics=[];
 const reviews=()=>diagnostics.filter(e=>e==='provider-review-required').length;
 const provider={
  async prepareExchange(){return provider.exchange},
  async exchange(){
   const sid='session_'+(++visits),refreshToken='synthetic-refresh-'+visits;
   const r={subject,sid,refreshToken,authTime:time,expiresAt:time+300000,email:subject.toLowerCase()+'@example.test'};
   sessions.set(refreshToken,r);return r;
  },
  async refresh(token){
   const r=sessions.get(token);
   assert.ok(r&&!revoked.includes(r.sid));return {...r,expiresAt:time+300000};
  },
  async revoke(sid){revoked.push(sid);return true}
 };
 async function close(planned=false){
  scheduled=[];
  if(server){
   if(planned)assert.equal(await server.shutdown(),true);
   else await new Promise(resolve=>server.close(resolve));
   server=null;
  }
  if(planned)stopRecord=ledger.stopForRestore();
  else await ledger?.close();
  ledger=null;
 }
 t.after(()=>close());
 async function restart(loss=false,first=false,evidence='independent-checkpoint'){
  await close();
  // A named replacement simulates an explicitly provisioned new generation.
  // No ordinary restart or failed open is allowed to provision missing files.
  if(loss){db=join(local,'replacement.db');checkpointPath=join(separate,'replacement.db');secret=randomBytes(32)}
  const opts={path:db,checkpointPath,secret,now};
  if(postgres){
   if(first||loss)pgCluster=createTestCluster(t,Client);
   ledger=await pgCluster.open({secret,now,provision:first||loss});
  }else if(!retained)ledger=createLedger({path:db,secret,now});
  else if(first||loss)ledger=provisionRetainedLedger(opts);
  else ledger=openRetainedLedger(opts,evidence);
  const broker=await createBroker({development,ledger:development?{run:ledger.run.bind(ledger),seedDigest}:ledger,provider,subjects:['user_A','user_B'],now,expiresAt,
   report:event=>diagnostics.push(event),schedule:(fn,delay)=>scheduled.push({fn,due:time+delay})});
  server=createDesktopAuthHttp({broker,now,expectedHost:'localhost'});
  server.listen(0,'127.0.0.1');await once(server,'listening');
 }
 await restart(false,true);
 // Only a loopback listener is reachable. WorkOS and Google are simulated.
 function send(path,init={},callback=false){
  return new Promise((resolve,reject)=>{
   const headers={host:'localhost',...init.headers};
   if(!callback)headers.origin=contract.EXTENSION_ORIGIN;
   const req=request({host:'127.0.0.1',port:server.address().port,path,method:init.method??'GET',headers,signal:init.signal},res=>{
    const chunks=[];res.on('data',b=>chunks.push(b));
    res.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
   });
   req.on('error',reject);req.end(init.body);
  });
 }
 let loseReply,offline=false,clockOffset=0;
 const clientTime=()=>time+clockOffset;
 const fetchImpl=async(url,init)=>{
  const u=new URL(url);assert.equal(u.origin,ORIGIN);
  operations.push(u.pathname.split('/').at(-1));
  if(offline||!server)throw new TypeError('simulated gateway outage');
  const response=await send(u.pathname,init);
  if(loseReply===u.pathname&&response.ok){
   loseReply=null;throw new TypeError('simulated connection loss after commit');
  }
  return response;
 };
 let landing,key;
 const keys={load:async()=>key,create:async()=>key??=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])};
 const event={addListener(){},removeListener(){}};
 const api={runtime:{id:EXTENSION_ID},tabs:{onUpdated:event,onRemoved:event,
  async create({url}){
   const state=new URL(url).searchParams.get('state');
   const result=await send('/desktop-auth/callback?code=fixture&state='+state,{},true);
   assert.equal(result.status,302);landing=result.headers.get('location');
   return {id:1,url:landing};
  },get:async()=>({url:landing}),remove:async()=>{}}};
 const durable=port(),selectionRepository=port(),localRepository=port(),accounts=new Map();
 let volatile=port(),offers=port(),controller,router,stop=null,blockBackup=false;
 const interruptions={
  load:async()=>structuredClone(stop),
  replace:async(before,after)=>{
   assert.deepEqual(stop,before);
   if(blockBackup)throw Error('simulated profile write failure');
   stop=structuredClone(after);
  }
 };
 const status=()=>controller.run({channel:ACCOUNT_CHANNEL,op:'status'});
 async function boot(browser=false,open=true){
  if(browser){volatile=port();volatile.block(blockBackup);offers=port()}
  const client=build.createFirstPartyClient({api,keys,fetchImpl,now:clientTime});
  const session=build.createFirstPartySession({client,durable,volatile,offers,interruptions,now:clientTime,elapsedNow:now});
  router=createWorkspaceRouter({selectionRepository,localRepository,accountSession:session,
   accountRepository:id=>{if(!accounts.has(id))accounts.set(id,port());return accounts.get(id)},
   makeAuthority:args=>createAuthority({...args,registry,readGrants:async()=>({permissions:['storage','alarms']})})});
  controller=build.createFirstPartyController({session,router});
  if(open)await controller.restoreForBoot();return status();
 }
 await boot();
 return {status,boot,restart,revoked,provider,operations,reviews,
  shutdown:()=>server.shutdown(),
  async resumeDrained(){
   assert.equal(await server.shutdown(),true);
   await close(retained);
   await restart(false,false,stopRecord);stopRecord=undefined;
  },
  send:(op,fields)=>controller.run({channel:ACCOUNT_CHANNEL,op,...fields}),stop:()=>structuredClone(stop),visits:()=>visits,choose:next=>subject=next,
  async cleanClose(){
   const documentId='paired-view',view=await controller.workspace({type:'boot'},documentId);
   assert.ok(view.ok);assert.equal(view.workspace.mode,'account');assert.equal(stop?.kind,'locked');
   const closed=await controller.run({channel:ACCOUNT_CHANNEL,op:'closeView',workspaceEpoch:view.workspace.epoch},{documentId});
   assert.ok(closed.ok);assert.equal(stop,null);
  },
  upgrade:browser=>{build=currentBuild;return boot(browser)},
  async signedOutRollback(target){
   assert.equal((await status()).status,'signed-out');
   assert.ok(target===previousBuilds.get('0.35.0')||target===currentBuild);
   build=target;return boot(true);
  },
  async retryFields(){return Object.keys(await durable.load()).sort()},
  async references(){
   return [(await durable.load())?.handle,(await volatile.load())?.handle,await offers.load()].some(Boolean);
  },
  blockSelection:v=>selectionRepository.block(v),
  outage:(mode,disconnected=!!mode)=>{
   selectionRepository.block(!!mode);durable.block(!!mode);
   blockBackup=mode==='total';
   volatile.block(mode==='all'||blockBackup);offline=disconnected;
  },
  shiftClock:ms=>clockOffset+=ms,
  loseNext:op=>{loseReply='/desktop-auth/'+op},
  // Roll back only the browser continuation and its workspace selection.
  // Keep the actual profile key and both account workspaces intact.
  async captureBrowser(){
   const d=await durable.load(),v=await volatile.load(),selection=await selectionRepository.load();
   return async()=>{
    await durable.save(d);await volatile.save(v);await selectionRepository.save(selection);
    return boot();
   };
  },
  // The controller holds only the most recent stop record. It is never
  // copied into either backup, the extension or a provider response.
  async snapshot(whole=false){
   if(postgres){await close();await pgCluster.snapshot();return restart()}
   await close(whole);copyFileSync(db,db+'.old');
   if(retained)copyFileSync(checkpointPath,db+'.old.checkpoint');
   if(whole)await restart(false,false,stopRecord);
   else await restart();
   stopRecord=undefined;
  },
  async restoreOlder(whole=false){
   if(postgres){await close();await pgCluster.restoreOlder();return restart()}
   await close(whole);copyFileSync(db,db+'.latest');copyFileSync(db+'.old',db);
   if(retained)copyFileSync(db+'.old.checkpoint',db+'.checkpoint');
   if(whole){
    copyFileSync(checkpointPath,db+'.latest.checkpoint');
    copyFileSync(db+'.old.checkpoint',checkpointPath);
    await restart(false,false,stopRecord);
   }else await restart();
  },
  async restoreLatest(whole=false){
   if(postgres){await close();await pgCluster.restoreLatest();return restart()}
   await close();copyFileSync(db+'.latest',db);
   if(whole){
    copyFileSync(db+'.latest.checkpoint',checkpointPath);
    await restart(false,false,stopRecord);
    stopRecord=undefined;
   }else await restart();
  },
  async loseStopRecord(){
   await close(true);stopRecord=undefined;
   await restart(false,false,null);
  },
  async run(op,fields={},full=false){
   return controller.run({channel:ACCOUNT_CHANNEL,op,actionRevision:(await status()).actionRevision,...fields},{full});
  },
  async theme(preset){
   const {epoch}=await router.inspectAccount();
   const result=await router.run({type:preset?'theme':'read',workspaceEpoch:epoch,patch:{preset}});
   return result.state?.theme?.preset;
  },
  async advance(ms){
   time+=ms;
   for(const job of scheduled.splice(0))if(time>=job.due)await job.fn();else scheduled.push(job);
  }};
}

test('development: switched account survives one hour away and expires after a day idle',async t=>{
 const f=await fixture(t,currentBuild,true);
 assert.ok((await f.run('signIn',{remember:true})).ok);
 await f.advance(3000);f.choose('user_B');
 assert.ok((await f.run('signIn',{remember:true})).ok);
 await f.cleanClose();await f.advance(3600000);await f.restart();
 const state=await f.boot(true);
 assert.equal(state.accountLabel,'user_b@example.test');
 assert.ok(state.remembered);
 assert.equal(f.visits(),2);
 assert.deepEqual(f.revoked,['session_1']);
 await f.cleanClose();await f.advance(86400001);await f.restart();
 assert.equal((await f.boot(true)).status,'signed-out');
 assert.equal(f.visits(),2);
 assert.deepEqual(f.revoked,['session_1','session_2']);
});

// Phase 1. Both direction changes and a full browser exit happen on the
// same profile. A refused renewal must never fall back to the first account.
for(const denied of [false,true])for(const remember of [false,true]){
 test('switch restart: prior Remember '+remember+', next renewal denied '+denied,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');
  await f.advance(3000);f.choose('user_B');
  assert.ok((await f.run('signIn',{remember:true})).ok);
  assert.equal(await f.theme(),'harbor');
  assert.equal(await f.theme('azure'),'azure');
  assert.deepEqual(f.revoked,['session_1']);
  await f.cleanClose();await f.advance(3000);await f.restart();
  const refresh=f.provider.refresh,seen=[];
  f.provider.refresh=async token=>{
   seen.push(token);
   if(denied)throw contract.fault('denied');
   return refresh(token);
  };
  const b=await f.boot(true);
  assert.deepEqual(seen,['synthetic-refresh-2']);
  assert.equal(f.visits(),2);
  if(denied){
   assert.equal(b.status,'signed-out');
   assert.ok(!b.accountLabel&&!b.remembered&&!b.canRecheck);
   assert.equal(await f.theme(),undefined);
   assert.deepEqual(f.revoked,['session_1','session_2']);
   assert.equal((await f.boot(true)).status,'signed-out');
   assert.equal(seen.length,1);
  }else{
   assert.equal(b.accountLabel,'user_b@example.test');
   assert.equal(await f.theme(),'azure');
   assert.ok(b.remembered);
  }
  f.provider.refresh=refresh;
  await f.advance(3000);f.choose('user_A');
  assert.ok((await f.run('signIn',{remember:false})).ok);
  assert.equal(await f.theme(),'forest');
  assert.equal((await f.status()).remembered,false);
  await f.cleanClose();await f.restart();
  const n=f.operations.length;
  const end=await f.boot(true);
  assert.equal(end.status,'signed-out');
  assert.ok(!end.accountLabel&&!end.remembered);
  assert.equal(f.operations.length,n);
  assert.equal(f.visits(),3);
 });
}

for(const restart of [false,true])for(const remember of [false,true]){
 test('switch restart: sign out with a pending offer, worker restart '+restart+', Remember '+remember,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.ok((await f.run('lock')).ok);
  await f.advance(3000);f.choose('user_B');
  assert.equal((await f.run('recheck')).notice,'switch-offered');
  const stale=(await f.status()).actionRevision;
  if(restart){await f.restart();assert.ok((await f.boot()).switchOffered)}
  assert.ok((await f.run('signOut')).ok);
  assert.deepEqual(f.revoked.slice().sort(),['session_1','session_2']);
  assert.equal((await f.send('confirmSwitch',{actionRevision:stale})).ok,false);
  assert.equal((await f.status()).switchOffered,false);
  assert.equal(await f.references(),false);
  const operations=f.operations.length;
  const cold=await f.boot(true);
  assert.equal(cold.status,'signed-out');
  assert.ok(!cold.accountLabel&&!cold.canRecheck);
  assert.equal(await f.theme(),undefined);
  assert.equal(f.operations.length,operations);assert.equal(f.visits(),2);
 });
}

// Only a fully reconciled, explicitly signed-out profile is a rollback
// candidate. Exercise the prior V8 account modules offline, then return.
if(previousBuilds.has('0.35.0'))for(const remember of [false,true]){
 test('switch restart: signed-out module rollback and return, Remember '+remember,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');
  await f.advance(3000);f.choose('user_B');
  assert.ok((await f.run('signIn',{remember:!remember})).ok);
  assert.equal(await f.theme('azure'),'azure');
  assert.ok((await f.run('signOut')).ok);
  assert.deepEqual(f.revoked,['session_1','session_2']);
  assert.equal(await f.references(),false);
  const n=f.operations.length;
  for(const build of [previousBuilds.get('0.35.0'),currentBuild]){
   const s=await f.signedOutRollback(build);
   assert.equal(s.status,'signed-out');assert.ok(!s.accountLabel&&!s.canRecheck);
   assert.equal(await f.theme(),undefined);
   assert.equal(f.operations.length,n);
  }
  for(const [who,theme] of [['user_A','forest'],['user_B','azure']]){
   await f.advance(3000);f.choose(who);
   assert.ok((await f.run('signIn')).ok);
   assert.equal(await f.theme(),theme);
  }
  assert.ok((await f.run('signOut')).ok);
  assert.equal(f.revoked.length,4);
 });
}

for(const loss of [false,true])for(const remember of [false,true])for(const mode of ['active','locked','signout']){
 test('restart '+(loss?'without':'with')+' ledger, '+mode+', Remember '+remember,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');
  if(mode==='locked')assert.ok((await f.run('lock')).ok);
  if(mode==='active')await f.cleanClose();
  await f.advance(3000);await f.restart(loss);
  if(mode==='signout')assert.equal((await f.run('signOut')).ok,!loss);
  const boot=await f.boot();
  if(mode==='locked'){
   assert.equal(boot.status,'verification-required');assert.equal(await f.theme(),undefined);
   assert.equal((await f.run('recheck')).ok,!loss);
  }
  if(loss){
   const status=await f.status();
   assert.equal(status.notice,'session-lost');assert.equal(status.status,'signed-out');
   assert.ok(status.canSignIn&&!status.remembered&&!status.accountLabel&&!status.canRecheck);
   assert.equal(await f.theme(),undefined);assert.equal(f.visits(),1);
   assert.equal((await f.boot(true)).notice,'session-lost');
   assert.deepEqual(f.revoked,[]);
  }else if(mode==='signout'){
   assert.equal(boot.status,'signed-out');assert.equal(f.revoked.length,1);
  }else assert.equal(await f.theme(),'forest');
  f.choose('user_B');assert.ok((await f.run('signIn')).ok);
  assert.equal(await f.theme(),'harbor');assert.equal((await f.status()).remembered,false);
  await f.advance(3000);f.choose('user_A');
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,remember);
  assert.ok((await f.run('signOut')).ok);
 });
}
for(const restart of [false,true])for(const choice of ['wait','declineSwitch','confirmSwitch']){
 test('alternate '+choice+', gateway restart '+restart,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember:true})).ok);
  await f.advance(3000);assert.ok((await f.run('lock')).ok);
  f.choose('user_B');assert.equal((await f.run('recheck')).notice,'switch-offered');
  if(choice!=='wait')assert.ok((await f.run(choice)).ok);
  if(restart)await f.restart();
  await f.advance(120000);
  assert.equal((await f.status()).switchOffered,false);
  assert.equal(f.visits(),2);
  if(choice==='confirmSwitch'){
   assert.deepEqual(f.revoked,['session_1']);assert.equal((await f.status()).accountLabel,'user_b@example.test');
  }else{
   assert.deepEqual(f.revoked,['session_2']);assert.equal(await f.theme(),undefined);
   assert.equal((await f.run('confirmSwitch')).ok,false);
  }
  assert.ok((await f.run('signOut')).ok);
  assert.deepEqual(f.revoked.slice().sort(),['session_1','session_2']);
 });
}

for(const remember of [false,true]){
 test('lost logout receipt plus stale backup, Remember '+remember,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  await f.theme('forest');await f.snapshot();
  f.loseNext('revoke');
  assert.equal((await f.run('signOut')).notice,'revocation-pending');
  assert.deepEqual(f.revoked,['session_1']);
  await assert.rejects(f.restoreOlder(),{code:'storage'});
  const locked=await f.boot(true);
  assert.equal(locked.status,'signed-out');assert.ok(locked.canRetryRevocation&&!locked.canSignIn);
  assert.equal(await f.theme(),undefined);
  assert.equal((await f.run('retryRevocation')).ok,false);
  await f.restoreLatest();
  assert.ok((await f.run('retryRevocation')).ok);
  assert.deepEqual(f.revoked,['session_1']);assert.equal(f.visits(),1);
  assert.equal((await f.boot(true)).status,'signed-out');
  f.choose('user_B');assert.ok((await f.run('signIn')).ok);
  assert.equal(await f.theme(),'harbor');assert.ok((await f.run('signOut')).ok);
 });
 test('lost renewal receipt recovers with only the committed rotation, Remember '+remember,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
  await f.theme('forest');await f.advance(2000);
  const refresh=f.provider.refresh,seen=[],next='synthetic-rotated-token';
  f.provider.refresh=async token=>{
   seen.push(token);return {...await refresh(seen[0]),refreshToken:next};
  };
  f.loseNext('renew');
  await f.cleanClose();
  const state=await f.boot(remember);
  assert.equal(state.status,'verification-required');
  assert.ok(!state.accountLabel&&state.canRecheck);assert.equal(await f.theme(),undefined);
  await f.restart();assert.ok((await f.run('recheck')).ok);
  assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,remember);
  assert.deepEqual(seen,['synthetic-refresh-1',next]);assert.equal(f.visits(),1);
  assert.deepEqual(f.revoked,[]);assert.ok((await f.run('signOut')).ok);
 });
 for(const terminal of [false,true])test('refresh outage then '+(terminal?'refusal':'recovery')+', Remember '+remember,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
  await f.theme('forest');await f.advance(2000);
  const refresh=f.provider.refresh;let calls=0;
  f.provider.refresh=async token=>{
   if(++calls===1)throw contract.fault('unavailable');
   if(terminal)throw contract.fault('denied');
   return refresh(token);
  };
  await f.cleanClose();
  const state=await f.boot(remember);
  assert.equal(state.status,'verification-required');assert.ok(!state.accountLabel&&state.canRecheck);
  assert.equal(await f.theme(),undefined);
  await f.restart();await f.advance(999);
  assert.equal((await f.run('recheck')).ok,false);assert.equal(calls,1);
  assert.equal(await f.theme(),undefined);assert.deepEqual(f.revoked,[]);
  await f.advance(1);
  assert.equal((await f.run('recheck')).ok,!terminal);assert.equal(calls,2);
  assert.equal(f.visits(),1);
  if(terminal){
   assert.equal(await f.theme(),undefined);assert.deepEqual(f.revoked,['session_1']);
   assert.equal((await f.boot(true)).status,'signed-out');
   f.choose('user_B');assert.ok((await f.run('signIn')).ok);assert.equal(await f.theme(),'harbor');
  }else{
   assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,remember);
   assert.deepEqual(f.revoked,[]);
  }
  assert.ok((await f.run('signOut')).ok);
 });
}

for(const replacing of [false,true])for(const step of ['start','complete','accept']){
 test('lost '+step+' reply during '+(replacing?'switch':'initial sign-in')+' cannot attach a desktop',async t=>{
  const f=await fixture(t);
  if(replacing){
   assert.ok((await f.run('signIn',{remember:true})).ok);
   await f.theme('forest');await f.advance(3000);f.choose('user_B');
  }
  f.loseNext(step);
  assert.equal((await f.run('signIn',{remember:true})).ok,false);
  assert.equal(await f.theme(),undefined);
  const visits=Number(replacing)+Number(step!=='start');
  assert.equal(f.visits(),visits);
  await f.restart();await f.advance(120000);
  const state=await f.boot(true);
  assert.equal(state.status,replacing&&step!=='accept'?'verification-required':'signed-out');
  assert.ok(!state.accountLabel);assert.equal(await f.theme(),undefined);
  assert.equal(f.visits(),visits);
  if(state.canSignOut)assert.ok((await f.run('signOut')).ok);
  const expected=Array.from({length:visits},(_,i)=>'session_'+(i+1));
  assert.deepEqual([...f.revoked].sort(),expected);
  assert.ok((await f.run('signIn')).ok);assert.equal(await f.theme(),'harbor');
  assert.ok((await f.run('signOut')).ok);
 });
}

for(const remember of [false,true])for(const action of ['signOut','switch','expired','pending']){
 test('older browser continuation after '+action+', Remember '+remember,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);await f.theme('forest');
  const restoreOld=await f.captureBrowser();
  await f.advance(3000);
  let restoreCurrent;
  const revoke=f.provider.revoke;
  if(action==='switch'){
   f.choose('user_B');assert.ok((await f.run('signIn',{remember})).ok);
   await f.theme('harbor');restoreCurrent=await f.captureBrowser();
  }else if(action==='expired'){
   await f.advance(1800000);
  }else{
   if(action==='pending')f.provider.revoke=async()=>false;
   assert.equal((await f.run('signOut')).ok,action==='signOut');
  }
  if(action!=='expired')await f.restart();
  const stale=await restoreOld();
  assert.equal(stale.status,'signed-out');
  assert.ok(!stale.accountLabel&&!stale.canRecheck&&!stale.remembered);
  assert.equal(await f.theme(),undefined);
  assert.equal(f.visits(),action==='switch'?2:1);
  if(action==='pending'){
   assert.ok(stale.canRetryRevocation&&!stale.canSignIn);
   f.provider.revoke=revoke;assert.ok((await f.run('retryRevocation')).ok);
  }
  assert.deepEqual(f.revoked,action==='expired'?[]:['session_1']);
  if(restoreCurrent){
   const current=await restoreCurrent();
   assert.equal(current.accountLabel,'user_b@example.test');assert.equal(current.remembered,remember);
   assert.equal(await f.theme(),'harbor');assert.ok((await f.run('signOut')).ok);
   assert.deepEqual(f.revoked,['session_1','session_2']);
  }
 });
}

for(const remember of [false,true])for(const action of ['lock','signIn','signOut','useLocal']){
 test('blocked selection write for '+action+', Remember '+remember,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
  await f.theme('forest');await f.advance(3000);
  f.blockSelection(true);
  // A stale popup cannot send an active account straight into guest mode.
  if(action==='useLocal')assert.equal((await f.run(action)).notice,'open-full');
  const failed=await f.run(action,{},action==='useLocal');
  assert.equal(failed.ok,false);assert.equal(failed.notice,'storage-interrupted');
  assert.equal(await f.theme(),undefined);assert.equal(f.visits(),1);
  f.blockSelection(false);await f.restart();
  const state=await f.boot(remember);
  assert.equal(await f.theme(),undefined);assert.ok(!state.accountLabel);
  if(action==='signOut'||action==='useLocal'){
   assert.deepEqual(f.revoked,['session_1']);assert.equal(state.status,'signed-out');
  }else{
   assert.equal(state.workspaceMode,'locked');assert.ok(state.canRecheck);
   assert.deepEqual(f.revoked,[]);assert.equal(f.visits(),1);
   assert.ok((await f.run('recheck')).ok);assert.equal(f.visits(),2);
   assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,remember);
   assert.deepEqual(f.revoked,['session_1']);assert.ok((await f.run('signOut')).ok);
  }
 });
}

// A real extension update clears session storage. Keeping it in half of
// these simulations also covers a worker-only replacement with surviving data.
const protectsOpenViews=version=>['0.34.0','0.35.0','0.36.0','0.37.0','0.38.0','0.39.0','0.40.0'].includes(version);
for(const [version,previousBuild] of previousBuilds)for(const remember of [false,true])for(const browser of [false,true])for(const mode of ['active','locked','pending','offer','signed-out','expired',...(protectsOpenViews(version)?['interrupted']:[])]){
 test(version+' to '+receipt.version+', Remember '+remember+', session storage cleared '+browser+', '+mode,async t=>{
  const f=await fixture(t,previousBuild);
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');
  await f.advance(3000);
  // Starting with 0.34.0 a clean last close is required. Replace the
  // worker without that acknowledgment in a separate set of cases.
  if(protectsOpenViews(version)&&mode==='active')await f.cleanClose();
  if(mode==='interrupted')assert.equal(f.stop()?.kind,'locked');
  const revoke=f.provider.revoke;
  if(mode==='locked'||mode==='offer')assert.ok((await f.run('lock')).ok);
  if(mode==='offer'){f.choose('user_B');assert.equal((await f.run('recheck')).notice,'switch-offered')}
  if(mode==='pending'){f.provider.revoke=async()=>false;assert.equal((await f.run('signOut')).notice,'revocation-pending')}
  if(mode==='signed-out')assert.ok((await f.run('signOut')).ok);
  if(mode==='expired')await f.advance(1800000);else await f.restart();
  const visits=f.visits(),requests=f.operations.length;
  const status=await f.upgrade(browser);
  if(mode==='interrupted')assert.equal(f.operations.length,requests);
  assert.equal(f.visits(),visits);
  const retained=remember||!browser;
  if(mode==='active'&&retained){
   assert.equal(status.status,'signed-in');
   assert.equal(await f.theme(),'forest');assert.equal(status.remembered,remember);
  }else{
   assert.equal(await f.theme(),undefined);assert.ok(!status.accountLabel);
   if(['offer','locked','interrupted'].includes(mode)&&retained){
    assert.equal(status.status,'verification-required');
    assert.equal(status.switchOffered,mode==='offer'&&!browser);
    if(mode==='interrupted'){
     assert.equal(status.workspaceMode,'locked');assert.ok(status.canRecheck);
     assert.ok((await f.run('recheck')).ok);assert.equal(f.visits(),visits+1);
     assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,remember);
    }
   }else assert.equal(status.status,'signed-out');
  }
  if(mode==='pending'){
   assert.ok(!status.canSignIn&&status.canRetryRevocation);
   assert.deepEqual(await f.retryFields(),['absoluteExpiresAt','handle','kind','ledgerId','schema']);
   f.provider.revoke=revoke;
   assert.ok((await f.run('retryRevocation')).ok);
   assert.deepEqual(f.revoked,['session_1']);
  }
  if(mode==='expired'){
   assert.equal(status.remembered,false);assert.equal(await f.references(),false);
  }
 });
}

for(const remember of [false,true])for(const mode of ['local','all'])for(const action of ['lock','signIn','signOut','useLocal']){
 test('offline during '+action+' with '+mode+' storage blocked, Remember '+remember,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');await f.advance(3000);
  f.outage(mode);
  const result=await f.run(action,{},action==='useLocal');
  assert.ok(!result.ok);assert.equal(result.notice,'storage-interrupted');
  assert.equal(await f.theme(),undefined);assert.deepEqual(f.revoked,[]);
  if(mode==='local')await f.boot(); // session storage survived the worker
  assert.equal((await f.status()).notice,mode==='local'&&!remember&&['lock','signIn'].includes(action)?'verification-required':'storage-interrupted');
  await f.restart();f.outage(null);
  const repaired=await f.status();
  assert.ok(!repaired.accountLabel);assert.deepEqual(f.revoked,[]);
  const after=await f.boot(true);
  assert.equal(await f.theme(),undefined);
  assert.ok(!after.accountLabel);assert.equal(f.visits(),1);
  if(['signOut','useLocal'].includes(action)){
   assert.ok(after.canRetryRevocation&&!after.canRecheck);
   assert.deepEqual(await f.retryFields(),['absoluteExpiresAt','handle','kind','ledgerId','schema']);
   assert.ok((await f.run('retryRevocation')).ok);assert.deepEqual(f.revoked,['session_1']);
  }else if(remember){
   assert.equal(after.workspaceMode,'locked');assert.ok(after.canRecheck);
   assert.ok((await f.run('recheck')).ok);assert.equal(f.visits(),2);
   assert.equal(await f.theme(),'forest');assert.ok((await f.status()).remembered);
   assert.ok((await f.run('signOut')).ok);
  }else{
   assert.equal(after.status,'signed-out');assert.ok(!after.canRecheck&&!after.remembered);
  }
 });
}

for(const remember of [false,true])for(const change of ['rewind','sleep','stalled']){
 test('client time '+change+' requires fresh verification, Remember '+remember,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');
  await f.advance(change==='rewind'?3000:300000);
  const offset=change==='rewind'?-60000:change==='stalled'?-300000:0;
  f.shiftClock(offset);
  assert.equal(await f.theme('azure'),undefined);
  f.shiftClock(-offset);
  assert.equal(await f.theme(),undefined);
  const s=await f.status();assert.ok(!s.accountLabel&&s.canRecheck);
  assert.deepEqual(f.revoked,[]);assert.equal(f.visits(),1);
  assert.ok((await f.run('recheck')).ok);assert.equal(f.visits(),1);
  assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,remember);
  assert.ok((await f.run('signOut')).ok);
 });
}

// Simulate losing the worker or whole browser before any repair. Keep the
// profile key and the independent stop slot across both, just as in Chromium.
for(const remember of [false,true])for(const mode of ['local','all'])for(const browser of [false,true])for(const action of ['lock','signIn','signOut','useLocal']){
 test('immediate exit during '+action+', blocked '+mode+', browser exit '+browser+', Remember '+remember,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');await f.advance(3000);
  const logout=action==='signOut'||action==='useLocal';
  f.outage(mode);
  assert.deepEqual(await f.run(action,{},action==='useLocal'),{ok:false,notice:'storage-interrupted'});
  const before=f.operations.length;
  if(remember)assert.equal(f.stop()?.kind,logout?'revoke':'locked');
  await f.restart();f.outage(null);
  const s=await f.boot(browser);
  assert.equal(f.operations.length,before);assert.equal(f.visits(),1);
  assert.ok(!s.accountLabel);assert.equal(await f.theme(),undefined);
  assert.deepEqual(f.revoked,[]);assert.equal(f.stop(),null);
  if(browser&&!remember){
   assert.equal(s.status,'signed-out');assert.ok(!s.canRecheck&&!s.remembered);
   assert.equal(await f.references(),false);
  }else if(logout){
   assert.ok(s.canRetryRevocation&&!s.canRecheck&&!s.remembered);
   assert.ok((await f.run('retryRevocation')).ok);assert.deepEqual(f.revoked,['session_1']);
  }else{
   assert.equal(s.workspaceMode,'locked');assert.ok(s.canRecheck);
   assert.ok((await f.run('recheck')).ok);assert.equal(f.visits(),2);
   assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,remember);
   assert.ok((await f.run('signOut')).ok);
  }
 });
}

for(const mode of ['local','all'])for(const action of ['signOut','useLocal'])for(const dropped of [false,true]){
 test('gateway committed '+action+' before browser exit, blocked '+mode+', lost reply '+dropped,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember:true})).ok);
  await f.advance(3000);
  f.outage(mode,false);
  if(dropped)f.loseNext('revoke');
  assert.equal((await f.run(action,{},action==='useLocal')).notice,'storage-interrupted');
  assert.deepEqual(f.revoked,['session_1']);assert.equal(f.stop()?.kind,'revoke');
  await f.restart();f.outage(null);
  const s=await f.boot(true);
  assert.ok(s.canRetryRevocation&&!s.canRecheck&&!s.accountLabel);
  assert.ok(!f.operations.includes('renew'));assert.equal(await f.theme(),undefined);
  assert.ok((await f.run('retryRevocation')).ok);
  assert.equal(f.operations.filter(v=>v==='revoke').length,2);
  assert.deepEqual(f.revoked,['session_1']);assert.equal(f.stop(),null);
  assert.equal((await f.boot(true)).status,'signed-out');
 });
}

// Distinguish lost replies from the provider to the gateway from responses
// lost after the gateway already committed. Only verified ownership permits
// cleanup. The fixture can see the orphan, the gateway cannot identify it.
for(const remember of [false,true]){
 for(const replacing of [false,true])test('provider exchange completed without a reply, switch '+replacing+', Remember '+remember,async t=>{
  const f=await fixture(t);
  if(replacing){
   assert.ok((await f.run('signIn',{remember})).ok);await f.theme('forest');
   await f.advance(3000);f.choose('user_B');
  }
  const exchange=f.provider.exchange;let unknown;
  f.provider.exchange=async()=>{
   unknown=(await exchange()).sid;
   throw contract.fault('unavailable');
  };
  const result=await f.run('signIn',{remember});
  assert.deepEqual(result,{ok:false,notice:'unavailable'});assert.ok(unknown);
  assert.equal(await f.theme(),undefined);assert.deepEqual(f.revoked,[]);
  assert.equal(f.reviews(),1);
  f.provider.exchange=exchange;await f.restart();await f.advance(120000);
  assert.equal(f.reviews(),2);
  const visits=f.visits(),state=await f.boot(remember);
  assert.equal(f.visits(),visits);assert.ok(!state.accountLabel);assert.deepEqual(f.revoked,[]);
  if(replacing){
   assert.ok(state.canRecheck);assert.equal(state.workspaceMode,'locked');
   f.choose('user_A');assert.ok((await f.run('recheck')).ok);
   assert.equal(await f.theme(),'forest');
  }else{
   assert.equal(state.status,'signed-out');
   assert.ok((await f.run('signIn',{remember})).ok);
  }
  assert.ok((await f.run('signOut')).ok);assert.ok(!f.revoked.includes(unknown));
  assert.equal(f.visits(),visits+1);
  await f.restart();assert.equal(f.reviews(),3);
  assert.ok(!f.revoked.includes(unknown));
 });
 for(const confirmed of [true,false])test('lost provider revocation, later confirmation '+confirmed+', Remember '+remember,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
  const attempts=[];
  f.provider.revoke=async sid=>{
   attempts.push(sid);
   if(attempts.length===1)throw contract.fault('unavailable');
   return confirmed;
  };
  assert.equal((await f.run('signOut')).notice,'revocation-pending');
  await f.restart();const s=await f.boot(true);
  assert.ok(s.canRetryRevocation&&!s.canRecheck&&!s.accountLabel);
  assert.equal((await f.run('retryRevocation')).ok,confirmed);
  assert.equal((await f.status()).canRetryRevocation,!confirmed);
  assert.deepEqual(attempts,['session_1','session_1']);
  assert.equal(await f.theme(),undefined);assert.equal(f.visits(),1);
 });
}

// The profile and the application backup can both be stale. Keep the
// retained checkpoint outside both, then restore both server files with
// only the current stop record kept separate. Never listen on mismatch.
if(retained||postgres)for(const whole of (postgres?[false]:[false,true]))for(const remember of [false,true])for(const action of ['signOut','switch','pending','lost-reply']){
 test('old browser and '+(whole?'two restored server files':'application backup')+' after '+action+', Remember '+remember,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');
  const restoreOld=await f.captureBrowser(),revoke=f.provider.revoke;
  await f.snapshot(whole);await f.advance(3000);
  let restoreCurrent;
  if(action==='switch'){
   f.choose('user_B');assert.ok((await f.run('signIn',{remember})).ok);
   assert.equal(await f.theme('azure'),'azure');
   restoreCurrent=await f.captureBrowser();
  }else{
   if(action==='pending')f.provider.revoke=async()=>false;
   if(action==='lost-reply')f.loseNext('revoke');
   assert.equal((await f.run('signOut')).ok,action==='signOut');
  }
  const seen=f.visits(),revoked=[...f.revoked];
  await assert.rejects(f.restoreOlder(whole),{code:'storage'});
  const blocked=await restoreOld();
  assert.equal(blocked.status,'verification-required');assert.ok(!blocked.accountLabel);
  assert.equal(await f.theme(),undefined);assert.equal((await f.run('recheck')).ok,false);
  assert.equal(f.visits(),seen);assert.deepEqual(f.revoked,revoked);
  await f.restoreLatest(whole);
  // Reconnect deliberately in the worker that protected the offline view.
  // A replacement worker must lock rather than silently retry that grant.
  assert.equal((await f.run('recheck')).ok,false);
  const current=await f.boot();
  assert.equal(current.status,'signed-out');assert.ok(!current.accountLabel&&!current.canRecheck);
  assert.equal(await f.theme(),undefined);assert.equal(f.visits(),seen);
  if(action==='pending'){
   assert.ok(current.canRetryRevocation&&!current.canSignIn);
   f.provider.revoke=revoke;assert.ok((await f.run('retryRevocation')).ok);
  }
  assert.deepEqual(f.revoked,['session_1']);
  if(restoreCurrent){
   const next=await restoreCurrent();
   assert.equal(next.accountLabel,'user_b@example.test');assert.equal(next.remembered,remember);
   assert.equal(await f.theme(),'azure');assert.ok((await f.run('signOut')).ok);
   assert.deepEqual(f.revoked,['session_1','session_2']);
  }
 });
}

// Losing the external record is not proof of revocation. Use a new pair
// only after confirming all outstanding provider sessions in the simulator.
if(retained)for(const remember of [false,true])for(const dropped of [false,true]){
 test('missing stop record, fresh generation after reconciliation, lost reply '+dropped+', Remember '+remember,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');
  const restoreOld=await f.captureBrowser();
  if(dropped)f.loseNext('revoke');
  assert.equal((await f.run('signOut')).ok,!dropped);
  await assert.rejects(f.loseStopRecord(),{code:'configuration'});
  await assert.rejects(f.restart(),{code:'storage'});
  const closed=await restoreOld();
  assert.equal(closed.status,'verification-required');assert.ok(!closed.accountLabel);
  assert.equal(await f.theme(),undefined);assert.equal(f.visits(),1);
  assert.deepEqual(f.revoked,['session_1']);
  await f.advance(3000);await f.restart(true);
  assert.equal((await f.run('recheck')).ok,false);
  const reset=await restoreOld();
  assert.equal(reset.status,'signed-out');assert.equal(reset.notice,'session-lost');
  assert.ok(reset.canSignIn&&!reset.canRecheck&&!reset.remembered&&!reset.accountLabel);
  assert.equal(await f.theme(),undefined);assert.equal(f.visits(),1);
  assert.equal((await f.boot(true)).notice,'session-lost');
  // An explicit, fresh verification for B cannot open A's preferences.
  f.choose('user_B');assert.ok((await f.run('signIn')).ok);
  assert.equal(await f.theme(),'harbor');assert.equal((await f.status()).remembered,false);
  await f.advance(3000);f.choose('user_A');assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,remember);
  assert.ok((await f.run('signOut')).ok);assert.deepEqual(f.revoked,['session_1','session_2','session_3']);
 });
}

if(retained)for(const remember of [false,true]){
 test('missing stop record during pending sign-out cannot imply cleanup, Remember '+remember,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  await f.theme('forest');
  f.provider.revoke=async()=>false;
  assert.equal((await f.run('signOut')).notice,'revocation-pending');
  await assert.rejects(f.loseStopRecord(),{code:'configuration'});
  await assert.rejects(f.restart(),{code:'storage'});
  for(const browser of [false,true]){
   const s=await f.boot(browser);
   assert.ok(s.canRetryRevocation&&!s.canSignIn&&!s.accountLabel);
   assert.equal((await f.run('retryRevocation')).ok,false);
   assert.equal(await f.theme(),undefined);
   assert.deepEqual(f.revoked,[]);assert.equal(f.visits(),1);
  }
  // No generation replacement when the operator has no confirmation.
 });
 test('stale provider authentication cannot reopen a reset desktop, Remember '+remember,async t=>{
  const f=await fixture(t),exchange=f.provider.exchange;
  let original;
  f.provider.exchange=async()=>original=await exchange();
  assert.ok((await f.run('signIn',{remember})).ok);
  await f.theme('forest');const restoreOld=await f.captureBrowser();
  assert.ok((await f.run('signOut')).ok);assert.deepEqual(f.revoked,['session_1']);
  await assert.rejects(f.loseStopRecord(),{code:'configuration'});
  await f.advance(5000);await f.restart(true);
  assert.equal((await restoreOld()).notice,'session-lost');
  // Return a still time-valid provider record with old authentication.
  f.provider.exchange=async()=>({...original});
  assert.equal((await f.run('signIn',{remember})).ok,false);
  assert.equal(await f.theme(),undefined);
  assert.equal((await f.boot(true)).notice,'session-lost');
  assert.deepEqual(f.revoked,['session_1']);
  f.provider.exchange=exchange;
  assert.ok((await f.run('signIn')).ok);
  assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,false);
  assert.ok((await f.run('signOut')).ok);assert.deepEqual(f.revoked,['session_1','session_2']);
 });
}

// Availability checks precede provider submission. A failed check burns
// only this callback. Neither a restart nor an unrelated cleanup retries it.
for(const remember of [false,true])for(const replacing of [false,true]){
 test('verification service down before exchange, switch '+replacing+', Remember '+remember,async t=>{
  const f=await fixture(t);
  if(replacing){
   assert.ok((await f.run('signIn',{remember})).ok);
   await f.theme('forest');await f.advance(3000);f.choose('user_B');
  }
  const prepare=f.provider.prepareExchange,before=f.visits();
  f.provider.prepareExchange=async()=>{throw contract.fault('unavailable')};
  assert.deepEqual(await f.run('signIn',{remember}),{ok:false,notice:'unavailable'});
  assert.equal(f.visits(),before);assert.equal(f.reviews(),0);
  f.provider.prepareExchange=prepare;await f.restart();await f.advance(120000);
  const state=await f.boot(remember);
  assert.equal(await f.theme(),undefined);assert.ok(!state.accountLabel);
  assert.equal(f.visits(),before);assert.deepEqual(f.revoked,[]);
  assert.equal(f.reviews(),0);
  if(replacing){
   assert.ok(state.canRecheck);f.choose('user_A');
   assert.ok((await f.run('recheck')).ok);assert.equal(await f.theme(),'forest');
  }else{
   assert.ok(state.canSignIn);assert.ok((await f.run('signIn',{remember})).ok);
  }
  assert.equal(f.visits(),before+1);assert.ok((await f.run('signOut')).ok);
  await f.restart();assert.equal(f.reviews(),0);
 });
}

for(const remember of [false,true])for(const action of ['lock','signIn','signOut','useLocal']){
 test('retry after complete storage failure during '+action+', Remember '+remember,async t=>{
  const f=await fixture(t),logout=['signOut','useLocal'].includes(action);
  assert.ok((await f.run('signIn',{remember})).ok);assert.equal(await f.theme('forest'),'forest');
  f.outage('total');
  assert.equal((await f.run(action,{},action==='useLocal')).notice,'storage-interrupted');
  const prior=[...f.operations];
  assert.equal(f.stop()?.kind,'locked');assert.equal(await f.theme(),undefined);
  const s=await f.status();
  assert.equal(s.pendingSave,logout?'signOut':'lock');assert.equal(s.backupSaved,!logout);if(logout)assert.ok(s.lockProtected);
  assert.ok(!s.canRecheck&&!s.canSignIn&&!s.accountLabel);
  assert.equal((await f.run('retryStorage')).ok,false);
  await f.restart();f.outage(null);
  assert.ok((await f.run('retryStorage')).ok);
  const repaired=await f.boot();
  assert.equal(repaired.pendingSave,undefined);assert.equal(repaired.canRetryRevocation,logout);
  assert.equal(repaired.canRecheck,!logout);assert.equal(repaired.remembered,remember&&!logout);
  assert.deepEqual(f.operations,prior);assert.equal(await f.theme(),undefined);
  if(logout){
   assert.ok((await f.run('retryRevocation')).ok);
   assert.deepEqual(f.revoked,['session_1']);assert.equal(await f.references(),false);
  }else{
   // The clock still shows the original authentication instant. Even
   // after a successful repair, that proof must not reopen the account.
   assert.equal((await f.run('recheck')).ok,false);assert.equal(f.visits(),2);
   assert.equal(await f.theme(),undefined);assert.ok((await f.status()).canRecheck);
   await f.advance(3000);
   assert.ok((await f.run('recheck')).ok);assert.equal(await f.theme(),'forest');
   assert.equal((await f.status()).remembered,remember);
  }
 });
}
for(const browser of [false,true])for(const action of ['lock','signOut']){
 test('continued write failure at restart after '+action+', browser exit '+browser,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember:true})).ok);
  assert.equal(await f.theme('forest'),'forest');f.outage('total');
  assert.equal((await f.run(action)).ok,false);assert.equal(f.stop()?.kind,'locked');
  const prior=[...f.operations];await f.restart();f.outage('total',false);
  const blocked=await f.boot(browser);
  assert.equal(blocked.pendingSave,'lock');assert.equal(blocked.backupSaved,true);
  assert.equal(await f.theme(),undefined);assert.ok(!blocked.canRecheck&&!blocked.accountLabel);
  f.outage(null);assert.ok((await f.run('retryStorage')).ok);
  const repaired=await f.boot(true);assert.equal(repaired.workspaceMode,'locked');
  assert.equal(await f.theme(),undefined);assert.deepEqual(f.operations,prior);
  assert.ok((await f.run('signOut')).ok);assert.deepEqual(f.revoked,['session_1']);
 });
}

for(const op of ['lock','signOut'])for(const remember of [true,false]){
 test('displayed desktop handles '+op+' after idle worker loss, Remember '+remember,async t=>{
  const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');
  const old=await f.status();await f.boot(false,false);
  const i=f.operations.length;
  assert.ok((await stopDisplayedAccount(op,old.actionRevision,old.workspaceEpoch,f.send)).ok);
  const next=await f.boot();assert.equal(await f.theme(),undefined);
  assert.equal(next.status,op==='lock'?'verification-required':'signed-out');
  assert.deepEqual(f.operations.slice(i),op==='lock'?[]:['revoke']);
 });
}
for(const op of ['lock','signOut']){
 test('displayed desktop cannot redirect '+op+' to a replacement or a second worker',async t=>{
  const f=await fixture(t);await f.run('signIn',{remember:true});
  const a=await f.status();
  await f.advance(3000);f.choose('user_B');assert.ok((await f.run('signIn',{remember:true})).ok);
  assert.equal(await f.theme('azure'),'azure');
  const b=await f.status(),n=f.operations.length;
  assert.equal((await stopDisplayedAccount(op,b.actionRevision,a.workspaceEpoch,f.send)).notice,'state-changed');
  const stale=()=>stopDisplayedAccount(op,a.actionRevision,a.workspaceEpoch,f.send);
  assert.equal((await stale()).notice,'state-changed');
  await f.boot(false,false);
  assert.equal((await stale()).notice,'state-changed');
  const calls=[];
  const changing=async(command,fields)=>{
   calls.push(command);if(calls.length===3)await f.boot(false,false);
   return f.send(command,fields);
  };
  assert.equal((await stopDisplayedAccount(op,b.actionRevision,b.workspaceEpoch,changing)).notice,'state-changed');
  assert.deepEqual(calls,[op,'status',op]);assert.equal(f.operations.length,n);
  const locked=await f.boot();
  assert.equal(locked.workspaceMode,'locked');assert.equal(await f.theme(),undefined);
  await f.advance(3000);assert.ok((await f.run('recheck')).ok);
  assert.equal((await f.status()).accountLabel,'user_b@example.test');
  assert.equal(await f.theme(),'azure');
 });
}
test('a lost stop response does not trigger an automatic retry or boot',async()=>{
 const calls=[];
 const lost=async op=>{calls.push(op);throw Error('connection dropped')};
 await assert.rejects(stopDisplayedAccount('signOut','revision','epoch',lost),/connection dropped/);
 assert.equal((await stopDisplayedAccount('signIn','revision','epoch',lost)).ok,false);
 assert.equal((await stopDisplayedAccount('lock','revision',null,lost)).ok,false);
 assert.deepEqual(calls,['signOut']);
});

// Keep the real HTTP request in flight while the listener is stopping.
// Control the simulated provider, never reach a hosted service.
async function stopDuring(f,method,request){
 const sent=Promise.withResolvers(),answer=Promise.withResolvers();
 const original=f.provider[method];
 f.provider[method]=async(...args)=>{
  sent.resolve();await answer.promise;return original(...args);
 };
 const pending=request();
 await Promise.race([sent.promise,pending.then(()=>assert.fail('operation completed before provider dispatch'))]);
 const stopped=f.shutdown();
 const tick=new Promise(resolve=>setImmediate(()=>resolve('waiting')));
 assert.equal(await Promise.race([stopped,tick]),'waiting');
 f.provider[method]=original;answer.resolve();
 const result=await pending;
 assert.equal(await stopped,true);
 await f.resumeDrained();
 return result;
}
for(const remember of [false,true]){
 for(const dropped of [false,true]){
  test('drain sign-out, dropped reply '+dropped+', Remember '+remember,async t=>{
   const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
   assert.equal(await f.theme('forest'),'forest');
   if(dropped)f.loseNext('revoke');
   const result=await stopDuring(f,'revoke',()=>f.run('signOut'));
   assert.equal(result.ok,!dropped);
   const state=await f.boot(true);
   assert.equal(state.status,'signed-out');assert.equal(state.canRetryRevocation,dropped);
   assert.ok(!state.canRecheck&&!state.accountLabel);assert.equal(await f.theme(),undefined);
   if(dropped)assert.ok((await f.run('retryRevocation')).ok);
   assert.equal(await f.references(),false);assert.deepEqual(f.revoked,['session_1']);
   assert.equal(f.visits(),1);assert.ok(!f.operations.includes('renew'));
  });
  test('drain switch during prior logout, dropped acceptance '+dropped+', Remember '+remember,async t=>{
   const f=await fixture(t);assert.ok((await f.run('signIn',{remember:!remember})).ok);
   assert.equal(await f.theme('forest'),'forest');await f.advance(3000);f.choose('user_B');
   if(dropped)f.loseNext('accept');
   const result=await stopDuring(f,'revoke',()=>f.run('signIn',{remember}));
   assert.equal(result.ok,!dropped);assert.deepEqual(f.revoked,['session_1']);
   if(dropped){
    const state=await f.boot(true);
    assert.ok(!state.accountLabel&&!state.canRecheck&&state.canRetryRevocation);
    assert.equal(await f.theme(),undefined);assert.ok((await f.run('retryRevocation')).ok);
   }else{
    assert.equal(await f.theme(),'harbor');assert.equal(await f.theme('azure'),'azure');
    await f.cleanClose();const next=await f.boot(remember);
    assert.equal(next.accountLabel,'user_b@example.test');assert.equal(next.remembered,remember);
    assert.equal(await f.theme(),'azure');assert.ok((await f.run('signOut')).ok);
   }
   assert.deepEqual(f.revoked,['session_1','session_2']);assert.equal(f.visits(),2);
   f.choose('user_A');await f.advance(3000);
   assert.ok((await f.run('signIn')).ok);assert.equal(await f.theme(),'forest');
   assert.ok((await f.run('signOut')).ok);
  });
  test('drain renewal, dropped reply '+dropped+', Remember '+remember,async t=>{
   const f=await fixture(t);assert.ok((await f.run('signIn',{remember})).ok);
   assert.equal(await f.theme('forest'),'forest');await f.cleanClose();
   const refresh=f.provider.refresh,seen=[],next='synthetic-rotated-token';
   f.provider.refresh=async token=>{
    seen.push(token);return {...await refresh(seen[0]),refreshToken:next};
   };
   if(dropped)f.loseNext('renew');
   const result=await stopDuring(f,'refresh',()=>f.boot(remember));
   if(dropped){
    assert.ok(result.canRecheck&&!result.accountLabel);assert.equal(await f.theme(),undefined);
    assert.ok((await f.run('recheck')).ok);
   }else{
    assert.equal(result.status,'signed-in');await f.cleanClose();
    assert.equal((await f.boot(remember)).status,'signed-in');
   }
   assert.deepEqual(seen,['synthetic-refresh-1',next]);assert.equal(f.visits(),1);
   assert.equal(await f.theme(),'forest');assert.equal((await f.status()).remembered,remember);
   assert.ok((await f.run('signOut')).ok);assert.deepEqual(f.revoked,['session_1']);
  });
 }
 for(const sent of [false,true]){
  test('drain sign-in with code submitted '+sent+', Remember '+remember,async t=>{
   const f=await fixture(t);
   const result=await stopDuring(f,sent?'exchange':'prepareExchange',()=>f.run('signIn',{remember}));
   assert.equal(result.ok,false);assert.equal(f.visits(),Number(sent));assert.equal(f.reviews(),0);
   const state=await f.boot(true);
   assert.equal(state.status,'signed-out');assert.ok(!state.accountLabel&&!state.remembered);
   assert.equal(await f.theme(),undefined);assert.deepEqual(f.revoked,[]);
   await f.advance(61000);assert.deepEqual(f.revoked,sent?['session_1']:[]);
   assert.ok((await f.run('signIn',{remember})).ok);
   assert.equal(f.visits(),Number(sent)+1);assert.equal((await f.status()).remembered,remember);
   assert.ok((await f.run('signOut')).ok);
   assert.deepEqual(f.revoked,sent?['session_1','session_2']:['session_1']);
  });
 }
}

// A release must pass every timing, even when nothing was writable until
// after the last worker disappeared. Never treat a successful renewal as
// an expected outcome or skip a case on account of a known defect.
if(release)for(const action of ['lock','signOut'])for(const browser of [false,true])
 for(const remember of [false,true])for(const repair of ['before exit','between workers','after boot']){
 test('release privacy: '+action+', browser exit '+browser+', Remember '+remember+', repair '+repair,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');await f.advance(3000);
  f.outage('total');
  assert.equal((await f.run(action)).ok,false);
  if(repair==='before exit'){
   f.outage(null);
   assert.ok((await f.run('retryStorage')).ok);
  }else if(repair==='between workers')f.outage(null);
  else f.outage('total',false);
  // No status, cleanup or deadline in the original worker after failure.
  const start=f.operations.length;
  const next=await f.boot(browser);
  const workspace=await f.theme();
  assert.equal(workspace,undefined,'A private workspace reopened after a failed '+action);
  assert.ok(!next.accountLabel,'Account identity appeared without verification');
  assert.deepEqual(f.operations.slice(start),[],'Unexpected automatic gateway request');
  if(repair==='after boot'){
   f.outage(null);
   await f.status();
   const again=await f.boot(browser);
   assert.ok(!again.accountLabel);assert.equal(await f.theme(),undefined);
   assert.deepEqual(f.operations.slice(start),[]);
  }
 });
}
if(!release)console.log('Development checks only. Run --release-check separately before acceptance.');
