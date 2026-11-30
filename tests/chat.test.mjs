import test from "node:test";
import assert from "node:assert/strict";
import {normalizeChat,discoverModels,selectModel,beginChat,progressChat,finishChat,ollama,OLLAMA_BASE,readChatStream} from "../extension/chat.js";
const state=()=>selectModel({models:["local:latest"]},"local:latest");
test("model discovery and selection are bounded",()=>{assert.deepEqual(discoverModels({models:[{name:"local:latest"},{name:"local:latest"},{name:"bad model"},null]}),["local:latest"]);assert.throws(()=>discoverModels({}));assert.throws(()=>selectModel({}, "unknown"));});
test("session history bounded; stale completion cannot change conversation",()=>{let c=state();for(let i=0;i<8;i++){c=beginChat(c,"hello",String(i));c=finishChat(c,String(i),"world");}assert.equal(c.messages.length,12);c=beginChat(c,"new","job");assert.deepEqual(finishChat(c,"old","wrong"),c);assert.equal(finishChat(c,"job",null,"cancel").pending,null);assert.throws(()=>beginChat(c,"second","other"));assert.throws(()=>beginChat(state(),"x".repeat(4001),"job"));});
test("provider only uses fixed loopback API and canonical message payload",async()=>{const f=async(url,o)=>{assert.equal(url,OLLAMA_BASE+"/api/chat");assert.equal(o.redirect,"error");assert.equal(o.credentials,"omit");const body=JSON.parse(o.body);assert.deepEqual(body.messages,[{role:"user",content:"hello"}]);assert.equal(body.stream,true);assert.equal("tools" in body,false);return new Response(JSON.stringify({message:{role:"assistant",content:"answer"},done:true})+"\n");};assert.equal(await ollama.generate("local:latest",[{role:"user",content:"hello",extra:"discard"}],f),"answer");});
test("model list and malformed, HTTP and oversized responses fail safely",async()=>{const models=await ollama.models(async(url,o)=>{assert.equal(url,OLLAMA_BASE+"/api/tags");return new Response(JSON.stringify({models:[{name:"local"}]}));});assert.deepEqual(models,["local"]);for(const response of [new Response("bad"),new Response("x",{status:403}),new Response("x".repeat(262145))])await assert.rejects(ollama.models(async()=>response));await assert.rejects(ollama.generate("local",[{role:"system",content:"no"}],async()=>{throw Error("must not fetch");}));});

test("stream handles UTF-8 and NDJSON split at arbitrary byte boundaries",async()=>{
 const records=[{message:{role:"assistant",content:"hello 🌍"},done:false},{message:{role:"assistant",content:" world"},done:false},{message:{role:"assistant",content:""},done:true}];
 const bytes=new TextEncoder().encode(records.map(r=>JSON.stringify(r)).join("\n")+"\n");
 const stream=new ReadableStream({start(c){for(const b of bytes)c.enqueue(Uint8Array.of(b));c.close();}});
 const seen=[];assert.equal(await readChatStream(new Response(stream),{onProgress:async s=>seen.push(s)}),"hello 🌍 world");assert.deepEqual(seen,["hello 🌍","hello 🌍 world","hello 🌍 world"]);
});
test("stream rejects malformed, incomplete, oversized, empty and provider error records",async()=>{
 const r=(content,done=false)=>JSON.stringify({message:{role:"assistant",content},done})+"\n";
 for(const value of ["not json\n",r("partial"),r("x".repeat(8001),true),r("",true),'{"error":"failure"}\n',r("valid",true)+r("extra",true)])await assert.rejects(readChatStream(new Response(value)));
});
test("partial progress is bounded, monotonic and does not enter completed history",()=>{
 let c=beginChat(state(),"hello","job");c=progressChat(c,"job","a");
 assert.deepEqual(progressChat(c,"stale","wrong"),c);assert.deepEqual(progressChat(c,"job",""),c);
 assert.equal(c.messages.length,0);assert.equal(c.pending.partial,"a");
 const cancelled=finishChat(c,"job",null,"cancel");assert.equal(cancelled.messages.length,0);assert.equal(cancelled.pending,null);
});
