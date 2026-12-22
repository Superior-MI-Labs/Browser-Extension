import test from "node:test";
import assert from "node:assert/strict";
import {createLocalService,nativeRequest,nativeResult,NATIVE_HOST} from "../extension/local-service.js";
function fixture(){let permission=false,request,receiver,removed,closed=0;const api={permissions:{contains:async()=>permission,onRemoved:{addListener:fn=>removed=fn}},runtime:{connectNative:name=>{assert.equal(name,NATIVE_HOST);return {onMessage:{addListener:fn=>receiver=fn},onDisconnect:{addListener(){}},postMessage:q=>request=q,disconnect:()=>closed++};}}};return {s:createLocalService(api,25),grant:()=>permission=true,revoke:()=>{permission=false;removed({permissions:["nativeMessaging"]});},reply:()=>receiver({version:1,id:request.id,output:{text:request.text}}),closed:()=>closed};}
const tick=()=>new Promise(r=>setImmediate(r));
test("optional permission, bounded request, exact reply, revocation and deadline",async()=>{const f=fixture();await assert.rejects(f.s.handle({type:"local.echo",text:"test"}),/Grant/);f.grant();const p=f.s.handle({type:"local.echo",text:"test"});await tick();f.reply();assert.deepEqual((await p).output,{text:"test"});const q=f.s.handle({type:"local.echo",text:"next"});await tick();f.revoke();await assert.rejects(q,/revoked/);f.grant();await assert.rejects(f.s.handle({type:"local.echo",text:"timeout"}),/timed out/);assert.equal(f.closed(),3);assert.throws(()=>nativeRequest("shell.exec"));assert.throws(()=>nativeRequest("echo","é".repeat(501)));assert.throws(()=>nativeResult(nativeRequest("echo","x","id"),{version:1,id:"id",output:{text:"y"}}));});

test("project requests and replies enforce exact relative paths, correlation and bounds",()=>{const q=nativeRequest("projects.read",{project:"demo",file:"src/readme.txt"},"id");assert.equal(q.file,"src/readme.txt");for(const file of ["../x","/etc/passwd",".git/config","a//b","a\\\\b"])assert.throws(()=>nativeRequest("projects.read",{project:"demo",file}));assert.deepEqual(nativeResult(q,{version:1,id:"id",output:{project:"demo",file:"src/readme.txt",text:"ok"}}).text,"ok");assert.throws(()=>nativeResult(q,{version:1,id:"id",output:{project:"demo",file:"other",text:"bad"}}));assert.throws(()=>nativeResult(q,{version:1,id:"id",output:{project:"demo",file:q.file,text:"x".repeat(4097)}}));});

test("diagnostic supports exact known old and new host capabilities; file replies reject NUL and unpaired surrogates",()=>{const q=nativeRequest("diagnostic",null,"id");for(const capabilities of [["diagnostic","echo"],["diagnostic","echo","projects.list","projects.read"],["diagnostic","echo","projects.list","projects.read","projects.inspect","projects.search","system.summary","projects.entries"]])assert.deepEqual(nativeResult(q,{version:1,id:"id",output:{host:NATIVE_HOST,protocol:1,capabilities}}).capabilities,capabilities);assert.throws(()=>nativeResult(q,{version:1,id:"id",output:{host:NATIVE_HOST,protocol:1,capabilities:["diagnostic","echo","shell"]}}));const read=nativeRequest("projects.read",{project:"demo",file:"notes.txt"},"id");for(const text of ["a\u0000b","\uD800"])assert.throws(()=>nativeResult(read,{version:1,id:"id",output:{project:"demo",file:"notes.txt",text}}));});

test("native metadata and search enforce response correlation and bounded structure",()=>{
 const i=nativeRequest("projects.inspect",{project:"demo",file:"notes.txt"},"id");
 const wrap=output=>({version:1,id:"id",output});
 assert.deepEqual(nativeResult(i,wrap({project:"demo",file:"notes.txt",bytes:9,lines:2})),{project:"demo",file:"notes.txt",bytes:9,lines:2});
 assert.throws(()=>nativeResult(i,wrap({project:"demo",file:"notes.txt",bytes:4097,lines:2})));
 const q=nativeRequest("projects.search",{project:"demo",query:"hello"},"id");
 const valid={project:"demo",matches:[{file:"notes.txt",lines:[1,4],truncated:false}],unavailable:[]};
 assert.deepEqual(nativeResult(q,wrap(valid)),valid);
 for(const bad of [{...valid,project:"other"},{...valid,unavailable:["notes.txt"]},{...valid,matches:[{file:"../file",lines:[1],truncated:false}]},{...valid,matches:[{file:"notes.txt",lines:[4,1],truncated:false}]},{...valid,matches:[{file:"notes.txt",lines:[1],truncated:false,text:"private"}]}])assert.throws(()=>nativeResult(q,wrap(bad)));
 for(const query of ["","\n","é".repeat(65),"\uD800"])assert.throws(()=>nativeRequest("projects.search",{project:"demo",query}));
 const sys=nativeRequest("system.summary",null,"id");
 assert.deepEqual(nativeResult(sys,wrap({os:"Linux",architecture:"x86_64",logicalCpus:4})),{os:"Linux",architecture:"x86_64",logicalCpus:4});
 assert.throws(()=>nativeResult(sys,wrap({os:"Linux",architecture:"x86_64",logicalCpus:4,hostname:"private"})));
});

test("directory listing validates relative scope, result shapes, bounds and names",()=>{
 const q=nativeRequest("projects.entries",{project:"demo",directory:""},"id");
 const wrap=output=>({version:1,id:"id",output});
 const valid={project:"demo",directory:"",entries:[{name:"src",kind:"directory"},{name:"notes.txt",kind:"file"}],truncated:false};
 assert.deepEqual(nativeResult(q,wrap(valid)),valid);
 for(const directory of ["/etc","../x",".git","a//b",null])assert.throws(()=>nativeRequest("projects.entries",{project:"demo",directory}));
 for(const name of ["a/b",".git","..","a\\b"])assert.throws(()=>nativeResult(q,wrap({...valid,entries:[{name,kind:"file"}]})));
 assert.throws(()=>nativeResult(q,wrap({...valid,directory:"other"})));
 assert.throws(()=>nativeResult(q,wrap({...valid,entries:[{name:"x",kind:"symlink"}]})));
 assert.throws(()=>nativeResult(q,wrap({...valid,entries:Array.from({length:49},(_,i)=>({name:"file-"+i,kind:"file"}))})));
});
