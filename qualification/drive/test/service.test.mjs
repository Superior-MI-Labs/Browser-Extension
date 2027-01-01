import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fixture} from './fixture.mjs';
import {exportTheme} from '../../../extension/engine/theme-file.js';

const file=exportTheme({preset:'azure',wall:'stars'});
async function page(f){
  const home=await fetch(f.local);
  const cookie=home.headers.get('set-cookie').split(';')[0];
  assert.match(home.headers.get('set-cookie'),/HttpOnly; SameSite=Lax/);
  assert.match(home.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal(home.headers.get('referrer-policy'),'no-referrer');
  const view={cookie};
  view.post=async(op,fields={},headers={})=>{
    const r=await fetch(f.local+'/api/'+op,{method:'POST',headers:{cookie,origin:f.local,'x-smi-drive':'1',
      'content-type':'application/json',...headers},body:JSON.stringify({revision:view.revision,...fields})});
    const result=await r.json();
    assert.ok(!JSON.stringify(result).includes('internal-only'));
    if(result.revision)view.revision=result.revision;
    return {...result,code:r.status};
  };
  view.callback=async(state,params='code=test-code')=>{
    const r=await fetch(f.local+'/oauth/google/callback?state='+state+'&'+params,{headers:{cookie},redirect:'manual'});
    assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/');
    return view.post('status');
  };
  view.start=async()=>new URL((await view.post('connect')).url).searchParams.get('state');
  view.enter=async()=>{const r=await view.callback(await view.start());assert.ok(r.connected);return r};
  await view.post('status');return view;
}
async function setup(t){
  const f=await fixture();t.after(()=>f.close());return f;
}
test('origin, cookie, request type and callback state are independent mandatory checks',async t=>{
  const f=await setup(t),a=await page(f),b=await page(f);
  for(const headers of [{origin:'https://example.test'},{cookie:''},{'x-smi-drive':'no'},{'content-type':'text/plain'}]){
    assert.equal((await a.post('connect',{},headers)).code,403);
  }
  assert.equal((await a.post('preview',{file})).code,400);
  const state=await a.start();
  assert.equal((await b.callback(state)).connected,false);
  assert.equal((await a.callback('other')).connected,false);
  assert.equal((await a.callback(state,'code=test-code&state='+state)).connected,false);
  assert.equal(f.redemptions,0);assert.ok((await a.callback(state)).connected);
  await a.callback(state);assert.equal(f.redemptions,1);
  assert.equal((await b.post('status')).connected,false);
});
test('cancelled and repeated OAuth callbacks do not obtain a session',async t=>{
  const f=await setup(t),p=await page(f),state=await p.start();
  assert.equal((await p.callback(state,'error=access_denied')).connected,false);
  assert.equal((await p.callback(state)).connected,false);
  assert.equal(f.redemptions,0);
});
test('starting over invalidates the abandoned Google chooser without waiting for a timeout',async t=>{
  const f=await setup(t),p=await page(f);
  const old=await p.start(),next=await p.start();
  assert.equal((await p.callback(old)).connected,false);
  assert.equal((await p.callback(next)).connected,true);
  assert.equal(f.redemptions,1);
});
test('preview, explicit create, selected read and download all require separate decisions',async t=>{
  const f=await setup(t),p=await page(f);await p.enter();
  const first=await p.post('preview',{file});
  await p.post('cancel',{id:first.id});
  assert.equal((await p.post('create',{id:first.id,confirm:true})).code,400);
  const missing=await p.post('preview',{file});
  assert.equal((await p.post('create',{id:missing.id})).code,400);
  assert.equal(f.sent,0);
  const upload=await p.post('preview',{file});
  const pair=await Promise.all([1,2].map(()=>p.post('create',{id:upload.id,confirm:true})));
  assert.equal(f.sent,1);
  const saved=pair.find(r=>r.saved).saved;
  const selected=await p.post('select',{resource:saved});
  assert.equal(selected.file,undefined);
  const peek=await p.post('read',{id:selected.id,confirm:true});
  assert.equal(peek.file,undefined);assert.equal(peek.theme.wall,'stars');
  assert.equal((await p.post('download',{id:peek.id})).file,file);
  assert.equal((await p.post('download',{id:peek.id})).code,400);
  await p.post('end');f.account='B';
  assert.deepEqual((await p.enter()).history,[]);
  assert.equal((await p.post('download',{id:peek.id})).code,400);
});
test('changed provider account denies dispatch and an ended session drops late data',async t=>{
  const f=await setup(t),p=await page(f);await p.enter();
  const preview=await p.post('preview',{file});
  f.account='B';
  assert.equal((await p.post('create',{id:preview.id,confirm:true})).code,400);
  assert.equal(f.sent,0);
  f.account='A';f.files.set('sample-item',{file,parent:'folder-12345'});
  const chosen=await p.post('select',{resource:'sample-item'});
  let entered,release;
  const pause=new Promise(r=>entered=r);
  f.onRead=()=>new Promise(r=>{release=r;entered()});
  const reading=p.post('read',{id:chosen.id,confirm:true});
  await pause;
  const old=p.revision;await p.post('end');release();
  const r=await reading;
  assert.equal(r.code,400);assert.equal(r.theme,undefined);
  assert.equal((await p.post('preview',{file,revision:old})).code,400);
});
test('a missing upload response blocks another copy across restart and can be checked without a second write',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'drive-receipts-')),path=join(dir,'copies.sqlite');
  let f=await fixture({path});t.after(async()=>{await f.close();rmSync(dir,{recursive:true,force:true})});
  const p=await page(f);await p.enter();
  f.onCreate=async()=>{throw Error('lost')};
  const preview=await p.post('preview',{file});
  const r=await p.post('create',{id:preview.id,confirm:true});assert.equal(r.code,400);
  const {pending}=await p.post('status');
  assert.ok(pending);assert.equal(f.sent,1);
  const old=f.files.get(pending);await f.close();
  const bytes=readFileSync(path);
  for(const s of ['internal-only','@example.test','superior-mi-theme','person-A'])assert.equal(bytes.includes(s),false);
  f=await fixture({path});f.files.set(pending,old);
  const q=await page(f);
  assert.equal((await q.enter()).pending,pending);
  assert.equal((await q.post('preview',{file})).code,400);
  assert.equal((await q.post('check',{id:pending,confirm:true})).saved,pending);
  assert.equal((await q.post('status')).pending,null);assert.equal(f.sent,0);
});
