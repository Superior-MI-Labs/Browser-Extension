import test from "node:test";
import assert from "node:assert/strict";
import {inspectActivePage,readPage} from "../extension/browser-tools.js";
const tab={id:1,url:"https://site.test/path?secret=1#x",incognito:false};
function fixture(next=tab){let calls=0;return {tabs:{query:async()=>[++calls===1?tab:next]},scripting:{executeScript:async o=>{assert.deepEqual(o.target,{tabId:1,frameIds:[0]});assert.equal(o.world,"ISOLATED");assert.equal(o.func,readPage);return [{frameId:0,result:{title:"Title",origin:"https://site.test",selection:"x".repeat(4001),truncated:false}}];}}};}
test("fixed read-only script, top frame, origin only, bounded selection",async()=>{const result=await inspectActivePage(fixture(),"selection");assert.equal(result.origin,"https://site.test");assert.equal(result.selection.length,4000);assert.equal(result.truncated,true);assert.equal((await inspectActivePage(fixture(),"details")).selection,"");});
test("reject unauthorized, changed, incognito, restricted and invalid modes",async()=>{await assert.rejects(inspectActivePage(fixture({...tab,id:2}),"details"),/changed/);for(const t of [{id:1},{...tab,incognito:true},{id:1,url:"chrome://settings"},{id:1,url:"https://user:pass@site.test/"}])await assert.rejects(inspectActivePage({tabs:{query:async()=>[t]}},"details"));await assert.rejects(inspectActivePage(fixture(),"execute"));});
