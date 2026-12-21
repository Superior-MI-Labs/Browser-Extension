import test from "node:test";
import assert from "node:assert/strict";
import {HUB_ORIGIN,HUB_PREVIEW_URL,helloResult} from "../extension/hub-preview-protocol.js";
const frame={},other={};
const hello={protocol:"smi.hub-companion",version:1,kind:"hello",requestId:"fixture-id"};
const event=(data=hello,source=frame,origin=HUB_ORIGIN)=>({data,source,origin});
test("only the expected HTTPS frame receives a bounded hello result",()=>{
 assert.equal(HUB_PREVIEW_URL,HUB_ORIGIN+"/mini-desktop");
 assert.deepEqual(helloResult(event(),frame),{protocol:hello.protocol,version:1,kind:"hello-result",requestId:hello.requestId,status:"available"});
 assert.equal(helloResult(event(hello,other),frame),null);
 assert.equal(helloResult(event(hello,frame,"null"),frame),null);
 assert.equal(helloResult(event(hello,frame,HUB_ORIGIN+".example"),frame),null);
 assert.equal(helloResult(event(),null),null);
 assert.equal(helloResult(event(),frame,true),null);
});
test("no unknown operation, version, extra data, malformed ID or unbounded request is accepted",()=>{
 for(const data of [null,[],true,"hello",{}, {...hello,version:2},{...hello,kind:"expand"},{...hello,kind:"shield.configure"},{...hello,extra:"x"},{...hello,requestId:1},{...hello,requestId:""},{...hello,requestId:"x".repeat(65)},{...hello,requestId:"\n"},{...hello,requestId:{id:"x"}},{...hello,protocol:"other"}]){
  assert.equal(helloResult(event(data),frame),null);
 }
});
