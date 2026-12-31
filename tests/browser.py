"""Exercise the *packaged* MV3 surfaces with isolated Chromium; no remote services."""
import hashlib, os, json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
from account_browser import qualify_account_session, _restart_worker
from staging_fixture_browser import qualify_staging_fixture
from first_party_browser import qualify_first_party_desktop, qualify_first_party_lifecycle
from switched_restart import qualify_switched_restart
ROOT=Path(__file__).resolve().parents[1]
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    tmp=Path(tmp)
    package=tmp/"extension";package.mkdir()
    with ZipFile(ROOT/"dist/superior-mi-desktop-development.zip") as z:z.extractall(package)
    # Chromium hashes native FilePath bytes. Windows stores UTF-16 code units.
    path_bytes=str(package).encode("utf-16-le") if os.name=="nt" else os.fsencode(package)
    extid=''.join(chr(ord('a')+int(c,16)) for c in hashlib.sha256(path_bytes).hexdigest()[:32])
    origin=f"chrome-extension://{extid}"
    executable=os.getenv("SMI_CHROMIUM")
    config={"executable_path":executable} if executable else {"channel":"chromium"}
    ctx=pw.chromium.launch_persistent_context(str(tmp/"profile"),headless=True,viewport={"width":780,"height":570},
        args=["--disable-extensions-except="+str(package),"--load-extension="+str(package),"--no-proxy-server"],**config)
    ctx.set_default_timeout(12000)
    errors=[];network=[]
    ctx.on("request",lambda req:network.append(req.url) if req.url.startswith(("http://","https://")) else None)
    ctx.route("http://**/*",lambda r:r.abort());ctx.route("https://**/*",lambda r:r.abort())
    try:
        p=ctx.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
        p.goto(origin+"/popup.html")
        welcome=p.get_by_role("region",name="Welcome to Superior MI")
        expect(welcome).to_be_visible()
        expect(welcome.get_by_text("Sign-in is not available in this development build.")).to_be_visible()
        expect(welcome.get_by_role("textbox")).to_have_count(0)
        expect(p.locator(".win")).to_have_count(0)
        assert not p.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'session.resume'}).then(r=>r.ok)")
        out=ROOT/"visual-evidence";out.mkdir(exist_ok=True)
        p.screenshot(path=str(out/"welcome.png"),animations="disabled")
        with ctx.expect_page() as entry_opened:
            welcome.get_by_role("link",name="Open full desktop from welcome").click()
        entry_full=entry_opened.value
        expect(entry_full.get_by_role("region",name="Welcome to Superior MI")).to_be_visible()
        # A short full-tab viewport still exposes the top and bottom of welcome.
        entry_full.set_viewport_size({"width": 320, "height": 250})
        short_entry=entry_full.get_by_role("region",name="Welcome to Superior MI")
        expect(short_entry).to_be_visible()
        assert short_entry.evaluate("""e=>{e.scrollTop=0;return e.scrollHeight>e.clientHeight &&
            e.querySelector('.entry-card').getBoundingClientRect().top>=e.getBoundingClientRect().top-1}""")
        short_entry.get_by_role("button",name="Continue locally").scroll_into_view_if_needed()
        expect(short_entry.get_by_role("button",name="Continue locally")).to_be_in_viewport()
        p.get_by_role("button",name="Continue locally").click()
        expect(welcome).to_be_hidden()
        expect(entry_full.get_by_role("main",name="Desktop workspace")).to_be_visible()
        entry_full.close()
        expect(p.get_by_role("main",name="Desktop workspace")).to_be_visible()
        assert p.evaluate("chrome.runtime.id")==extid
        assert p.evaluate("chrome.runtime.getManifest().action.default_popup")=="popup.html"
        manifest=p.evaluate("chrome.runtime.getManifest()")
        assert manifest["permissions"]==["storage"]
        assert manifest["background"]=={"service_worker":"background.js","type":"module"}
        assert not any(k in manifest for k in ("host_permissions","optional_permissions","optional_host_permissions","externally_connectable","content_scripts","update_url"))
        assert ctx.service_workers, "background worker not active"
        assert p.evaluate("document.body.scrollWidth===780 && document.body.scrollHeight===570")
        out=ROOT/"visual-evidence";out.mkdir(exist_ok=True)
        # Capture both installed windows after their layout and first paint.
        expect(p.get_by_role("region",name="Apps").get_by_role("button",name="Install Window Lab")).to_be_visible()
        expect(p.get_by_text("Layouts and app data stay in this browser.",exact=True)).to_be_visible()
        p.evaluate("()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))")
        p.screenshot(path=str(out/"mini-desktop.png"),animations="disabled")
        shortcuts=p.get_by_role("navigation",name="Desktop shortcuts")
        expect(shortcuts.get_by_role("button",name="Open Window Lab")).to_have_count(0)
        appcenter=p.get_by_role("region",name="Apps")
        expect(appcenter.get_by_role("button",name="Uninstall Appearance")).to_have_count(0)
        appcenter.get_by_role("button",name="Install Window Lab").click()
        expect(shortcuts.get_by_role("button",name="Open Window Lab")).to_be_visible()
        shortcuts.get_by_role("button",name="Open Window Lab").click()
        lab=p.get_by_role("region",name="Window Lab")
        expect(lab.get_by_role("button",name="Move Window Lab")).to_be_focused()
        lab.get_by_role("button",name="Increment counter").click()
        expect(lab.locator("output")).to_have_text("1")
        lab.get_by_role("button",name="Minimize Window Lab").click()
        expect(lab).to_be_hidden()
        expect(p.get_by_role("button",name="Restore Window Lab")).to_be_focused()
        p.get_by_role("button",name="Restore Window Lab").click()
        expect(lab.locator("output")).to_have_text("1")
        lab.get_by_role("button",name="Maximize Window Lab").click()
        expect(lab).to_have_attribute("data-maximized","true")
        lab.get_by_role("button",name="Restore size of Window Lab").click()
        expect(lab).to_have_attribute("data-maximized","false")
        move=lab.get_by_role("button",name="Move Window Lab")
        before=lab.bounding_box();move.press("ArrowRight")
        p.wait_for_function("x=>document.querySelector('[data-window=lab]').getBoundingClientRect().x>x",arg=before["x"])
        assert lab.bounding_box()["x"]>before["x"]
        grip=lab.get_by_role("button",name="Resize Window Lab")
        before=lab.bounding_box();grip.press("ArrowDown")
        p.wait_for_function("h=>document.querySelector('[data-window=lab]').getBoundingClientRect().height>h",arg=before["height"])
        assert lab.bounding_box()["height"]>before["height"]
        # Pointer drag, not just state transition.
        title=move.bounding_box();before=lab.bounding_box();p.mouse.move(title["x"]+20,title["y"]+8);p.mouse.down();p.mouse.move(title["x"]+42,title["y"]+23,steps=4);p.mouse.up()
        p.wait_for_function("x=>document.querySelector('[data-window=lab]').getBoundingClientRect().x>x",arg=before["x"])
        assert lab.bounding_box()["x"]>before["x"]
        lab.get_by_role("button",name="Arrange Window Lab").click()
        lab.get_by_role("button",name="Left half",exact=True).click()
        expect(lab).to_have_attribute("data-snap","left")
        lab.get_by_role("button",name="Arrange Window Lab").click()
        lab.get_by_role("button",name="Restore floating placement").click()
        expect(lab).to_have_attribute("data-snap","floating")
        lab.get_by_role("button",name="Close Window Lab").click()
        expect(lab).to_have_count(0)
        shortcuts.get_by_role("button",name="Open Window Lab").click()
        expect(lab.locator("output")).to_have_text("0")
        lab.get_by_role("textbox",name="Persistent test value").fill("catalog-retention")
        lab.get_by_role("button",name="Save test value").click()
        expect(lab.locator("[data-saved-label]")).to_have_text("Saved value: catalog-retention")
        # Launcher search and application registration.
        p.get_by_role("button",name="Start menu").click()
        p.get_by_role("searchbox",name="Search applications").fill("appearance")
        p.get_by_role("region",name="Start menu").get_by_role("button",name="Open Appearance").click()
        settings=p.get_by_role("region",name="Appearance")
        settings.get_by_role("button",name="Neon Boardwalk").click()
        expect(settings.get_by_role("button",name="Neon Boardwalk")).to_have_attribute("aria-pressed","true")
        settings.get_by_role("button",name="Maximize Appearance").click()
        expect(settings).to_have_attribute("data-maximized","true")
        p.screenshot(path=str(out/"appearance.png"),animations="disabled")
        # Real link opens full-page version of the installed extension, sharing workspace and theme.
        with ctx.expect_page() as opened:p.get_by_role("link",name="Expand to full desktop").click()
        full=opened.value;full.on("pageerror",lambda e:errors.append(str(e)))
        full.wait_for_load_state();full.set_viewport_size({"width":1280,"height":800})
        assert full.url==origin+"/desktop.html"
        fsettings=full.get_by_role("region",name="Appearance");expect(fsettings).to_have_attribute("data-maximized","true")
        expect(fsettings.get_by_role("button",name="Neon Boardwalk")).to_have_attribute("aria-pressed","true")
        fsettings.get_by_role("button",name="Forest Quest").click()
        expect(settings.get_by_role("button",name="Forest Quest")).to_have_attribute("aria-pressed","true")
        # Custom themes and display preferences remain one durable cross-view state.
        fsettings.get_by_role("combobox",name="Wallpaper").select_option("contours")
        for page in (full,p):expect(page.locator("#desktop-app")).to_have_attribute("data-wall","contours")
        fsettings.get_by_role("button",name="My themes",exact=True).click()
        fsettings.get_by_role("textbox",name="Theme name").fill("Qualification theme")
        fsettings.get_by_role("button",name="Save current theme").click()
        expect(fsettings.get_by_role("button",name="Apply theme Qualification theme")).to_be_visible()
        settings.get_by_role("button",name="My themes",exact=True).click()
        expect(settings.get_by_role("button",name="Apply theme Qualification theme")).to_be_visible()
        fsettings.get_by_role("button",name="Themes",exact=True).click()
        fsettings.get_by_role("button",name="Neon Boardwalk").click()
        expect(full.locator("#desktop-app")).to_have_attribute("data-wall","harbor")
        settings.get_by_role("button",name="Apply theme Qualification theme").click()
        expect(fsettings.get_by_role("button",name="Forest Quest")).to_have_attribute("aria-pressed","true")
        expect(full.locator("#desktop-app")).to_have_attribute("data-wall","contours")
        settings.get_by_role("button",name="Desktop",exact=True).click()
        settings.get_by_role("combobox",name="Desktop shortcuts").select_option("compact")
        settings.get_by_role("combobox",name="Taskbar buttons").select_option("icons")
        settings.get_by_role("combobox",name="Taskbar clock").select_option("12h")
        for page in (full,p):
            expect(page.locator("#desktop-app")).to_have_attribute("data-desktop-icons","compact")
            expect(page.locator("#desktop-app")).to_have_attribute("data-taskbar","icons")
            expect(page.locator("#desktop-app")).to_have_attribute("data-clock","12h")
        fsettings.get_by_role("button",name="Desktop",exact=True).click()
        expect(fsettings.get_by_role("combobox",name="Taskbar clock")).to_have_value("12h")
        fsettings.get_by_role("button",name="Restore default display settings").click()
        for page in (full,p):
            expect(page.locator("#desktop-app")).to_have_attribute("data-desktop-icons","regular")
            expect(page.locator("#desktop-app")).to_have_attribute("data-taskbar","labels")
            expect(page.locator("#desktop-app")).to_have_attribute("data-clock","24h")
        for panel in (fsettings,settings):panel.get_by_role("button",name="Themes",exact=True).click()
        fsettings.get_by_role("button",name="Restore size of Appearance").click()
        expect(fsettings).to_have_attribute("data-maximized","false")
        full.get_by_role("button",name="Tile open windows").click()
        full.wait_for_function("()=>[...document.querySelectorAll('.win')].every(w=>w.dataset.maximized==='false')")
        full.screenshot(path=str(out/"full-desktop.png"),animations="disabled")
        # Regression: activating a different window changes z-order, not button position.
        order=["workspace","apps","lab","appearance"]
        def assert_tasks(page):
            expect(page.locator(".tasks .task")).to_have_count(len(order))
            page.wait_for_function("order=>JSON.stringify([...document.querySelectorAll('.tasks .task')].map(b=>b.dataset.task))===JSON.stringify(order)",arg=order)
        assert_tasks(full);assert_tasks(p)
        apps=full.locator(".task[data-task='apps']")
        before=apps.bounding_box()
        apps.evaluate("b=>{window.taskUnderTest=b}")
        for expected in ("active","minimized","active"):
            apps.click()
            expect(apps).to_have_attribute("data-state",expected)
            expect(p.locator(".task[data-task='apps']")).to_have_attribute("data-state",expected)
            assert_tasks(full);assert_tasks(p)
            assert apps.evaluate("b=>b===window.taskUnderTest && document.activeElement===b")
            assert apps.bounding_box()["x"]==before["x"]
            if expected=="active":
                assert full.locator('.win[data-window="apps"]').evaluate("w=>[...document.querySelectorAll('.win:not([hidden])')].every(v=>Number(w.style.zIndex)>=Number(v.style.zIndex))")
        # Cycle through visible windows using the command palette, then return.
        for command,target in (("next window","lab"),("previous window","apps")):
            full.get_by_role("button",name="Command palette").click()
            full.get_by_role("searchbox",name="Search commands").fill(command)
            full.get_by_role("searchbox",name="Search commands").press("Enter")
            expect(full.get_by_role("region",name="Start menu")).to_be_hidden()
            expect(full.locator(f".task[data-task='{target}']")).to_have_attribute("data-state","active")
            assert_tasks(full);assert_tasks(p)
        # Dismissing either launcher restores the invoking control or the
        # keyboard's prior focus instead of moving focus to an unrelated button.
        palette=full.get_by_role("button",name="Command palette")
        palette.press("Enter")
        search=full.get_by_role("searchbox",name="Search commands")
        expect(search).to_be_focused()
        search.press("Escape")
        expect(palette).to_be_focused()
        start=full.get_by_role("button",name="Start menu")
        start.press("Enter")
        search=full.get_by_role("searchbox",name="Search applications")
        expect(search).to_be_focused()
        search.press("Escape")
        expect(start).to_be_focused()
        apps.focus()
        full.keyboard.press("Control+k")
        expect(full.get_by_role("searchbox",name="Search commands")).to_be_focused()
        full.keyboard.press("Escape")
        expect(apps).to_be_focused()
        # Reload both surfaces: ordering and current active state must survive.
        full.reload();assert_tasks(full)
        expect(full.locator(".task[data-task='apps']")).to_have_attribute("data-state","active")
        for size in [(1280,800),(640,480),(1100,700)]:
            full.set_viewport_size({"width":size[0],"height":size[1]})
            # ResizeObserver runs after layout, not synchronously with viewport mutation.
            # Wait on the invariant itself, not an arbitrary sleep.
            full.wait_for_function("""()=>{
                const a=document.querySelector('.area').getBoundingClientRect();
                const windows=[...document.querySelectorAll('.win:not([hidden])')];
                return windows.length>0 && windows.every(w=>{
                    const b=w.getBoundingClientRect();
                    return b.left>=a.left-1 && b.top>=a.top-1 &&
                           b.right<=a.right+1 && b.bottom<=a.bottom+1;
                });
            }""",timeout=5000)
            for w in full.locator(".win:not([hidden])").all():
                b=w.bounding_box();a=full.locator(".area").bounding_box()
                assert b["x"]>=a["x"]-1 and b["y"]>=a["y"]-1 and b["x"]+b["width"]<=a["x"]+a["width"]+1 and b["y"]+b["height"]<=a["y"]+a["height"]+1, (size,b,a)
        # Compact content is scrollable rather than horizontally clipped,
        # including the enlarged text setting and forced-colors/reduced-motion.
        full.set_viewport_size({"width":360,"height":300})
        full.get_by_role("button",name="Appearance settings").click()
        narrow=full.get_by_role("region",name="Appearance")
        narrow.get_by_role("button",name="Maximize Appearance").click()
        expect(narrow).to_have_attribute("data-maximized","true")
        size_control=narrow.get_by_role("slider",name="Text size")
        size_control.press("End")
        full.wait_for_function("()=>document.querySelector('#desktop-app').style.getPropertyValue('--text-zoom')==='1.25'")
        assert narrow.locator(".winbody").evaluate("e=>e.scrollWidth<=e.clientWidth+2&&e.scrollHeight>e.clientHeight")
        assert narrow.locator(".theme-name").evaluate_all("items=>items.every(e=>e.scrollWidth<=e.clientWidth+1)")
        full.emulate_media(forced_colors="active",reduced_motion="reduce")
        assert full.evaluate("matchMedia('(forced-colors: active)').matches && matchMedia('(prefers-reduced-motion: reduce)').matches")
        assert full.locator(".wall").evaluate("e=>getComputedStyle(e).display==='none'")
        size_control.press("Tab")
        assert full.evaluate("()=>document.activeElement.matches(':focus-visible')")
        full.screenshot(path=str(out/"compact-accessibility.png"),animations="disabled")
        full.emulate_media(forced_colors="none",reduced_motion="no-preference")
        assert full.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'theme',patch:{text:100}}).then(r=>r.ok)")
        narrow.get_by_role("button",name="Restore size of Appearance").click()
        expect(narrow).to_have_attribute("data-maximized","false")
        full.locator(".task[data-task='apps']").click()
        expect(full.locator(".task[data-task='apps']")).to_have_attribute("data-state","active")
        p.reload();assert_tasks(p);expect(p.get_by_role("region",name="Appearance").get_by_role("button",name="Forest Quest")).to_have_attribute("aria-pressed","true")
        # Catalog activation/deactivation applies to both projections, including open windows.
        full.set_viewport_size({"width":1280,"height":800})
        appcenter=full.get_by_role("region",name="Apps")
        # The Apps task is active after reloading; maximize it for the catalog controls.
        appcenter.get_by_role("button",name="Maximize Apps").click()
        appcenter.get_by_role("button",name="Disable Window Lab").click()
        for page in (full,p):
            expect(page.get_by_role("region",name="Window Lab")).to_have_count(0)
            expect(page.locator(".task[data-task='lab']")).to_have_count(0)
            expect(page.get_by_role("navigation",name="Desktop shortcuts").get_by_role("button",name="Open Window Lab")).to_have_count(0)
        assert not full.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'service.probe',app:'lab'}).then(r=>r.ok)")
        appcenter.get_by_role("button",name="Disabled",exact=True).click()
        expect(appcenter.get_by_role("button",name="Enable Window Lab")).to_be_visible()
        appcenter.get_by_role("button",name="Enable Window Lab").click()
        expect(appcenter.get_by_role("button",name="Enable Window Lab")).to_have_count(0)
        appcenter.get_by_role("button",name="Discover",exact=True).click()
        appcenter.get_by_role("button",name="Open Window Lab").click()
        expect(full.get_by_role("region",name="Window Lab").get_by_role("textbox",name="Persistent test value")).to_have_value("catalog-retention")
        full.locator(".task[data-task='apps']").click()
        appcenter.get_by_role("button",name="Uninstall Window Lab").click()
        appcenter.get_by_role("button",name="Keep app data").click()
        for page in (full,p):
            expect(page.get_by_role("region",name="Window Lab")).to_have_count(0)
            expect(page.locator(".task[data-task='lab']")).to_have_count(0)
            expect(page.get_by_role("navigation",name="Desktop shortcuts").get_by_role("button",name="Open Window Lab")).to_have_count(0)
        full.reload()
        appcenter=full.get_by_role("region",name="Apps")
        expect(appcenter.get_by_role("button",name="Install Window Lab")).to_be_visible()
        appcenter.get_by_role("button",name="Install Window Lab").click()
        expect(full.get_by_role("navigation",name="Desktop shortcuts").get_by_role("button",name="Open Window Lab")).to_be_visible()
        appcenter.get_by_role("button",name="Open Window Lab").click()
        flab=full.get_by_role("region",name="Window Lab")
        expect(flab.get_by_role("textbox",name="Persistent test value")).to_have_value("catalog-retention")
        full.locator(".task[data-task='apps']").click()
        appcenter.get_by_role("button",name="Uninstall Window Lab").click()
        appcenter.get_by_role("button",name="Delete app data").click()
        expect(flab).to_have_count(0)
        appcenter.get_by_role("button",name="Install Window Lab").click()
        appcenter.get_by_role("button",name="Open Window Lab").click()
        expect(flab.get_by_role("textbox",name="Persistent test value")).to_have_value("")
        full.locator(".task[data-task='apps']").click()
        full.screenshot(path=str(out/"app-center.png"),animations="disabled")
        # System framework: command registry, saved layouts, notification lifecycle, real grants,
        # background probe, cross-surface pause/resume and serialized concurrent writes.
        full.get_by_role("button",name="Command palette").click()
        full.get_by_role("searchbox",name="Search commands").fill("open workspace")
        full.get_by_role("searchbox",name="Search commands").press("Enter")
        ws=full.get_by_role("region",name="Workspace")
        expect(full.locator(".task[data-task='workspace']")).to_have_attribute("data-state","active")
        ws.get_by_role("button",name="Maximize Workspace").click()
        expect(ws).to_have_attribute("data-maximized","true")
        ws.get_by_role("textbox",name="Layout name").fill("Qualification layout")
        ws.get_by_role("button",name="Save current layout").click()
        expect(ws.get_by_role("button",name="Restore layout Qualification layout")).to_be_visible()
        ws.get_by_role("button",name="Restore size of Workspace").click()
        expect(ws).to_have_attribute("data-maximized","false")
        ws.get_by_role("button",name="Restore layout Qualification layout").click()
        expect(ws).to_have_attribute("data-maximized","true")
        expect(p.get_by_role("region",name="Workspace")).to_have_attribute("data-maximized","true")
        full.locator(".task[data-task='lab']").click()
        expect(full.locator(".task[data-task='lab']")).to_have_attribute("data-state","active")
        flab.get_by_role("button",name="Probe local service").click()
        expect(flab.locator("p[role=status]")).to_have_text("Local background service responded.")
        full.get_by_role("button",name="Open System center").click()
        sys=full.get_by_role("region",name="System")
        sys.get_by_role("button",name="Maximize System").click()
        expect(sys).to_have_attribute("data-maximized","true")
        expect(sys.get_by_text("Local service responded",exact=False)).to_be_visible()
        sys.get_by_role("button",name="Mark all notifications read").click()
        expect(full.get_by_role("button",name="Open System center")).to_have_text("System")
        sys.get_by_role("button",name="Permissions",exact=True).click()
        expect(sys.get_by_text("storage",exact=True)).to_be_visible()
        expect(sys.get_by_text("No host grants.",exact=True)).to_be_visible()
        expect(sys.locator("[data-permission-app=lab]")).to_contain_text("Local service probe")
        sys.get_by_role("button",name="Services",exact=True).click()
        expect(sys.get_by_text("Available",exact=True)).to_be_visible()
        full.screenshot(path=str(out/"system-center.png"),animations="disabled")
        # Worker-derived, redacted health report; both compact and full desktop
        # can inspect without changing configuration or exporting private values.
        sys.get_by_role("button",name="Health",exact=True).click()
        health=sys.get_by_role("region",name="System health")
        expect(health.get_by_text("Expected packaged grants",exact=True)).to_be_visible()
        expect(health.get_by_text("Responding",exact=True)).to_be_visible()
        health.get_by_role("button",name="Run health check").click()
        expect(health.get_by_text("Inspection complete. No configuration test writes were performed.")).to_be_visible()
        expect(health.get_by_text("Empty",exact=True)).to_be_visible()
        with full.expect_download() as health_download:
            health.get_by_role("button",name="Download health report").click()
        health_file=tmp/"health.json";health_download.value.save_as(str(health_file))
        diagnostic=json.loads(health_file.read_text())
        assert set(diagnostic)=={"format","version","build","scope","worker","storage","permissions","installation","session","services","totals"}
        assert diagnostic["format"]=="superior-mi-desktop-health" and diagnostic["permissions"]=="expected"
        assert diagnostic["storage"]["snapshotBytes"]>0 and diagnostic["storage"]["recoveryArchive"]=="empty"
        assert diagnostic["installation"]=="local" and diagnostic["session"]=="desktop"
        known_installation=full.evaluate("async()=>(await chrome.storage.local.get('smi.connections.installation.v1'))['smi.connections.installation.v1'].id")
        assert known_installation not in health_file.read_text() and "Qualification layout" not in health_file.read_text()
        full.screenshot(path=str(out/"system-health.png"),animations="disabled")
        compact_system=p.get_by_role("region",name="System")
        compact_system.get_by_role("button",name="Health",exact=True).click()
        compact_health=compact_system.get_by_role("region",name="System health")
        expect(compact_health.get_by_role("button",name="Run health check")).to_be_visible()
        compact_health.get_by_role("button",name="Run health check").click()
        expect(compact_health.get_by_text("Inspection complete. No configuration test writes were performed.")).to_be_visible()
        # Each renderer has its own inspection details; normal read/refresh
        # does not claim a test write or persist health telemetry.
        # Exercise actual local export, file-picker import and confirmed restore.
        sys.get_by_role("button",name="Backup",exact=True).click()
        with full.expect_download() as downloaded:
            sys.get_by_role("button",name="Export desktop backup").click()
        backup_path=tmp/"desktop-backup.json"
        downloaded.value.save_as(str(backup_path))
        backup_doc=json.loads(backup_path.read_text())
        assert set(backup_doc["configuration"])=={"installed","disabled","workspace","desktops","profiles","theme","settings"}
        assert backup_doc["configuration"]["theme"]["wall"]=="contours"
        assert p.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'theme',patch:{preset:'azure'}}).then(r=>r.ok)")
        expect(full.locator("#desktop-app")).to_have_attribute("data-wall","grid")
        expect(sys.get_by_role("button",name="Review desktop backup")).to_be_disabled()
        sys.get_by_label("Desktop backup file").set_input_files(str(backup_path))
        sys.get_by_role("button",name="Review desktop backup").click()
        expect(sys.get_by_text("Configuration to restore",exact=True)).to_be_visible()
        sys.get_by_role("button",name="Confirm restore desktop backup").click()
        expect(sys.get_by_text("Desktop configuration restored.",exact=True)).to_be_visible()
        for page in (full,p):expect(page.locator("#desktop-app")).to_have_attribute("data-wall","contours")
        sys.get_by_role("button",name="Session",exact=True).click()
        sys.get_by_role("button",name="Pause workspace").click()
        for page in (full,p):
            expect(page.get_by_role("region",name="Paused workspace")).to_be_visible()
            expect(page.locator(".win")).to_have_count(0)
        full.reload()
        expect(full.get_by_role("region",name="Paused workspace")).to_be_visible()
        full.get_by_role("button",name="Resume workspace").click()
        for page in (full,p):
            expect(page.get_by_role("region",name="Paused workspace")).to_be_hidden()
            expect(page.get_by_role("region",name="System")).to_have_count(1)
        sys.get_by_role("button",name="Session",exact=True).click()
        sys.get_by_role("button",name="Return to welcome screen").click()
        for page in (full,p):
            expect(page.get_by_role("region",name="Welcome to Superior MI")).to_be_visible()
            expect(page.locator(".win")).to_have_count(0)
        full.reload()
        expect(full.get_by_role("region",name="Welcome to Superior MI")).to_be_visible()
        p.get_by_role("button",name="Continue locally").click()
        for page in (full,p):
            expect(page.get_by_role("region",name="Welcome to Superior MI")).to_be_hidden()
            expect(page.get_by_role("region",name="System")).to_have_count(1)
        # The retired placeholder is not registered; installation metadata remains
        # profile-local, stable and excluded from exported health reports.
        installation=known_installation
        assert len(installation)==36
        for page in (full,p):
            expect(page.get_by_role("navigation",name="Desktop shortcuts").get_by_role("button",name="Open Connections")).to_have_count(0)
            assert page.evaluate("async()=>(await chrome.storage.local.get('smi.connections.installation.v1'))['smi.connections.installation.v1'].id")==installation
        assert not full.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'window',desktopId:'main',action:{type:'open',id:'connections'},bounds:{w:1200,h:800}}).then(r=>r.ok)")
        assert not full.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'connection.enroll',account:'claimed'}).then(r=>r.ok)")
        # Both surfaces switch virtual desktops without importing each other's
        # windows. Return to the original before existing restart assertions.
        full.get_by_role("button",name="Command palette").click()
        full.get_by_role("searchbox",name="Search commands").fill("open workspace")
        full.get_by_role("searchbox",name="Search commands").press("Enter")
        ws=full.get_by_role("region",name="Workspace")
        ws.get_by_role("textbox",name="Desktop name").fill("Qualification desktop")
        ws.get_by_role("button",name="Create virtual desktop").click()
        for page in (full,p):
            expect(page.get_by_role("combobox",name="Virtual desktop").locator("option:checked")).to_have_text("Qualification desktop")
            expect(page.locator(".tasks .task")).to_have_count(0)
        full.get_by_role("navigation",name="Desktop shortcuts").get_by_role("button",name="Open Appearance").click()
        expect(p.get_by_role("region",name="Appearance")).to_be_visible()
        full.get_by_role("combobox",name="Virtual desktop").select_option("main")
        expect(p.get_by_role("combobox",name="Virtual desktop")).to_have_value("main")
        expect(full.get_by_role("region",name="Workspace")).to_have_count(1)
        # A stale gesture from the second desktop cannot affect the first.
        assert not full.evaluate("""async()=>{
          const d=(await chrome.storage.local.get('smi.framework.v2'))['smi.framework.v2'];
          return (await chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'window',
            desktopId:d.desktops.inactive[0].id,action:{type:'reset'},bounds:{w:780,h:502}})).ok
        }""")
        # A burst of two durable writes must both survive rather than clobber each other.
        results=full.evaluate("""async()=>Promise.all([
          chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'theme',patch:{preset:'frost'}}),
          chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'profile.save',name:'Concurrent',desktopId:'main'})
        ])""")
        assert all(r["ok"] for r in results)
        assert abs(results[0]["state"]["revision"]-results[1]["state"]["revision"])==1
        durable=full.evaluate("async()=>(await chrome.storage.local.get('smi.framework.v2'))['smi.framework.v2']")
        assert durable["theme"]["preset"]=="frost" and any(x["name"]=="Concurrent" for x in durable["profiles"])
        denied=full.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'execute',code:'test'})")
        assert not denied["ok"]
        assert not errors,errors
        assert not network,network
        print("PASS storage-only MV3 package, activation lifecycle, local configuration backup, local entry and return, default popup, window lifecycle, pointer/keyboard geometry, launcher, appearance, expansion, live preference exchange, stable task order, catalog install/uninstall, app data retention/deletion, cross-surface cleanup, workspace profiles, command registry, notices, actual permissions, redacted local health diagnostics, service probe, pause/resume, serialized storage and responsive bounds, keyboard launcher focus, short welcome and compact enlarged-text/forced-colors checks")
    finally:ctx.close()
    # Reopen the same unpacked extension and browser profile, with a new worker.
    restarted=pw.chromium.launch_persistent_context(str(tmp/"profile"),headless=True,viewport={"width":780,"height":570},
        args=["--disable-extensions-except="+str(package),"--load-extension="+str(package),"--no-proxy-server"],**config)
    restarted.route("http://**/*",lambda r:r.abort());restarted.route("https://**/*",lambda r:r.abort())
    try:
        reopened=restarted.new_page();reopened.goto(origin+"/popup.html")
        expect(reopened.get_by_role("main",name="Desktop workspace")).to_be_visible()
        data=reopened.evaluate("async()=>(await chrome.storage.local.get('smi.framework.v2'))['smi.framework.v2']")
        assert data["theme"]["preset"]=="frost" and "lab" in data["installed"]
        assert reopened.evaluate("async()=>(await chrome.storage.local.get('smi.connections.installation.v1'))['smi.connections.installation.v1'].id")==installation
        assert any(x["name"]=="Concurrent" for x in data["profiles"])
        assert any(x["name"]=="Qualification theme" and x["theme"]["wall"]=="contours" for x in data["settings"]["savedThemes"])
        assert data["settings"]["display"]=={"desktopIcons":"regular","taskbar":"labels","clock":"24h"}
        assert data["desktops"]["active"]["id"]=="main" and data["desktops"]["inactive"][0]["name"]=="Qualification desktop"
        assert reopened.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'service.probe',app:'lab'}).then(r=>r.ok)")
        print("PASS browser restart preserves state and rehydrates the event-driven service")
        # Fault injection exclusively in the disposable test profile.
        # The worker target sets the test record so live renderer reloads do
        # not interrupt the injection itself.
        backup=reopened.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'backup.export'}).then(r=>r.backup)")
        recovery_file=tmp/"recovery-configuration.json";recovery_file.write_text(backup)
        peer=restarted.new_page();peer.goto(origin+"/desktop.html")
        expect(peer.get_by_role("main",name="Desktop workspace")).to_be_visible()
        worker=restarted.service_workers[0]
        worker.evaluate("()=>chrome.storage.local.set({'smi.framework.v2':{schema:999,opaque:'preserve'}})")
        for page in (reopened,peer):
            expect(page.get_by_text("Desktop unavailable",exact=True)).to_be_visible()
            expect(page.get_by_text("This configuration belongs to an unsupported version.",exact=False)).to_be_visible()
            expect(page.get_by_role("button",name="Review storage recovery")).to_be_hidden()
        assert worker.evaluate("async()=>(await chrome.storage.local.get('smi.framework.v2'))['smi.framework.v2'].schema")==999
        worker.evaluate("()=>chrome.storage.local.set({'smi.framework.v2':null})")
        reopened.reload();peer.reload()
        expect(reopened.get_by_text("Desktop unavailable",exact=True)).to_be_visible()
        expect(reopened.get_by_text("A damaged configuration was found. Recovery is available.")).to_be_visible()
        assert worker.evaluate("async()=>{const x=await chrome.storage.local.get('smi.framework.v2');return Object.hasOwn(x,'smi.framework.v2')&&x['smi.framework.v2']===null}")
        reopened.get_by_role("combobox",name="Recovery source").select_option("backup")
        reopened.get_by_label("Recovery backup file").set_input_files(str(recovery_file))
        reopened.get_by_role("button",name="Review storage recovery").click()
        expect(reopened.get_by_role("region",name="Recovery review")).to_be_visible()
        assert worker.evaluate("async()=>{const x=await chrome.storage.local.get('smi.framework.recovery.v1');return !Object.hasOwn(x,'smi.framework.recovery.v1')}")
        reopened.get_by_role("button",name="Confirm storage recovery").click()
        expect(reopened.get_by_role("region",name="Welcome to Superior MI")).to_be_visible()
        peer.get_by_role("button",name="Retry",exact=True).click()
        expect(peer.get_by_role("region",name="Welcome to Superior MI")).to_be_visible()
        record=worker.evaluate("async()=>await chrome.storage.local.get(['smi.framework.v2','smi.framework.recovery.v1','smi.connections.installation.v1'])")
        recovered=record["smi.framework.v2"]
        assert record["smi.framework.recovery.v1"]["snapshot"]=="null"
        assert recovered["revision"]==1 and recovered["recoveryEpoch"] and recovered["appData"]=={}
        assert record["smi.connections.installation.v1"]["id"]==installation
        assert recovered["theme"]["preset"]=="frost"
        stale=reopened.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',type:'session.enter',mode:'local'})")
        assert not stale["ok"] and stale["code"]=="storage-epoch-changed"
        reopened.get_by_role("button",name="Continue locally").click()
        for page in (reopened,peer):expect(page.get_by_role("main",name="Desktop workspace")).to_be_visible()
        print("PASS unsupported records fail closed, confirmed recovery preserves damaged record, restores configuration, fences old views and retains installation identity")
        # A future account-enabled build can leave an account selection marker.
        # The current storage-only package must not read or show local data
        # automatically when it encounters that marker after restart.
        worker.evaluate("""()=>chrome.storage.local.set({'smi.framework.selection.v1':
          {schema:1,mode:'account',epoch:'6507dbaa-cd14-4e66-878d-efbb8f4a12c8'}})""")
    finally:restarted.close()
    locked_ctx=pw.chromium.launch_persistent_context(str(tmp/"profile"),headless=True,viewport={"width":780,"height":570},args=["--disable-extensions-except="+str(package),"--load-extension="+str(package),"--no-proxy-server"],**config)
    locked_ctx.set_default_timeout(12000)
    locked_ctx.route("http://**/*",lambda r:r.abort());locked_ctx.route("https://**/*",lambda r:r.abort())
    try:
        locked_view=locked_ctx.new_page();locked_view.goto(origin+"/desktop.html")
        expect(locked_view.get_by_role("region",name="Workspace locked")).to_be_visible()
        expect(locked_view.get_by_role("main",name="Desktop workspace")).to_have_count(0)
        denied=locked_view.evaluate("()=>chrome.runtime.sendMessage({channel:'smi.framework.v2',type:'read',workspaceEpoch:'local-v1'})")
        assert not denied["ok"] and denied["code"]=="workspace-locked" and "state" not in denied
        # Recreate the worker while the user is looking at the locked gate.
        _restart_worker(locked_ctx, locked_view, origin+"/background.js")
        locked_view.get_by_role("button",name="Open local workspace").click()
        expect(locked_view.get_by_role("main",name="Desktop workspace")).to_be_visible()
        assert locked_view.evaluate("async()=>{const d=await chrome.storage.local.get('smi.framework.v2');return d['smi.framework.v2'].theme.preset}")=="frost"
        print("PASS retained account selection locks installed desktop and explicit local entry preserves original state")
    finally:locked_ctx.close()
    # Separate generated fixture; no test-only credential, alarm permission,
    # provider adapter or account module goes into the shipped archive.
    with ZipFile(ROOT/"dist/superior-mi-desktop-development.zip") as z:
        assert not any("account-session" in name or "fixture" in name for name in z.namelist())
    qualify_account_session(pw, config)
    qualify_staging_fixture(pw, config)
    qualify_first_party_desktop(pw, config)
    qualify_first_party_lifecycle(pw, config)
    qualify_switched_restart(pw, config)
