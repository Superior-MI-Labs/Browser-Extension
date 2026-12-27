"""Load the assembled staging desktop, verify the callback and disabled live gate."""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
import json
from playwright.sync_api import expect
ROOT=Path(__file__).resolve().parents[1]

def qualify_personal_desktop(pw,config):
    d=json.loads((ROOT/"qualification/personal-desktop-binding.json").read_text())
    with TemporaryDirectory(prefix="smi-personal-desktop-") as directory:
        root=Path(directory);package=root/"extension";package.mkdir()
        with ZipFile(ROOT/"dist/superior-mi-desktop-account-staging.zip") as archive:
            assert not any("fixture" in name or "installation-proof" in name or "account-session.js" in name for name in archive.namelist())
            archive.extractall(package)
        ctx=pw.chromium.launch_persistent_context(str(root/"profile"),headless=True,args=["--disable-extensions-except="+str(package),"--load-extension="+str(package),"--no-proxy-server"],**config)
        requests=[]
        ctx.on("request",lambda r:requests.append(r.url) if r.url.startswith(("http://","https://")) else None)
        ctx.route("http://**/*",lambda r:r.abort());ctx.route("https://**/*",lambda r:r.abort())
        try:
            page=ctx.new_page()
            page.goto("chrome-extension://"+d["extensionId"]+"/desktop.html")
            expect(page.get_by_role("heading",name="Welcome to your workspace")).to_be_visible()
            assert page.evaluate("()=>chrome.runtime.id")==d["extensionId"]
            assert page.evaluate("(p)=>chrome.identity.getRedirectURL(p)",d["redirectPath"])==d["redirectUri"]
            manifest=page.evaluate("()=>chrome.runtime.getManifest()")
            assert set(manifest["permissions"])=={"storage","identity","alarms"}
            assert "externally_connectable" not in manifest and "content_scripts" not in manifest
            entry=page.get_by_role("region",name="Welcome to Superior MI")
            expect(entry.get_by_text("Staging account service is not activated yet. Local access is available.")).to_be_visible()
            entry.get_by_role("button",name="Sign in").click()
            expect(entry.get_by_text("Staging account service is not activated yet. Local access is available.")).to_be_visible()
            entry.get_by_role("button",name="Continue locally").click()
            expect(page.get_by_role("button",name="Start menu")).to_be_visible()
            assert not requests,requests
            assert page.evaluate("async()=>Object.keys(await chrome.storage.session.get(null)).length")==0
            print("PASS assembled account staging desktop, exact callback, closed activation gate and local access")
        finally:ctx.close()

def qualify_controlled_account_desktop(pw,config):
    """No live credential, no external DNS or network. The test artifact is
    separately assembled with an enabled preflight, not a fake login."""
    d=json.loads((ROOT/"qualification/personal-desktop-binding.json").read_text())
    with TemporaryDirectory(prefix="smi-controlled-account-desktop-") as directory:
        root=Path(directory);package=root/"extension";package.mkdir()
        with ZipFile(ROOT/"dist/superior-mi-desktop-account-test.zip") as archive:
            assert not any("fixture" in name or "installation-proof" in name or "account-session.js" in name for name in archive.namelist())
            archive.extractall(package)
        ctx=pw.chromium.launch_persistent_context(str(root/"profile"),headless=True,args=["--disable-extensions-except="+str(package),"--load-extension="+str(package),"--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND"],**config)
        ctx.set_offline(True)
        ctx.route("http://**/*",lambda r:r.abort());ctx.route("https://**/*",lambda r:r.abort())
        try:
            page=ctx.new_page()
            page.goto("chrome-extension://"+d["extensionId"]+"/desktop.html")
            entry=page.get_by_role("region",name="Welcome to Superior MI")
            expect(entry.get_by_role("heading",name="Welcome to your workspace")).to_be_visible()
            assert page.evaluate("()=>chrome.runtime.id")==d["extensionId"]
            assert page.evaluate("(p)=>chrome.identity.getRedirectURL(p)",d["redirectPath"])==d["redirectUri"]
            assert page.evaluate("()=>chrome.runtime.getManifest().version")=="0.16.5"
            assert page.evaluate("async()=>{const r=await chrome.runtime.sendMessage({channel:'smi.personal-account.v1',op:'status'});return r.notice}")=="idle"
            expect(entry.get_by_role("button",name="Sign out")).to_have_count(0)
            expect(entry.get_by_role("checkbox",name="Remember this browser (up to 7 days)")).not_to_be_checked()
            entry.get_by_role("button",name="Sign in").click()
            expect(page.get_by_role("heading",name="Account workspace locked")).to_be_visible(timeout=15000)
            expect(page.get_by_text("Account verification unavailable. No account workspace opened.")).to_be_visible(timeout=15000)
            assert page.evaluate("async()=>Object.keys(await chrome.storage.session.get(null)).length")==0
            page.get_by_role("button",name="Open local workspace").click()
            expect(page.get_by_role("heading",name="Welcome to your workspace")).to_be_visible(timeout=15000)
            page.get_by_role("button",name="Continue locally").click()
            expect(page.get_by_role("button",name="Start menu")).to_be_visible()
            print("PASS controlled account desktop denies offline verification, locks account workspace, explicit local fallback")
        finally:ctx.close()
