import test from "node:test";
import assert from "node:assert/strict";
import {atlasGraph,arrowSegment,endpointRelationships,connectionOverview} from "../extension/atlas-view.js";
import {Registry} from "../extension/bridge.js";
test("projection uses only approved linked directions and retains no payload",()=>{const endpoints=[{id:"a",name:"A"},{id:"b",name:"B"}],d={from:"a",to:"b",capabilities:["echo"]},lab={endpoints,linkOptions:[{from:"a",to:"b",linked:true,directions:[d]}],routes:[{source:"a",target:"b",input:"private"}]};const g=atlasGraph(endpoints,lab,true);assert.equal(g.links.length,1);assert.equal(g.links[0].active,true);assert.equal(atlasGraph([endpoints[0]],lab,true).links.length,0);assert.deepEqual(endpointRelationships(lab,"b"),[{from:"A",to:"B",capabilities:["echo"]}]);assert.ok(!JSON.stringify(g).includes("private"));const a=arrowSegment(g.nodes[2],g.nodes[3],5),b=arrowSegment(g.nodes[3],g.nodes[2],5);assert.notEqual(a.y1,b.y1);});
test("status reconciliation expires pending approval and overdue request without waiting for timers",()=>{let now=100;const r=new Registry({clock:()=>now});r.setEnabled(true);const seen=[];const a=r.register("alpha",{send:m=>seen.push(m),close:()=>{}}),b=r.register("beta",{send:()=>{},close:()=>{}});r.approve(a.id,a.connection);r.approve(b.id,b.connection);r.receive(a,{version:1,type:"call",id:"one",target:b.id,capability:"uppercase",input:{text:"test"}});now+=10000;r.reconcileExpired();assert.equal(r.snapshot().pending,0);assert.equal(seen.at(-1).status,"timeout");r.disconnect(b);r.register("beta",{send:()=>{},close:()=>{}});now+=60000;r.reconcileExpired();assert.equal(r.peers.has("beta"),false);r.setEnabled(false);});

test("connection overview distinguishes preview, unavailable, disabled, and observed mixed status",()=>{
 const base={enabled:true,pending:1,endpoints:[{status:"connected",name:"private-test"},{status:"pending"},{status:"offline"}]};
 assert.deepEqual(connectionOverview(base).summary,"1 connected · 1 awaiting approval · 1 offline");
 assert.match(connectionOverview(base).guidance,/1 in flight/);
 assert.doesNotMatch(JSON.stringify(connectionOverview(base)),/private-test/);
 assert.match(connectionOverview(null,false).summary,/Local preview/);
 for(const invalid of [null,{}, {...base,pending:Infinity},{...base,endpoints:[{status:"unknown"}]}])assert.match(connectionOverview(invalid).summary,/unavailable/);
 assert.equal(connectionOverview({...base,enabled:false}).summary,"Local relay disabled");
 assert.equal(connectionOverview({...base,endpoints:[],pending:0}).summary,"0 connected · 0 awaiting approval · 0 offline");
});
