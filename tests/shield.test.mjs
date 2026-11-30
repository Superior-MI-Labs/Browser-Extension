import test from "node:test";
import assert from "node:assert/strict";
import {normalizeShield,domainName,shieldRules,changeShield,shieldStatus,RULE_ID,STARTER_DOMAINS,parseDomainImport,MAX_CUSTOM_DOMAINS} from "../extension/shield.js";
test("Shield starts disabled and rules never target first-party or top-level navigation",()=>{const c=normalizeShield(null);assert.equal(c.enabled,false);assert.deepEqual(shieldRules(c),[]);const [r]=shieldRules({...c,enabled:true});assert.equal(r.id,RULE_ID);assert.equal(r.condition.domainType,"thirdParty");assert.equal(r.condition.resourceTypes.includes("main_frame"),false);assert.equal(r.condition.requestDomains.length,STARTER_DOMAINS.length);});
test("domain names normalize and reject URLs, wildcards, IP addresses, ports and malformed labels",()=>{assert.equal(domainName(" EXAMPLE.COM. "),"example.com");for(const d of ["https://example.com","*.example.com","example.com:42","127.0.0.1","bad..com","-bad.com","com","a.com/path","a.com?x"])assert.throws(()=>domainName(d));});
test("custom domains, deduplication and exceptions compile to one owned rule",()=>{let c=normalizeShield({starter:false,enabled:true});c=changeShield(c,{action:"addDomain",value:"tracker.test"});c=changeShield(c,{action:"addDomain",value:"TRACKER.TEST"});c=changeShield(c,{action:"addException",value:"site.test"});const [r]=shieldRules(c);assert.deepEqual(r.condition.requestDomains,["tracker.test"]);assert.deepEqual(r.condition.excludedInitiatorDomains,["site.test"]);assert.equal(shieldStatus(c,[r]).active,true);assert.equal(shieldStatus(c,[]).active,false);assert.ok(shieldStatus(c,[]).error);c=changeShield(c,{action:"enabled",value:false});assert.deepEqual(shieldRules(c),[]);});
test("settings reject arbitrary operations and preserve domain configuration while disabled",()=>{let c=changeShield({}, {action:"addDomain",value:"example.net"});c=changeShield(c,{action:"enabled",value:false});assert.deepEqual(c.domains,["example.net"]);assert.throws(()=>changeShield(c,{action:"execute",value:"x"}));assert.throws(()=>changeShield(c,{action:"enabled",value:"true"}));});

test("bulk import is normalized, bounded and atomic; ABP syntax is never silently interpreted",()=>{
 assert.deepEqual(parseDomainImport("# comment\r\nEXAMPLE.COM.\r\ntracker.test\nexample.com"),["example.com","tracker.test"]);
 const old=normalizeShield({enabled:true,starter:false,domains:["existing.test"],exceptions:["site.test"]});
 const next=changeShield(old,{action:"importDomains",value:"tracker.test\nexisting.test"});
 assert.deepEqual(next.domains,["existing.test","tracker.test"]);assert.deepEqual(next.exceptions,old.exceptions);
 for(const value of ["tracker.test\n@@||tracker.test^","||tracker.test^","0.0.0.0 tracker.test","https://example.com","# only","x".repeat(65537)])assert.throws(()=>changeShield(old,{action:"importDomains",value}));
 assert.deepEqual(old.domains,["existing.test"]);
 const full=Array.from({length:MAX_CUSTOM_DOMAINS},(_,i)=>"d"+i+".test");
 assert.equal(changeShield({}, {action:"importDomains",value:full.join("\n")}).domains.length,MAX_CUSTOM_DOMAINS);
 assert.throws(()=>changeShield({domains:full},{action:"importDomains",value:"extra.test"}));
});
test("Shield status detects rule priority and additional condition drift",()=>{
 const c=normalizeShield({enabled:true});const [r]=shieldRules(c);
 assert.equal(shieldStatus(c,[r]).active,true);
 for(const wrong of [{...r,priority:2},{...r,condition:{...r.condition,urlFilter:"foo"}},{...r,action:{...r.action,redirect:{url:"https://example.com"}}}]){
  const status=shieldStatus(c,[wrong]);assert.equal(status.active,false);assert.ok(status.error);
 }
});
