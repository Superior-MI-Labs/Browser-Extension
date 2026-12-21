import test from "node:test";
import assert from "node:assert/strict";
import {createBrowserWorkbench,authorizedWorkbenchSender} from "../extension/browser-workbench-service.js";
import {TABS_PERMISSION,normalUrl,TAB_OPERATIONS,WINDOW_OPERATIONS} from "../extension/browser-workbench-contract.js";

const ordinary={id:3,windowId:8,url:"https://example.com/path?private=1",title:"Example",index:1,active:false,pinned:false,mutedInfo:{muted:false},groupId:-1,incognito:false};
const target={tabId:3,windowId:8,origin:"https://example.com"};
function fixture(){
 let allowed=false,current={...ordinary},listed=[current],window={id:8,type:"normal",state:"normal",incognito:false};
 const calls=[];
 const api={permissions:{contains:async p=>{assert.deepEqual(p,TABS_PERMISSION);return allowed;}},tabs:{get:async()=>current,query:async q=>{calls.push(["query",q]);return listed;}},windows:{get:async()=>window}};
 for(const method of ["create","update","reload","goBack","goForward","duplicate","setZoomSettings","setZoom","move","group","ungroup","remove"])api.tabs[method]=async(...args)=>{calls.push(["tab",method,...args]);};
 for(const method of ["create","update","remove"])api.windows[method]=async(...args)=>{calls.push(["window",method,...args]);};
 return {api,calls,enable:()=>allowed=true,disable:()=>allowed=false,setTab:v=>{current=v;},setTabs:v=>listed=v,setWindow:v=>window=v,s:createBrowserWorkbench(api)};
}
const action=(op,value=null)=>({type:"workbench.tab",target,operation:op,value});
const windowAction=(op,value=null)=>({type:"workbench.window",target,operation:op,value});
test("normal browser URL rejects credentials, alternate schemes and injection",()=>{
 assert.equal(normalUrl("https://example.com/a?x=2").href,"https://example.com/a?x=2");
 for(const url of ["file:///etc/passwd","javascript:alert(1)","chrome://settings","https://a:b@example.com","https://example.com\\@foo.com"," https://example.com","https://*.example.com"])assert.throws(()=>normalUrl(url));
});
test("only dedicated normal extension tab can send workbench operations",()=>{
 const runtime={id:"own",getURL:p=>"chrome-extension://own/"+p};
 const sender={id:"own",url:runtime.getURL("browser-workbench.html"),frameId:0,tab:{windowId:8,incognito:false}};
 assert.equal(authorizedWorkbenchSender(sender,runtime),true);
 for(const s of [{...sender,id:"other"},{...sender,frameId:1},{...sender,tab:{incognito:true,windowId:8}},{...sender,tab:undefined},{...sender,url:runtime.getURL("index.html")}])assert.equal(authorizedWorkbenchSender(s,runtime),false);
});
test("list observes only regular ordinary tabs, redacts URL paths, bounds output",async()=>{
 const f=fixture();await assert.rejects(f.s.handle({type:"workbench.list"}),/Grant/);
 f.enable();f.setTabs([ordinary,{...ordinary,id:4,incognito:true},{...ordinary,id:5,url:"chrome://settings"},{...ordinary,id:6,url:"file:///tmp/a"}]);
 const result=await f.s.handle({type:"workbench.list"});
 assert.deepEqual(result,{tabs:[{id:3,windowId:8,origin:"https://example.com",title:"Example",index:1,active:false,pinned:false,muted:false,groupId:null}],truncated:false});
 assert.ok(!JSON.stringify(result).includes("private"));
 f.setTabs(Array.from({length:205},(_,i)=>({...ordinary,id:i})));
 assert.equal((await f.s.handle({type:"workbench.list"})).tabs.length,200);
 assert.equal((await f.s.handle({type:"workbench.list"})).truncated,true);
});
test("all explicitly enumerated tab actions use fixed native methods",async()=>{
 const f=fixture();f.enable();
 for(const op of TAB_OPERATIONS){
  const value=op==="zoom"?1.5:op==="move"?2:op==="navigate"?"https://example.net/page":null;
  assert.deepEqual(await f.s.handle(action(op,value)),{done:true});
 }
 assert.ok(f.calls.some(c=>JSON.stringify(c)===JSON.stringify(["tab","setZoomSettings",3,{mode:"automatic",scope:"per-tab"}])));
 assert.ok(f.calls.some(c=>JSON.stringify(c)===JSON.stringify(["tab","update",3,{url:"https://example.net/page"}])));
 for(const q of [action("eval","foo"),action("zoom",3),action("move",-1),action("navigate","javascript:alert(1)"),action("reload","unexpected"),{...action("close"),extra:true}])await assert.rejects(f.s.handle(q));
 f.setTab({...ordinary,url:"https://other.example/path"});await assert.rejects(f.s.handle(action("close")),/changed/);
 f.setTab({...ordinary,incognito:true});await assert.rejects(f.s.handle(action("close")),/changed/);
});
test("new tab is bound to the trusted workbench window, and window operations stay scoped",async()=>{
 const f=fixture();f.enable();
 await f.s.handle({type:"workbench.create",kind:"tab",url:"https://example.com"},8);
 assert.deepEqual(f.calls.at(-1),["tab","create",{url:"https://example.com/",active:true,windowId:8}]);
 await assert.rejects(f.s.handle({type:"workbench.create",kind:"tab",url:"https://example.com"}),/ordinary/);
 await f.s.handle({type:"workbench.create",kind:"window",url:"https://example.com"},8);
 assert.deepEqual(f.calls.at(-1),["window","create",{url:"https://example.com/",type:"normal",incognito:false,focused:true}]);
 for(const op of WINDOW_OPERATIONS)assert.deepEqual(await f.s.handle(windowAction(op,op==="resize"?{width:1000,height:700}:null)),{done:true});
 f.setTabs([ordinary,{...ordinary,id:4,url:"chrome://settings"}]);await assert.rejects(f.s.handle(windowAction("close")),/exactly one/);
 f.setWindow({id:8,type:"popup",incognito:false});await assert.rejects(f.s.handle(windowAction("focus")),/ordinary/);
});
test("revocation while resolving target prevents operations",async()=>{
 const f=fixture();f.enable();
 f.api.tabs.get=async()=>{f.disable();return ordinary;};
 await assert.rejects(f.s.handle(action("mute")),/Grant/);
 assert.ok(f.calls.every(c=>c[0]!=="tab"));
});
