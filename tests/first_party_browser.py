"""Exact first-party package denial plus a disposable browser transport fixture.

The fixture changes ONLY the client import in a temporary extracted archive.
The worker, user interface, router, controller, session, IndexedDB key store and
client protocol are the actual package code. No network or real provider tokens.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json, hashlib
from playwright.sync_api import expect
from account_browser import _restart_worker

ROOT=Path(__file__).resolve().parents[1]
BINDING=json.loads((ROOT/"qualification/first-party-desktop-binding.json").read_text())
EXT=BINDING["extensionId"]
ORIGIN="chrome-extension://"+EXT
ARCHIVE=ROOT/"dist/superior-mi-desktop-first-party-test.zip"
STATE="smi.first-party.browser-fixture"
FIXTURE=r"""
import {createFirstPartyClient as actual,ORIGIN,PROTOCOL,CLIENT_ID,CALLBACK} from './client.js';
export {ORIGIN};
const KEY='smi.first-party.browser-fixture',utf8=new TextEncoder();
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const decode=v=>Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const hash=async v=>encode(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(v))));
const get=async()=> (await chrome.storage.local.get(KEY))[KEY]??{subject:'user_FixtureA',calls:[],grants:{}};
const put=v=>chrome.storage.local.set({[KEY]:v});
export function createFirstPartyClient({api,keys}){
 let flow=null;
 async function proof(key,op,b,fields){
  const publicKey=await crypto.subtle.importKey('jwk',key,{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},publicKey,decode(b.proof.signature),utf8.encode(JSON.stringify([PROTOCOL,ORIGIN,op,b.proof.issuedAt,b.proof.nonce,...fields])));
 }
 const json=(v,status=200)=>Response.json(v,{status});
 async function fetchImpl(url,init){
  if(!url.startsWith(ORIGIN+'/desktop-auth/'))throw Error('Unexpected external request');
  const s=await get(),op=url.split('/').at(-1),b=init.body?JSON.parse(init.body):null;
  s.calls.push(op);await put(s);
  if(s.offline)return json({error:'unavailable'},503);
  if(op==='metadata')return json({protocol:PROTOCOL,namespace:ORIGIN,clientId:CLIENT_ID,callback:CALLBACK,providerCallback:ORIGIN+'/desktop-auth/callback'});
  if(op==='start'){
   if(!await proof(b.key,op,b,[b.state,b.challenge,b.remember,b.key.x,b.key.y,...(b.prior?[b.prior,b.intent]:[])]))return json({},401);
   if(b.prior&&(!s.grants[b.prior]?.accepted||s.grants[b.prior].revoked))return json({},401);
   flow={...b,ticket:b.state};
   const query=new URLSearchParams({provider:'GoogleOAuth','provider_query_params[prompt]':'select_account',...(b.intent==='unlock'?{max_age:'0'}:{}),client_id:CLIENT_ID,redirect_uri:ORIGIN+'/desktop-auth/callback',response_type:'code',state:random(),code_challenge:random(),code_challenge_method:'S256'});
   return json({protocol:PROTOCOL,authorizationUrl:'https://api.workos.com/user_management/authorize?'+query});
  }
  if(op==='complete'){
   if(!flow||b.ticket!==flow.ticket||await hash(b.verifier)!==flow.challenge||!await proof(flow.key,op,b,[b.ticket,b.verifier]))return json({},401);
   const handle=random(),now=Date.now(),r={protocol:PROTOCOL,issuer:ORIGIN,subject:s.subject,email:s.subject.toLowerCase()+'@example.test',handle,remember:flow.remember,expiresAt:now+300000,idleExpiresAt:now+86400000,absoluteExpiresAt:flow.intent==='unlock'?s.grants[flow.prior].r.absoluteExpiresAt:now+604800000};
   s.grants[handle]={key:flow.key,r,accepted:false,prior:flow.prior};flow=null;await put(s);return json({...r,expiresAt:now+120000,confirmation:true});
  }
  const grant=s.grants[b.handle];
  if(!grant||!await proof(grant.key,op,b,[b.handle]))return json({},401);
  if(op==='accept'){if(grant.revoked||grant.accepted)return json({},401);if(grant.prior)s.grants[grant.prior].revoked=true;grant.accepted=true;await put(s);return json(grant.r)}
  if(op==='renew')return grant.revoked||!grant.accepted?json({},401):json({...grant.r,expiresAt:Date.now()+300000});
  if(op==='revoke'){grant.revoked=true;await put(s);return json({protocol:PROTOCOL,revoked:true,providerRevoked:!s.pending})}
  return json({},401);
 }
 // Real Chromium tabs, but a synthetic callback destination and fetch transport.
 const fakeApi={runtime:api.runtime,tabs:{onUpdated:api.tabs.onUpdated,onRemoved:api.tabs.onRemoved,
  create:async v=>{
   if(!flow||!v.active)throw Error('Unexpected flow');
   const params=new URL(v.url).searchParams;
   if(params.get('provider')!=='GoogleOAuth'||params.get('provider_query_params[prompt]')!=='select_account'||
      params.get('max_age')!==(flow.intent==='unlock'?'0':null))throw Error('Wrong account chooser');
   const s=await get();s.calls.push('interactive');await put(s);
   const same=flow.prior&&s.grants[flow.prior].r.subject===s.subject;
   const outcome=flow.intent==='unlock'&&!same?'-denied':flow.intent==='switch'&&same?'-mismatch':'';
   const result=CALLBACK+(s.landing||outcome);
   return api.tabs.create({...v,url:result,active:true})
  },
  get:id=>api.tabs.get(id),remove:id=>api.tabs.remove(id)}};
 return actual({api:fakeApi,keys,fetchImpl});
}
"""
def unpack(package):
    receipt=json.loads((ROOT/"dist/first-party-test-receipt.json").read_text())
    assert hashlib.sha256(ARCHIVE.read_bytes()).hexdigest()==receipt["sha256"]
    with ZipFile(ARCHIVE) as z:
        assert {n for n in z.namelist() if n.startswith("account/")}=={"account/client.js","account/profile-key.js","account/session.js","account/controller.js","account/entry-view.js","account/record-keys.js"}
        assert not any("fixture" in n or "oauth-core" in n or "remembered.js" in n for n in z.namelist())
        z.extractall(package)

def launch(pw,config,root,package):
    ctx=pw.chromium.launch_persistent_context(str(root/"profile"),headless=True,
        args=["--disable-extensions-except="+str(package),"--load-extension="+str(package),"--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND"],**config)
    ctx.set_offline(True)
    ctx.route("http://**/*",lambda r:r.abort());ctx.route("https://**/*",lambda r:r.abort())
    return ctx

def qualify_return_route(ctx):
    # All other HTTPS and HTTP requests still abort. This route is synthetic,
    # with no network or provider credentials, but tabs are genuine Chrome tabs.
    ctx.set_offline(False)
    ctx.route(BINDING["redirectUri"]+"*",lambda r:r.fulfill(status=200,content_type="text/html",body="<title>Fixture return</title><p>Return to desktop.</p>"))

def status(page):
    return page.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op:'status'})")
def state(page):
    return page.evaluate("async k=>(await chrome.storage.local.get(k))[k]",STATE)
def patch(page,fields):
    page.evaluate("async ([k,fields])=>{const s=(await chrome.storage.local.get(k))[k]??{subject:'user_FixtureA',calls:[],grants:{}};await chrome.storage.local.set({[k]:{...s,...fields}})}",[STATE,fields])
def panel(page):
    region=page.get_by_role("region",name="Account Center")
    if not region.is_visible():page.get_by_role("button",name="Account · signed in").click()
    return region
def signed_in(page):
    expect(page.get_by_role("button",name="Account · signed in")).to_be_visible(timeout=20000)
    assert status(page)["status"]=="signed-in"
    assert status(page)["accountLabel"] in ["user_fixturea@example.test","user_fixtureb@example.test"]
def gate(page,heading="Sign in to Superior MI"):
    expect(page.get_by_role("heading",name=heading,exact=True)).to_be_visible(timeout=20000)
def enter(page,remember=True):
    check=page.get_by_role("checkbox",name="Remember this browser for this test window (up to 30 minutes)")
    if remember:check.check()
    else:check.uncheck()
    page.get_by_role("button",name="Sign in",exact=True).click()
    signed_in(page)
    expect(page.get_by_role("button",name="Continue with verified account")).to_have_count(0)
    assert not any(p.url.startswith(BINDING["redirectUri"]) for p in page.context.pages)

def qualify_first_party_desktop(pw,config):
    with TemporaryDirectory(prefix="smi-first-party-exact-") as tmp:
        root=Path(tmp);package=root/"extension";package.mkdir();unpack(package)
        ctx=launch(pw,config,root,package)
        try:
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html")
            entry=page.get_by_role("region",name="Sign in to Superior MI")
            expect(entry).to_be_visible()
            manifest=page.evaluate("()=>chrome.runtime.getManifest()")
            assert manifest["version"]=="0.25.0" and set(manifest["permissions"])=={"storage","alarms"}
            assert manifest["host_permissions"]==[BINDING["origin"]+"/*"]
            assert "externally_connectable" not in manifest and "content_scripts" not in manifest
            assert page.evaluate("()=>chrome.runtime.id")==EXT
            assert "identity" not in manifest["permissions"] and "tabs" not in manifest["permissions"]
            expect(entry.get_by_role("button",name="Sign out")).to_have_count(0)
            expect(entry.get_by_role("checkbox",name="Remember this browser for this test window (up to 30 minutes)")).not_to_be_checked()
            expect(entry.get_by_role("textbox",name="Account email")).to_have_count(0)
            entry.get_by_role("button",name="Sign in").click()
            gate(page)
            expect(page.get_by_text("Account verification unavailable. No account workspace opened.")).to_be_visible(timeout=20000)
            assert status(page)["status"]=="signed-out"
            page.get_by_role("button",name="Continue locally").click()
            expect(page.get_by_role("button",name="Start menu")).to_be_visible()
            expect(page.get_by_role("heading",name="Sign in to Superior MI")).to_have_count(0)
            popup=ctx.new_page();popup.goto(ORIGIN+"/popup.html")
            expect(popup.get_by_role("button",name="Start menu")).to_be_visible()
            page.get_by_role("button",name="Account · guest").click()
            page.get_by_role("button",name="Return to sign-in").click()
            gate(page);gate(popup)
            popup.get_by_role("button",name="Continue locally").click()
            expect(popup.get_by_role("button",name="Start menu")).to_be_visible(timeout=20000)
            expect(page.get_by_role("button",name="Start menu")).to_be_visible(timeout=20000)
            print("PASS exact 0.25.0 assembled desktop, fixed extension ID/callback, one HTTPS grant, offline denial and local fallback")
        finally:ctx.close()

def qualify_first_party_lifecycle(pw,config):
    with TemporaryDirectory(prefix="smi-first-party-synthetic-") as tmp:
        root=Path(tmp);package=root/"extension";package.mkdir();unpack(package)
        (package/"account/fixture-client.js").write_text(FIXTURE)
        worker=package/"background.js"
        text=worker.read_text();assert text.count("'./account/client.js'")==1
        worker.write_text(text.replace("'./account/client.js'","'./account/fixture-client.js'"))
        ctx=launch(pw,config,root,package);qualify_return_route(ctx)
        try:
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html");enter(page)
            assert state(page)["calls"].count("interactive")==1
            # Actual alarms and actual IndexedDB non-extractable key; no explicit
            # test-only operation exists on the real worker.
            assert page.evaluate("async()=>!!(await chrome.alarms.get('smi-first-party-account-expiry'))")
            popup=ctx.new_page();popup.goto(ORIGIN+"/popup.html");signed_in(popup)
            assert popup.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op:'signOut'})")["notice"]=="open-full"
            panel(page).get_by_role("button",name="Lock desktop").click();gate(page);gate(popup)
            _restart_worker(ctx,page,ORIGIN+"/background.js");page.reload();gate(page)
            assert state(page)["calls"].count("renew")==0
            page.get_by_role("button",name="Unlock desktop").click();signed_in(page);signed_in(popup)
            assert state(page)["calls"].count("renew")==0
            assert state(page)["calls"].count("interactive")==2
            assert status(page)["remembered"]
            popup.close()
            _restart_worker(ctx,page,ORIGIN+"/background.js");page.reload();signed_in(page)
            assert state(page)["calls"].count("interactive")==2
            assert state(page)["calls"].count("renew")==1
            print("PASS actual worker stop/start, persistent key, explicit lock/interactive unlock, concurrent popup/full")
        finally:ctx.close()
        # Real full browser restart; the durable opt-in grant renews with the
        # same private key, without opening another provider window.
        ctx=launch(pw,config,root,package);qualify_return_route(ctx)
        try:
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html");signed_in(page)
            assert state(page)["calls"].count("interactive")==2
            assert state(page)["calls"].count("renew")==2
            prior_revision=status(page)["actionRevision"]
            patch(page,{"subject":"user_FixtureB"})
            p=panel(page);p.get_by_role("checkbox",name="Remember the next account for this test window").uncheck()
            p.get_by_role("button",name="Switch account").click();signed_in(page)
            assert state(page)["calls"].count("interactive")==3
            keys=page.evaluate("async()=>Object.keys(await chrome.storage.local.get(null)).filter(k=>k.startsWith('smi.framework.personal.v1.'))")
            assert len(keys)==2
            assert status(page)["accountLabel"]=="user_fixtureb@example.test"
            stale=page.evaluate("(revision)=>chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op:'signOut',actionRevision:revision})",prior_revision)
            assert stale=={"ok":False,"notice":"state-changed"}
            assert status(page)["accountLabel"]=="user_fixtureb@example.test"
            signed_in(page)
            patch(page,{"subject":"user_FixtureA"})
            panel(page).get_by_role("button",name="Switch account").click();signed_in(page)
            expect(panel(page).get_by_text("Signed in as user_fixturea@example.test",exact=True)).to_be_visible()
            # Exercise the real rejected return route before redemption, including tab cleanup.
            before=state(page)["calls"].count("complete")
            panel(page).get_by_role("button",name="Switch account").click()
            expect(page.get_by_text("You chose the current account. Select Unlock desktop to return to it.",exact=True)).to_be_visible(timeout=20000)
            gate(page)
            assert status(page)["status"]=="verification-required"
            expect(page.get_by_role("button",name="Sign out",exact=True)).to_be_visible()
            expect(page.get_by_role("button",name="Unlock desktop")).to_be_visible()
            expect(page.get_by_role("button",name="Start menu")).to_have_count(0)
            assert not any(p.url.startswith(BINDING["redirectUri"]) for p in ctx.pages)
            expect(page.get_by_role("button",name="Choose another Google account")).to_be_enabled()
            patch(page,{"subject":"user_FixtureB"})
            page.get_by_role("button",name="Unlock desktop").click()
            expect(page.get_by_text("Desktop still locked. Choose the original account to unlock, or choose another account to switch.",exact=True)).to_be_visible(timeout=20000)
            locked=status(page)
            assert locked["status"]=="verification-required" and "accountLabel" not in locked
            assert locked["canRecheck"] and locked["canSignIn"] and locked["canSignOut"]
            assert not any(p.url.startswith(BINDING["redirectUri"]) for p in ctx.pages)
            assert state(page)["calls"].count("complete")==before
            patch(page,{"subject":"user_FixtureA"})
            page.get_by_role("button",name="Unlock desktop").click();signed_in(page)
            assert status(page)["accountLabel"]=="user_fixturea@example.test"
            assert state(page)["calls"].count("complete")==before+1
            assert not any(p.url.startswith(BINDING["redirectUri"]) for p in ctx.pages)
            assert state(page)["calls"].count("renew")==2
            print("PASS same choice, wrong unlock, explicit original-account recovery, tab cleanup")
            panel(page).get_by_role("button",name="Lock desktop").click();gate(page)
            patch(page,{"landing":"-denied"})
            page.get_by_role("button",name="Choose another Google account").click()
            expect(page.get_by_text("Verification failed. No workspace opened. You can try again or continue locally.",exact=True)).to_be_visible(timeout=20000)
            assert not any(p.url.startswith(BINDING["redirectUri"]) for p in ctx.pages)
            assert status(page)["status"]=="verification-required"
            patch(page,{"landing":"","pending":True})
            page.get_by_role("button",name="Sign out",exact=True).click();gate(page,"Sign in to Superior MI")
            expect(page.get_by_text("Signed out locally. Server revocation has not been confirmed. Retry before signing in again.")).to_be_visible(timeout=20000)
            expect(page.get_by_role("button",name="Sign out",exact=True)).to_have_count(0)
            expect(page.get_by_role("button",name="Sign in",exact=True)).to_be_disabled()
            patch(page,{"pending":False})
            page.get_by_role("button",name="Retry server sign-out").click()
            expect(page.get_by_role("button",name="Sign in",exact=True)).to_be_enabled(timeout=20000)
            enter(page,remember=False)
            assert state(page)["calls"].count("interactive")==9
        finally:ctx.close()
        ctx=launch(pw,config,root,package)
        try:
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html");gate(page)
            assert status(page)["status"]=="signed-out"
            assert state(page)["calls"].count("interactive")==9
            assert state(page)["calls"].count("renew")==2
            print("PASS remembered full browser restart, switch, pending remote logout/retry, nonremembered restart")
        finally:ctx.close()
