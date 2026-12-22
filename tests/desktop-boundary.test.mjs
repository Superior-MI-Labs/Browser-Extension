import test from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import {trustedWorkspaceSender} from "../extension/control-surface.js";
const url=name=>new URL("../extension/"+name,import.meta.url);
test("retired hosted preview and Shield adapter are absent from the packaged source",()=>{
 for(const name of ["hub-preview.html","hub-preview.js","hub-preview.css","hub-preview-protocol.js","companion-shield.js","hub-shield-gate.js"])
  assert.equal(existsSync(url(name)),false,name);
 const worker=readFileSync(url("worker.js"),"utf8");
 assert.doesNotMatch(worker,/companion-shield|COMPANION_SHIELD_TYPES|companionShield/);
 assert.match(worker,/"shield.status","shield.configure"/);
 const manifest=JSON.parse(readFileSync(url("manifest.json"),"utf8"));
 assert.equal(manifest.action.default_popup,"popup.html");
});
test("retired preview and Hub documents have no trusted workspace authority",()=>{
 const id="a".repeat(32), runtime={id,getURL:path=>"chrome-extension://"+id+"/"+path};
 for(const page of [runtime.getURL("hub-preview.html"),"https://superior-mi-hub.onrender.com/","https://superior-mi-hub.onrender.com/mini-desktop"])
  assert.equal(trustedWorkspaceSender({id,url:page,frameId:0,tab:{id:1}},runtime),false,page);
});
