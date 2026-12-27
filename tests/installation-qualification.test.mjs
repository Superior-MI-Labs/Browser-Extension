import test from "node:test";
import assert from "node:assert/strict";
import {createInstallationQualification} from "../qualification/installation-qualification.js";
import {INSTALLATION_FIXTURE_RESOURCE} from "../qualification/installation-proof.js";
const status=value=>({status:value,deviceEnrolled:false,remoteAccess:false});
test("status does not create a key, explicit preparation closes the signer and leaks no metadata",async()=>{
 let key=null,created=0,closed=0;
 const q=createInstallationQualification({
  load:async options=>{assert.deepEqual(options,{resource:INSTALLATION_FIXTURE_RESOURCE});return key},
  create:async options=>{assert.deepEqual(options,{resource:INSTALLATION_FIXTURE_RESOURCE});created++;return key={keyThumbprint:"test-only",generation:"private-fixture-generation",close(){closed++}}}
 });
 assert.deepEqual(Object.keys(q).sort(),["prepare","status"]);
 assert.deepEqual(await q.status(),status("not-prepared"));
 assert.equal(created,0);
 assert.deepEqual(await q.prepare(),status("prepared"));
 assert.deepEqual(await q.status(),status("prepared"));
 assert.equal(created,1);assert.equal(closed,2);
});
test("operations serialize; failed storage remains unavailable and never invents enrollment",async()=>{
 let ready=false,release,started;
 const wait=new Promise(resolve=>release=resolve),begin=new Promise(resolve=>started=resolve);
 const q=createInstallationQualification({
  load:async()=>{if(!ready)throw Error("storage unavailable");return null},
  create:async()=>{started();await wait;ready=true;return {close(){}}}
 });
 assert.deepEqual(await q.status(),status("unavailable"));
 const pending=q.prepare();await begin;
 let checked=false;const next=q.status().then(v=>{checked=true;return v});
 await Promise.resolve();assert.equal(checked,false);
 release();assert.deepEqual(await pending,status("prepared"));assert.deepEqual(await next,status("not-prepared"));
});
