import test from "node:test";
import assert from "node:assert/strict";
import {COMMANDS,searchCommands,commandAvailable,commandRequest,diagnostics,capabilityRows} from "../extension/commands.js";
test("catalog is derived from modules and only fixed actions are accepted",()=>{assert.equal(new Set(COMMANDS.map(c=>c.id)).size,COMMANDS.length);assert.equal(searchCommands("browser tools")[0].id,"workspace.browser");assert.deepEqual(commandRequest("workspace.browser"),{view:"browser"});assert.deepEqual(commandRequest("bridge.echo","abc"),{echo:"abc"});assert.throws(()=>commandRequest("shell.exec"));assert.throws(()=>commandRequest("bridge.echo","x".repeat(2001)));assert.equal(commandAvailable(COMMANDS.find(c=>c.id==="bridge.refresh"),{}),false);assert.equal(commandAvailable(COMMANDS.find(c=>c.id==="bridge.echo"),{relay:false}),false);});
test("diagnostics project counts and state without identity or payloads",()=>{const cap={id:"echo",name:"Echo",input:{type:"object"},output:{type:"object"}};const lab={endpoints:[{id:"secret-id",name:"secret-label",kind:"adapter",status:"connected",capabilities:[cap]}],links:[{from:"secret-id",to:"another"}],pending:1,events:[{input:"private"}]};const out=diagnostics({installed:true,version:"0.4.1",state:{enabled:{bridge:true}},lab,chat:{granted:true,model:"private-model"}});assert.equal(out.connected,1);assert.equal(out.links,1);assert.equal(out.localModelSelected,true);assert.ok(!/secret|private|another/.test(JSON.stringify(out)));const rows=capabilityRows(lab,true);assert.equal(rows.length,2);assert.equal(rows[1].input,cap.input);});

test("readiness separates local account, local registry, manual handoff and unverified hosted plugin",()=>{
 const now=100000,active={status:"signed-in",expiresAt:now+300000,accessToken:"private-token"};
 const options={installed:true,account:active,lab:{enabled:true,endpoints:[]},handoff:{service:{url:"https://example.test/private"}},now};
 assert.deepEqual(diagnostics(options).readiness,{account:"signed-in",localRegistry:"enabled",manualHandoff:"connected",hostedPlugin:"not-checked-in-extension",deviceAccess:"not-enabled"});
 const expired=diagnostics({...options,now:active.expiresAt,lab:null}).readiness;
 assert.equal(expired.account,"signed-out");assert.equal(expired.localRegistry,"unavailable");assert.equal(expired.manualHandoff,"unavailable");
 assert.equal(diagnostics({installed:true,account:null}).readiness.account,"unavailable");
 assert.equal(diagnostics().readiness.account,"preview");
 assert.doesNotMatch(JSON.stringify(diagnostics(options)),/private-token|example\.test/);
});
