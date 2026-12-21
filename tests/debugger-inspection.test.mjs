import test from "node:test";
import assert from "node:assert/strict";
import {createDebuggerInspection,sanitizeDiagnostic} from "../extension/debugger-inspection.js";
const target={tabId:7,windowId:4,origin:"https://example.com"};
const request={type:"debugInspection.inspect",target};
const tab={id:7,windowId:4,url:"https://example.com/test?private=1",incognito:false};
function event(){
 const listeners=new Set();
 return {addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn),emit:(...args)=>{for(const fn of listeners)fn(...args);},count:()=>listeners.size};
}
function fixture(timeout=80){
 const calls=[];let permissions=true,current=tab;
 const api={permissions:{contains:async()=>permissions,onRemoved:event()},tabs:{get:async()=>current,onUpdated:event(),onRemoved:event()},
 windows:{get:async()=>({id:4,type:"normal",incognito:false})},
 debugger:{onDetach:event(),attach:async(...args)=>calls.push(["attach",...args]),detach:async(...args)=>calls.push(["detach",...args]),sendCommand:async(target,method,params)=>{
  calls.push(["command",method,params]);
  return method==="Page.getLayoutMetrics"?{cssLayoutViewport:{clientWidth:800,clientHeight:600},cssContentSize:{width:800,height:1200},private:"x"}:
  method==="Performance.getMetrics"?{metrics:[{name:"Nodes",value:12},{name:"Secret",value:1},{name:"JSHeapUsedSize",value:20}]}:{};
 }}};
 const service=createDebuggerInspection(api,timeout);
 return {api,calls,s:service,revoke:()=>{permissions=false;api.permissions.onRemoved.emit({permissions:["tabs"]});},setTab:v=>current=v};
}
test("numeric-only diagnostics discard unrecognized data and invalid values",()=>{
 assert.deepEqual(sanitizeDiagnostic({cssLayoutViewport:{clientWidth:10,clientHeight:Infinity},cssContentSize:{width:-1,height:20},url:"private"},{metrics:[{name:"Nodes",value:8},{name:"private",value:2},{name:"JSHeapUsedSize",value:NaN}]}),{dimensions:{viewportWidth:10,contentHeight:20},metrics:{Nodes:8}});
});
test("debugger candidate must have both permissions, no generic CDP method",async()=>{
 const f=fixture();delete f.api.debugger;
 assert.equal((await f.s.handle({type:"debugInspection.status"},1)).available,false);
 await assert.rejects(f.s.handle(request,1),/required/);
 await assert.rejects(f.s.handle({...request,method:"Runtime.evaluate",params:{expression:"x"}},1),/Unsupported/);
});
test("bounded one-shot attach, fixed diagnostics and detach with sanitized output",async()=>{
 const f=fixture();
 const result=await f.s.handle(request,1);
 assert.deepEqual(result,{origin:"https://example.com",dimensions:{viewportWidth:800,viewportHeight:600,contentWidth:800,contentHeight:1200},metrics:{Nodes:12,JSHeapUsedSize:20}});
 assert.deepEqual(f.calls.map(a=>a[0]==="command"?a[1]:a[0]),["attach","Page.getLayoutMetrics","Performance.enable","Performance.getMetrics","detach"]);
 assert.equal(f.api.tabs.onUpdated.count(),0);assert.equal(f.api.debugger.onDetach.count(),0);
 assert.equal((await f.s.handle({type:"debugInspection.status"},1)).pending,false);
});
test("navigation, cancellation, revocation and debugger attachment failure do not return diagnostics",async()=>{
 for(const mode of ["navigation","cancel","revoke","attachFailure"]){
  const f=fixture();
  if(mode==="attachFailure")f.api.debugger.attach=async()=>{throw Error("Another debugger");};
  else f.api.debugger.sendCommand=async()=>{
   if(mode==="navigation")f.api.tabs.onUpdated.emit(7,{url:"https://other.example"});
   if(mode==="cancel"){assert.equal((await f.s.handle({type:"debugInspection.cancel"},2)).cancelled,false);await f.s.handle({type:"debugInspection.cancel"},1);}
   if(mode==="revoke")f.revoke();
   return {};
  };
  await assert.rejects(f.s.handle(request,1));
  if(mode!=="attachFailure")assert.ok(f.calls.some(a=>a[0]==="detach"));
  else assert.ok(!f.calls.some(a=>a[0]==="detach"));
  assert.equal(f.api.tabs.onUpdated.count(),0);
 }
});
test("timeout during delayed attach reserves session until late attachment is detached",async()=>{
 const f=fixture(15);
 let resolveAttach;f.api.debugger.attach=()=>new Promise(r=>resolveAttach=r);
 await assert.rejects(f.s.handle(request,1),/timed out/);
 assert.equal((await f.s.handle({type:"debugInspection.status"},1)).pending,true);
 await assert.rejects(f.s.handle(request,1),/already running/);
 resolveAttach();await new Promise(r=>setImmediate(r));
 assert.ok(f.calls.some(a=>a[0]==="detach"));
 assert.equal((await f.s.handle({type:"debugInspection.status"},1)).pending,false);
});
test("detach failure is surfaced and prevents subsequent sessions",async()=>{
 const f=fixture();f.api.debugger.detach=async()=>{throw Error("detach failed");};
 await assert.rejects(f.s.handle(request,1),/not confirmed/);
 assert.equal((await f.s.handle({type:"debugInspection.status"},1)).cleanupFault,true);
 await assert.rejects(f.s.handle(request,1),/prior debugger detach/);
});
