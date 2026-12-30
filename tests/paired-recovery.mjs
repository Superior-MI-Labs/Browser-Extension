// Standalone qualification only. Run after building the staging archive:
// node tests/paired-recovery.mjs /path/to/Superior-MI-Platform
// Use Node 24 and Python 3. No hosted services, credentials or runtime imports
// from a sibling checkout. Copy only reviewed gateway bytes into a disposable root.
import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {createHash,randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {once} from 'node:events';
import {request} from 'node:http';
import {execFileSync} from 'node:child_process';

const platform=process.argv[2];
assert.ok(platform,'Pass the reviewed Platform checkout as the only argument');
const root=mkdtempSync(join(tmpdir(),'desktop-pair-'));
after(()=>rmSync(root,{recursive:true,force:true}));
const sha256=b=>createHash('sha256').update(b).digest('hex');
const files={
 contract:'664a6ff3bd69975517504d46f4a2e144b1b0a301a81910568081f616384a455f',
 diagnostic:'c5adab61127b95b76f18d7c10305d035f831e690a797a5c34d0d10f53873232c',
 broker:'884fac5639effce883a2b14c4b27452bf44ccf5a3b6ab381af3962ae35e98c68',
 ledger:'e4eb797e8a2ac5908121ac348644827ba193661f4d055a1873629f69c3ab8b0f',
 http:'2deeeae6e2d17ec2ba109e028ac8e074a3df1bd0498e92227b7fa21bddd708bd'
};
for(const [name,hash] of Object.entries(files)){
 const bytes=readFileSync(join(platform,'experiments','desktop-auth',name+'.mjs'));
 assert.equal(sha256(bytes),hash,'Review Platform source before updating the pin for '+name);
 writeFileSync(join(root,name+'.mjs'),bytes);
}
const dist=fileURLToPath(new URL('../dist/',import.meta.url));
const receipt=JSON.parse(readFileSync(join(dist,'first-party-test-receipt.json')));
assert.equal(receipt.gatewayCommit,'89467742398b08a1f0e084b69918cc1ae8e07c2e');
assert.equal(receipt.release,false);
const zip=join(dist,'superior-mi-desktop-first-party-test.zip');
assert.equal(sha256(readFileSync(zip)),receipt.sha256);
writeFileSync(join(root,'package.json'),'{"type":"module"}');
execFileSync('python3',['-m','zipfile','-e',zip,join(root,'package')]);
const load=name=>import(pathToFileURL(join(root,name)).href);
const {createBroker}=await load('broker.mjs');
const {createLedger}=await load('ledger.mjs');
const {createDesktopAuthHttp}=await load('http.mjs');
const {createFirstPartyClient,EXTENSION_ID,ORIGIN,PROTOCOL}=await load('package/account/client.js');
const {createFirstPartySession}=await load('package/account/session.js');
const {createFirstPartyController,ACCOUNT_CHANNEL}=await load('package/account/controller.js');
const {createWorkspaceRouter}=await load('package/engine/workspace-router.js');
const {createAuthority}=await load('package/engine/authority.js');
const {registry}=await load('package/catalog.js');
const contract=await load('contract.mjs');
assert.equal(PROTOCOL,contract.PROTOCOL);assert.equal(EXTENSION_ID,contract.EXTENSION_ID);
assert.equal(ORIGIN,contract.ORIGIN);

function port(){
 let value;
 return {load:async()=>structuredClone(value),save:async v=>{value=structuredClone(v)}};
}
async function fixture(t){
 const dir=mkdtempSync(join(root,'case-')),secret=randomBytes(32);
 let time=Date.now(),now=()=>time,expiresAt=time+1800000,subject='user_A';
 let ledger,server,db=join(dir,'original.db'),scheduled=[],visits=0;
 const sessions=new Map(),revoked=[];
 const provider={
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
 async function close(){
  scheduled=[];
  if(server){await new Promise(resolve=>server.close(resolve));server=null}
  ledger?.close();ledger=null;
 }
 t.after(close);
 async function restart(loss=false){
  await close();
  if(loss)db=join(dir,'replacement.db');
  ledger=createLedger({path:db,secret,now});
  const broker=createBroker({ledger,provider,subjects:['user_A','user_B'],now,expiresAt,
   schedule:(fn,delay)=>scheduled.push({fn,due:time+delay})});
  server=createDesktopAuthHttp({broker,now,expectedHost:'localhost'});
  server.listen(0,'127.0.0.1');await once(server,'listening');
 }
 await restart();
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
 const fetchImpl=(url,init)=>{
  const u=new URL(url);assert.equal(u.origin,ORIGIN);return send(u.pathname,init);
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
 let volatile=port(),offers=port(),controller,router;
 const status=()=>controller.run({channel:ACCOUNT_CHANNEL,op:'status'});
 async function boot(browser=false){
  if(browser){volatile=port();offers=port()}
  const client=createFirstPartyClient({api,keys,fetchImpl,now});
  const session=createFirstPartySession({client,durable,volatile,offers,now});
  router=createWorkspaceRouter({selectionRepository,localRepository,accountSession:session,
   accountRepository:id=>{if(!accounts.has(id))accounts.set(id,port());return accounts.get(id)},
   makeAuthority:args=>createAuthority({...args,registry,readGrants:async()=>({permissions:['storage','alarms']})})});
  controller=createFirstPartyController({session,router});
  await controller.restoreForBoot();return status();
 }
 await boot();
 return {status,boot,restart,revoked,visits:()=>visits,choose:next=>subject=next,
  async run(op,fields={}){
   return controller.run({channel:ACCOUNT_CHANNEL,op,actionRevision:(await status()).actionRevision,...fields},{full:false});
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

for(const loss of [false,true])for(const remember of [false,true])for(const mode of ['active','locked','signout']){
 test('restart '+(loss?'without':'with')+' ledger, '+mode+', Remember '+remember,async t=>{
  const f=await fixture(t);
  assert.ok((await f.run('signIn',{remember})).ok);
  assert.equal(await f.theme('forest'),'forest');
  if(mode==='locked')assert.ok((await f.run('lock')).ok);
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
