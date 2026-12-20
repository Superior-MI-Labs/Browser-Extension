import test from "node:test";
import assert from "node:assert/strict";
import {selectChatService,reviewedReply,HANDOFF_ENDPOINT,chatServiceForTab,chatSetupPath,chatSetupProvider,contextualHandoffStatus,HOSTED_DIAGNOSTIC_REQUEST} from "../extension/handoff.js";
import {Registry,adapterDescriptor,AI_CAPABILITY} from "../extension/bridge.js";
test("user-selected URLs stay on exact supported HTTPS origins",()=>{assert.equal(selectChatService("chatgpt").url,"https://chatgpt.com/");assert.equal(selectChatService("gemini","https://gemini.google.com/app/example").url,"https://gemini.google.com/app/example");for(const url of ["https://chatgpt.com.evil.test/","https://evil.test/chatgpt.com","http://chatgpt.com","https://user@chatgpt.com/","https://chatgpt.com/?token=x","https://chatgpt.com/#token","javascript:alert(1)"])assert.throws(()=>selectChatService("chatgpt",url));assert.throws(()=>selectChatService("unknown"));assert.throws(()=>reviewedReply(" "));assert.throws(()=>reviewedReply("x".repeat(8001)));});
test("manual handoff reuses registry, requires link and cannot originate calls",()=>{const r=new Registry();r.setEnabled(true);const id="a".repeat(32),seen=[],inbox=[];r.setAdapters([adapterDescriptor(id,"Client")]);const a=r.register("ext-"+id,{send:m=>seen.push(m),close:()=>{}});r.receive(a,{type:"describe",version:1,capabilities:["echo"]});r.approve(a.id,a.connection);const p=r.registerHandoff("chatgpt",{send:m=>inbox.push(m),close:()=>{}});const call={type:"call",version:1,id:"1",target:HANDOFF_ENDPOINT,capability:AI_CAPABILITY,input:{text:"test"}};assert.throws(()=>r.receive(a,call));r.setLink(a.id,a.connection,p.id,p.connection,true);assert.ok(seen.at(-1).endpoints.some(e=>e.id===p.id&&e.mode==="handoff"));r.receive(a,call);const invoke=inbox.at(-1);assert.equal(invoke.input.text,"test");assert.throws(()=>r.receive(p,{...call,target:a.id,capability:"echo"}));r.receive(p,{type:"resolve",version:1,route:invoke.route,output:{text:"reviewed reply"}});assert.equal(seen.at(-1).output.text,"reviewed reply");r.receive(a,call);r.setLink(a.id,a.connection,p.id,p.connection,false);assert.equal(r.snapshot().pending,0);assert.ok(seen.some(m=>m.status==="link-revoked"));r.disconnect(p);assert.ok(!r.snapshot().endpoints.some(e=>e.id===HANDOFF_ENDPOINT));});

test("active-tab setup classifies exact providers without retaining a conversation identifier",()=>{
 const sample={id:10,url:"https://chatgpt.com/c/example?private=example#fragment",title:"Private test title",incognito:false};
 assert.deepEqual(chatServiceForTab(sample),{id:"chatgpt",name:"ChatGPT",origin:"https://chatgpt.com"});
 assert.equal(chatServiceForTab({url:"https://gemini.google.com/app/example"}).id,"gemini");
 assert.equal(chatServiceForTab({url:"https://claude.ai/chat/example"}).id,"claude");
 assert.equal(chatServiceForTab({url:"https://grok.com/c/example"}).id,"grok");
 for(const tab of [null,{}, {...sample,incognito:true},{url:"https://chatgpt.com.evil.test/"},{url:"http://chatgpt.com/"},{url:"https://user@chatgpt.com/"},{url:"https://evil.test/chatgpt.com"},{url:"chrome://settings"},{url:"data:text/plain,hello"},{url:"blob:https://chatgpt.com/example"}])assert.equal(chatServiceForTab(tab),null);
 assert.equal(chatSetupPath("chatgpt"),"index.html?provider=chatgpt#chat");
 assert.equal(chatSetupProvider("?provider=chatgpt").id,"chatgpt");
 for(const q of ["","?provider=invalid","?provider=chatgpt&provider=gemini","?provider=chatgpt&url=example","?url=chatgpt"])assert.equal(chatSetupProvider(q),null);
 assert.throws(()=>chatSetupPath("chatgpt&url=example"));
});


test("contextual setup reports only local reviewed handoff status, never hosted connectivity",()=>{
 const service=chatServiceForTab({url:"https://chatgpt.com/c/test"});
 assert.match(contextualHandoffStatus(service,null),/status unavailable/);
 assert.match(contextualHandoffStatus(service,{enabled:false,endpoints:[]}),/relay off/);
 assert.match(contextualHandoffStatus(service,{enabled:true,endpoints:[]}),/No reviewed local handoff active/);
 const endpoint={id:HANDOFF_ENDPOINT,mode:"handoff",status:"connected",name:"ChatGPT · handoff",url:"https://chatgpt.com/c/private"};
 assert.match(contextualHandoffStatus(service,{enabled:true,endpoints:[endpoint]}),/does not connect to the chat website/);
 assert.match(contextualHandoffStatus(service,{enabled:true,endpoints:[{...endpoint,name:"Gemini · handoff"}]}),/active for Gemini/);
 assert.match(contextualHandoffStatus(service,{enabled:true,endpoints:[{...endpoint,status:"offline"}]}),/No reviewed local handoff active/);
 assert.ok(!contextualHandoffStatus(service,{enabled:true,endpoints:[endpoint]}).includes("private"));
 assert.equal(contextualHandoffStatus(null,{enabled:true,endpoints:[endpoint]}),null);
 assert.match(HOSTED_DIAGNOSTIC_REQUEST,/integration status and whether the browser bridge is connected/);
});
