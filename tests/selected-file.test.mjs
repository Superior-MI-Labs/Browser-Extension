import test from 'node:test';
import assert from 'node:assert/strict';
import {selectedFile} from './fixtures/selected-file.mjs';
import {exportTheme} from '../extension/engine/theme-file.js';

const file=exportTheme({preset:'starport'});
const chosen={version:1,subject:'person-A',session:'session-A',workspace:'work',app:'appearance',
  provider:'memory',account:'drive-B',resource:'file-C',action:'open',revision:'r1',expires:200,confirmed:true};
const create={action:'create',revision:'absent',file};
function fixture(fields={},adapter={}){
  const selection={...chosen,...fields},context={...selection,active:true},calls=[],clock={time:100};
  const send=async(name,args)=>{
    calls.push([name,...args]);
    if(adapter[name])return adapter[name](...args);
    return name==='revoke'?true:{status:'ok',revision:'r1',file,internal:'private'};
  };
  const mock=Object.fromEntries(['open','create','revoke'].map(k=>[k,(...args)=>send(k,args)]));
  mock.revocationMode='exact-idempotent';
  const transfer=selectedFile(selection,{current:()=>context,now:()=>clock.time,adapter:mock});
  return {...transfer,calls,clock,context,selection};
}
test('a selected file can only return a validated preview, once, with no adapter metadata',async()=>{
  const f=fixture(),run=f.queue();
  assert.equal(f.queue(),null);
  const [first,replay]=await Promise.all([run(),run()]);
  assert.deepEqual(first,{ok:true,status:'preview',file});
  assert.equal(replay.ok,false);assert.equal(f.queue(),null);
  assert.deepEqual(f.calls,[['open',{provider:'memory',account:'drive-B',resource:'file-C',revision:'r1'}]]);
});
test('login, broad access and follow-up operations cannot stand in for a confirmed single-file selection',()=>{
  for(const invalid of [{version:2},{confirmed:false},{expires:100},{expires:Infinity},{provider:''},{app:'other'},
    {subject:'*'},{resource:'*'},{account:null},{file},{action:'create'},{...create,file:'private'},
    {...create,revision:'r1'},...['sync','share','delete','publish','update'].map(action=>({action}))]){
    assert.throws(()=>fixture(invalid),/Invalid file selection/);
  }
});
test('a change of scope or an expired permission stops queued work before provider contact',async()=>{
  for(const key of ['active','subject','session','workspace','app','provider','account','resource','action','revision']){
    const f=fixture(),run=f.queue();f.context[key]='different';
    assert.equal((await run()).status,'stopped');assert.deepEqual(f.calls,[]);
  }
  for(const time of [99,200,NaN,Infinity]){
    const f=fixture(create),run=f.queue();f.clock.time=time;
    assert.equal((await run()).status,'stopped');assert.deepEqual(f.calls,[]);
  }
  const f=fixture();f.context.active=false;
  assert.equal(f.queue(),null);f.context.active=true;assert.equal(f.queue(),null);
});
test('a selected create freezes contents and destination and never silently overwrites or retries',async()=>{
  const f=fixture(create),run=f.queue();
  f.selection.file='later';f.selection.resource='other';
  assert.deepEqual(await run(),{ok:true,status:'created'});
  assert.deepEqual(f.calls,[['create',{provider:'memory',account:'drive-B',resource:'file-C',revision:'absent'},file]]);
  const exists=fixture(create,{create:()=>({status:'conflict'})});
  assert.equal((await exists.queue()()).status,'choose-again');assert.equal(exists.queue(),null);
  const lost=fixture(create,{create:()=>{throw Error('private')}});
  assert.deepEqual(await lost.queue()(),{ok:false,status:'check-destination'});
  assert.equal(lost.queue(),null);assert.equal(lost.calls.length,1);
});
test('stale, malformed and late provider data stays out of the desktop',async()=>{
  for(const [revision,body,status] of [['r2',file,'choose-again'],['r1','private','invalid'],['r1','x'.repeat(4097),'invalid']]){
    const f=fixture({},{open:()=>({status:'ok',revision,file:body})});
    assert.deepEqual(await f.queue()(),{ok:false,status});
  }
  const late=fixture(),reply=late.queue()();
  late.context.session='new-session';
  assert.deepEqual(await reply,{ok:false,status:'stopped'});
});
test('disconnect blocks pending work immediately, including during upstream failure and retry',async()=>{
  let attempt=0;
  const f=fixture({},{revoke:()=>{if(!attempt++)throw Error('unavailable');return true}});
  const run=f.queue(),disconnect=f.disconnect();
  assert.equal(f.inspect().disconnected,true);
  assert.equal((await run()).ok,false);assert.equal(f.queue(),null);
  await disconnect;assert.equal(f.inspect().revocation,'pending');
  await f.disconnect();await f.disconnect();
  assert.equal(f.inspect().revocation,'revoked');assert.equal(f.queue(),null);
  assert.deepEqual(f.calls.map(([op])=>op),['revoke','revoke']);
});
test('disconnect during a write reports uncertainty and never promises to remove the external copy',async()=>{
  const f=fixture(create),reply=f.queue()();
  await f.disconnect();assert.deepEqual(await reply,{ok:false,status:'check-destination'});
  assert.deepEqual(f.calls.map(([op])=>op),['create','revoke']);
});

test('a provider with a broader or unknown revocation scope is never called on disconnect',async()=>{
  for(const revocationMode of ['project-wide',undefined]){
    let calls=0;
    const adapter={revocationMode,revoke:async()=>{calls++;return true}};
    const t=selectedFile(chosen,{current:()=>({...chosen,active:true}),now:()=>101,adapter});
    const run=t.queue();await t.disconnect();
    adapter.revocationMode='exact-idempotent';await t.disconnect();
    assert.equal(t.inspect().revocation,'review-required');
    assert.equal((await run()).status,'stopped');
    assert.equal(calls,0);
  }
});
