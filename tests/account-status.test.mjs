import test from "node:test";
import assert from "node:assert/strict";
import {ACCOUNT_CHECK_KEY,normalizeAccountCheck,accountSummary,saveAccountCheck,readAccountSummary,accountExpiryLabel,accountPhase,accountStateLabel} from "../extension/account-status.js";
test("diagnostic receipts contain only version, finite outcome and time; no credentials",async()=>{
 const now=Date.now(),r=normalizeAccountCheck({version:"0.4.17",at:now,status:"passed",code:null,accessToken:"secret"},"0.4.17",now);
 assert.deepEqual(r,{version:"0.4.17",at:now,status:"passed",code:null});
 assert.match(accountSummary(r,"0.4.17"),/^Last check: passed/);
 assert.doesNotMatch(accountSummary(r,"0.4.17"),/signed in|secret/i);
 for(const bad of [{...r,code:"secret"},{...r,status:"signed-in"},{...r,at:now+1},{...r,version:"0.4.16"},{...r,status:"failed",code:"raw provider secret"}])assert.equal(normalizeAccountCheck(bad,"0.4.17",now),null);
 let record={};
 const api={runtime:{getManifest:()=>({version:"0.4.17"})},storage:{session:{set:async v=>{record=v},get:async()=>record}}};
 assert.equal(await readAccountSummary(api),"No completed account check this session.");
 await saveAccountCheck("failed","metadata_unavailable",api);
 assert.match(await readAccountSummary(api),/metadata_unavailable/);
 assert.deepEqual(Object.keys(record[ACCOUNT_CHECK_KEY]).sort(),["at","code","status","version"]);
 await assert.rejects(saveAccountCheck("failed","secret",api));
});

test("expiry guidance uses the projected active session and never implies persistence",()=>{
 const now=1000000,a={status:"signed-in",expiresAt:now+300000,accessToken:"synthetic-secret"};
 assert.match(accountExpiryLabel(a,now),/^Expires: .+ · ends on browser restart\. No automatic renewal\.$/);
 assert.doesNotMatch(accountExpiryLabel(a,now),/synthetic-secret/);
 for(const state of [null,{...a,status:"signed-out"},{...a,expiresAt:now},{...a,expiresAt:Infinity},{...a,expiresAt:"1300000"}]){
  assert.match(accountExpiryLabel(state,now),/expire automatically.*browser restart/);
  assert.doesNotMatch(accountExpiryLabel(state,now),/^Expires:/);
 }
});

test("shared account phase distinguishes a finite live projection from expired or unavailable state",()=>{
 const now=1000000,active={status:"signed-in",expiresAt:now+300000,verifiedAt:now};
 assert.equal(accountPhase(active,now),"signed-in");
 assert.equal(accountPhase(active,active.expiresAt),"signed-out");
 assert.equal(accountPhase({status:"signed-out",busy:true},now),"checking");
 for(const invalid of [null,{}, {...active,expiresAt:Infinity},{...active,expiresAt:"1300000"}]){
  assert.equal(accountPhase(invalid,now),"unavailable");
  assert.equal(accountStateLabel(invalid,now),"Account status unavailable.");
 }
});
