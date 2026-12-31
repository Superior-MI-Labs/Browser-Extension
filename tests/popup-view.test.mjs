import test from 'node:test';
import assert from 'node:assert/strict';
import {trustedSender} from '../extension/engine/authority.js';
import {validWorkspaceRequest} from '../extension/engine/permissions.js';
import {ACCOUNT_BUILD} from '../qualification/first-party-desktop/record-keys.js';
import {ACCOUNT_CHANNEL} from '../qualification/first-party-desktop/controller.js';
import {acceptPopup,connectPopup} from '../qualification/first-party-desktop/popup-view.js';

function event(){
 const hooks=new Set();
 return {addListener:fn=>hooks.add(fn),send:async data=>Promise.all([...hooks].map(fn=>fn(data)))};
}
const runtime={id:'fixture',getURL:path=>'chrome-extension://fixture/'+path,getManifest:()=>({version:ACCOUNT_BUILD})};
const framework='smi.framework.v2';
function setup(sender={},version=ACCOUNT_BUILD){
 const calls=[],responses=[];
 const port={name:'smi.desktop.popup-view.v1',onMessage:event(),onDisconnect:event(),
  sender:{id:runtime.id,url:runtime.getURL('popup.html'),...sender},postMessage:r=>responses.push(r),
  disconnect(){this.refused=true;return this.onDisconnect.send()}};
 const controller={
  async workspace(m,id){calls.push([m.type,id]);return {ok:true}},
  async run(m,{documentId}){calls.push([m.op,documentId]);return {ok:true}}
 };
 acceptPopup(port,{runtime:{...runtime,getManifest:()=>({version})},controller,trustedSender,validWorkspaceRequest,accountChannel:ACCOUNT_CHANNEL});
 return {port,calls,responses,send:message=>port.onMessage.send({id:1,message})};
}
test('toolbar connection requires the running build and the exact trusted toolbar context',async()=>{
 for(const f of [setup({id:'foreign'}),setup({origin:'https://example.test'}),setup({tab:{id:8}}),
  setup({url:runtime.getURL('desktop.html')}),setup({url:runtime.getURL('popup.html?extra')}),setup({},'0.35.0')]){
  assert.equal(f.port.refused,true);
  await f.send({channel:framework,type:'boot'});
  assert.deepEqual(f.calls,[]);
 }
});
test('each popup has its own worker identity, explicit close is scoped and disconnect cannot release it',async()=>{
 const a=setup(),b=setup(),boot={channel:framework,type:'boot'};
 await a.send(boot);await b.send(boot);
 const first=a.calls[0][1],second=b.calls[0][1];
 assert.ok(first&&second&&first!==second);
 await a.send({channel:framework,type:'read',documentId:second});
 assert.equal(a.calls[1][1],first);
 await a.send({channel:ACCOUNT_CHANNEL,op:'closeView',workspaceEpoch:'test'});
 await a.send(boot);await b.port.disconnect();await b.send(boot);
 assert.deepEqual(a.calls,[['boot',first],['read',first],['closeView',first]]);
 assert.deepEqual(b.calls,[['boot',second]]);
 assert.ok(!JSON.stringify(a.responses).includes(first));
});
test('toolbar RPC refuses private fields, workspace bypasses and account commands',async()=>{
 const f=setup();
 for(const message of [{channel:framework,type:'boot',subject:'wrong'},
   {channel:framework,type:'workspace.useLocal'},{channel:ACCOUNT_CHANNEL,op:'signOut'},{}]){
  await f.send(message);assert.equal(f.responses.at(-1).result.ok,false);
 }
 assert.deepEqual(f.calls,[]);
});
test('answers stay paired during reordering and lost connections settle pending reads without closing cleanly',async()=>{
 const sent=[],port={onMessage:event(),onDisconnect:event(),postMessage:data=>sent.push(data)};
 let lost=0;
 const link=connectPopup({runtime:{...runtime,connect:()=>port}},()=>lost++);
 const call=link.api.runtime.sendMessage;
 const first=call({type:'boot'}),second=call({type:'read'});
 await port.onMessage.send({id:sent[1].id,result:{ok:true,seq:2}});
 assert.equal((await second).seq,2);
 await port.onDisconnect.send();await port.onDisconnect.send();
 assert.equal((await first).ok,false);
 assert.equal((await call({type:'read'})).ok,false);
 link.close('test');
 assert.equal(lost,1);assert.equal(sent.length,2);
});
