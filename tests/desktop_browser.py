"""Independent packaged desktop qualification: no external service or sign-in."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import zipfile
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
ARCHIVE=ROOT/"dist/superior-mi-extension.zip"

def qualify():
    with TemporaryDirectory() as tmp,sync_playwright() as pw:
        work=Path(tmp)
        with zipfile.ZipFile(ARCHIVE) as z:
            z.extractall(work)
        path=work/"extension"
        executable=os.environ.get("SMI_DESKTOP_CHROMIUM")
        config={"executable_path":executable} if executable else {"channel":"chromium"}
        ctx=pw.chromium.launch_persistent_context(str(work/"profile"),headless=True,
            viewport={"width":780,"height":570},args=["--disable-extensions-except="+str(path),"--load-extension="+str(path),"--no-proxy-server"],**config)
        ctx.set_default_timeout(10000)
        try:
            worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
            origin=worker.url.rsplit("/",1)[0]
            errors=[]
            def new_page(url,width=780,height=570):
                pg=ctx.new_page()
                pg.set_viewport_size({"width":width,"height":height})
                pg.on("pageerror",lambda err:errors.append(str(err)))
                pg.goto(origin+"/"+url)
                return pg
            # Intercept any outside navigation from UI pages. No credentials or external network.
            ctx.route("http://**/*",lambda route:route.abort())
            ctx.route("https://**/*",lambda route:route.abort())
            classic=new_page("popup.html")
            expect(classic.get_by_role("button",name="Try mini-desktop toolbar")).to_be_visible()
            classic.get_by_role("button",name="Try mini-desktop toolbar").click()
            expect(classic.locator("#desktop-feedback")).to_contain_text("Mini desktop selected")
            target=worker.evaluate("chrome.action.getPopup({})")
            assert target==origin+"/desktop.html?surface=popup",target
            desktop=new_page("desktop.html?surface=popup")
            # Candidate is packaged, local, guest-usable, no premature credential UX.
            expect(desktop.get_by_role("heading",name="Welcome to Superior MI")).to_be_visible()
            expect(desktop.locator("#welcome-account")).to_have_text("Not signed in")
            expect(desktop.get_by_role("button",name="Continue locally")).to_be_enabled()
            evidence=ROOT/"visual-evidence";evidence.mkdir(exist_ok=True)
            desktop.screenshot(path=str(evidence/"desktop-welcome.png"),animations="disabled")
            desktop.get_by_role("button",name="Continue locally").click()
            expect(desktop.locator("#welcome")).to_be_hidden()
            desktop.get_by_role("button",name="Open Shield",exact=True).click()
            shield=desktop.get_by_role("region",name="Shield",exact=True)
            expect(shield.get_by_text("Protection off",exact=True)).to_be_visible()
            shield.get_by_role("button",name="Enable protection").click()
            expect(shield.get_by_text("Protection active",exact=True)).to_be_visible()
            assert worker.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.some(x=>x.id===10000&&x.action.type==='block'))")
            shield.get_by_text("Custom blocked domains",exact=False).click()
            shield.get_by_role("textbox",name="Custom domain").fill("fixture.test")
            shield.get_by_role("button",name="Add",exact=True).click()
            expect(shield.get_by_role("button",name="Remove fixture.test")).to_be_visible()
            assert worker.evaluate("chrome.storage.local.get('smi.shield.v1').then(v=>v['smi.shield.v1'].domains.includes('fixture.test'))")
            shield.get_by_role("button",name="Minimize Shield").click()
            expect(shield).to_have_count(0)
            assert worker.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.some(x=>x.id===10000))")
            desktop.get_by_role("button",name="Restore Shield").click()
            expect(shield.get_by_text("Protection active",exact=True)).to_be_visible()
            shield.get_by_role("button",name="Maximize Shield").click()
            expect(shield).to_have_attribute("data-maximized","true")
            assert shield.evaluate("e=>e.offsetWidth===e.parentElement.clientWidth&&e.offsetHeight===e.parentElement.clientHeight")
            shield.get_by_role("button",name="Restore size of Shield").click()
            expect(shield).to_have_attribute("data-maximized","false")
            shield.get_by_role("button",name="Close Shield").click()
            expect(shield).to_have_count(0)
            assert worker.evaluate("chrome.declarativeNetRequest.getDynamicRules().then(r=>r.some(x=>x.id===10000))")
            # Narrow sender, no general commands or identity mutations.
            for message in [{"type":"account.signOut"},{"type":"lab.status"},{"type":"shield.status","extra":True}]:
                assert desktop.evaluate("message=>chrome.runtime.sendMessage(message)",message)["error"]=="Unauthorized desktop request"
            spoof=desktop.evaluate("()=>chrome.runtime.sendMessage({type:'browser.inspect',mode:'details'})")
            assert "Open the mini-desktop toolbar" in spoof["error"],spoof
            desktop.get_by_role("button",name="Open Browser",exact=True).click()
            browser=desktop.get_by_role("region",name="Browser",exact=True)
            expect(browser.get_by_text("Optional browser tab access not granted.")).to_be_visible()
            expect(browser.get_by_role("button",name="Refresh tabs")).to_be_disabled()
            assert "Grant optional browser tab access" in desktop.evaluate("()=>chrome.runtime.sendMessage({type:'workbench.list'})")["error"]
            browser.get_by_role("button",name="Page inspection").click()
            browser.get_by_role("button",name="Page details").click()
            expect(browser.get_by_text("Open the mini-desktop toolbar on an ordinary web page to inspect it.")).to_be_visible()
            browser.get_by_role("button",name="Close Browser").click()
            desktop.get_by_role("button",name="Open Settings",exact=True).click()
            appearance=desktop.get_by_role("region",name="Settings",exact=True)
            expect(appearance).to_be_visible()
            appearance.get_by_role("button",name="Neon Boardwalk",exact=True).click()
            expect(desktop.locator("#desktop")).to_have_attribute("data-preset","arcade")
            appearance.get_by_role("button",name="Move Settings").press("ArrowRight")
            layout=desktop.evaluate("JSON.parse(localStorage.getItem('smi.desktop.layout.v1.popup'))")
            assert "appearance" in layout["rects"]
            desktop.screenshot(path=str(evidence/"desktop-arcade-settings.png"),animations="disabled")
            desktop.reload()
            expect(desktop.locator("#welcome")).to_be_hidden()
            expect(desktop.locator("#desktop")).to_have_attribute("data-preset","arcade")
            expect(appearance).to_be_visible()
            assert desktop.evaluate("JSON.parse(localStorage.getItem('smi.desktop.layout.v1.popup'))")["rects"]==layout["rects"]
            full=new_page("desktop.html",1280,800)
            expect(full.locator("#desktop")).to_have_attribute("data-preset","arcade")
            expect(full.get_by_role("region",name="Settings",exact=True)).to_have_count(0)
            full.get_by_role("button",name="Open Shield",exact=True).click()
            expect(full.get_by_text("Protection active",exact=True)).to_be_visible()
            full.get_by_role("button",name="Open Account",exact=True).click()
            expect(full.get_by_role("region",name="Account",exact=True).get_by_text("Not signed in",exact=True)).to_be_visible()
            full.screenshot(path=str(evidence/"desktop-full.png"),animations="disabled")
            # Full desktop never becomes a hosted website; app links remain packaged.
            full.get_by_role("button",name="Close Account").click()
            full.get_by_role("button",name="Close Shield").click()
            with ctx.expect_page() as opened:
                full.get_by_role("button",name="Open AI Workspace",exact=True).click()
            assert opened.value.url==origin+"/index.html#chat" or opened.value.wait_for_url(origin+"/index.html#chat") is None
            opened.value.close()
            # Reversible toolbar candidate, original manifest/worker still used.
            desktop.get_by_role("button",name="Classic toolbar",exact=True).click()
            expect(desktop.get_by_role("button",name="Classic restored")).to_be_visible()
            assert worker.evaluate("chrome.action.getPopup({})")==origin+"/popup.html"
            assert not errors,errors
            print("PASS packaged local desktop welcome, actual Shield rule, lifecycle, theme, layout isolation, reviewed app launch, narrow authorization and reversible toolbar selection")
        finally:
            ctx.close()

if __name__=="__main__":qualify()
