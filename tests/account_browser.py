"""Real MV3 session-storage/worker-lifecycle qualification of the offline candidate.

The temporary extension contains only synthetic authentication and fixed test
operations. It is never built into the distributable extension or installed in
the operator's profile. No provider credentials or network calls are used.
"""
import json
import shutil
import time
from pathlib import Path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
TOKEN = "fixture.header.signature"
KEY = "smi.account.session.v1"
FAULTS = "qualification.faults"
VERIFY_COUNT = "qualification.verify-count"
WORKER = """
import {registerAccountInstallationWorker} from "./account-installation-worker.js";
const storage=chrome.storage.session;
const fixture=Object.freeze({status:"ok",authenticated:true,deviceEnrolled:false,browserBridge:"not-connected"});
const faults=async()=>(await storage.get("qualification.faults"))["qualification.faults"]??{};
registerAccountInstallationWorker({
 browser:chrome,
 storage:{
  get:key=>storage.get(key),
  set:async value=>{if((await faults()).write)throw Error("fixture write failure");await storage.set(value);},
  remove:async key=>{if((await faults()).remove)throw Error("fixture remove failure");await storage.remove(key);}
 },
 provider:{
  authenticate:async()=>({accessToken:"fixture.header.signature",expiresAt:Date.now()+300000,result:fixture}),
  verify:async()=>{
   const key="qualification.verify-count",count=(await storage.get(key))[key]??0;
   await storage.set({[key]:count+1});
   return (await faults()).deny?{...fixture,authenticated:false}:fixture;
  }
 }
});
"""


def _call(page, op, *, success=True):
    receipt = page.evaluate("(op)=>chrome.runtime.sendMessage({op})", op)
    assert receipt["ok"] is success, (op, receipt)
    assert TOKEN not in json.dumps(receipt)
    if success:
        assert receipt["state"]["remoteAccess"] is False
        assert receipt["state"]["deviceEnrolled"] is False
    return receipt


def _stored(page, key):
    return page.evaluate("async key=>(await chrome.storage.session.get(key))[key]??null", key)


def _faults(page, value):
    page.evaluate("([key,value])=>chrome.storage.session.set({[key]:value})", [FAULTS, value])


def _restart_worker(ctx, page, script_url):
    """Stop only the disposable extension worker, keeping its browser alive."""
    cdp = ctx.new_cdp_session(page)
    versions = {}
    cdp.on("ServiceWorker.workerVersionUpdated",
           lambda event: versions.update({v["versionId"]: v for v in event["versions"]}))
    try:
        cdp.send("ServiceWorker.enable")
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            current = next((v for v in versions.values()
                            if v.get("scriptURL") == script_url and v.get("runningStatus") == "running"), None)
            if current:
                break
            page.wait_for_timeout(50)
        else:
            raise AssertionError("No running qualification service worker version")
        cdp.send("ServiceWorker.stopWorker", {"versionId": current["versionId"]})
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            if versions.get(current["versionId"], {}).get("runningStatus") == "stopped":
                return
            page.wait_for_timeout(50)
        raise AssertionError("Qualification service worker did not stop")
    finally:
        cdp.detach()


def qualify_account_session(pw, config):
    with TemporaryDirectory(prefix="smi-account-fixture-") as directory:
        root = Path(directory)
        package = root / "extension"
        package.mkdir()
        binding = json.loads((ROOT / "qualification/staging-binding.json").read_text())
        manifest = {"manifest_version": 3, "name": "SMI isolated account qualification",
                    "version": "0.0.0", "permissions": ["storage", "alarms", "identity"],
                    "key": binding["publicKey"],
                    "incognito": "not_allowed",
                    "content_security_policy": {"extension_pages": "script-src 'self'; object-src 'none'; connect-src 'none'"},
                    "background": {"service_worker": "worker.js", "type": "module"}}
        (package / "manifest.json").write_text(json.dumps(manifest))
        (package / "fixture.html").write_text("<!doctype html><title>Isolated account qualification</title>")
        (package / "worker.js").write_text(WORKER)
        for module in ("account-session.js", "session-core.js", "personal-session.js", "account-installation-worker.js",
                       "installation-proof.js", "installation-store.js", "installation-qualification.js"):
            shutil.copyfile(ROOT / "qualification" / module, package / module)
        extid = binding["extensionId"]
        origin = f"chrome-extension://{extid}"
        args = ["--disable-extensions-except=" + str(package), "--load-extension=" + str(package), "--no-proxy-server"]
        network = []

        def launch(profile="profile-a"):
            ctx = pw.chromium.launch_persistent_context(str(root / profile), headless=True, args=args, **config)
            ctx.on("request", lambda r: network.append(r.url) if r.url.startswith(("http://", "https://")) else None)
            ctx.route("http://**/*", lambda r: r.abort())
            ctx.route("https://**/*", lambda r: r.abort())
            return ctx

        ctx = launch()
        try:
            a, b = ctx.new_page(), ctx.new_page()
            a.goto(origin + "/fixture.html")
            b.goto(origin + "/fixture.html")
            # The actual browser must derive the registered candidate callback from
            # its own runtime ID, not a simulated ID or legacy package path.
            assert a.evaluate("()=>chrome.runtime.id") == extid
            assert a.evaluate("(path)=>chrome.identity.getRedirectURL(path)", binding["redirectPath"]) == binding["redirectUri"]
            # Local key possession is independent of account sign-in and visible
            # to both views without projecting the key or asserting enrollment.
            assert _call(a, "installationStatus")["state"]["status"] == "not-prepared"
            prepared = _call(a, "prepareInstallation")
            assert prepared["state"] == {"status": "prepared", "remoteAccess": False, "deviceEnrolled": False}
            assert _call(b, "installationStatus") == prepared
            assert _call(a, "status")["state"]["status"] == "signed-out"
            signed = _call(a, "signIn")
            assert signed["state"]["status"] == "signed-in"
            assert _call(b, "status") == signed
            assert _stored(a, KEY)["accessToken"] == TOKEN
            # Two distinct browser profiles, not two tabs or an incognito
            # window. Same extension ID must NOT mean shared account storage.
            other = launch("profile-b")
            try:
                separate = other.new_page()
                separate.goto(origin + "/fixture.html")
                assert separate.evaluate("()=>chrome.runtime.id") == extid
                assert separate.evaluate("(path)=>chrome.identity.getRedirectURL(path)", binding["redirectPath"]) == binding["redirectUri"]
                assert _call(separate, "status")["state"]["status"] == "signed-out"
                assert _stored(separate, KEY) is None
                assert _call(separate, "installationStatus")["state"]["status"] == "not-prepared"
                assert _call(separate, "signIn")["state"]["status"] == "signed-in"
                _call(separate, "signOut")
                assert _stored(separate, KEY) is None
                assert _stored(a, KEY)["accessToken"] == TOKEN
                assert _call(a, "status")["state"]["status"] == "signed-in"
                print("PASS exact rebuild qualification callback and separate-profile synthetic session isolation")
            finally:
                other.close()
            assert a.evaluate("async()=>!!(await chrome.alarms.get('fixture-expiry'))")
            # Browser keeps chrome.storage.session, the worker loses memory.
            _restart_worker(ctx, a, origin + "/worker.js")
            restarted = _call(a, "status")
            assert restarted["incarnation"] != signed["incarnation"]
            assert restarted["state"]["status"] == "verification-required"
            assert restarted["state"]["verifiedAt"] is None
            assert _call(b, "installationStatus")["state"]["status"] == "prepared"
            assert _stored(b, KEY)["accessToken"] == TOKEN
            assert _stored(b, VERIFY_COUNT) is None
            assert _call(b, "status") == restarted
            assert _call(b, "recheck")["state"]["status"] == "signed-in"
            assert _stored(a, VERIFY_COUNT) == 1
            # Durable tombstone persists even if removal fails.
            _faults(a, {"remove": True})
            failed = _call(a, "signOut", success=False)
            assert _stored(b, KEY) == {"invalidated": True}
            _restart_worker(ctx, b, origin + "/worker.js")
            _faults(a, {})
            after = _call(b, "status")
            assert after["incarnation"] != failed["incarnation"]
            assert after["state"]["status"] == "signed-out"
            assert _call(a, "recheck")["state"]["status"] == "signed-out"
            assert _stored(a, KEY) is None and _stored(a, VERIFY_COUNT) == 1
            # When both writes fail, logout fails. A fresh worker must not
            # claim signed-in from the leftover credential or automatically verify.
            signed = _call(a, "signIn")
            _faults(a, {"write": True, "remove": True})
            _call(b, "signOut", success=False)
            assert _stored(a, KEY)["accessToken"] == TOKEN
            _restart_worker(ctx, a, origin + "/worker.js")
            _faults(a, {"deny": True})
            after = _call(a, "status")
            assert after["incarnation"] != signed["incarnation"]
            assert after["state"]["status"] == "verification-required"
            assert _stored(b, VERIFY_COUNT) == 1
            _call(b, "recheck", success=False)
            assert _stored(a, VERIFY_COUNT) == 2
            assert _stored(a, KEY) is None
            assert _call(a, "status")["state"]["status"] == "signed-out"
            _faults(a, {})
            assert _call(a, "signIn")["state"]["status"] == "signed-in"
            assert not network, network
        finally:
            ctx.close()
        # Closing/reopening the actual browser must clear session storage.
        reopened = launch()
        try:
            page = reopened.new_page()
            page.goto(origin + "/fixture.html")
            assert _stored(page, KEY) is None
            assert _call(page, "status")["state"]["status"] == "signed-out"
            assert _stored(page, VERIFY_COUNT) is None
            assert _call(page, "installationStatus")["state"]["status"] == "prepared"
            assert not network, network
        finally:
            reopened.close()
        print("PASS isolated account candidate: real session storage, alarm, worker stop/restart, two views, invalidation, failure/recovery, browser restart; independent local installation readiness")
