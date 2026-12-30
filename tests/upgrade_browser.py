"""Real unpacked-extension upgrade in a disposable Chromium profile.

Usage: python3 tests/upgrade_browser.py PATH_TO_QUALIFIED_BASELINE_DIST
The current dist is built separately. The extension's unpacked path and
browser profile stay fixed while the browser is stopped and files replaced.
"""
import hashlib
import json
import os
import shutil
import sys
from pathlib import Path, PurePosixPath
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
BASELINE_VERSION = "0.12.0"
KEYS = ["smi.framework.v2", "smi.connections.installation.v1", "smi.framework.recovery.v1"]
BOUNDS = {"w": 780, "h": 502}


def extract(dist, target):
    receipt = json.loads((dist / "development-receipt.json").read_text())
    archive = dist / "superior-mi-desktop-development.zip"
    assert receipt["package"] == archive.name
    assert hashlib.sha256(archive.read_bytes()).hexdigest() == receipt["sha256"]
    target.mkdir()
    with ZipFile(archive) as z:
        assert z.testzip() is None
        for name in z.namelist():
            path = PurePosixPath(name)
            assert not path.is_absolute() and ".." not in path.parts
        z.extractall(target)
    manifest = json.loads((target / "manifest.json").read_text())
    assert manifest["version"] == receipt["version"]
    assert manifest["permissions"] == ["storage"]
    return manifest["version"]


def request(page, kind, **kwargs):
    result = page.evaluate("""m=>chrome.runtime.sendMessage({channel:'smi.framework.v2',workspaceEpoch:'local-v1',...m})""", {"type": kind, **kwargs})
    assert result["ok"], (kind, result.get("message"))
    return result


def snapshot(page):
    return page.evaluate("keys=>chrome.storage.local.get(keys)", KEYS)


def qualify_upgrade(baseline_dist):
    with TemporaryDirectory() as directory, sync_playwright() as pw:
        tmp = Path(directory)
        package = tmp / "extension"
        assert extract(baseline_dist, package) == BASELINE_VERSION
        extid = "".join(chr(ord("a") + int(c, 16)) for c in hashlib.sha256(str(package).encode()).hexdigest()[:32])
        origin = f"chrome-extension://{extid}"
        executable = os.getenv("SMI_CHROMIUM")
        config = {"executable_path": executable} if executable else {"channel": "chromium"}
        network, errors = [], []

        def launch(profile):
            context = pw.chromium.launch_persistent_context(str(profile), headless=True, viewport={"width": 780, "height": 570},
                args=["--disable-extensions-except=" + str(package), "--load-extension=" + str(package), "--no-proxy-server"], **config)
            context.set_default_timeout(12000)
            context.on("request", lambda r: network.append(r.url) if r.url.startswith(("http://", "https://")) else None)
            context.route("http://**/*", lambda r: r.abort())
            context.route("https://**/*", lambda r: r.abort())
            return context

        def open_page(context, path="popup.html"):
            page = context.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(origin + "/" + path)
            return page

        profile = tmp / "profile-a"
        baseline = launch(profile)
        try:
            page = open_page(baseline)
            expect(page.get_by_role("region", name="Welcome to Superior MI")).to_be_visible()
            page.get_by_role("button", name="Continue locally").click()
            expect(page.get_by_role("main", name="Desktop workspace")).to_be_visible()
            assert page.evaluate("chrome.runtime.getManifest().version") == BASELINE_VERSION
            assert page.evaluate("chrome.runtime.id") == extid
            request(page, "installation", id="lab", install=True)
            request(page, "window", desktopId="main", action={"type": "open", "id": "lab"}, bounds=BOUNDS)
            request(page, "app.data", id="lab", value={"label": "Upgrade retained value"})
            request(page, "service.probe", app="lab")
            request(page, "theme", patch={"preset": "frost"})
            request(page, "theme", patch={"text": 125})
            request(page, "theme.save", name="Upgrade theme")
            request(page, "settings.display", patch={"desktopIcons": "compact", "taskbar": "icons", "clock": "12h"})
            request(page, "profile.save", desktopId="main", name="Upgrade layout")
            created = request(page, "desktop.create", desktopId="main", name="Upgrade alternate")
            alternate = created["state"]["desktops"]["active"]["id"]
            request(page, "window", desktopId=alternate, action={"type": "open", "id": "system"}, bounds=BOUNDS)
            request(page, "desktop.switch", desktopId=alternate, id="main")
            request(page, "activation", id="lab", enabled=False)
            request(page, "session.pause")
            expect(page.get_by_role("region", name="Paused workspace")).to_be_visible()
            before = snapshot(page)
            assert before[KEYS[0]]["session"]["paused"]
            assert before[KEYS[0]]["appData"]["lab"]["value"]["label"] == "Upgrade retained value"
            assert "lab" in before[KEYS[0]]["disabled"]
            assert before[KEYS[0]]["desktops"]["inactive"][0]["id"] == alternate
            assert before[KEYS[0]]["notices"]
        finally:
            baseline.close()

        # Snapshot a closed, disposable local-only profile. Never restore
        # account credentials or point older writers at migrated records.
        backup = tmp / "pre-upgrade"
        shutil.copytree(profile, backup, symlinks=True)

        # Do not uninstall: stop Chromium, replace unpacked source in place,
        # and launch the exact same path/profile with the candidate version.
        shutil.rmtree(package)
        current_version = extract(ROOT / "dist", package)
        assert current_version != BASELINE_VERSION
        upgraded = launch(profile)
        try:
            popup, full = open_page(upgraded), open_page(upgraded, "desktop.html")
            for page in (popup, full):
                expect(page.get_by_role("region", name="Paused workspace")).to_be_visible()
                assert page.evaluate("chrome.runtime.getManifest().version") == current_version
                assert page.evaluate("chrome.runtime.id") == extid
                assert snapshot(page) == before, "Upgrade changed durable state before any user mutation"
            popup.get_by_role("button", name="Resume workspace").click()
            for page in (popup, full):
                expect(page.get_by_role("main", name="Desktop workspace")).to_be_visible()
                expect(page.locator("#desktop-app")).to_have_attribute("data-taskbar", "icons")
                expect(page.locator("#desktop-app")).to_have_attribute("data-clock", "12h")
                expect(page.get_by_role("navigation", name="Desktop shortcuts").get_by_role("button", name="Open Window Lab")).to_have_count(0)
            request(full, "activation", id="lab", enabled=True)
            request(full, "window", desktopId="main", action={"type": "open", "id": "lab"}, bounds=BOUNDS)
            for page in (popup, full):
                expect(page.get_by_role("region", name="Window Lab").get_by_role("textbox", name="Persistent test value")).to_have_value("Upgrade retained value")
            request(full, "desktop.switch", desktopId="main", id=alternate)
            for page in (popup, full):
                expect(page.get_by_role("combobox", name="Virtual desktop")).to_have_value(alternate)
                expect(page.get_by_role("region", name="System")).to_be_visible()
            assert snapshot(full)[KEYS[1]] == before[KEYS[1]]
            print(f"PASS qualified {BASELINE_VERSION} -> {current_version} in-place upgrade preserves profile, installation identity, pause, settings, disabled app data, layouts, notices and cross-view continuity")
        finally:
            upgraded.close()

        shutil.rmtree(package)
        assert extract(baseline_dist, package) == BASELINE_VERSION
        restored = launch(backup)
        try:
            page = open_page(restored)
            expect(page.get_by_role("region", name="Paused workspace")).to_be_visible()
            assert page.evaluate("chrome.runtime.id") == extid
            assert page.evaluate("chrome.runtime.getManifest().version") == BASELINE_VERSION
            assert snapshot(page) == before, "The pre-upgrade profile was not restored intact"
            page.get_by_role("button", name="Resume workspace").click()
            expect(page.get_by_role("main", name="Desktop workspace")).to_be_visible()
            request(page, "activation", id="lab", enabled=True)
            request(page, "window", desktopId="main", action={"type": "open", "id": "lab"}, bounds=BOUNDS)
            expect(page.get_by_role("region", name="Window Lab").get_by_role("textbox", name="Persistent test value")).to_have_value("Upgrade retained value")
            print("PASS local-only rollback from closed pre-upgrade profile, same extension, paused state and usable saved app data")
        finally:
            restored.close()

        shutil.rmtree(package)
        assert extract(ROOT / "dist", package) == current_version
        isolated = launch(tmp / "profile-b")
        try:
            page = open_page(isolated)
            expect(page.get_by_role("region", name="Welcome to Superior MI")).to_be_visible()
            independent = snapshot(page)
            assert independent[KEYS[1]]["id"] != before[KEYS[1]]["id"]
            assert independent[KEYS[0]]["appData"] == {}
            assert independent[KEYS[0]]["profiles"] == []
            assert "lab" not in independent[KEYS[0]]["installed"]
            assert independent[KEYS[0]]["session"]["entryRequired"]
            assert page.evaluate("chrome.runtime.id") == extid
            print("PASS separate normal browser profile has an independent local installation and workspace")
        finally:
            isolated.close()
        assert not network, network
        assert not errors, errors


if __name__ == "__main__":
    qualify_upgrade(Path(sys.argv[1]).resolve())
