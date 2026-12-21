import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {workspaceView,APPLICATIONS} from "../extension/core.js";
import {layout} from "../extension/layout.js";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("toolbar popup has no side panel and only required permissions",()=>{const m=JSON.parse(read("extension/manifest.json"));assert.equal(m.action.default_popup,"popup.html");assert.equal(m.options_page,"index.html");assert.equal("side_panel" in m,false);assert.deepEqual(m.permissions,["storage","alarms","declarativeNetRequest","activeTab","scripting"]);assert.deepEqual(m.optional_permissions,["nativeMessaging","identity","contentSettings","tabs"]);assert.ok(m.optional_host_permissions.includes("http://127.0.0.1/*"));assert.equal(read("extension/worker.js").includes("sidePanel"),false);});
test("compact toolbar and advanced options have separate presentation but shared contracts",()=>{const p=read("extension/popup.html"),ui=read("extension/popup.js");assert.ok(p.includes('src="popup.js"'));assert.ok(!p.includes('src="ui.js"'));assert.ok(read("extension/index.html").includes('src="ui.js"'));assert.ok(ui.includes('from "./core.js"'));assert.ok(ui.includes('chrome.runtime.sendMessage'));assert.ok(ui.includes('from "./account-status.js"'));assert.ok(read("extension/ui.js").includes('from "./account-status.js"'));for(const id of ["account","settings","shield-toggle","relay-summary","browser-selection","compose-shortcut","check"])assert.ok(p.includes('id="'+id+'"'));for(const id of ["adapter-form","native-read","graph","workspace-editor","launcher"])assert.ok(!p.includes('id="'+id+'"'));for(const view of ["home","connections","modules","activity","updates","workspaces"]){assert.ok(layout.includes('id="'+view+'"'));assert.equal(workspaceView("#"+view),view);}assert.equal(workspaceView("#https://evil.example"),"home");assert.equal(new Set(APPLICATIONS.map(a=>a.url)).size,APPLICATIONS.length);});
test("toolbar navigation opens reviewed options views and dedicated account tab",()=>{const p=read("extension/popup.js"),ui=read("extension/ui.js");assert.ok(p.includes('chrome.runtime.openOptionsPage()'));assert.ok(p.includes('openPage("gateway.html")'));assert.ok(p.includes('workspaceView(el.dataset.view)'));assert.ok(ui.includes('show(b.dataset.view,true)'));assert.ok(ui.includes('show(b.dataset.go,true)'));assert.ok(!ui.includes('chrome.tabs.create'));assert.ok(read("scripts/build.py").includes("'account-status.js'"));});
test("compact toolbar uses document scrolling without a clipped fixed-height grid",()=>{const css=read("extension/popup.css");assert.ok(css.includes("overflow-y:auto"));assert.ok(!css.includes("overflow:hidden"));assert.ok(!css.includes("height:560px"));assert.ok(css.includes("min-height:0"));});
test("all toolbar controller IDs exist in compact markup",()=>{const ids=new Set([...read("extension/popup.html").matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));for(const match of read("extension/popup.js").matchAll(/\$\("([^"]+)"\)/g))assert.ok(ids.has(match[1]),"Missing toolbar element: "+match[1]);});

test("all static controller element IDs exist in the shared layout",()=>{const ids=new Set([...layout.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]));for(const match of read("extension/ui.js").matchAll(/\$\("([^"]+)"\)/g))assert.ok(ids.has(match[1]),"Missing layout element: "+match[1]);});

test("contextual chat onboarding remains a manual setup hint, not a plugin-install or connection claim",()=>{
 const p=read("extension/popup.html"),js=read("extension/popup.js"),ui=read("extension/ui.js");
 assert.ok(p.includes('id="chat-setup" hidden'));
 assert.match(p,/cannot detect whether the plugin is installed/);
 assert.match(p,/Public installation is coming soon/);
 assert.match(p,/not a live browser connection/);
 assert.ok(js.includes('chrome.tabs.query({active:true,currentWindow:true})'));
 assert.ok(js.includes('openPage(chatSetupPath(current.id))'));
 assert.ok(!js.includes('lab.handoff.enable'));
 assert.ok(!js.includes('executeScript'));
 assert.ok(ui.includes('if(setupProvider)$("handoff-service").value=setupProvider.id'));
 assert.ok(ui.includes('location.hash==="#chat"?chatSetupProvider(location.search):null'));
});

test("everyday actions are surfaced before advanced tools and project links stay in one workspace",()=>{
 const p=read("extension/popup.html"),js=read("extension/popup.js");
 assert.ok(p.indexOf('id="compose-shortcut"')<p.indexOf('id="connections-heading"'));
 assert.equal((p.match(/data-view="chat"/g)||[]).length,1);
 assert.ok(!p.includes('id="launcher"'));assert.ok(!js.includes('APPLICATIONS'));assert.ok(!js.includes('call("state")'));
 assert.ok(layout.indexOf('id="everyday-heading"')<layout.indexOf('id="advanced-heading"'));
 assert.ok(layout.indexOf('id="advanced-heading"')<layout.indexOf('class="home-projects"'));
 assert.equal((layout.match(/id="launcher"/g)||[]).length,1);
});

test("published landing page reflects the development preview and actual product boundaries",()=>{
 const page=read("website/index.html");
 assert.match(page,/Download development ZIP/);
 assert.match(page,/Explore workspace preview/);
 assert.match(page,/Shared sign-in and automatic renewal are not available/);
 assert.match(page,/Remote computer access is not enabled/);
 assert.match(page,/Choose Compose, Page tools or Workspace for local settings/);
});
