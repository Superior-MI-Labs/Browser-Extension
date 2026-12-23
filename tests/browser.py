"""Exercise the *packaged* MV3 surfaces with isolated Chromium; no remote services."""
import hashlib, os, json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
with TemporaryDirectory() as tmp, sync_playwright() as pw:
    tmp=Path(tmp)
    package=tmp/"extension";package.mkdir()
    with ZipFile(ROOT/"dist/superior-mi-desktop-development.zip") as z:z.extractall(package)
    # Chromium derives the unpacked extension ID from the absolute ASCII path.
    extid=''.join(chr(ord('a')+int(c,16)) for c in hashlib.sha256(str(package).encode()).hexdigest()[:32])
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
        expect(p.get_by_role("main",name="Desktop workspace")).to_be_visible()
        assert p.evaluate("chrome.runtime.id")==extid
        assert p.evaluate("chrome.runtime.getManifest().action.default_popup")=="popup.html"
        manifest=p.evaluate("chrome.runtime.getManifest()")
        assert not any(k in manifest for k in ("permissions","host_permissions","background","externally_connectable"))
        assert p.evaluate("document.body.scrollWidth===780 && document.body.scrollHeight===570")
        out=ROOT/"visual-evidence";out.mkdir(exist_ok=True)
        p.screenshot(path=str(out/"mini-desktop.png"),animations="disabled")
        shortcuts=p.get_by_role("navigation",name="Desktop shortcuts")
        expect(shortcuts.get_by_role("button",name="Open Window Lab")).to_have_count(0)
        appcenter=p.get_by_role("region",name="Apps")
        expect(appcenter.get_by_role("button",name="Uninstall Appearance")).to_have_count(0)
        appcenter.get_by_role("button",name="Install Window Lab").click()
        expect(shortcuts.get_by_role("button",name="Open Window Lab")).to_be_visible()
        shortcuts.get_by_role("button",name="Open Window Lab").click()
        lab=p.get_by_role("region",name="Window Lab")
        lab.get_by_role("button",name="Increment counter").click()
        expect(lab.locator("output")).to_have_text("1")
        lab.get_by_role("button",name="Minimize Window Lab").click()
        expect(lab).to_be_hidden()
        p.get_by_role("button",name="Restore Window Lab").click()
        expect(lab.locator("output")).to_have_text("1")
        lab.get_by_role("button",name="Maximize Window Lab").click()
        expect(lab).to_have_attribute("data-maximized","true")
        lab.get_by_role("button",name="Restore size of Window Lab").click()
        expect(lab).to_have_attribute("data-maximized","false")
        move=lab.get_by_role("button",name="Move Window Lab")
        before=lab.bounding_box();move.press("ArrowRight");after=lab.bounding_box()
        assert after["x"]>before["x"]
        grip=lab.get_by_role("button",name="Resize Window Lab")
        before=lab.bounding_box();grip.press("ArrowDown");assert lab.bounding_box()["height"]>before["height"]
        # Pointer drag, not just state transition.
        title=move.bounding_box();before=lab.bounding_box();p.mouse.move(title["x"]+20,title["y"]+8);p.mouse.down();p.mouse.move(title["x"]+42,title["y"]+23,steps=4);p.mouse.up()
        assert lab.bounding_box()["x"]>before["x"]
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
        fsettings.get_by_role("button",name="Restore size of Appearance").click()
        full.get_by_role("button",name="Tile open windows").click()
        full.screenshot(path=str(out/"full-desktop.png"),animations="disabled")
        # Regression: activating a different window changes z-order, not button position.
        order=["workspace","apps","lab","appearance"]
        def assert_tasks(page):
            expect(page.locator(".tasks .task")).to_have_count(len(order))
            assert page.locator(".tasks .task").evaluate_all("(bs)=>bs.map(b=>b.dataset.task)")==order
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
        p.reload();assert_tasks(p);expect(p.get_by_role("region",name="Appearance").get_by_role("button",name="Forest Quest")).to_have_attribute("aria-pressed","true")
        # Catalog activation/deactivation applies to both projections, including open windows.
        full.set_viewport_size({"width":1280,"height":800})
        appcenter=full.get_by_role("region",name="Apps")
        # The Apps task is active after reloading; maximize it for the catalog controls.
        appcenter.get_by_role("button",name="Maximize Apps").click()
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
        assert not errors,errors
        assert not network,network
        print("PASS zero-permission MV3 package, default popup, window lifecycle, pointer/keyboard geometry, launcher, appearance, expansion, live preference exchange, stable task order, catalog install/uninstall, app data retention/deletion, cross-surface cleanup, persistence and responsive bounds")
    finally:ctx.close()
