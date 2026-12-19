import test from "node:test";
import assert from "node:assert/strict";
import {SCENE_PROFILES,SCENE_RATINGS,MAX_SCENE_NOTE,LUCIUS_CANON,sceneRating,normalizeSceneNotes,buildScenePrompt,buildRecapPrompt,insertSceneDraft} from "../extension/spirits.js";
test("fictional family and single profiles share the canon, rating limits, explicit exit and a bounded draft",()=>{
 const family=buildScenePrompt("family","open");
 assert.match(family,/FICTIONAL ROLEPLAY/);
 assert.ok(family.includes(LUCIUS_CANON.trimEnd()));
 assert.match(family,/named dialogue/);
 assert.match(family,/Lucius PG-13/);
 assert.match(family,/Kisha at most R/);
 assert.match(family,/respect exit/);
 const solo=buildScenePrompt("lucius","open");
 assert.ok(solo.includes(LUCIUS_CANON.trimEnd()));
 assert.match(solo,/One-on-one mode: portray only Lucius/);
 assert.doesNotMatch(solo,/VIRAE:|KISHA:|EMERSON:/);
 assert.match(solo,/Tone: PG-13/);
 assert.equal(sceneRating("lucius","r"),"pg13");
 assert.equal(sceneRating("kisha","open"),"pg13");
 assert.equal(sceneRating("kisha","r"),"r");
 assert.equal(sceneRating("family","open"),"open");
 assert.equal(sceneRating("constructor","open"),null);
 assert.equal(buildScenePrompt("standard","open"),"");
 for(const [id,profile] of Object.entries(SCENE_PROFILES)){
  for(const rating of profile.ratings){
   const p=buildScenePrompt(id,rating,"x".repeat(MAX_SCENE_NOTE));
   assert.ok(p.length<4000,id+" must leave room for a message");
   assert.ok(p.includes(SCENE_RATINGS[rating]));
   assert.ok(p.includes("Reviewed fictional continuation:"));
  }
 }
});
test("continuation notes accept only bounded strings for known profiles and stay isolated",()=>{
 assert.deepEqual(normalizeSceneNotes({lucius:" solo ",family:"party",emerson:42,kisha:"x".repeat(601),unknown:"discard"}),{lucius:"solo",family:"party"});
 assert.deepEqual(normalizeSceneNotes(null),{});
 assert.doesNotMatch(buildScenePrompt("lucius","pg13","x".repeat(601)),/Reviewed fictional continuation/);
 assert.match(buildScenePrompt("family","open","Family recap"),/Family recap/);
 assert.doesNotMatch(buildScenePrompt("virae","pg13"),/Family recap/);
 assert.match(buildRecapPrompt("kisha"),/maximum 600 characters/);
 assert.equal(buildRecapPrompt("standard"),"");
});
test("prepared prompts never silently duplicate or truncate user-authored drafts",()=>{
 const p=buildScenePrompt("family","open","Family recap");
 assert.equal(insertSceneDraft(p,"Hello"),p+"\n\nHello");
 assert.equal(insertSceneDraft(p,p),null);
 assert.equal(insertSceneDraft(p,"x".repeat(4000)),null);
 assert.equal(insertSceneDraft("", "Hello"),null);
 assert.equal(insertSceneDraft(buildRecapPrompt("family"),p),null);
});
