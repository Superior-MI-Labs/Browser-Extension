import test from "node:test";
import assert from "node:assert/strict";
import {SITE_PERMISSIONS,CONTENT_SETTING_IDS} from "../extension/site-permission-catalog.js";
import {siteOrigin,SITE_SETTINGS_PERMISSION} from "../extension/site-settings-contract.js";
import {createSiteSettingsService,authorizedSiteSettingsSender} from "../extension/site-settings-service.js";

function fixture(){
 let granted=false;
 const calls=[],values=new Map();
 const api={permissions:{contains:async p=>{assert.deepEqual(p,SITE_SETTINGS_PERMISSION);return granted;}},contentSettings:{}};
 for(const row of SITE_PERMISSIONS.filter(row=>row.api)){
  api.contentSettings[row.api]={
   get:async d=>{calls.push(["get",row.id,d]);return {setting:values.get(row.id)??row.values[0]};},
   set:async d=>{calls.push(["set",row.id,d]);values.set(row.id,d.setting);},
   clear:async d=>{calls.push(["clear",row.id,d]);values.delete(row.id);}
  };
 }
 return {api,calls,enable:()=>granted=true,disable:()=>granted=false,service:createSiteSettingsService(api)};
}
test("user's 33 content settings are represented; unsupported categories never advertise writable APIs",()=>{
 assert.equal(SITE_PERMISSIONS.length,33);
 assert.equal(new Set(SITE_PERMISSIONS.map(r=>r.id)).size,33);
 assert.deepEqual(CONTENT_SETTING_IDS,["location","camera","microphone","notifications","javascript","images","popups","automaticDownloads","clipboard"]);
 for(const row of SITE_PERMISSIONS){
  if(!row.api)assert.deepEqual(row.changes,[]);
  assert.ok(row.changes.every(v=>row.values.includes(v)));
 }
});
test("origin scope has exact scheme, canonical host and explicit port",()=>{
 assert.deepEqual(siteOrigin("https://EXAMPLE.com"),{origin:"https://example.com",pattern:"https://example.com:443/*"});
 assert.equal(siteOrigin("http://127.0.0.1:8123/").pattern,"http://127.0.0.1:8123/*");
 assert.equal(siteOrigin("https://example.com:444").pattern,"https://example.com:444/*");
 for(const input of ["*://example.com","https://*.example.com","https://example.com/path","https://example.com?q=p","https://example.com#p","https://u:p@example.com","https://example.com ","file:///tmp/file","chrome://settings","javascript:alert(1)","https://example.com\\@evil.test","https://example..com"])assert.throws(()=>siteOrigin(input));
});
test("dedicated top-level extension surface only, no incognito or external sender",()=>{
 const runtime={id:"own",getURL:s=>"chrome-extension://own/"+s};
 const sender={id:"own",url:runtime.getURL("site-permissions.html"),frameId:0,tab:{incognito:false}};
 assert.equal(authorizedSiteSettingsSender(sender,runtime),true);
 for(const s of [{...sender,id:"other"},{...sender,url:runtime.getURL("hub-preview.html")},{...sender,frameId:2},{...sender,tab:{incognito:true}},{...sender,url:"https://example.com"},{...sender,frameId:undefined}])assert.equal(authorizedSiteSettingsSender(s,runtime),false);
});
test("permission is required on every inspect or mutation; read only documented, same-origin settings",async()=>{
 const f=fixture();const request={type:"siteSettings.inspect",origin:"https://example.com"};
 assert.deepEqual(await f.service.handle({type:"siteSettings.status"}),{granted:false});
 await assert.rejects(f.service.handle(request),/Grant/);assert.equal(f.calls.length,0);
 f.enable();delete f.api.contentSettings.clipboard;
 const result=await f.service.handle(request);
 assert.equal(result.origin,"https://example.com");assert.equal(result.rows.length,9);
 assert.deepEqual(result.rows.find(r=>r.id==="clipboard"),{id:"clipboard",state:"unsupported"});
 assert.equal(f.calls.length,8);assert.deepEqual(f.calls[0],["get","location",{primaryUrl:"https://example.com/",secondaryUrl:"https://example.com/",incognito:false}]);
 f.disable();await assert.rejects(f.service.handle({type:"siteSettings.change",origin:"https://example.com",id:"images",setting:"block"}),/Grant/);
});
test("bounded reviewed per-origin mutations; sensitive allow and arbitrary methods rejected",async()=>{
 const f=fixture();f.enable();
 const q={type:"siteSettings.change",origin:"https://example.com",id:"images",setting:"block"};
 assert.deepEqual(await f.service.handle(q),{origin:"https://example.com",result:{id:"images",state:"block"},matched:true});
 assert.deepEqual(f.calls[0],["set","images",{primaryPattern:"https://example.com:443/*",setting:"block",scope:"regular"}]);
 for(const id of ["camera","microphone","notifications","location","clipboard","automaticDownloads"])await assert.rejects(f.service.handle({...q,id,setting:"allow"}),/not supported/);
 for(const q2 of [{...q,id:"insecureContent"},{...q,id:"__proto__"},{...q,origin:"https://*.example.com"},{...q,scope:"incognito_session_only"},{...q,setting:"evil"},{type:"siteSettings.eval",code:"x"}])await assert.rejects(f.service.handle(q2));
 await f.service.handle({...q,id:"location",setting:"block"});
 assert.deepEqual(f.calls.find(c=>c[0]==="set"&&c[1]==="location"),["set","location",{primaryPattern:"https://example.com:443/*",secondaryPattern:"https://example.com:443/*",setting:"block",scope:"regular"}]);
 await f.service.handle({type:"siteSettings.clear",id:"images"});
 assert.deepEqual(f.calls.at(-1),["clear","images",{scope:"regular"}]);
 await f.service.handle({type:"siteSettings.clearAll"});
 assert.equal(f.calls.filter(c=>c[0]==="clear").length,10);
});
test("browser effective result, errors and permission revocation are not fabricated",async()=>{
 const f=fixture();f.enable();
 f.api.contentSettings.images.get=async()=>({setting:"ask"}); // invalid state for this category
 const q={type:"siteSettings.change",origin:"https://example.com",id:"images",setting:"block"};
 assert.deepEqual((await f.service.handle(q)).result,{id:"images",state:"unavailable"});
 f.api.contentSettings.images.get=async()=>({setting:"allow"});
 assert.equal((await f.service.handle(q)).matched,false);
 f.api.contentSettings.images.get=async()=>{f.disable();return {setting:"block"};};
 // Permission revoked while the effective-state verification is running.
 await assert.rejects(f.service.handle(q),/Grant/);
});
