"""Exact first-party package denial plus a disposable browser transport fixture.

The provider fixture changes the client import in a temporary extracted archive.
A separate storage fixture can also reject selection and continuation changes.
The UI, router, controller, session, IndexedDB key store and client protocol are
the actual package code. No network or real provider tokens.
"""
from pathlib import Path, PurePosixPath
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json, hashlib, os, re, shutil, stat, sys, time
from playwright.sync_api import expect, Error as BrowserError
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
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
 if(sender.id===chrome.runtime.id&&sender.url===chrome.runtime.getURL('desktop.css')&&message?.channel==='fixture.transport')reply(PROTOCOL);
 return false;
});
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
  s.ledgerId??=random();s.calls.push(op);await put(s);
  if(s.offline)return json({error:'unavailable'},503);
  if(op==='metadata')return json({protocol:PROTOCOL,ledgerId:s.ledgerId,namespace:ORIGIN,clientId:CLIENT_ID,callback:CALLBACK,providerCallback:ORIGIN+'/desktop-auth/callback'});
  if(op==='start'){
   if(!await proof(b.key,op,b,[b.state,b.challenge,b.remember,b.key.x,b.key.y,...(b.prior?[b.prior,b.intent]:b.intent==='recover'?['recover']:[])]))return json({},401);
   if(b.prior&&(!s.grants[b.prior]?.accepted||s.grants[b.prior].revoked))return json({},401);
   if(s.expectRecovery&&b.intent!=='recover')return json({},401);
   if(b.intent==='recover'){
    if(b.prior||!s.expectRecovery)return json({},401);
    s.recoveries=(s.recoveries??0)+1;s.expectRecovery=false;await put(s);
   }
   flow={...b,ticket:b.state};
   const query=new URLSearchParams({provider:'GoogleOAuth','provider_query_params[prompt]':'select_account',...(b.intent?{max_age:'0'}:{}),client_id:CLIENT_ID,redirect_uri:ORIGIN+'/desktop-auth/callback',response_type:'code',state:random(),code_challenge:random(),code_challenge_method:'S256'});
   return json({protocol:PROTOCOL,authorizationUrl:'https://api.workos.com/user_management/authorize?'+query});
  }
  if(op==='complete'){
   if(!flow||b.ticket!==flow.ticket||await hash(b.verifier)!==flow.challenge||!await proof(flow.key,op,b,[b.ticket,b.verifier]))return json({},401);
   const prior=flow.prior&&s.grants[flow.prior].r;
   const same=prior&&s.subject===prior.subject,alternate=flow.intent==='unlock'&&!same;
   const handle=random(),now=Date.now(),r={protocol:PROTOCOL,ledgerId:s.ledgerId,issuer:ORIGIN,subject:s.subject,email:s.subject.toLowerCase()+'@example.test',handle,remember:same?prior.remember:alternate?false:flow.remember,expiresAt:now+300000,idleExpiresAt:now+86400000,absoluteExpiresAt:same?prior.absoluteExpiresAt:now+604800000};
   if(s.shortSession)r.expiresAt=r.idleExpiresAt=r.absoluteExpiresAt=now+10000;
   const confirmUntil=Math.min(r.expiresAt,now+(alternate&&s.shortOffer?5000:120000));
   s.grants[handle]={key:flow.key,r,accepted:false,prior:flow.prior,alternate,confirmUntil};flow=null;await put(s);return json({...r,expiresAt:confirmUntil,confirmation:true});
  }
  const grant=s.grants[b.handle];
  if(!grant||!await proof(grant.key,op,b,b.decision?[b.handle,b.decision]:[b.handle]))return json({},401);
  if(op==='accept'){if(grant.revoked||grant.accepted||Date.now()>=grant.confirmUntil||grant.alternate!==(b.decision==='switch'))return json({},401);if(grant.prior)s.grants[grant.prior].revoked=true;grant.accepted=true;await put(s);return json(grant.r)}
  if(op==='renew')return grant.revoked||!grant.accepted?json({},401):json({...grant.r,expiresAt:Math.min(grant.r.idleExpiresAt,Date.now()+300000)});
  if(op==='revoke'){grant.revoked=true;await put(s);return json({protocol:PROTOCOL,revoked:true,providerRevoked:!s.pending})}
  return json({},401);
 }
 // Real Chromium tabs, but a synthetic callback destination and fetch transport.
 const fakeApi={runtime:api.runtime,tabs:{onUpdated:api.tabs.onUpdated,onRemoved:api.tabs.onRemoved,
  create:async v=>{
   if(!flow||!v.active)throw Error('Unexpected flow');
   const params=new URL(v.url).searchParams;
   if(params.get('provider')!=='GoogleOAuth'||params.get('provider_query_params[prompt]')!=='select_account'||
      params.get('max_age')!==(flow.intent?'0':null))throw Error('Wrong account chooser');
   const s=await get();s.calls.push('interactive');await put(s);
   const result=s.hold?'about:blank':CALLBACK+(s.landing||'');
   return api.tabs.create({...v,url:result,active:true})
  },
  get:id=>api.tabs.get(id),remove:id=>api.tabs.remove(id)}};
 return actual({api:fakeApi,keys,fetchImpl});
}
"""
def unpack(package):
    receipt=json.loads((ROOT/"dist/first-party-test-receipt.json").read_text())
    assert receipt["release"] is False and receipt["track"]=="first-party-desktop-staging"
    assert receipt["archive"]==ARCHIVE.name and receipt["version"]=="0.41.0"
    for field in ("extensionId","gatewayCommit","gatewayCI"):
        assert receipt[field]==BINDING[field]
    if os.getenv("GITHUB_SHA"):
        assert receipt["sourceCommit"]==os.environ["GITHUB_SHA"]
    assert hashlib.sha256(ARCHIVE.read_bytes()).hexdigest()==receipt["sha256"]
    with ZipFile(ARCHIVE) as z:
        assert z.testzip() is None and z.namelist()==sorted(set(z.namelist()))
        assert {n for n in z.namelist() if n.startswith("account/")}=={"account/client.js","account/profile-key.js","account/session.js","account/controller.js","account/entry-view.js","account/record-keys.js","account/popup-view.js"}
        assert not any("fixture" in n or "oauth-core" in n or "remembered.js" in n for n in z.namelist())
        paths=[]
        for info in z.infolist():
            name=info.filename
            path=PurePosixPath(name)
            assert not path.is_absolute() and ".." not in path.parts and path.as_posix()==name and "\\" not in name
            assert stat.S_ISREG(info.external_attr>>16)
            paths.append({"path":name,"sha256":hashlib.sha256(z.read(info)).hexdigest()})
        assert receipt["sourceFiles"]==len(paths)
        assert receipt["sourceTreeSha256"]==hashlib.sha256(json.dumps(paths,separators=(",",":")).encode()).hexdigest()
        z.extractall(package)

def use_fixture(package,*,legacy=False):
    # V7 metadata and grants predate the gateway ledger field.
    transport=FIXTURE
    if legacy:
        assert transport.count("protocol:PROTOCOL,ledgerId:s.ledgerId,")==2
        transport=transport.replace("protocol:PROTOCOL,ledgerId:s.ledgerId,","protocol:PROTOCOL,")
    (package/"account/fixture-client.js").write_text(transport)
    worker=package/"background.js"
    text=worker.read_text();assert text.count("'./account/client.js'")==1
    worker.write_text(text.replace("'./account/client.js'","'./account/fixture-client.js'"))

def launch(pw,config,root,package,*,updating=False):
    args=["--load-extension="+str(package),"--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND"]
    if updating:
        # Let the manager reload this disposable installation without a
        # command-line exception to the browser's extension policy.
        config={**config,"ignore_default_args":["--disable-extensions"]}
    else:
        args.insert(0,"--disable-extensions-except="+str(package))
    ctx=pw.chromium.launch_persistent_context(str(root/"profile"),headless=True,args=args,**config)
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
    current=status(page)
    assert current["status"]=="signed-in"
    assert current["accountLabel"] in ["user_fixturea@example.test","user_fixtureb@example.test"]
    return current
def switch_to(page,expected_label):
    # The outgoing and incoming desktops have identical signed-in buttons.
    # Observe the old workspace being discarded before checking the new one.
    before=status(page)
    button=panel(page).get_by_role("button",name="Switch account with Google",exact=True)
    with page.expect_event("framenavigated",predicate=lambda frame:frame==page.main_frame,timeout=20000):
        button.click()
    after=signed_in(page)
    assert after["actionRevision"]!=before["actionRevision"]
    assert after["accountLabel"]==expected_label
    expect(panel(page).get_by_text("Signed in as "+expected_label,exact=True)).to_be_visible()
def gate(page,heading="Sign in to Superior MI"):
    expect(page.get_by_role("heading",name=heading,exact=True)).to_be_visible(timeout=20000)
def enter(page,remember=True):
    check=page.get_by_role("checkbox",name="Remember this browser after a clean close (up to 7 days)")
    if remember:check.check()
    else:check.uncheck()
    page.get_by_role("button",name="Sign in with Google",exact=True).click()
    signed_in(page)
    expect(page.get_by_role("button",name="Continue with verified account")).to_have_count(0)
    assert not any(p.url.startswith(BINDING["redirectUri"]) for p in page.context.pages)

def private_gate(page,heading):
    gate(page,heading)
    page.bring_to_front()
    assert "accountLabel" not in status(page)
    expect(page.get_by_role("button",name="Start menu")).to_have_count(0)
    assert page.evaluate("""()=>!document.querySelector('.auth-account-identity,[aria-label="Desktop workspace"]') &&
        !/@|user_fixture[ab]|Forest Quest/i.test(document.body.textContent)""")

def capture_entry(page,name):
    out=ROOT/"visual-evidence"
    out.mkdir(exist_ok=True)
    page.screenshot(path=str(out/("account-"+name+".png")),animations="disabled")

def keyboard_gate(page,heading,labels,image):
    private_gate(page,heading)
    page.get_by_role("heading",name=heading,exact=True).focus()
    for label in labels:
        control=page.get_by_role("button",name=label,exact=True)
        expect(control).to_be_enabled()
        page.keyboard.press("Tab")
        expect(control).to_be_focused()
        expect(control).to_be_in_viewport(ratio=1)
        assert control.evaluate("""e=>e.matches(':focus-visible') &&
            getComputedStyle(e).outlineStyle!=='none' && parseFloat(getComputedStyle(e).outlineWidth)>=2""")
    capture_entry(page,image)
    page.keyboard.press("Enter")

def check_entry_keyboard(page,*,mini):
    """Use the actual account package, including the longer Remember label."""
    private_gate(page,"Sign in to Superior MI")
    page.set_viewport_size({"width":780,"height":570} if mini else {"width":320,"height":250})
    if not mini:
        page.emulate_media(forced_colors="active",reduced_motion="reduce")
        assert page.evaluate("matchMedia('(forced-colors:active)').matches && matchMedia('(prefers-reduced-motion:reduce)').matches")
    entry=page.get_by_role("region",name="Sign in to Superior MI")
    remember=entry.get_by_role("checkbox",name="Remember this browser after a clean close (up to 7 days)",exact=True)
    expect(remember).to_be_enabled()
    expect(remember).not_to_be_checked()
    assert entry.evaluate("""e=>{
      e.scrollTop=0;
      const card=e.querySelector('.entry-card');
      return e.scrollWidth<=e.clientWidth+1 && card.scrollWidth<=card.clientWidth+1 &&
        card.getBoundingClientRect().top>=e.getBoundingClientRect().top-1;
    }""")
    entry.get_by_role("heading",name="Sign in to Superior MI").focus()
    controls=[remember,entry.get_by_role("button",name="Sign in with Google",exact=True),
              entry.get_by_role("button",name="Continue locally",exact=True)]
    if mini:
        controls.append(entry.get_by_role("link",name="Open full desktop"))
    for control in controls:
        page.keyboard.press("Tab")
        expect(control).to_be_focused()
        expect(control).to_be_in_viewport(ratio=1)
        assert control.evaluate("""e=>e.matches(':focus-visible') &&
            getComputedStyle(e).outlineStyle!=='none' && parseFloat(getComputedStyle(e).outlineWidth)>=2""")
        if control is remember:
            page.keyboard.press("Space")
            expect(remember).to_be_checked()
            page.keyboard.press("Space")
            expect(remember).not_to_be_checked()
    page.keyboard.press("Shift+Tab")
    expect(controls[-2]).to_be_focused()
    capture_entry(page,"mini" if mini else "compact-forced-colors")
    assert status(page)["status"]=="signed-out"

def qualify_first_party_desktop(pw,config):
    with TemporaryDirectory(prefix="smi-first-party-exact-") as tmp:
        root=Path(tmp);package=root/"extension";package.mkdir();unpack(package)
        ctx=launch(pw,config,root,package)
        try:
            # Force a mismatch independently of the host's worker cache policy.
            mixed=ctx.new_page()
            mixed.add_init_script("""(()=>{
              const send=chrome.runtime.sendMessage.bind(chrome.runtime);
              globalThis.sent=[];
              chrome.runtime.sendMessage=message=>{
                globalThis.sent.push(message.channel);
                if(message.channel==='smi.desktop.build.v1')return Promise.resolve('0.26.0');
                return send(message);
              };
            })()""")
            mixed.goto(ORIGIN+"/popup.html")
            gate(mixed,"Check the desktop update")
            assert mixed.evaluate("globalThis.sent")==["smi.desktop.build.v1"]
            mixed.close()
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html")
            entry=page.get_by_role("region",name="Sign in to Superior MI")
            expect(entry).to_be_visible()
            manifest=page.evaluate("()=>chrome.runtime.getManifest()")
            assert manifest["version"]=="0.41.0" and set(manifest["permissions"])=={"storage","alarms"}
            assert manifest["host_permissions"]==[BINDING["origin"]+"/*"]
            assert "externally_connectable" not in manifest and "content_scripts" not in manifest
            assert page.evaluate("()=>chrome.runtime.id")==EXT
            assert "identity" not in manifest["permissions"] and "tabs" not in manifest["permissions"]
            expect(entry.get_by_role("button",name="Sign out")).to_have_count(0)
            expect(entry.get_by_role("checkbox",name="Remember this browser after a clean close (up to 7 days)")).not_to_be_checked()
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
            check_entry_keyboard(page,mini=False)
            check_entry_keyboard(popup,mini=True)
            print("PASS account keyboard order, Remember toggle, visible focus, popup and short high-contrast sign-in")
            popup.get_by_role("button",name="Continue locally").click()
            expect(popup.get_by_role("button",name="Start menu")).to_be_visible(timeout=20000)
            expect(page.get_by_role("button",name="Start menu")).to_be_visible(timeout=20000)
            print("PASS exact 0.41.0 assembled desktop, fixed extension ID/callback, one HTTPS grant, offline denial and local fallback")
        finally:ctx.close()

def clean_close(ctx,*views):
    """Close actual documents and observe the profile from an inert resource."""
    observer=ctx.new_page()
    observer.goto(ORIGIN+"/desktop.css")
    check_interruption(observer,"locked")
    for index,page in enumerate(views):
        with page.expect_event("close",timeout=10000):
            page.close(run_before_unload=True)
        if index+1<len(views):
            check_interruption(observer,"locked")
    # Observe the result of normal view closure without clearing anything.
    wait_for_clean_close(observer)
    return observer

def wait_for_clean_close(observer):
    observer.wait_for_function("""()=>new Promise((resolve,reject)=>{
      const request=indexedDB.open('smi-first-party-account-v1');
      request.onerror=()=>reject(Error('Cannot read test profile'));
      request.onsuccess=()=>{
        const db=request.result,tx=db.transaction('key');
        const slot=tx.objectStore('key').get('interrupted-stop-v8');
        tx.onabort=()=>reject(Error('Cannot read lock'));
        tx.oncomplete=()=>{db.close();resolve(slot.result===undefined)};
      };
    })""",timeout=10000)

def qualify_toolbar_popup(pw,config):
    """Open Chrome's actual action popup. A tab at popup.html has different sender metadata."""
    with TemporaryDirectory(prefix="smi-real-popup-") as tmp:
        root=Path(tmp)
        package=root/"extension"
        package.mkdir()
        unpack(package)
        use_fixture(package)
        ctx=launch(pw,config,root,package)
        try:
            app=ctx.new_page()
            app.goto(ORIGIN+"/desktop.html")
            gate(app)
            enter(app)
            worker=next(w for w in ctx.service_workers if w.url==ORIGIN+"/background.js")
            worker.evaluate("""()=>{
              globalThis.starts=0;
              chrome.runtime.onConnect.addListener(port=>{
                if(port.sender?.url===chrome.runtime.getURL("popup.html"))globalThis.toolbarPort=port;
              });
              chrome.runtime.onMessage.addListener((m,s)=>{
                if(s.url===chrome.runtime.getURL("popup.html")&&m.channel==="smi.desktop.build.v1")starts++;
                return false;
              });
            }""")
            def opened():
                worker.evaluate("async()=>{await chrome.action.openPopup()}")
                app.wait_for_function("""()=>{
                  const views=chrome.extension.getViews({type:'popup'});
                  if(views.length!==1)return false;
                  const doc=views[0].document;
                  if(!doc.querySelector('[aria-label="Account · signed in"]')||!doc.querySelector('[aria-label="Start menu"]'))return false;
                  window.checkedPopup=doc;
                  return true;
                }""",timeout=5500)
            def stable():
                # Repeated reloads can pass a one-frame visibility check.
                app.evaluate("""async()=>{
                  const until=performance.now()+1250;
                  do {
                    const view=chrome.extension.getViews({type:'popup'})[0];
                    if(!view||view.document!==window.checkedPopup||
                       !view.document.querySelector('[aria-label="Account · signed in"]')||
                       view.document.querySelector('.auth-entry'))throw Error('Popup changed while signed in');
                    await new Promise(resolve=>setTimeout(resolve,50));
                  }while(performance.now()<until);
                }""")
            opened()
            stable()
            assert worker.evaluate("starts")==1
            check_interruption(app,"locked")
            app.evaluate("()=>window.checkedPopup.defaultView.close()")
            app.wait_for_function("()=>chrome.extension.getViews({type:'popup'}).length===0")
            signed_in(app)
            check_interruption(app,"locked")
            # The popup cannot release the full view. Conversely its clean close
            # must not leave a ghost view after the last tab closes normally.
            observer=clean_close(ctx,app)
            app=ctx.new_page()
            app.goto(ORIGIN+"/desktop.html")
            signed_in(app)
            observer.close()
            app.bring_to_front()
            opened()
            stable()
            assert worker.evaluate("starts")==2
            worker.evaluate("()=>toolbarPort.disconnect()")
            app.wait_for_function("""()=>{
                const doc=chrome.extension.getViews({type:'popup'})[0]?.document;
                return doc===window.checkedPopup&&doc?.querySelector('h1')?.textContent==='Desktop unavailable'&&
                  !doc.querySelector('.brandbar')&&!doc.querySelector('.auth-account-menu');
            }""",timeout=6000)
            signed_in(app)
            check_interruption(app,"locked")
            assert worker.evaluate("starts")==2
            app.evaluate("""()=>window.checkedPopup.querySelector('[aria-label="Try again"]').click()""")
            app.wait_for_function("""()=>{
                const doc=chrome.extension.getViews({type:'popup'})[0]?.document;
                if(!doc||!doc.querySelector('[aria-label="Account · signed in"]'))return false;
                window.checkedPopup=doc;
                return true;
            }""",timeout=6000)
            stable()
            assert worker.evaluate("starts")==3
            app.evaluate("""()=>{
                const doc=window.checkedPopup;
                doc.querySelector('[aria-label="Account · signed in"]').click();
                doc.querySelector('[aria-label="Lock desktop"]').click();
            }""")
            gate(app,"Desktop locked")
            app.wait_for_function("""()=>{
                const doc=chrome.extension.getViews({type:'popup'})[0]?.document;
                return doc?.querySelector('h1')?.textContent==='Desktop locked'&&!doc.querySelector('.brandbar');
            }""",timeout=6000)
            print("PASS native toolbar popup, one boot per open, disconnect privacy, deliberate retry and shared lock")
        finally:
            ctx.close()


def qualify_desktop_keyboard(pw,config):
    """Run on the unmodified account package, offline in a disposable guest profile."""
    with TemporaryDirectory(prefix="smi-desktop-keyboard-") as tmp:
        root=Path(tmp);package=root/"extension";package.mkdir();unpack(package)
        ctx=launch(pw,config,root,package)
        try:
            page=ctx.new_page();page.set_viewport_size({"width":780,"height":570})
            page.goto(ORIGIN+"/desktop.html");gate(page)
            def button(title):return page.get_by_role("button",name=title,exact=True)
            button("Continue locally").click()
            button("Appearance settings").click()
            button("Maximize Appearance").click()
            restore=button("Restore size of Appearance")
            expect(restore).to_be_visible()
            icons=page.locator(".desktop-icons .shortcut")
            expect(icons).to_have_count(4)
            def check_shortcut(index,key):
                page.keyboard.press(key)
                expect(icons.nth(index)).to_be_focused()
                # Focus alone is insufficient when a window covers the button.
                page.wait_for_function("""i=>{
                  const el=document.querySelectorAll('.desktop-icons .shortcut')[i];
                  const r=el.getBoundingClientRect();
                  return el.matches(':focus-visible') && getComputedStyle(el).outlineStyle!=='none'
                    && [.2,.5,.8].every(y=>el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height*y)))
                }""",arg=index,timeout=3000)
            account=button("Account · guest")
            account.focus()
            for i in range(4):check_shortcut(i,"Tab")
            expect(restore).to_be_visible()
            page.set_viewport_size({"width":320,"height":250})
            page.emulate_media(forced_colors="active",reduced_motion="reduce")
            for i in (2,1,0):check_shortcut(i,"Shift+Tab")
            page.keyboard.press("Shift+Tab")
            expect(account).to_be_focused()
            expect(restore).to_be_visible()
            assert icons.first.evaluate("""el=>{
                const r=el.getBoundingClientRect();
                return !!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.win')
            }""")
            page.emulate_media(forced_colors="none",reduced_motion="no-preference")
            page.set_viewport_size({"width":780,"height":570})
            check_shortcut(0,"Tab")
            page.keyboard.press("Enter")
            expect(button("Move Workspace")).to_be_focused()
            picker=page.locator(".desktop-picker")
            def command(title):
                page.keyboard.press("Control+k")
                page.get_by_label("Search commands").fill(title)
                page.keyboard.press("Enter")
            command("Show desktop")
            expect(page.locator(".win:visible")).to_have_count(0)
            expect(page.locator(".task:focus")).to_have_count(1)
            picker.focus()
            for title in ("Show desktop","Tile windows","Cascade windows","Reset window layout"):
                command(title)
                expect(picker).to_be_focused()
                expect(button("Move Workspace")).to_be_visible()
            start=button("Start menu")
            menu=page.get_by_role("region",name="Start menu")
            for title in ("Tile windows","Cascade","Reset layout"):
                start.focus();page.keyboard.press("Enter")
                menu.get_by_role("button",name=title,exact=True).focus();page.keyboard.press("Enter")
                expect(start).to_be_focused()
            print("PASS keyboard shortcuts above maximized windows, forced colors, launch and layout focus return")
        finally:ctx.close()

def qualify_account_layout(pw,config):
    """The signed-in toolbar must fit with the account overlay installed."""
    with TemporaryDirectory(prefix="smi-account-layout-") as tmp:
        root=Path(tmp);package=root/"extension";package.mkdir();unpack(package)
        use_fixture(package)
        ctx=launch(pw,config,root,package)
        try:
            qualify_return_route(ctx)
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html");gate(page);enter(page)
            account=page.get_by_role("button",name="Account · signed in")
            center=page.get_by_role("region",name="Account Center")
            expect(account).to_have_attribute("aria-controls","account-center")
            expect(page.get_by_text("Layouts and app data stay in this browser.",exact=True)).to_be_visible()
            account.focus();page.keyboard.press("Enter")
            expect(account).to_have_attribute("aria-expanded","true")
            expect(center).to_be_visible()
            for width in (320,360,375,380,381,420,440,520,521,540,541,600,620,621,720,721,780,1024):
                page.set_viewport_size({"width":width,"height":250 if width==320 else 570})
                assert page.evaluate("""()=>{
                    const bar=document.querySelector('.brandbar'),panel=document.querySelector('.auth-account-menu');
                    const controls=[...bar.querySelectorAll(':scope > button,:scope > select,:scope > a')];
                    return bar.scrollWidth<=bar.clientWidth+1 && panel.scrollWidth<=panel.clientWidth+1 &&
                      controls.every((el,i)=>{
                        const box=el.getBoundingClientRect();
                        return box.width>0 && box.left>=0 && box.right<=innerWidth &&
                          (!i||box.left>=controls[i-1].getBoundingClientRect().right) &&
                          el.scrollWidth<=el.clientWidth+1;
                      });
                }"""),width
            page.set_viewport_size({"width":320,"height":250})
            page.emulate_media(forced_colors="active",reduced_motion="reduce")
            for target in [center.get_by_role("checkbox")]+[center.get_by_role("button",name=label,exact=True)
                    for label in ("Switch account with Google","Lock desktop","Sign out")]:
                page.keyboard.press("Tab")
                expect(target).to_be_focused()
                expect(target).to_be_in_viewport()
            capture_entry(page,"narrow-controls")
            page.keyboard.press("Escape")
            expect(center).to_be_hidden();expect(account).to_be_focused()
            expect(account).to_have_attribute("aria-expanded","false")
            page.emulate_media(forced_colors="none",reduced_motion="no-preference")
            page.set_viewport_size({"width":440,"height":410})
            page.keyboard.press("Enter");expect(center).to_be_visible()
            capture_entry(page,"compact-desktop")
            page.keyboard.press("Tab");page.keyboard.press("Control+k")
            expect(center).to_be_hidden()
            expect(page.get_by_role("searchbox",name="Search commands")).to_be_focused()
            page.keyboard.press("Escape");expect(account).to_be_focused()
            account.click();expect(center).to_be_visible()
            page.get_by_role("button",name="Start menu").click()
            expect(center).to_be_hidden()
            expect(page.get_by_role("searchbox",name="Search applications")).to_be_focused()
            page.keyboard.press("Escape")
            assert signed_in(page)["remembered"] and state(page)["calls"].count("interactive")==1
            print("PASS 18 signed-in header widths, short forced-color keyboard access, Escape and palette focus")
        finally:ctx.close()

def qualify_hidden_desktop(pw,config):
    """Model visibility explicitly. Playwright can keep background tabs visible."""
    for remember in (True,False):
        with TemporaryDirectory(prefix="smi-tab-return-") as tmp:
            root=Path(tmp);package=root/"extension";package.mkdir();unpack(package)
            use_fixture(package)
            ctx=launch(pw,config,root,package)
            try:
                qualify_return_route(ctx)
                page=ctx.new_page();page.goto(ORIGIN+"/desktop.html");gate(page);enter(page,remember)
                observer=ctx.new_page();observer.goto(ORIGIN+"/desktop.css")
                def hide():
                    page.evaluate("""()=>{
                      Object.defineProperty(document,'hidden',{value:true,configurable:true});
                      document.dispatchEvent(new Event('visibilitychange'));
                    }""")
                    expect(page.get_by_role("button",name="Start menu")).to_have_count(0)
                    expect(page.get_by_role("status")).to_have_text("Checking your session…")
                def show():
                    with page.expect_event("framenavigated",predicate=lambda frame:frame==page.main_frame,timeout=8000):
                        page.evaluate("""()=>{
                          delete document.hidden;
                          document.dispatchEvent(new Event('visibilitychange'));
                        }""")
                check_interruption(observer,"locked")
                hide()
                wait_for_clean_close(observer)
                _restart_worker(ctx,observer,ORIGIN+"/background.js")
                show()
                assert signed_in(page)["remembered"]==remember
                assert state(observer)["calls"].count("renew")==1
                assert state(observer)["calls"].count("interactive")==1
                check_interruption(observer,"locked")
                # The hidden tab cannot release another view's interruption
                # marker or restore anything after that view explicitly locks.
                peer=ctx.new_page();peer.goto(ORIGIN+"/popup.html");signed_in(peer)
                hide()
                check_interruption(observer,"locked")
                panel(peer).get_by_role("button",name="Lock desktop",exact=True).click()
                private_gate(peer,"Desktop locked")
                show()
                private_gate(page,"Desktop locked")
                assert state(observer)["calls"].count("renew")==1
                assert state(observer)["calls"].count("interactive")==1
                # A real sign-out in another view must survive a hidden
                # tab returning and must not trigger another renewal.
                page.get_by_role("button",name="Unlock desktop",exact=True).click()
                signed_in(page);signed_in(peer)
                hide()
                panel(peer).get_by_role("button",name="Sign out",exact=True).click()
                gate(peer)
                show()
                private_gate(page,"Sign in to Superior MI")
                assert state(observer)["calls"].count("renew")==1
                assert state(observer)["calls"].count("interactive")==2
            finally:ctx.close()
    print("PASS hidden account tabs, owner release, worker restart, both preferences, lock and sign-out from another view")

def qualify_theme_files(pw,config):
    """A guest exports the exact package. A separate profile imports a new copy."""
    with TemporaryDirectory(prefix="smi-theme-files-") as tmp:
        root=Path(tmp);package=root/"extension";package.mkdir();unpack(package)
        def button(title):return page.get_by_role("button",name=title,exact=True)
        def appearance():
            button("Appearance settings").click()
            button("Maximize Appearance").click()
            expect(button("Restore size of Appearance")).to_be_visible()
        path=root/"my-colors.json"
        ctx=launch(pw,config,root/"source",package)
        try:
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html");gate(page)
            button("Continue locally").click();appearance()
            button("Forest Quest").click()
            expect(button("Forest Quest")).to_have_attribute("aria-pressed","true")
            button("My themes").click()
            with page.expect_download(timeout=8000) as download:
                button("Export current theme").click()
            assert download.value.suggested_filename=="superior-mi-theme.json"
            download.value.save_as(path)
            data=json.loads(path.read_bytes())
            assert data["theme"]["preset"]=="forest" and len(data["theme"])==12
            assert set(data)=={"format","version","theme"} and path.stat().st_size<4096
        finally:ctx.close()
        use_fixture(package)
        ctx=launch(pw,config,root/"recipient",package);qualify_return_route(ctx)
        try:
            page=ctx.new_page();page.set_viewport_size({"width":800,"height":650})
            page.goto(ORIGIN+"/desktop.html");gate(page);enter(page)
            appearance();button("My themes").click()
            picker=page.locator('.theme-transfer input[type=file]')
            report=page.locator('.theme-transfer [role=status]')
            preview=page.get_by_role("region",name="Theme import preview")
            field=page.get_by_role("textbox",name="Imported theme name")
            add=button("Add to My themes")
            applied=button("Apply theme Pine")
            for buf,issue in [(b"x"*4097,"4 KB"),(b'{"workspace":"private"}',"valid Superior MI"),(b"\xff","Could not read")]:
                picker.set_input_files({"name":"test.json","mimeType":"application/json","buffer":buf})
                expect(report).to_contain_text(issue);expect(preview).to_be_hidden()
            def choose():
                with page.expect_file_chooser(timeout=5000) as fc:
                    button("Import theme file").click()
                fc.value.set_files(path)
                expect(field).to_have_value("Forest Quest");expect(field).to_be_focused()
                expect(preview).to_be_visible()
            choose()
            capture_entry(page,"theme-copy")
            button("Cancel import").click();expect(preview).to_be_hidden()
            expect(button("Import theme file")).to_be_focused()
            expect(page.get_by_text("No saved themes yet.",exact=True)).to_be_visible()
            choose();field.fill("Pine")
            button("Themes").click();button("Neon Boardwalk").click()
            expect(button("Neon Boardwalk")).to_have_attribute("aria-pressed","true")
            button("My themes").click();add.click()
            expect(report).to_contain_text("desktop changed");expect(applied).to_have_count(0)
            button("Review theme again").click()
            expect(preview).to_contain_text("Neon Boardwalk");expect(field).to_have_value("Pine")
            add.click();expect(applied).to_be_visible();expect(preview).to_be_hidden()
            button("Themes").click()
            expect(button("Neon Boardwalk")).to_have_attribute("aria-pressed","true")
            button("My themes").click()
            choose();field.fill("pine");add.click()
            expect(report).to_contain_text("another name");expect(applied).to_have_count(1)
            button("Cancel import").click();applied.click()
            expect(page.get_by_text("Theme applied.",exact=True)).to_be_visible()
            button("Themes").click()
            expect(button("Forest Quest")).to_have_attribute("aria-pressed","true")
            button("My themes").click();choose()
            panel(page).get_by_role("button",name="Sign out",exact=True).click()
            gate(page);expect(preview).to_have_count(0)
            button("Continue locally").click();button("Appearance settings").click();button("My themes").click()
            expect(page.get_by_text("No saved themes yet.",exact=True)).to_be_visible()
            expect(applied).to_have_count(0)
        finally:ctx.close()
    print("Theme file download, separate profile, confirmation, stale preview, cancellation and guest isolation passed.",flush=True)

def qualify_first_party_lifecycle(pw,config):
    qualify_theme_files(pw,config)
    qualify_hidden_desktop(pw,config)
    qualify_desktop_keyboard(pw,config)
    qualify_account_layout(pw,config)
    qualify_toolbar_popup(pw,config)
    with TemporaryDirectory(prefix="smi-first-party-synthetic-") as tmp:
        root=Path(tmp);package=root/"extension";package.mkdir();unpack(package)
        use_fixture(package)
        ctx=launch(pw,config,root,package);qualify_return_route(ctx)
        try:
            # Simulate toolbar dismissal while the Google tab has focus.
            # No full desktop exists at dispatch or before the callback.
            popup=ctx.new_page();popup.goto(ORIGIN+"/popup.html")
            gate(popup);patch(popup,{"hold":True})
            popup.get_by_role("checkbox",name="Remember this browser after a clean close (up to 7 days)").check()
            with ctx.expect_page(timeout=15000) as opened:
                popup.get_by_role("button",name="Sign in with Google",exact=True).click()
            chooser=opened.value
            assert not any(p.url==ORIGIN+"/desktop.html" for p in ctx.pages)
            popup.close()
            with chooser.expect_event("close",timeout=20000):
                try:chooser.goto(BINDING["redirectUri"],wait_until="commit")
                except Exception:
                    if not chooser.is_closed():raise
            popup=ctx.new_page();popup.goto(ORIGIN+"/popup.html");signed_in(popup)
            assert status(popup)["remembered"]
            assert not any(p.url==ORIGIN+"/desktop.html" for p in ctx.pages)
            patch(popup,{"hold":False})
            print("PASS popup sign-in with sender closed before callback, no desktop tab, reopening restores account")
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html");signed_in(page)
            assert state(page)["calls"].count("interactive")==1
            # Actual alarms and actual IndexedDB non-extractable key; no explicit
            # test-only operation exists on the real worker.
            assert page.evaluate("async()=>!!(await chrome.alarms.get('smi-first-party-account-expiry'))")
            assert popup.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op:'signOut'})")["notice"]=="state-changed"
            panel(popup).get_by_role("button",name="Lock desktop").click()
            gate(page,"Desktop locked");gate(popup,"Desktop locked")
            _restart_worker(ctx,page,ORIGIN+"/background.js");page.reload();gate(page,"Desktop locked")
            assert state(page)["calls"].count("renew")==0
            page.get_by_role("button",name="Unlock desktop").click();signed_in(page);signed_in(popup)
            assert state(page)["calls"].count("renew")==0
            assert state(page)["calls"].count("interactive")==2
            assert status(page)["remembered"]
            observer=clean_close(ctx,popup,page)
            _restart_worker(ctx,observer,ORIGIN+"/background.js")
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html");signed_in(page)
            observer.close()
            assert state(page)["calls"].count("interactive")==2
            assert state(page)["calls"].count("renew")==1
            clean_close(ctx,page)
            print("PASS last clean close allows remembered recovery, worker restart, popup and full desktop")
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
            p=panel(page);p.get_by_role("checkbox",name="Remember the next account after a clean close (up to 7 days)").uncheck()
            switch_to(page,"user_fixtureb@example.test")
            assert state(page)["calls"].count("interactive")==3
            keys=page.evaluate("async()=>Object.keys(await chrome.storage.local.get(null)).filter(k=>k.startsWith('smi.framework.personal.v1.'))")
            assert len(keys)==2
            assert status(page)["accountLabel"]=="user_fixtureb@example.test"
            stale=page.evaluate("(revision)=>chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op:'signOut',actionRevision:revision})",prior_revision)
            assert stale=={"ok":False,"notice":"state-changed"}
            assert status(page)["accountLabel"]=="user_fixtureb@example.test"
            signed_in(page)
            patch(page,{"subject":"user_FixtureA"})
            switch_to(page,"user_fixturea@example.test")
            # A same-account choice should finish in one visit.
            switch_to(page,"user_fixturea@example.test")
            assert status(page)["accountLabel"]=="user_fixturea@example.test"
            assert state(page)["calls"].count("interactive")==5
            assert not any(p.url.startswith(BINDING["redirectUri"]) for p in ctx.pages)
            patch(page,{"hold":True})
            with ctx.expect_page(timeout=15000) as opened:
                panel(page).get_by_role("button",name="Switch account").click()
            gate(page,"Checking your account…")
            opened.value.close();signed_in(page)
            assert status(page)["accountLabel"]=="user_fixturea@example.test"
            patch(page,{"hold":False,"subject":"user_FixtureB"})
            panel(page).get_by_role("button",name="Lock desktop").click();gate(page,"Desktop locked")
            page.set_viewport_size({"width":780,"height":570})
            keyboard_gate(page,"Desktop locked",["Unlock desktop"],"locked")
            gate(page,"Switch accounts?")
            locked=status(page)
            assert locked["status"]=="verification-required" and "accountLabel" not in locked
            assert locked["switchOffered"] and locked["canSignOut"]
            expect(page.get_by_role("button",name="Start menu")).to_have_count(0)
            keyboard_gate(page,"Switch accounts?",["Switch to selected account","Keep desktop locked"],"decline")
            private_gate(page,"Desktop locked")
            print("PASS keyboard unlock and alternate decline with visible focus and no account details on either screen")
            page.get_by_role("button",name="Unlock desktop").click();gate(page,"Switch accounts?")
            assert not any(p.url.startswith(BINDING["redirectUri"]) for p in ctx.pages)
            _restart_worker(ctx,page,ORIGIN+"/background.js");page.reload();gate(page,"Switch accounts?")
            other=ctx.new_page();other.goto(ORIGIN+"/popup.html");gate(other,"Switch accounts?")
            before=state(page)["calls"].count("interactive")
            other.get_by_role("button",name="Switch to selected account").click()
            signed_in(page);signed_in(other)
            assert status(page)["accountLabel"]=="user_fixtureb@example.test" and not status(other)["remembered"]
            assert state(page)["calls"].count("interactive")==before==8
            print("PASS unchanged choice, provider cancellation, locked alternate decline, worker restart and one-chooser popup confirmation")
            panel(other).get_by_role("button",name="Lock desktop").click();gate(page,"Desktop locked");other.close()
            patch(page,{"landing":"-denied"})
            page.get_by_role("button",name="Unlock desktop").click()
            expect(page.get_by_text("We couldn’t verify this choice. Your desktop is still locked.",exact=True)).to_be_visible(timeout=20000)
            assert not any(p.url.startswith(BINDING["redirectUri"]) for p in ctx.pages)
            assert status(page)["status"]=="verification-required"
            patch(page,{"landing":"","pending":True})
            page.get_by_role("button",name="Sign out",exact=True).click();gate(page,"Sign in to Superior MI")
            expect(page.get_by_text("Signed out locally. Server revocation has not been confirmed. Retry before signing in again.")).to_be_visible(timeout=20000)
            expect(page.get_by_role("button",name="Sign out",exact=True)).to_have_count(0)
            expect(page.get_by_role("button",name="Sign in with Google",exact=True)).to_be_disabled()
            patch(page,{"pending":False})
            page.get_by_role("button",name="Retry server sign-out").click()
            expect(page.get_by_role("button",name="Sign in with Google",exact=True)).to_be_enabled(timeout=20000)
            enter(page,remember=False)
            assert state(page)["calls"].count("interactive")==10
        finally:ctx.close()
        ctx=launch(pw,config,root,package)
        try:
            page=ctx.new_page();page.goto(ORIGIN+"/desktop.html");gate(page)
            assert status(page)["status"]=="signed-out"
            assert state(page)["calls"].count("interactive")==10
            assert state(page)["calls"].count("renew")==2
            print("PASS remembered full browser restart, switch, pending remote logout/retry, nonremembered restart")
        finally:ctx.close()
        qualify_idle_actions(pw,config,root,package)
        qualify_locked_restart(pw,config,root,package)
        qualify_profile_isolation(pw,config,root,package)
        qualify_ledger_loss(pw,config,root,package)
        qualify_interrupted_restore(pw,config,root,package)
        qualify_selection_failure(pw,config,root)
        qualify_retention(pw,config,root,package)

def qualify_idle_actions(pw,config,root,package):
    """A still-open desktop has an old revision after the worker goes idle."""
    directory=root/"idle-actions"
    directory.mkdir()
    ctx=launch(pw,config,directory,package)
    try:
        qualify_return_route(ctx)
        popup=ctx.new_page()
        popup.goto(ORIGIN+"/popup.html")
        gate(popup)
        enter(popup,remember=True)
        full=ctx.new_page()
        full.goto(ORIGIN+"/desktop.html")
        signed_in(full)
        for view,action in ((popup,"Lock desktop"),(full,"Sign out")):
            view.bring_to_front()
            control=panel(view).get_by_role("button",name=action,exact=True)
            expect(control).to_be_enabled()
            before=status(view)
            if view==popup:
                # Delay, then drop the first request in this disposable page.
                # No worker reply should be needed to clear the initiating UI.
                view.evaluate("""()=>{
                  const send=chrome.runtime.sendMessage.bind(chrome.runtime);
                  chrome.runtime.sendMessage=(msg,...rest)=>{
                    if(msg?.channel==='smi.personal-account.v1'&&msg.op==='lock'){
                      chrome.runtime.sendMessage=send;
                      return new Promise((_,reject)=>{window.dropRequest=()=>reject(Error('offline'))});
                    }
                    return send(msg,...rest);
                  };
                }""")
                control.click()
                gate(view,"Locking desktop…")
                expect(view.get_by_role("button",name="Start menu")).to_have_count(0)
                assert "user_fixturea@" not in view.locator("body").inner_text()
                view.evaluate("()=>window.dropRequest()")
                gate(view,"Lock unconfirmed")
                assert status(full)["actionRevision"]==before["actionRevision"]
                control=view.get_by_role("button",name="Try again",exact=True)
            _restart_worker(ctx,view,ORIGIN+"/background.js")
            control.click()
            for page in (popup,full):
                gate(page,"Desktop locked" if view==popup else "Sign in to Superior MI")
                assert "accountLabel" not in status(page)
                expect(page.get_by_role("button",name="Start menu")).to_have_count(0)
            calls=state(view)["calls"]
            assert "renew" not in calls and calls.count("revoke")==int(view==full)
            if view==popup:
                popup.get_by_role("button",name="Unlock desktop",exact=True).click()
                assert signed_in(popup)["remembered"] and signed_in(full)["remembered"]
        print("PASS immediate privacy on a dropped click, explicit retry and idle worker replacement before popup lock and full sign-out")
    finally:
        ctx.close()

def qualify_selection_failure(pw,config,root):
    """Simulate storage faults in a separate disposable worker."""
    directory=root/"write-failure"
    directory.mkdir()
    package=directory/"extension"
    package.mkdir()
    unpack(package)
    (package/"account/fixture-client.js").write_text(FIXTURE)
    worker=package/"background.js"
    source=worker.read_text()
    save="await chrome.storage.local.set({[key]:value})"
    remove="await chrome.storage.local.remove(DURABLE_KEY)"
    assert source.count(save)==source.count(remove)==source.count("'./account/client.js'")==1
    flags="(await chrome.storage.local.get('smi.first-party.browser-fixture'))['smi.first-party.browser-fixture']"
    reject=f"const flags={flags};if((key===WORKSPACE_SELECTION_KEY&&flags?.blockSelection)||(key===DURABLE_KEY&&flags?.blockDisk))throw Error('synthetic write failure');"
    keep=f"if({flags}?.blockDisk)throw Error('synthetic removal failure');"
    # The profile stop entry can fail independently of the key store.
    init="client,durable,volatile,offers,interruptions,hasPermission"
    assert source.count(init)==1
    profile="interruptions:{load:interruptions.load,replace:async(...args)=>{if("+flags+"?.blockProfile)throw Error('synthetic backup failure');return interruptions.replace(...args)}}"
    source=source.replace(init,init.replace("interruptions",profile))
    for change in ("await chrome.storage.session.set({[VOLATILE_KEY]:v})","await chrome.storage.session.remove(VOLATILE_KEY)"):
        assert source.count(change)==1
        source=source.replace(change,f"if({flags}?.blockSession)throw Error('synthetic session storage failure');"+change)
    worker.write_text(source.replace("'./account/client.js'","'./account/fixture-client.js'").replace(save,reject+save).replace(remove,keep+remove))

    ctx=launch(pw,config,directory,package)
    try:
        qualify_return_route(ctx)
        popup=ctx.new_page()
        popup.goto(ORIGIN+"/popup.html")
        gate(popup)
        enter(popup,remember=True)
        patch(popup,{"blockSelection":True})
        panel(popup).get_by_role("button",name="Lock desktop").click()
        gate(popup,"Desktop locked")
        assert "accountLabel" not in status(popup)
        expect(popup.get_by_role("button",name="Start menu")).to_have_count(0)
        patch(popup,{"blockSelection":False})
    finally:
        ctx.close()

    ctx=launch(pw,config,directory,package)
    try:
        qualify_return_route(ctx)
        full=ctx.new_page()
        full.goto(ORIGIN+"/desktop.html")
        gate(full,"Desktop locked")
        before=state(full)["calls"]
        assert before.count("interactive")==1 and "renew" not in before and "revoke" not in before
        full.get_by_role("button",name="Unlock desktop",exact=True).click()
        assert signed_in(full)["remembered"]
        assert state(full)["calls"].count("interactive")==2
        patch(full,{"blockSelection":True})
        panel(full).get_by_role("button",name="Sign out",exact=True).click()
        gate(full)
        expect(full.get_by_text("This change may not survive a restart. Keep this browser open and try again before leaving this device.",exact=True)).to_be_visible(timeout=20000)
        assert state(full)["calls"].count("revoke")==1
        patch(full,{"blockSelection":False})
    finally:
        ctx.close()

    ctx=launch(pw,config,directory,package)
    try:
        popup=ctx.new_page()
        popup.goto(ORIGIN+"/popup.html")
        gate(popup)
        current=status(popup)
        assert current["status"]=="signed-out" and "accountLabel" not in current
        assert "renew" not in state(popup)["calls"]
        expect(popup.get_by_role("button",name="Start menu")).to_have_count(0)
        print("PASS selection write failure at lock and logout, two browser restarts, no automatic renewal")
    finally:
        ctx.close()
    qualify_offline_storage(pw,config,root,package)
    qualify_offline_storage(pw,config,root,package,abrupt=True)
    qualify_unsaved_stop(pw,config,root,package)
    qualify_recovered_restart(pw,config,root,package)

def qualify_recovered_restart(pw,config,root,package):
    """Lose the original worker, then recover every write before the next boot."""
    for browser,logout in ((False,False),(False,True),(True,False),(True,True)):
        directory=root/(("browser-" if browser else "worker-")+("recovered-logout" if logout else "recovered-lock"))
        directory.mkdir()
        ctx=launch(pw,config,directory,package)
        try:
            qualify_return_route(ctx)
            page=ctx.new_page()
            page.goto(ORIGIN+("/desktop.html" if logout else "/popup.html"))
            gate(page)
            enter(page,remember=True)
            check_interruption(page,"locked")
            flags={"blockSelection":True,"blockDisk":True,"blockSession":True,"blockProfile":True,"offline":True}
            patch(page,flags)
            panel(page).get_by_role("button",name="Sign out" if logout else "Lock desktop",exact=True).click()
            gate(page,"Sign-out not saved" if logout else "Desktop locked")
            expect(page.get_by_role("button",name="Retry saving",exact=True)).to_be_enabled()
            before=state(page)["calls"]
            assert before.count("interactive")==1 and "renew" not in before and before.count("revoke")==int(logout)
            _restart_worker(ctx,page,ORIGIN+"/background.js")
            # Only change the fixture flags. No app message until reload.
            patch(page,{key:False for key in flags})
            check_interruption(page,"locked")
            if browser:
                ctx.close()
                ctx=launch(pw,config,directory,package)
                page=ctx.new_page()
                page.goto(ORIGIN+("/popup.html" if logout else "/desktop.html"))
            else:
                page.reload()
            gate(page,"Desktop locked")
            assert "accountLabel" not in status(page)
            expect(page.get_by_role("button",name="Start menu")).to_have_count(0)
            assert state(page)["calls"]==before
            page.get_by_role("button",name="Sign out",exact=True).click()
            gate(page)
            assert state(page)["calls"]==before+["revoke"]
        finally:
            ctx.close()
    print("PASS total account write refusal, worker or browser loss, all writes restored before boot, no automatic access or guessed logout")

def qualify_unsaved_stop(pw,config,root,package):
    """The pre-existing lock survives even if the sign-out cannot be saved."""
    directory=root/"unsaved-stop"
    directory.mkdir()
    ctx=launch(pw,config,directory,package)
    try:
        qualify_return_route(ctx)
        popup=ctx.new_page()
        popup.goto(ORIGIN+"/popup.html")
        gate(popup)
        enter(popup,remember=True)
        full=ctx.new_page()
        full.goto(ORIGIN+"/desktop.html")
        signed_in(full)
        for logout in (False,True):
            flags={"blockSelection":True,"blockDisk":True,"blockSession":True,"blockProfile":True,"offline":True}
            patch(full,flags)
            view=full if logout else popup
            action="Sign out" if logout else "Lock desktop"
            panel(view).get_by_role("button",name=action,exact=True).click()
            title="Sign-out not saved" if logout else "Desktop locked"
            for page in (popup,full):
                gate(page,title)
                expect(page.get_by_role("button",name="Retry saving",exact=True)).to_be_enabled()
                expect(page.get_by_text("Your desktop stays locked." if logout else "A backup keeps this desktop closed.",exact=False)).to_be_visible()
                for label in ("Start menu","Sign in with Google","Unlock desktop","Reconnect"):
                    expect(page.get_by_role("button",name=label,exact=True)).to_have_count(0)
                s=status(page)
                assert s["pendingSave"]==("signOut" if logout else "lock") and s["backupSaved"]== (not logout)
                if logout:assert s["lockProtected"]
                assert "accountLabel" not in s and not s["canRecheck"] and not s["canSignIn"]
            check_interruption(full,"locked")
            calls=state(full)["calls"]
            assert "renew" not in calls and calls.count("revoke")==int(logout)
            if not logout:
                # The new worker must honor the saved lock. No network failure
                # can mask an unwanted renewal on the next desktop boot.
                patch(full,{"offline":False})
                _restart_worker(ctx,full,ORIGIN+"/background.js")
                popup.reload()
                gate(popup,title)
                full.reload()
                gate(full,title)
                assert state(full)["calls"]==calls
            patch(full,{k:False for k in flags})
            view.get_by_role("button",name="Retry saving",exact=True).click()
            for page in (popup,full):
                gate(page,"Sign in to Superior MI" if logout else "Desktop locked")
                expect(page.get_by_role("button",name="Retry saving",exact=True)).to_have_count(0)
                expect(page.get_by_text("The account could reopen",exact=False)).to_have_count(0)
                assert "accountLabel" not in status(page)
            assert state(full)["calls"]==calls
            check_interruption(full,None)
            if logout:
                popup.get_by_role("button",name="Retry server sign-out",exact=True).click()
                for page in (popup,full):
                    expect(page.get_by_role("button",name="Sign in with Google",exact=True)).to_be_enabled(timeout=20000)
                assert state(full)["calls"].count("revoke")==2
            else:
                full.get_by_role("button",name="Unlock desktop",exact=True).click()
                assert signed_in(full)["remembered"] and signed_in(popup)["remembered"]
        print("PASS total account write refusal, visible unsaved state, restart before repair, local retry and separate server sign-out")
    finally:
        ctx.close()

def check_interruption(page,kind):
    # Read only the stop entry. Return a boolean, never its contents or keys.
    assert page.evaluate("""kind=>new Promise((resolve,reject)=>{
      const request=indexedDB.open('smi-first-party-account-v1');
      request.onerror=()=>reject(Error('Profile unavailable'));
      request.onsuccess=()=>{
        const db=request.result,tx=db.transaction('key');
        const slot=tx.objectStore('key').get('interrupted-stop-v8');
        tx.onabort=()=>reject(Error('Profile read failed'));
        tx.oncomplete=()=>{
          const v=slot.result;db.close();
          resolve(kind===null?v===undefined:v?.kind===kind&&v.schema===1&&
            Object.keys(v).sort().join(',')==='kind,schema,tag'&&/^[A-Za-z0-9_-]{43}$/.test(v.tag));
        };
      };
    })""",kind)

def qualify_offline_storage(pw,config,root,package,abrupt=False):
    directory=root/("exit-before-repair" if abrupt else "combined-outage")
    directory.mkdir()
    for marker in ("locked","revoke"):
        ctx=launch(pw,config,directory,package)
        try:
            qualify_return_route(ctx)
            popup=ctx.new_page()
            popup.goto(ORIGIN+"/popup.html")
            if marker=="locked":
                gate(popup)
                enter(popup,remember=True)
            else:
                gate(popup,"Desktop locked")
                assert "renew" not in state(popup)["calls"]
                popup.get_by_role("button",name="Unlock desktop",exact=True).click()
                assert signed_in(popup)["remembered"]
            full=ctx.new_page()
            full.goto(ORIGIN+"/desktop.html")
            signed_in(full)
            patch(full,{"blockSelection":True,"blockDisk":True,"blockSession":abrupt,"offline":True})
            view,action=(popup,"Lock desktop") if marker=="locked" else (full,"Sign out")
            panel(view).get_by_role("button",name=action,exact=True).click()
            for page in (popup,full):
                gate(page,"Desktop locked" if marker=="locked" else "Sign-out pending")
                expect(page.get_by_text("A backup keeps this desktop closed. Retry saving to finish.",exact=True)).to_be_visible(timeout=20000)
                assert status(page)["backupSaved"]
                expect(page.get_by_role("button",name="Start menu")).to_have_count(0)
                assert "accountLabel" not in status(page)
            assert full.evaluate("""async kind=>{
              const d='smi.desktop-auth.continuation.v8',v='smi.desktop-auth.browser-session.v8';
              return (await chrome.storage.local.get(d))[d]?.kind==='active'&&
                     (await chrome.storage.session.get(v))[v]?.kind===kind;
            }""","active" if abrupt else marker)
            check_interruption(full,marker)
            calls=state(full)["calls"]
            assert "renew" not in calls and calls.count("revoke")==int(marker=="revoke")
            if abrupt:
                # Nothing is repaired before closing. The old remembered
                # record is still active and session storage will be lost.
                ctx.close()
                ctx=launch(pw,config,directory,package)
                full=ctx.new_page()
                full.goto(ORIGIN+"/desktop.html")
                gate(full,"Desktop locked" if marker=="locked" else "Sign-out pending")
                check_interruption(full,marker)
                assert state(full)["calls"]==calls
            else:
                _restart_worker(ctx,full,ORIGIN+"/background.js")
            blocked=status(full)
            assert blocked["notice"]=="storage-interrupted" and "accountLabel" not in blocked
            patch(full,{"blockSelection":False,"blockDisk":False,"blockSession":False})
            assert "accountLabel" not in status(full)
            check_interruption(full,None)
            assert full.evaluate("""async kind=>{
              const k='smi.desktop-auth.continuation.v8',r=(await chrome.storage.local.get(k))[k];
              return r?.kind===kind&&(kind==='locked'||Object.keys(r).sort().join(',')==='absoluteExpiresAt,handle,kind,ledgerId,schema');
            }""",marker)
            assert state(full)["calls"]==calls
            patch(full,{"offline":False})
        finally:
            ctx.close()
    ctx=launch(pw,config,directory,package)
    try:
        full=ctx.new_page()
        full.goto(ORIGIN+"/desktop.html")
        gate(full)
        current=status(full)
        assert current["canRetryRevocation"] and not current["canRecheck"] and "accountLabel" not in current
        retry=full.get_by_role("button",name="Retry server sign-out")
        retry.click()
        expect(full.get_by_role("button",name="Sign in with Google",exact=True)).to_be_enabled(timeout=20000)
        assert not status(full)["canRetryRevocation"]
        calls=state(full)["calls"]
        assert "renew" not in calls and calls.count("interactive")==2 and calls.count("revoke")==2
        if abrupt:
            print("PASS browser exit before storage recovery, existing IndexedDB stop blocks renewal and clears after repair")
        else:
            print("PASS simultaneous storage and gateway outage, both surfaces, worker and browser restarts, explicit retry")
    finally:
        ctx.close()

def qualify_interrupted_restore(pw,config,root,package):
    """A transient outage keeps both surfaces private without asking Google again."""
    directory=root/"restore-outage"
    directory.mkdir()
    ctx=launch(pw,config,directory,package)
    try:
        qualify_return_route(ctx)
        full=ctx.new_page()
        full.goto(ORIGIN+"/desktop.html")
        gate(full)
        enter(full,remember=True)
        full.get_by_role("button",name="Appearance settings").click()
        theme=full.get_by_role("region",name="Appearance").get_by_role("button",name="Forest Quest")
        theme.click()
        expect(theme).to_have_attribute("aria-pressed","true")
        # This historical record is inert and must never replace the active V8 grant.
        full.evaluate("""async()=>{
          const end=Date.now()-1000;
          await chrome.storage.local.set({'smi.desktop-auth.continuation.v7':{
            schema:1,kind:'active',handle:'A'.repeat(43),subject:'user_Old',remember:true,
            idleExpiresAt:end,absoluteExpiresAt:end
          }});
        }""")
        patch(full,{"offline":True})
        clean_close(ctx,full)
    finally:
        ctx.close()

    ctx=launch(pw,config,directory,package)
    try:
        qualify_return_route(ctx)
        popup=ctx.new_page()
        popup.goto(ORIGIN+"/popup.html")
        gate(popup,"Reconnect your desktop")
        popup.wait_for_function("""async()=>{
          const k='smi.desktop-auth.continuation.v7';
          return (await chrome.storage.local.get(k))[k]===undefined;
        }""",timeout=10000)
        print("PASS worker restart removed only the expired V7 continuation while V8 was offline")
        full=ctx.new_page()
        full.goto(ORIGIN+"/desktop.html")
        for view in (popup,full):
            gate(view,"Reconnect your desktop")
            current=status(view)
            assert current["status"]=="verification-required" and current["canRecheck"]
            assert current["remembered"] and "accountLabel" not in current
            expect(view.get_by_role("region",name="Appearance")).to_have_count(0)
            expect(view.get_by_role("button",name="Start menu")).to_have_count(0)
        before=state(popup)["calls"]
        assert before.count("interactive")==1 and before.count("renew")>=1
        assert "revoke" not in before
        patch(popup,{"offline":False})
        popup.get_by_role("button",name="Reconnect",exact=True).click()
        for view in (popup,full):
            current=signed_in(view)
            assert current["remembered"] and current["accountLabel"]=="user_fixturea@example.test"
            theme=view.get_by_role("region",name="Appearance").get_by_role("button",name="Forest Quest")
            expect(theme).to_have_attribute("aria-pressed","true")
        after=state(full)["calls"]
        assert after.count("interactive")==1 and after.count("renew")==before.count("renew")+1
        assert "revoke" not in after
        panel(full).get_by_role("button",name="Sign out",exact=True).click()
        for view in (popup,full):
            gate(view)
            assert "accountLabel" not in status(view)
        assert state(full)["calls"].count("revoke")==1
        print("PASS interrupted restore after browser restart, private popup and full view, one reconnect without chooser")
    finally:
        ctx.close()

def qualify_ledger_loss(pw,config,root,package):
    """Only the disposable provider loses data. Keep the real extension profile."""
    directory=root/"recovery"
    directory.mkdir()
    ctx=launch(pw,config,directory,package)
    warning="The account service lost the previous session. Server sign-out is unconfirmed. Sign in again to open a desktop."
    def recovery_gate(view):
        gate(view)
        expect(view.get_by_text(warning,exact=True)).to_be_visible(timeout=20000)
        current=status(view)
        assert current["canSignIn"] and not current["canRecheck"] and not current["remembered"]
        assert "accountLabel" not in current and "ledgerId" not in current
        expect(view.get_by_role("button",name="Start menu")).to_have_count(0)
        expect(view.get_by_role("checkbox",name="Remember this browser after a clean close (up to 7 days)")).not_to_be_checked()
    try:
        qualify_return_route(ctx)
        page=ctx.new_page()
        page.goto(ORIGIN+"/desktop.html")
        gate(page)
        enter(page,remember=True)
        page.get_by_role("button",name="Appearance settings").click()
        theme=page.get_by_role("region",name="Appearance").get_by_role("button",name="Forest Quest")
        theme.click()
        expect(theme).to_have_attribute("aria-pressed","true")
        patch(page,{"grants":{},"ledgerId":None,"expectRecovery":True})
        clean_close(ctx,page)
    finally:
        ctx.close()

    ctx=launch(pw,config,directory,package)
    try:
        qualify_return_route(ctx)
        page=ctx.new_page()
        page.goto(ORIGIN+"/popup.html")
        recovery_gate(page)
        assert state(page)["calls"].count("interactive")==1
        enter(page,remember=False)
        assert not status(page)["remembered"]
        expect(page.get_by_role("region",name="Appearance").get_by_role("button",name="Forest Quest")).to_have_attribute("aria-pressed","true")
        assert state(page)["recoveries"]==1

        # A locked session must stay private until a separate explicit sign-in.
        panel(page).get_by_role("button",name="Lock desktop").click()
        gate(page,"Desktop locked")
        patch(page,{"grants":{},"ledgerId":None,"subject":"user_FixtureB","expectRecovery":True})
        page.get_by_role("button",name="Unlock desktop").click()
        recovery_gate(page)
        assert state(page)["calls"].count("interactive")==2
        other=ctx.new_page()
        other.goto(ORIGIN+"/desktop.html")
        recovery_gate(other)
        enter(other,remember=False)
        for view in (page,other):
            assert signed_in(view)["accountLabel"]=="user_fixtureb@example.test"
            expect(view.get_by_role("region",name="Appearance")).to_have_count(0)
        assert state(page)["recoveries"]==2 and state(page)["calls"].count("interactive")==3
        patch(page,{"grants":{},"ledgerId":None})
        panel(page).get_by_role("button",name="Sign out",exact=True).click()
        for view in (page,other):recovery_gate(view)
        assert state(page)["calls"].count("interactive")==3
        print("PASS lost ledger after browser restart, manual lock and sign-out, fresh recovery only, themes and consent isolated")
    finally:
        ctx.close()

def qualify_profile_isolation(pw,config,root,package):
    """Exercise A/B/A and B/A/B in two distinct, concurrently open profiles."""
    def check(views,subject,theme,remember):
        for view in views:
            current=signed_in(view)
            assert current["accountLabel"]==subject.lower()+"@example.test"
            assert current["remembered"]==remember
            appearance=view.get_by_role("region",name="Appearance")
            expect(appearance.get_by_role("button",name=theme,exact=True)).to_have_attribute("aria-pressed","true")

    def choose_theme(view,theme):
        view.get_by_role("button",name="Appearance settings").click()
        view.get_by_role("region",name="Appearance").get_by_role("button",name=theme,exact=True).click()

    contexts=[]
    profiles=[]
    try:
        for subject,remember,theme in [("user_FixtureA",True,"Forest Quest"),("user_FixtureB",False,"Neon Boardwalk")]:
            directory=root/subject
            directory.mkdir()
            ctx=launch(pw,config,directory,package)
            contexts.append(ctx)
            qualify_return_route(ctx)
            popup=ctx.new_page()
            popup.goto(ORIGIN+"/popup.html")
            gate(popup)
            patch(popup,{"subject":subject})
            enter(popup,remember=remember)
            full=ctx.new_page()
            full.goto(ORIGIN+"/desktop.html")
            signed_in(full)
            choose_theme(full,theme)
            profile=((popup,full),subject,theme,remember)
            check(*profile)
            profiles.append(profile)

        for i,(views,original,theme,remember) in enumerate(profiles):
            popup,full=views
            other=profiles[1-i]
            alternate=other[1]
            panel(popup).get_by_role("button",name="Lock desktop").click()
            for view in views:gate(view,"Desktop locked")
            patch(popup,{"subject":alternate})
            popup.get_by_role("button",name="Unlock desktop").click()
            for view in views:
                gate(view,"Switch accounts?")
                expect(view.get_by_role("region",name="Appearance")).to_have_count(0)
                assert "accountLabel" not in status(view)
            full.get_by_role("button",name="Switch to selected account").click()
            for view in views:
                assert signed_in(view)["accountLabel"]==alternate.lower()+"@example.test"
                expect(view.get_by_role("region",name="Appearance")).to_have_count(0)
            assert state(full)["calls"].count("interactive")==2
            choose_theme(full,"Azure HUD")
            check(views,alternate,"Azure HUD",False)
            check(*other)

            patch(full,{"subject":original})
            panel(full).get_by_role("checkbox",name="Remember the next account after a clean close (up to 7 days)").set_checked(remember)
            switch_to(full,original.lower()+"@example.test")
            check(*profiles[i])
            check(*other)
            assert state(full)["calls"].count("interactive")==3

        for i,(views,_,_,_) in enumerate(profiles):
            panel(views[i]).get_by_role("button",name="Sign out",exact=True).click()
            for view in views:gate(view)
            assert all(g["revoked"] for g in state(views[0])["grants"].values())
            views[i].get_by_role("button",name="Continue locally").click()
            for view in views:
                expect(view.get_by_role("button",name="Account · guest")).to_be_visible(timeout=20000)
                expect(view.get_by_role("region",name="Appearance")).to_have_count(0)
                assert "accountLabel" not in status(view)
            if i==0:check(*profiles[1])
        print("PASS concurrent profile round trips, cross-view alternate confirmation, themes, consent, sign-out and guest isolation")
    finally:
        for ctx in reversed(contexts):ctx.close()

def qualify_locked_restart(pw,config,root,package):
    """A real profile restart loses a pending choice. Only the locked original may be retained."""
    profile_root=root/"locked-restart"
    profile_root.mkdir()
    ctx=launch(pw,config,profile_root,package)
    try:
        qualify_return_route(ctx)
        popup=ctx.new_page()
        popup.goto(ORIGIN+"/popup.html")
        gate(popup)
        enter(popup,remember=True)
        panel(popup).get_by_role("button",name="Lock desktop").click()
        gate(popup,"Desktop locked")
        patch(popup,{"subject":"user_FixtureB"})
        popup.get_by_role("button",name="Unlock desktop").click()
        gate(popup,"Switch accounts?")
        assert state(popup)["calls"].count("accept")==1
        assert status(popup)["switchOffered"]
    finally:
        ctx.close()

    ctx=launch(pw,config,profile_root,package)
    try:
        qualify_return_route(ctx)
        page=ctx.new_page()
        page.goto(ORIGIN+"/desktop.html")
        gate(page,"Desktop locked")
        locked=status(page)
        assert locked["remembered"] and locked["canRecheck"] and not locked["switchOffered"]
        assert "accountLabel" not in locked
        assert "renew" not in state(page)["calls"]
        expect(page.get_by_role("button",name="Switch to selected account")).to_have_count(0)

        # Closing a chooser from an explicit lock must never resume the old desktop.
        patch(page,{"hold":True})
        with ctx.expect_page(timeout=15000) as opened:
            page.get_by_role("button",name="Unlock desktop").click()
        gate(page,"Checking your account…")
        opened.value.close()
        gate(page,"Desktop locked")
        assert "accountLabel" not in status(page)
        patch(page,{"hold":False,"subject":"user_FixtureA"})
        page.get_by_role("button",name="Unlock desktop").click()
        signed_in(page)
        assert status(page)["accountLabel"]=="user_fixturea@example.test"
        assert status(page)["remembered"]

        # Shorten only the synthetic preview. Let the extension's real alarm
        # dismiss it in the open view, then check a freshly opened popup.
        panel(page).get_by_role("button",name="Lock desktop").click()
        gate(page,"Desktop locked")
        patch(page,{"subject":"user_FixtureB","shortOffer":True})
        page.get_by_role("button",name="Unlock desktop").click()
        gate(page,"Switch accounts?")
        assert status(page)["switchOffered"]
        gate(page,"Desktop locked")
        popup=ctx.new_page()
        popup.goto(ORIGIN+"/popup.html")
        gate(popup,"Desktop locked")
        for view in (page,popup):
            current=status(view)
            assert "accountLabel" not in current and current["canRecheck"] and not current["switchOffered"]
            expect(view.get_by_role("button",name="Switch to selected account")).to_have_count(0)
            expect(view.get_by_role("button",name="Start menu")).to_have_count(0)
        popup.close()
        assert state(page)["calls"].count("accept")==2
        print("PASS real worker alarm removes an unanswered alternate choice in full view and reopened popup")

        # Track just this pair. The synthetic transport has no upstream expiry timer.
        patch(page,{"shortOffer":False})
        previous=set(state(page)["grants"])
        page.get_by_role("button",name="Unlock desktop").click()
        gate(page,"Switch accounts?")
        grants=state(page)["grants"]
        candidate,=set(grants)-previous
        original=grants[candidate]["prior"]
        assert grants[original]["accepted"] and not grants[candidate]["accepted"]
        popup=ctx.new_page()
        popup.goto(ORIGIN+"/popup.html")
        gate(popup,"Switch accounts?")
        popup.get_by_role("button",name="Sign out",exact=True).click()
        for view in (page,popup):
            gate(view)
            signed_out=status(view)
            assert signed_out["status"]=="signed-out" and not signed_out["switchOffered"]
            assert "accountLabel" not in signed_out
            expect(view.get_by_role("button",name="Start menu")).to_have_count(0)
        after=state(page)
        assert all(after["grants"][h]["revoked"] for h in (candidate,original))
        assert after["calls"].count("accept")==2 and "renew" not in after["calls"]
        print("PASS browser restart drops offer, cancelled unlock stays locked, popup sign-out retires both fixture grants")
    finally:
        ctx.close()

def qualify_retention(pw,config,root,package):
    # Shorten only the simulated grant. Use the extension's actual clock,
    # alarm listener, storage adapters and two visible surfaces.
    for mode in ("locked","pending"):
        directory=root/("expiry-"+mode)
        directory.mkdir()
        ctx=launch(pw,config,directory,package)
        try:
            qualify_return_route(ctx)
            popup=ctx.new_page()
            popup.goto(ORIGIN+"/popup.html")
            gate(popup)
            patch(popup,{"shortSession":True,"pending":mode=="pending"})
            enter(popup,remember=True)
            full=ctx.new_page()
            full.goto(ORIGIN+"/desktop.html")
            signed_in(full)
            if mode=="locked":
                panel(full).get_by_role("button",name="Lock desktop",exact=True).click()
                for view in (full,popup):
                    gate(view,"Desktop locked")
            else:
                panel(full).get_by_role("button",name="Sign out",exact=True).click()
                for view in (full,popup):
                    expect(view.get_by_role("button",name="Retry server sign-out")).to_be_visible(timeout=20000)
                assert full.evaluate("""async()=>{
                  const k='smi.desktop-auth.continuation.v8',r=(await chrome.storage.local.get(k))[k];
                  return r?.kind==='revoke'&&Object.keys(r).sort().join(',')==='absoluteExpiresAt,handle,kind,ledgerId,schema';
                }""")
            assert full.evaluate("async()=>!!(await chrome.alarms.get('smi-first-party-account-expiry'))")
            calls=state(full)["calls"]
            # Wait for the UI to change before querying controller status.
            for view in (full,popup):
                gate(view)
                expect(view.get_by_role("button",name="Sign in with Google",exact=True)).to_be_enabled(timeout=20000)
                expect(view.get_by_role("button",name="Start menu")).to_have_count(0)
            assert full.evaluate("""async()=>{
              const k='smi.desktop-auth.continuation.v8',v='smi.desktop-auth.browser-session.v8';
              const d=await chrome.storage.local.get(k),s=await chrome.storage.session.get([v,v+'.offer']);
              return !d[k]?.handle&&!d[k]?.subject&&!s[v]?.handle&&!s[v]?.subject&&!s[v+'.offer'];
            }""")
            assert state(full)["calls"]==calls
            if mode=="pending":
                expect(full.get_by_text("The previous desktop session expired. Server sign-out was never confirmed. You can sign in again.",exact=True)).to_be_visible()
            for view in (full,popup):
                current=status(view)
                assert current["status"]=="signed-out" and not current["remembered"]
                assert not current["canRecheck"] and not current["canRetryRevocation"] and "accountLabel" not in current
        finally:
            ctx.close()
    print("PASS real alarm purges expired lock and pending sign-out in both views without a provider request")


def profile_identity(page):
    # Compare the public half only in memory. No key or grant goes to the log.
    return page.evaluate("""async()=>{
      const db=await new Promise((resolve,reject)=>{
        const req=indexedDB.open('smi-first-party-account-v1');
        req.onsuccess=()=>resolve(req.result);
        req.onerror=()=>reject(Error('Missing test profile'));
      });
      try {
        const pair=await new Promise((resolve,reject)=>{
          const req=db.transaction('key').objectStore('key').get('profile');
          req.onsuccess=()=>resolve(req.result);
          req.onerror=()=>reject(Error('Missing test key'));
        });
        if(!pair || pair.privateKey.extractable!==false) throw Error('Unexpected profile key');
        const pub=await crypto.subtle.exportKey('raw',pair.publicKey);
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',pub)));
      } finally {db.close()}
    }""")


def transport(probe):
    # Only the disposable provider fixture responds to this probe. It never
    # boots a workspace. The exact archive has no such transport.
    return probe.evaluate("""async()=>{
      try{return (await chrome.runtime.sendMessage({channel:'fixture.transport'}))??null}
      catch{return null}
    }""")


def reload_unpacked(ctx,expected):
    probe=ctx.new_page()
    probe.goto(ORIGIN+"/desktop.css")
    assert probe.evaluate("chrome.runtime.id")==EXT
    protocol=transport(probe)
    assert protocol in (None,"smi.desktop-auth.v7","smi.desktop-auth.v8")
    print("Before explicit reload, manifest",probe.evaluate("chrome.runtime.getManifest().version"),
          "worker",protocol or "packaged",flush=True)
    if protocol=="smi.desktop-auth.v7":
        for path in ("popup.html","desktop.html"):
            mixed=ctx.new_page()
            mixed.goto(ORIGIN+"/"+path)
            gate(mixed,"Check the desktop update")
            expect(mixed.get_by_role("button",name="Try again")).to_be_enabled()
            expect(mixed.get_by_role("button",name="Start menu")).to_have_count(0)
            expect(mixed.get_by_role("button",name="Sign in with Google")).to_have_count(0)
            assert state(mixed) is None
            assert "@" not in mixed.locator("body").inner_text()
            mixed.close()
        print("PASS cached V7 worker blocked before any account request in both V8 views",flush=True)

    # Use the same Extensions page reload as an unpacked installation.
    # The browser is disposable and the item must match our exact test ID.
    # Keep hostname resolution disabled and both HTTP routes blocked.
    ctx.set_offline(False)
    manager=ctx.new_page()
    manager.goto("chrome://extensions/")
    item=manager.locator("extensions-item#"+EXT)
    expect(item).to_have_count(1)
    # A command-line install can display Reload even when Developer mode
    # is off. Verify the toggle itself before switching to an unpacked load.
    developer=manager.locator("extensions-toolbar #devMode")
    expect(developer).to_be_visible()
    if not developer.evaluate("el=>el.checked"):
        developer.click(timeout=5000)
    expect(developer).to_have_js_property("checked",True)
    reload_button=item.locator("#dev-reload-button")
    expect(reload_button).to_be_visible()
    with probe.expect_event("close",timeout=10000):
        reload_button.click()
    try:
        expect(item.locator("#enableToggle")).to_have_js_property("checked",True,timeout=8000)
        check_reloaded(ctx,expected,"immediate")
    finally:
        print("After Reload",item.evaluate("""e=>({state:e.data?.state,location:e.data?.location,
            reasons:Object.entries(e.data?.disableReasons||{}).filter(([,v])=>v===true).map(([k])=>k),
            warnings:e.data?.installWarnings?.length,errors:e.data?.manifestErrors?.length})"""),flush=True)
        manager.close()


def check_reloaded(ctx,expected,stage="cold start"):
    deadline=time.monotonic()+8
    seen=set()
    while time.monotonic()<deadline:
        check=ctx.new_page()
        step="open inert resource"
        try:
            check.goto(ORIGIN+"/desktop.css",timeout=2000)
            step="read runtime"
            if check.evaluate("chrome.runtime.id")!=EXT:
                seen.add("missing extension identity");continue
            active=transport(check)
            if active!=expected:
                seen.add("unexpected transport" if active else "fixture not active");continue
            if check.evaluate("chrome.runtime.getManifest().version")!="0.41.0":
                seen.add("manifest mismatch");continue
            # A temporarily disconnected port does not prove readiness.
            step="open popup"
            check.goto(ORIGIN+"/popup.html",timeout=2000)
            step="probe worker"
            if check.evaluate("""async()=>{try{return await chrome.runtime.sendMessage({channel:'smi.desktop.build.v1'})}catch{return null}}""")!="0.41.0":
                seen.add("no build confirmation");continue
            print("PASS explicit unpacked reload selected",expected or "packaged 0.41.0",stage,flush=True)
            return
        except BrowserError as error:
            code=re.search(r"net::ERR_[A-Z_]+",str(error))
            seen.add(step+" "+(code.group() if code else type(error).__name__))
            continue
        finally:
            if not check.is_closed():
                check.close()
    raise AssertionError("No matching worker after manager reload ("+stage+"): "+str(sorted(seen)))


def qualify_account_upgrade(pw,config,baseline):
    """Upgrade the same unpacked directory and profile. No provider connection."""
    assert hashlib.sha256(baseline.read_bytes()).hexdigest()=="0d7af79960ddcc56b0feb4053d24a203ed6620ffbb0d874e8087d88301fe6809"
    with TemporaryDirectory(prefix="smi-account-upgrade-") as tmp:
        root=Path(tmp)
        package=root/"extension"
        with ZipFile(baseline) as z:
            assert z.testzip() is None
            z.extractall(package)
        use_fixture(package,legacy=True)
        ctx=launch(pw,config,root,package,updating=True)
        try:
            qualify_return_route(ctx)
            old=ctx.new_page()
            old.goto(ORIGIN+"/desktop.html")
            gate(old)
            assert old.evaluate("chrome.runtime.getManifest().version")=="0.26.0"
            old.get_by_role("checkbox",name="Remember this browser").check()
            old.get_by_role("button",name="Sign in with Google",exact=True).click()
            assert signed_in(old)["remembered"]
            old.get_by_role("button",name="Appearance settings").click()
            theme=old.get_by_role("region",name="Appearance").get_by_role("button",name="Forest Quest",exact=True)
            theme.click()
            expect(theme).to_have_attribute("aria-pressed","true")
            identity=profile_identity(old)
            assert old.evaluate("""async()=>{const k='smi.desktop-auth.continuation.v7';
                return (await chrome.storage.local.get(k))[k]?.kind==='active'}""")
            old.evaluate("key=>chrome.storage.local.remove(key)",STATE)
        finally:
            ctx.close()

        # Open the byte-verified candidate offline, without any fixture code.
        shutil.rmtree(package)
        unpack(package)
        ctx=launch(pw,config,root,package,updating=True)
        try:
            reload_unpacked(ctx,None)
        finally:
            ctx.close()
        ctx=launch(pw,config,root,package,updating=True)
        try:
            check_reloaded(ctx,None)
            for path in ("popup.html","desktop.html"):
                view=ctx.new_page()
                view.goto(ORIGIN+"/"+path)
                private_gate(view,"Sign in to Superior MI")
                current=status(view)
                assert current["status"]=="signed-out" and not current["remembered"] and not current["canRecheck"]
                assert current["canSignIn"] and not current["canRetryRevocation"]
                expect(view.get_by_role("button",name="Sign in with Google",exact=True)).to_be_enabled()
                expect(view.get_by_role("checkbox",name="Remember this browser")).not_to_be_checked()
                assert state(view) is None
                assert view.evaluate("""async()=>{const k='smi.desktop-auth.continuation.v7';
                    return (await chrome.storage.local.get(k))[k]?.kind==='active'}""")
                assert view.evaluate("chrome.runtime.getManifest().version")=="0.41.0"
                assert view.evaluate("chrome.runtime.id")==EXT and profile_identity(view)==identity
        finally:
            ctx.close()

        # Reopen with only the disposable transport swapped in. No V7 renewal.
        use_fixture(package)
        ctx=launch(pw,config,root,package,updating=True)
        try:
            reload_unpacked(ctx,"smi.desktop-auth.v8")
        finally:
            ctx.close()
        ctx=launch(pw,config,root,package,updating=True)
        try:
            check_reloaded(ctx,"smi.desktop-auth.v8")
            qualify_return_route(ctx)
            page=ctx.new_page()
            page.goto(ORIGIN+"/desktop.html")
            private_gate(page,"Sign in to Superior MI")
            assert state(page) is None
            patch(page,{"subject":"user_FixtureB"})
            enter(page,remember=False)
            assert status(page)["accountLabel"]=="user_fixtureb@example.test"
            expect(page.get_by_role("region",name="Appearance")).to_have_count(0)
            page.get_by_role("button",name="Appearance settings").click()
            appearance=page.get_by_role("region",name="Appearance")
            expect(appearance.get_by_role("button",name="Superior Harbor",exact=True)).to_have_attribute("aria-pressed","true")
            patch(page,{"subject":"user_FixtureA"})
            panel(page).get_by_role("checkbox",name="Remember the next account").uncheck()
            switch_to(page,"user_fixturea@example.test")
            assert not status(page)["remembered"] and profile_identity(page)==identity
            expect(appearance.get_by_role("button",name="Forest Quest",exact=True)).to_have_attribute("aria-pressed","true")
            calls=state(page)["calls"]
            assert calls.count("interactive")==2 and "renew" not in calls
            panel(page).get_by_role("button",name="Sign out",exact=True).click()
            private_gate(page,"Sign in to Superior MI")
            print("PASS 0.26.0 -> 0.41.0 same-profile Chromium upgrade, inert V7 login, same key, fresh consent and independent themes with simulated provider")
        finally:
            ctx.close()


if __name__=="__main__":
    from playwright.sync_api import sync_playwright
    executable=os.getenv("SMI_CHROMIUM")
    config={"executable_path":executable} if executable else {"channel":"chromium"}
    with sync_playwright() as runner:
        qualify_account_upgrade(runner,config,Path(sys.argv[1]).resolve())
