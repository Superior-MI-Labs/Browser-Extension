"""Real installed test-only MV3 worker: persistent CryptoKey storage.
Uses the isolated rebuild qualification modules; no network, account, grants or enrollment.
Run separately at the next browser qualification batch.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import json, shutil
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
def start(pw,fixture,profile):
    ctx=pw.chromium.launch_persistent_context(str(profile),channel="chromium",headless=True,args=["--disable-extensions-except="+str(fixture),"--load-extension="+str(fixture),"--no-proxy-server"])
    ctx.route("http://**/*",lambda r:r.abort())
    ctx.route("https://**/*",lambda r:r.abort())
    try:
        worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker",timeout=15000)
        assert worker.url.startswith("chrome-extension://")
        return ctx,worker
    except:
        ctx.close()
        raise
with TemporaryDirectory() as tmp,sync_playwright() as pw:
    tmp=Path(tmp);fixture=tmp/"fixture";fixture.mkdir()
    (fixture/"manifest.json").write_text(json.dumps({"manifest_version":3,"name":"Installation storage qualification fixture","version":"0.0.1","background":{"service_worker":"worker.js","type":"module"}}))
    (fixture/"worker.js").write_text('import * as store from "./installation-store.js";globalThis.fixture=store;')
    for source,path in [("qualification/installation-proof.js","installation-proof.js"),("qualification/installation-store.js","installation-store.js")]:
        dest=fixture/path;dest.parent.mkdir(parents=True,exist_ok=True);shutil.copy2(ROOT/source,dest)
    a,w=start(pw,fixture,tmp/"a")
    try:
        assert w.evaluate('async()=>await fixture.loadInstallation({resource:"https://rebuild-installation.invalid/companion"})===null')
        identity=w.evaluate("""async()=>{
          const options={resource:"https://rebuild-installation.invalid/companion"};
          const [a,b]=await Promise.all([fixture.createInstallation(options),fixture.createInstallation(options)]);
          if(a.generation!==b.generation||a.keyThumbprint!==b.keyThumbprint)throw Error("split identity");
          const id={generation:a.generation,thumb:a.keyThumbprint};a.close();b.close();return id;
        }""")
    finally:a.close()
    a,w=start(pw,fixture,tmp/"a")
    try:
        restored=w.evaluate("""async()=>{
          const k=await fixture.loadInstallation({resource:"https://rebuild-installation.invalid/companion"});
          const result={generation:k.generation,thumb:k.keyThumbprint};k.close();return result;
        }""")
        assert restored==identity
        # Key pair is actually persisted and nonextractable, not merely a cached thumbprint.
        assert w.evaluate("""async()=>{
          const db=await new Promise((ok,bad)=>{const r=indexedDB.open("smi-rebuild-fixture-installation-v1",1);r.onsuccess=()=>ok(r.result);r.onerror=bad;});
          const record=await new Promise((ok,bad)=>{const r=db.transaction("keys").objectStore("keys").get("installation");r.onsuccess=()=>ok(r.result);r.onerror=bad;});db.close();
          try{await crypto.subtle.exportKey("jwk",record.pair.privateKey);return false}catch{return record.pair.privateKey.extractable===false}
        }""")
        assert w.evaluate('async()=>await fixture.resetInstallation("stale")===false')
        assert w.evaluate('async id=>await fixture.resetInstallation(id)',identity["generation"])
        assert w.evaluate('async()=>await fixture.loadInstallation({resource:"https://rebuild-installation.invalid/companion"})===null')
        replacement=w.evaluate("""async()=>{const k=await fixture.createInstallation({resource:"https://rebuild-installation.invalid/companion"});return {generation:k.generation,thumb:k.keyThumbprint}}""")
        assert replacement["generation"]!=identity["generation"] and replacement["thumb"]!=identity["thumb"]
        assert w.evaluate('async id=>await fixture.resetInstallation(id)===false',identity["generation"])
    finally:a.close()
    b,w=start(pw,fixture,tmp/"b")
    try:
        assert w.evaluate('async()=>await fixture.loadInstallation({resource:"https://rebuild-installation.invalid/companion"})===null')
        other=w.evaluate("""async()=>{const k=await fixture.createInstallation({resource:"https://rebuild-installation.invalid/companion"});return k.keyThumbprint}""")
        assert other not in (identity["thumb"],replacement["thumb"])
    finally:b.close()
    c,w=start(pw,fixture,tmp/"c")
    try:
        assert w.evaluate("""async()=>{
          const options={resource:"https://rebuild-installation.invalid/companion"};
          try{await fixture.createInstallation({resource:"https://rebuild-installation.invalid/wrong"});return false}catch{}
          return await fixture.loadInstallation(options)===null;
        }""")
        assert w.evaluate("""async()=>{
          const options={resource:"https://rebuild-installation.invalid/companion"};
          const db=await new Promise((ok,bad)=>{const r=indexedDB.open("smi-rebuild-fixture-installation-v1",1);r.onsuccess=()=>ok(r.result);r.onerror=bad;});
          const write=value=>new Promise((ok,bad)=>{const tx=db.transaction("keys","readwrite");tx.objectStore("keys").put(value,"installation");tx.oncomplete=ok;tx.onabort=bad;});
          const read=()=>new Promise((ok,bad)=>{const r=db.transaction("keys").objectStore("keys").openCursor("installation");r.onsuccess=()=>ok(r.result===null?{exists:false}:{exists:true,value:r.result.value});r.onerror=bad;});
          const denies=async fn=>{try{await fn();return false}catch{return true}};
          try{
            for(const value of [null,undefined,{}, {generation:"invalid",pair:{}}, {generation:crypto.randomUUID(),pair:{privateKey:null,publicKey:null}}]){
              await write(value);
              if(!await denies(()=>fixture.loadInstallation(options))||!await denies(()=>fixture.createInstallation(options)))return false;
              const after=await read();
              if(!after.exists||JSON.stringify(after.value)!==JSON.stringify(value))return false;
            }
            return true;
          }finally{db.close()}
        }""")
    finally:c.close()
    d,w=start(pw,fixture,tmp/"d")
    try:
        assert w.evaluate("""async()=>{
          const db=await new Promise((ok,bad)=>{const r=indexedDB.open("smi-rebuild-fixture-installation-v1",2);r.onupgradeneeded=()=>r.result.createObjectStore("keys");r.onsuccess=()=>ok(r.result);r.onerror=bad;});
          db.close();
          const options={resource:"https://rebuild-installation.invalid/companion"};
          for(const fn of [fixture.loadInstallation,fixture.createInstallation]){try{await fn(options);return false}catch{}}
          return true;
        }""")
    finally:d.close()
print("Installation storage integrity: invalid configuration, corrupt values, incompatible database version and no silent replacement PASS")
print("Installed MV3 fixture: concurrent creation, browser restart, nonextractability, explicit reset, stale generation and profile isolation PASS")
