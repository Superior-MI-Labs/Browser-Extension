import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {APPS,windowApps,getApp,findApps} from "../extension/desktop/catalog.js";
import {restoreState,transition,displayRect,activeId,constrain} from "../extension/desktop/window-state.js";
import {THEMES,COLOR_KEYS,normalizeTheme,readable,contrast} from "../extension/desktop/appearance.js";
import {readLayout,saveLayout,readTheme,saveTheme,welcomeSeen,saveWelcome} from "../extension/desktop/preferences.js";
import {desktopSender,desktopRequest,desktopPopupSender,DESKTOP_TAB_OPERATIONS} from "../extension/desktop/surface.js";
const bounds={width:780,height:490},act=(state,type,id,rect)=>transition(state,{type,id,rect},bounds);
test("catalog IDs are unique, packaged, static; page launch never means service access",()=>{
 assert.equal(new Set(APPS.map(a=>a.id)).size,APPS.length);
 for(const app of APPS.filter(a=>a.kind==="page")){
  assert.doesNotMatch(app.path,/^(?:https?:|\/)|\.\./);
  assert.ok(existsSync(new URL("../extension/"+app.path.split("#")[0],import.meta.url)),app.path);
 }
 assert.deepEqual(windowApps.map(a=>a.id),["shield","browser","appearance","account"]);
 assert.equal(getApp("unreviewed"),undefined);
 assert.equal(findApps("shield")[0].id,"shield");
 assert.deepEqual(findApps("not a real app"),[]);
});
test("window lifecycle retains independent tasks, clamp and normal geometry, and rejects unknown IDs",()=>{
 let s=restoreState(null);
 assert.equal(act(s,"open","ai"),s);
 s=act(s,"open","shield");s=act(s,"open","appearance");assert.equal(activeId(s),"appearance");
 s=act(s,"geometry","shield",{x:-20,y:900,w:320,h:220});
 const rect=displayRect(s,"shield",bounds);assert.deepEqual(rect,{x:0,y:270,w:320,h:220});
 const other=displayRect(s,"appearance",bounds);
 s=act(s,"maximize","shield");assert.deepEqual(displayRect(s,"shield",bounds),{x:0,y:0,w:780,h:490});
 assert.deepEqual(displayRect(s,"appearance",bounds),other);
 assert.equal(act(s,"geometry","shield",{x:0,y:0,w:1,h:1}),s);
 s=act(s,"maximize","shield");assert.deepEqual(displayRect(s,"shield",bounds),rect);
 s=act(s,"minimize","appearance");assert.equal(activeId(s),"shield");
 s=act(s,"task","appearance");assert.equal(activeId(s),"appearance");
 s=act(s,"close","appearance");assert.deepEqual(s.order,["shield"]);
 s=act(s,"showDesktop");assert.equal(activeId(s),null);
 assert.equal(act(s,"task","shield").minimized.length,0);
});
test("tiny viewport and tiling remain bounded; refused tiles do not mutate state",()=>{
 assert.deepEqual(constrain({x:-1,y:999,w:900,h:900},{width:120,height:70},[300,200]),{x:0,y:0,w:120,h:70});
 let s=act(act(restoreState(null),"open","shield"),"open","account");
 let tiled=act(s,"tile");assert.notEqual(tiled,s);
 assert.equal(displayRect(tiled,"shield",bounds).w,390);
 assert.equal(transition(s,{type:"tile"},{width:200,height:100}),s);
});
test("only known UI state is persisted; popup and expanded geometry independent",()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 assert.equal(welcomeSeen(storage),false);assert.equal(saveWelcome(storage,true),true);assert.equal(welcomeSeen(storage),true);
 const dirty={order:["shield","token","shield"],rects:{shield:{x:2,y:3,w:400,h:300,secret:"omit"},unknown:{x:1,y:2,w:3,h:4}},minimized:["unknown"],maximized:["shield"],data:"private"};
 saveLayout(storage,"popup",dirty);
 assert.deepEqual(readLayout(storage,"popup"),{order:["shield"],rects:{shield:{x:2,y:3,w:400,h:300}},minimized:[],maximized:["shield"]});
 assert.deepEqual(readLayout(storage,"full"),restoreState(null));
 assert.equal(readTheme(storage).preset,"harbor");
 saveTheme(storage,{preset:"forest",accent:"javascript:bad",account:"private"});
 assert.equal(readTheme(storage).accent,THEMES.forest.accent);assert.ok(!JSON.stringify([...values.values()]).includes("private"));
});
test("ten themes normalize malicious input, clamp scaling and maintain readable colors",()=>{
 assert.equal(Object.keys(THEMES).length,10);
 for(const preset of Object.keys(THEMES)){
  const theme=normalizeTheme({preset,text:999});
  assert.equal(theme.text,125);assert.deepEqual(normalizeTheme(theme),theme);
  for(const bg of [theme.back,theme.surface,theme.title,theme.accent])assert.ok(contrast(readable(theme.ink,bg),bg)>=4.5);
 }
 const bad=normalizeTheme({preset:"__proto__",surface:"url(https://elsewhere)",frame:"script",wall:"url(https://elsewhere)",text:0});
 assert.equal(bad.preset,"harbor");assert.equal(bad.surface,THEMES.harbor.surface);assert.equal(bad.text,90);
 for(const key of COLOR_KEYS)assert.match(bad[key],/^#[0-9a-f]{6}$/);
});
test("desktop is an exact local top-level surface with only typed, enumerated application access",()=>{
 const id="a".repeat(32),runtime={id,getURL:path=>"chrome-extension://"+id+"/"+path};
 const sender={id,url:runtime.getURL("desktop.html?surface=popup"),origin:"chrome-extension://"+id};
 assert.equal(desktopSender(sender,runtime),true);
 assert.equal(desktopSender({...sender,frameId:0,tab:{id:1,incognito:false}},runtime),true);
 for(const bad of [{...sender,frameId:1,tab:{id:1}},{...sender,origin:"null"},{...sender,id:"b".repeat(32)},{...sender,url:"https://example.test/desktop.html"},{...sender,tab:{incognito:true}},{...sender,url:runtime.getURL("desktop.html.evil")}])assert.equal(desktopSender(bad,runtime),false);
 for(const message of [{type:"account.status"},{type:"shield.status"},{type:"shield.configure",operation:{action:"enabled",value:true}},{type:"shield.configure",operation:{action:"importDomains",value:"example.com"}}])assert.equal(desktopRequest(message),true);
 for(const message of [{type:"account.signIn"},{type:"browser.inspect"},{type:"lab.status"},{type:"shield.status",extra:true},{type:"shield.configure",operation:{action:"enabled",value:1}},{type:"shield.configure",operation:{action:"unknown",value:"x"}},{type:"shield.configure",operation:{action:"importDomains",value:"x".repeat(65537)}}])assert.equal(desktopRequest(message),false);
});
test("desktop Browser only permits reviewed tab operations and genuine toolbar inspection",()=>{
 const id="a".repeat(32),runtime={id,getURL:path=>"chrome-extension://"+id+"/"+path};
 const sender={id,url:runtime.getURL("desktop.html?surface=popup"),origin:"chrome-extension://"+id};
 assert.equal(desktopPopupSender(sender,runtime),true);
 assert.equal(desktopPopupSender({...sender,frameId:0,tab:{id:1,incognito:false}},runtime),false);
 assert.equal(desktopPopupSender({...sender,url:runtime.getURL("desktop.html")},runtime),false);
 const target={tabId:2,windowId:3,origin:"https://example.test"};
 for(const operation of DESKTOP_TAB_OPERATIONS)assert.equal(desktopRequest({type:"workbench.tab",target,operation,value:null}),true);
 for(const message of [{type:"workbench.status"},{type:"workbench.list"},{type:"browser.inspect",mode:"selection"}])assert.equal(desktopRequest(message),true);
 for(const message of [{type:"workbench.window",target,operation:"close",value:null},{type:"workbench.create",kind:"tab",url:"https://example.test"},
 {type:"workbench.tab",target,operation:"navigate",value:"https://example.test"},{type:"workbench.tab",target,operation:"activate",value:1},
 {type:"workbench.tab",target:{...target,extra:1},operation:"close",value:null},{type:"workbench.list",extra:true},
 {type:"browser.inspect",mode:"selection",tabId:2},{type:"debugInspection.status"}])assert.equal(desktopRequest(message),false);
});
test("default toolbar and no hosted companion dependencies remain",()=>{
 const manifest=JSON.parse(readFileSync(new URL("../extension/manifest.json",import.meta.url),"utf8"));
 assert.equal(manifest.action.default_popup,"popup.html");
 const desktop=readFileSync(new URL("../extension/desktop.html",import.meta.url),"utf8");
 assert.doesNotMatch(desktop,/<iframe|https?:\/\//i);
});
