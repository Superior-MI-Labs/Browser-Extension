"""Inspect the explicit staging fixture in real MV3; never authenticate/network."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import expect

ROOT=Path(__file__).resolve().parents[1]
ISSUER="https://organic-school-43-staging.authkit.app"
GATEWAY="https://superior-mi-rebuild-qualification.onrender.com"
def qualify_staging_fixture(pw,config):
    binding=json.loads((ROOT/"qualification/staging-binding.json").read_text())
    with TemporaryDirectory(prefix="smi-staging-fixture-") as directory:
        root=Path(directory);package=root/"extension";package.mkdir()
        with ZipFile(ROOT/"dist/superior-mi-staging-qualification.zip") as archive:
            assert set(archive.namelist())=={"manifest.json","background.js","fixture.html","fixture.css","fixture.js","oauth-core.js","oauth-transaction.js","rebuild-account-check.js"}
            archive.extractall(package)
        args=["--disable-extensions-except="+str(package),"--load-extension="+str(package),"--no-proxy-server"]
        ctx=pw.chromium.launch_persistent_context(str(root/"profile"),headless=True,args=args,**config)
        network=[];errors=[]
        ctx.on("request",lambda r:network.append(r.url) if r.url.startswith(("http://","https://")) else None)
        ctx.route("http://**/*",lambda r:r.abort())
        ctx.route("https://**/*",lambda r:r.abort())
        try:
            page=ctx.new_page();page.on("pageerror",lambda e:errors.append(str(e)))
            page.goto("chrome-extension://"+binding["extensionId"]+"/fixture.html")
            expect(page.get_by_role("status")).to_contain_text("Ready locally")
            assert page.evaluate("()=>chrome.runtime.id")==binding["extensionId"]
            assert page.evaluate("(path)=>chrome.identity.getRedirectURL(path)",binding["redirectPath"])==binding["redirectUri"]
            manifest=page.evaluate("()=>chrome.runtime.getManifest()")
            assert manifest["permissions"]==["identity"]
            assert set(manifest["host_permissions"])=={ISSUER+"/*",GATEWAY+"/*"}
            assert manifest["incognito"]=="not_allowed"
            assert manifest["content_security_policy"]["extension_pages"]=="script-src 'self'; object-src 'none'; connect-src "+ISSUER+" "+GATEWAY
            assert "default_popup" not in manifest["action"]
            assert manifest["background"]=={"service_worker":"background.js"}
            assert not any(k in manifest for k in ("optional_permissions","optional_host_permissions","content_scripts","externally_connectable","update_url"))
            assert page.evaluate("()=>typeof navigator.locks?.request==='function'")
            expect(page.get_by_role("button",name="Run account qualification")).to_be_disabled()
            page.get_by_label("Assigned account case").select_option("a")
            expect(page.get_by_role("button",name="Run account qualification")).to_be_enabled()
            # Do not click the auth button; no external requests on startup or case choice.
            expect(page.get_by_role("button",name="Cancel")).to_be_disabled()
            assert not network,network
            assert not errors,errors
            print("PASS separate staging fixture actual callback, exact identity/host permissions, idle/no network and explicit case selection; no live sign-in")
        finally:ctx.close()
