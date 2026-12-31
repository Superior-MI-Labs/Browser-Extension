"""Offline cross-process account tests. No real profiles or external provider.
Run after build-first-party-desktop.py. SMI_VIVALDI may point to Vivaldi.
"""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright, expect
import first_party_browser as f


# In a disposable unpacked copy only, replace the transport's chooser tab
# with a fixed return. Vivaldi headless has no normal Playwright page targets.
# Exercise the packaged controller/router/storage, including the real profile
# key and stop journal. No test message listener or external navigation.
SCENARIO=r"""
chrome.runtime.onStartup.addListener(()=>{});
globalThis.runSwitchTest=async step=>{
 const key='smi.first-party.browser-fixture',id='fixture-view';
 const get=async()=> (await chrome.storage.local.get(key))[key]??{calls:[],grants:{}};
 const status=()=>controller.run({channel:ACCOUNT_CHANNEL,op:'status'});
 const check=(value,description)=>{if(!value)throw Error('phase '+step+': '+description)};
 const boot=()=>controller.workspace({type:'boot'},id);
 async function action(op,fields={}){
   const {actionRevision}=await status();
   const result=await controller.run({channel:ACCOUNT_CHANNEL,op,actionRevision,...fields},{documentId:id,full:true});
   check(result.ok,op+' '+result.notice);
 }
 async function select(who,remember){
   await chrome.storage.local.set({[key]:{...await get(),subject:'user_Fixture'+who}});
   await action('signIn',{remember});
 }
 async function verify(who,remember,theme){
   const view=await boot(),s=await status();
   check(view.ok&&view.workspace?.mode==='account'&&s.status==='signed-in','account boot');
   check(s.accountLabel==='user_fixture'+who.toLowerCase()+'@example.test','wrong account');
   check(s.remembered===remember,'wrong consent');
   check(view.state.theme.preset===theme,'wrong workspace theme');
   return view.workspace.epoch;
 }
 async function paint(preset){
   const workspaceEpoch=(await status()).workspaceEpoch;
   check((await controller.workspace({type:'theme',workspaceEpoch,patch:{preset}},id)).ok,'theme write');
 }
 async function close(workspaceEpoch){
   const r=await controller.run({channel:ACCOUNT_CHANNEL,op:'closeView',workspaceEpoch},{documentId:id});
   check(r.ok,'clean close rejected');
 }
 async function blocked(locked=false){
   const v=await boot(),s=await status();
   check(!s.accountLabel&&!v.ok&&!v.state&&v.code==='workspace-locked','private workspace visible');
   check(locked?s.status==='verification-required'&&s.workspaceMode==='locked':s.status==='signed-out','wrong gate');
 }
 check(!(await chrome.storage.session.get('fixtureSeen')).fixtureSeen,'browser session survived');
 await chrome.storage.session.set({fixtureSeen:true});
 if(step===0){
   await select('B',false);await verify('B',false,'harbor');await paint('azure');
   await select('A',true);await verify('A',true,'harbor');await paint('forest');
   await close(await verify('A',true,'forest'));
 }else if(step===1){
   await Promise.all([verify('A',true,'forest'),verify('A',true,'forest')]);
   await select('B',false);await close(await verify('B',false,'azure'));
 }else if(step===2){
   await blocked();
   await select('A',false);await verify('A',false,'forest');
   await select('B',true);await close(await verify('B',true,'azure'));
 }else if(step===3){
   await verify('B',true,'azure');await action('lock');
 }else if(step===4){
   await blocked(true);await action('recheck');await verify('B',true,'azure');
   await action('signOut');await blocked();
 }else if(step===5){
   await blocked();
   await select('A',true);await verify('A',true,'forest');
   await action('lock');
   await chrome.storage.local.set({[key]:{...await get(),subject:'user_FixtureB'}});
   await action('recheck');
   const offer=await status();
   check(offer.switchOffered&&!offer.accountLabel,'alternate preview revealed data');
   // Exit with the decision outstanding. An old preview must not attach.
 }else if(step===6){
   await blocked(true);
   check(!(await status()).switchOffered,'browser exit retained offer');
   await action('recheck');await action('declineSwitch');await blocked(true);
   await action('recheck');await action('confirmSwitch');await verify('B',false,'azure');
   await select('A',true);await verify('A',true,'forest');
   // Exit while a remembered desktop is still attached. No closeView.
 }else if(step===7){
   await blocked(true);await action('recheck');await verify('A',true,'forest');
   await chrome.storage.local.set({[key]:{...await get(),pending:true}});
   await controller.run({channel:ACCOUNT_CHANNEL,op:'signOut',actionRevision:(await status()).actionRevision});
   const s=await status();
   check(s.canRetryRevocation&&!s.canSignIn&&!s.accountLabel,'missing cleanup gate');
 }else if(step===8){
   await blocked();
   const s=await status();
   check(s.canRetryRevocation&&!s.canSignIn,'lost cleanup gate');
   await chrome.storage.local.set({[key]:{...await get(),pending:false}});
   await action('retryRevocation');await blocked();
   check((await status()).canSignIn,'retry failed');
 }else if(step===9){await blocked()}
 else throw Error('invalid phase');
 const {calls}=await get();
 return ['interactive','renew'].map(name=>calls.filter(op=>op===name).length);
};
"""


def worker_suite(pw, config, executable=None):
    with TemporaryDirectory(prefix="smi-switch-worker-") as tmp:
        root=Path(tmp)
        package=root/"extension"
        package.mkdir()
        f.unpack(package)
        f.use_fixture(package)
        fixture=package/"account/fixture-client.js"
        source=fixture.read_text(encoding="utf-8")
        start=source.index("return api.tabs.create(")
        end=source.index("return actual({api:fakeApi",start)
        fixture.write_text(source[:start]+"""return {id:1,url:result}
          },get:async()=>({id:1,url:CALLBACK}),remove:async()=>{}}};
        """+source[end:],encoding="utf-8")
        with (package/"background.js").open("a",encoding="utf-8") as script:
            script.write(SCENARIO)
        for step,expected in enumerate([[2,0],[3,1],[5,1],[5,2],[6,2],[8,2],[11,2],[12,2],[12,2],[12,2]]):
            if executable:
                profile=str(root/"profile")
                ctx=pw.chromium.launch_persistent_context(profile,executable_path=executable,
                    timeout=15000,headless=True,ignore_default_args=True,args=[
                    "--headless","--no-first-run","--no-default-browser-check","--disable-sync",
                    "--disable-background-networking","--disable-component-update","--mute-audio",
                    "--remote-debugging-pipe","--user-data-dir="+profile,"--load-extension="+str(package),
                    "--host-resolver-rules=MAP * ~NOTFOUND","--no-proxy-server","about:blank"])
                ctx.set_offline(True)
            else:
                ctx=f.launch(pw,config,root,package)
            try:
                target=f.ORIGIN+"/background.js"
                worker=next((w for w in ctx.service_workers if w.url==target),None)
                if not worker:
                    worker=ctx.wait_for_event("serviceworker",predicate=lambda w:w.url==target,timeout=12000)
                counts=worker.evaluate("step=>runSwitchTest(step)",step)
                assert counts==expected,(step,counts,expected)
                print("PASS", "Vivaldi" if executable else "Chrome for Testing",ctx.browser.version,
                      "worker phase",step,"chooser and renew totals",counts,flush=True)
            finally:
                ctx.close()


def toolbar_restart(pw, config):
    """Start with the actual action popup on a cold boot, before any desktop tab."""
    with TemporaryDirectory(prefix="smi-switch-action-") as tmp:
        root=Path(tmp)
        package=root/"extension"
        package.mkdir()
        f.unpack(package)
        f.use_fixture(package)
        def launch():
            ctx=f.launch(pw,config,root,package)
            f.qualify_return_route(ctx)
            return ctx

        def desktop(ctx):
            app=ctx.new_page()
            app.goto(f.ORIGIN+"/desktop.html")
            return app

        def choose(app,letter,remember):
            f.patch(app,{"subject":"user_Fixture"+letter})
            consent=f.panel(app).get_by_role("checkbox",name="Remember the next account after a clean close (up to 7 days)")
            expect(consent).not_to_be_checked()
            consent.set_checked(remember)
            f.switch_to(app,"user_fixture"+letter.lower()+"@example.test")
            assert f.status(app)["remembered"]==remember

        def theme(app,name,write=False):
            appearance=app.get_by_role("region",name="Appearance")
            if not appearance.is_visible():
                app.get_by_role("button",name="Appearance settings").click()
            button=appearance.get_by_role("button",name=name,exact=True)
            if write:
                button.click()
            expect(button).to_have_attribute("aria-pressed","true")

        ctx=launch()
        try:
            app=desktop(ctx)
            f.gate(app)
            f.enter(app,remember=False)
            theme(app,"Forest Quest",write=True)
            choose(app,"B",True)
            theme(app,"Azure HUD",write=True)
            f.clean_close(ctx,app)
        finally:
            ctx.close()

        ctx=launch()
        try:
            probe=ctx.new_page()
            probe.goto(f.ORIGIN+"/desktop.css")
            # An inert extension resource can observe the popup but never boots a desktop.
            assert f.state(probe)["calls"].count("renew")==0
            probe.evaluate("async()=>{await chrome.action.openPopup()}")
            probe.wait_for_function("""()=>{
              const doc=chrome.extension.getViews({type:'popup'})[0]?.document;
              if(!doc?.querySelector('[aria-label="Account · signed in"]'))return false;
              window.checkedPopup=doc;return true;
            }""",timeout=10000)
            probe.evaluate("""async()=>{
              const doc=window.checkedPopup;
              doc.querySelector('[aria-label="Account · signed in"]').click();
              for(let n=0;n<25;n++){
                await new Promise(r=>setTimeout(r,50));
                if(chrome.extension.getViews({type:'popup'})[0]?.document!==doc||
                   !doc.querySelector('[aria-label="Start menu"]')||doc.querySelector('.auth-entry'))
                    throw Error('unstable cold popup');
              }
              const label=doc.querySelector('.auth-account-identity')?.textContent;
              if(label!=='Signed in as user_fixtureb@example.test')throw Error('wrong popup account');
              doc.defaultView.close()
            }""")
            probe.wait_for_function("()=>chrome.extension.getViews({type:'popup'}).length===0")
            app=desktop(ctx)
            assert f.signed_in(app)["accountLabel"]=="user_fixtureb@example.test"
            theme(app,"Azure HUD")
            calls=f.state(probe)["calls"]
            assert calls.count("renew")==1 and calls.count("interactive")==2
            choose(app,"A",False)
            theme(app,"Forest Quest")
            f.clean_close(ctx,app)
        finally:
            ctx.close()

        ctx=launch()
        try:
            app=desktop(ctx)
            f.private_gate(app,"Sign in to Superior MI")
            calls=f.state(app)["calls"]
            assert calls.count("renew")==1 and calls.count("interactive")==3
            print("PASS Chrome toolbar first after switch and restart, A/B/A themes, explicit opt-out",flush=True)
            # Use the actual action popup for a cross-surface decision. A tab
            # at popup.html would exercise a different sender path.
            f.enter(app,remember=True)
            def offer(letter,decision):
                f.patch(app,{"subject":"user_Fixture"+letter})
                app.get_by_role("button",name="Unlock desktop",exact=True).click()
                f.private_gate(app,"Switch accounts?")
                app.evaluate("async()=>{await chrome.action.openPopup()}")
                app.wait_for_function("""()=>{
                  const doc=chrome.extension.getViews({type:'popup'})[0]?.document;
                  return doc?.querySelector('h1')?.textContent==='Switch accounts?';
                }""",timeout=10000)
                app.evaluate("""decision=>{
                  const doc=chrome.extension.getViews({type:'popup'})[0].document;
                  if(doc.querySelector('[aria-label="Start menu"],.auth-account-identity')||
                    /@|user_fixture|Forest Quest/i.test(doc.body.innerText))throw Error('preview leak');
                  const action=Array.from(doc.querySelectorAll('button')).find(b=>
                    b.getAttribute('aria-label')===decision&&!b.disabled&&!b.hidden);
                  if(!action)throw Error('missing decision');
                  action.click()
                }""",decision)
                if decision=="Switch to selected account":
                    assert f.signed_in(app)["accountLabel"]=="user_fixtureb@example.test"
                    assert not f.status(app)["remembered"]
                else:
                    f.private_gate(app,"Desktop locked" if decision=="Keep desktop locked" else "Sign in to Superior MI")
                app.evaluate("()=>chrome.extension.getViews({type:'popup'})[0]?.close()")
                app.wait_for_function("()=>chrome.extension.getViews({type:'popup'}).length===0")

            f.panel(app).get_by_role("button",name="Lock desktop").click()
            f.private_gate(app,"Desktop locked")
            offer("B","Keep desktop locked")
            offer("B","Switch to selected account")
            theme(app,"Azure HUD")
            f.panel(app).get_by_role("button",name="Lock desktop").click()
            f.private_gate(app,"Desktop locked")
            offer("A","Sign out")
            calls=f.state(app)["calls"]
            assert calls.count("interactive")==7 and calls.count("renew")==1
            assert calls.count("accept")==5
            print("PASS real Chrome toolbar decline, confirmation, pending-choice sign-out",flush=True)
        finally:
            ctx.close()


def qualify_switched_restart(pw,config):
    toolbar_restart(pw,config)
    worker_suite(pw,config)
    if os.getenv("SMI_VIVALDI"):
        worker_suite(pw,config,os.environ["SMI_VIVALDI"])


if __name__=="__main__":
    with sync_playwright() as pw:
        executable=os.getenv("SMI_CHROMIUM")
        qualify_switched_restart(pw,{"executable_path":executable} if executable else {"channel":"chromium"})
