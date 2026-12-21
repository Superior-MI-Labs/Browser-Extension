import test from "node:test";
import assert from "node:assert/strict";
import {trustedWorkspaceSender} from "../extension/control-surface.js";

const runtime={id:"a".repeat(32),getURL:path=>"chrome-extension://"+runtime.id+"/"+path};
const sender=(page="index.html",fields={})=>({id:runtime.id,url:runtime.getURL(page),tab:{id:1,incognito:false},frameId:0,...fields});

test("local workspace authority accepts only the two installed top-level surfaces",()=>{
 for(const page of ["index.html","index.html#connections","popup.html","popup.html?view=home"]){
  assert.equal(trustedWorkspaceSender(sender(page),runtime),true,page);
 }
 assert.equal(trustedWorkspaceSender({id:runtime.id,url:runtime.getURL("popup.html")},runtime),true);
 assert.equal(trustedWorkspaceSender({id:runtime.id,url:runtime.getURL("index.html")},runtime),true);
});

test("sender trust is fail closed for frames, incognito, ambiguous metadata, and other documents",()=>{
 for(const candidate of [
  undefined,{},sender("index.html",{id:"b".repeat(32)}),
  sender("index.html",{frameId:1}),sender("popup.html",{frameId:2}),
  sender("index.html",{frameId:undefined}),sender("index.html",{frameId:null}),
  sender("index.html",{tab:{incognito:true}}),sender("popup.html",{tab:{incognito:true}}),
  sender("gateway.html"),sender("hub-preview.html"),sender("site-permissions.html"),
  sender("browser-workbench.html"),sender("web-capabilities.html"),sender("index.html.evil"),
  sender("index.html",{url:"https://example.test/index.html"}),
  sender("index.html",{url:"chrome-extension://"+"b".repeat(32)+"/index.html"}),
  sender("index.html",{url:undefined})
 ])assert.equal(trustedWorkspaceSender(candidate,runtime),false,JSON.stringify(candidate));
});
