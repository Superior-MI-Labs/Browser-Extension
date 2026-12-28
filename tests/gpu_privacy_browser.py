"""Qualify browser-enforced script restriction in a disposable Chromium profile.

This is a benign control test, NOT a GPUScope implementation or GPU leakage
measurement. Never install it in a real browser profile or package it in the
desktop. No account, external sites, telemetry, GPU probes or persistent user
settings are involved.
"""
import hashlib
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright

TRUSTED = "http://127.0.0.1:18461"
OTHER = "http://localhost:18462"
PAGE = """<!doctype html><title>Local privacy control</title>
<p id="marker">script did not run</p>
<script>document.querySelector('#marker').textContent='script ran';</script>"""
CONTAINER = PAGE + '<iframe title="Other origin" src="' + OTHER + '/page"></iframe>'

def qualify(pw, root):
    package = root / "fixture"
    package.mkdir()
    (package / "manifest.json").write_text(json.dumps({
        "manifest_version": 3,
        "name": "Superior MI disposable privacy-control fixture",
        "version": "0.0.1",
        "permissions": ["contentSettings"],
        "action": {"default_popup": "control.html"}
    }))
    (package / "control.html").write_text("<!doctype html><title>Disposable control</title>")
    extid = ''.join(chr(ord('a') + int(c, 16)) for c in
                    hashlib.sha256(str(package).encode()).hexdigest()[:32])
    config = {"executable_path": os.environ["SMI_CHROMIUM"]} if os.getenv("SMI_CHROMIUM") else {"channel": "chromium"}

    def launch():
        ctx = pw.chromium.launch_persistent_context(
            str(root / "profile"), headless=True, **config,
            args=["--disable-extensions-except=" + str(package),
                  "--load-extension=" + str(package), "--no-proxy-server",
                  "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost"])
        ctx.set_default_timeout(12000)
        def local_only(route):
            url = route.request.url
            if url in (TRUSTED + "/page", OTHER + "/page"):
                route.fulfill(status=200, content_type="text/html", body=PAGE)
            elif url == TRUSTED + "/frame":
                route.fulfill(status=200, content_type="text/html", body=CONTAINER)
            else:
                route.abort()
        ctx.route("http://**/*", local_only)
        ctx.route("https://**/*", local_only)
        control = ctx.new_page()
        control.goto("chrome-extension://" + extid + "/control.html")
        assert control.evaluate("()=>!!chrome.contentSettings?.javascript")
        return ctx, control

    def setting(control, url):
        return control.evaluate("async url=>(await chrome.contentSettings.javascript.get({primaryUrl:url})).setting", url)

    def set_rule(control, pattern, value):
        control.evaluate("""async ([pattern, value])=>chrome.contentSettings.javascript.set({
            primaryPattern:pattern,setting:value,scope:'regular'
        })""", [pattern, value])

    def assert_page(ctx, url, runs, frame=False):
        p = ctx.new_page()
        try:
            p.goto(url)
            expected = "script ran" if runs else "script did not run"
            expect(p.locator("#marker")).to_have_text(expected)
            if frame:
                # Strict mode must also stop the benign script in this
                # cross-origin frame. Exceptions cover a top-level document,
                # so never misrepresent an allowed page as isolated.
                expect(p.frame_locator("iframe").locator("#marker")).to_have_text(expected)
        finally:
            p.close()

    ctx, control = launch()
    try:
        # Establish a positive control before claiming an execution denial.
        assert setting(control, TRUSTED) == "allow"
        assert setting(control, OTHER) == "allow"
        assert_page(ctx, TRUSTED + "/frame", True, frame=True)
        assert_page(ctx, OTHER + "/page", True)
        set_rule(control, "<all_urls>", "block")
        assert setting(control, TRUSTED) == setting(control, OTHER) == "block"
        assert_page(ctx, TRUSTED + "/frame", False, frame=True)
        assert_page(ctx, OTHER + "/page", False)
        # Exceptions restore execution, and therefore remove this protection
        # for the entire allowed top-level site, including its embedded code.
        set_rule(control, "http://127.0.0.1:18461/*", "allow")
        assert setting(control, TRUSTED) == "allow"
        assert setting(control, OTHER) == "block"
        assert_page(ctx, TRUSTED + "/frame", True, frame=True)
        assert_page(ctx, OTHER + "/page", False)
        set_rule(control, "http://127.0.0.1:18461/*", "block")
        assert setting(control, TRUSTED) == "block"
        assert_page(ctx, TRUSTED + "/frame", False, frame=True)
        print("PASS isolated browser script-denial control, cross-origin frame and top-level exception limitation")
    finally:
        ctx.close()

    # Restart revealed an unconfirmed initial policy in CI. Never infer a
    # protected startup from remembered intent. Record the effective state
    # before and after a bounded observation interval. If it is not restored,
    # qualify the ability to re-establish enforcement, NOT persistence.
    ctx, control = launch()
    try:
        observed = (setting(control, TRUSTED), setting(control, OTHER))
        assert all(v in ("block", "allow") for v in observed)
        print("OBSERVED restart initial effective settings:", observed, flush=True)
        for _ in range(12):
            if observed == ("block", "block"):
                break
            control.wait_for_timeout(250)
            observed = (setting(control, TRUSTED), setting(control, OTHER))
        print("OBSERVED restart settled effective settings:", observed, flush=True)
        assert all(v in ("block", "allow") for v in observed)
        # Check actual effects against the settled state, including a restart
        # which did not retain the intended rules.
        assert_page(ctx, TRUSTED + "/frame", observed[0] == "allow", frame=True)
        assert_page(ctx, OTHER + "/page", observed[1] == "allow")
        if observed != ("block", "block"):
            print("GAP: browser rule persistence not established; protection must be reconciled and verified")
        # Remove only our own fixture rules, then re-establish strict policy.
        # This is a proof of explicit reconciliation, not protected startup.
        control.evaluate("async()=>chrome.contentSettings.javascript.clear({scope:'regular'})")
        set_rule(control, "<all_urls>", "block")
        assert setting(control, TRUSTED) == setting(control, OTHER) == "block"
        assert_page(ctx, TRUSTED + "/frame", False, frame=True)
        assert_page(ctx, OTHER + "/page", False)
        control.evaluate("async()=>chrome.contentSettings.javascript.clear({scope:'regular'})")
        assert setting(control, TRUSTED) == setting(control, OTHER) == "allow"
        assert_page(ctx, TRUSTED + "/frame", True, frame=True)
        assert_page(ctx, OTHER + "/page", True)
        print("PASS isolated browser rule reconciliation and explicit rollback; startup protection not certified")
    finally:
        ctx.close()

if __name__ == "__main__":
    with TemporaryDirectory(prefix="smi-privacy-control-") as tmp, sync_playwright() as pw:
        qualify(pw, Path(tmp))
