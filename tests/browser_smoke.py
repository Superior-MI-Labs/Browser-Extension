"""Real Chromium qualification against built artifacts; public URLs served from the local build."""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib, json, zipfile
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
DIST=ROOT/"dist"
SITE="https://superior-mi-labs.github.io/Browser-Extension/"
def extract(path,dest):
    with zipfile.ZipFile(path) as archive: archive.extractall(dest)
def run():
    release=json.loads((DIST/"release.json").read_text())
    archive=DIST/release["package"]
    assert hashlib.sha256(archive.read_bytes()).hexdigest()==release["sha256"]
    with TemporaryDirectory() as work, sync_playwright() as pw:
        work=Path(work)
        extract(archive,work)
        a,b=work/"adapter-a",work/"adapter-b"
        extract(DIST/"sdk/example-adapter-a.zip",a)
        extract(DIST/"sdk/example-adapter-b.zip",b)
        paths=",".join(str(x) for x in (work/"extension",a,b))
        ctx=pw.chromium.launch_persistent_context(str(work/"profile"),channel="chromium",headless=True,args=["--disable-extensions-except="+paths,"--load-extension="+paths])
        try:
            ctx.set_default_timeout(12000)
            workers={}
            import time
            until=time.monotonic()+15
            while time.monotonic()<until:
                workers={w.url.rsplit("/",1)[-1]:w.url.split("/")[2] for w in ctx.service_workers if w.url.startswith("chrome-extension://")}
                if {"worker.js","adapter-a-worker.js","adapter-b-worker.js"}<=workers.keys():break
                ctx.pages[0].wait_for_timeout(150)
            assert {"worker.js","adapter-a-worker.js","adapter-b-worker.js"}<=workers.keys(),workers
            bridge=workers["worker.js"]
            errors=[]
            def page():
                pg=ctx.new_page()
                pg.on("pageerror",lambda e: errors.append(str(e)))
                return pg
            def serve(route):
                path=route.request.url.removeprefix(SITE).split("?",1)[0]
                f=DIST/path
                if f.is_file() and f.resolve().is_relative_to(DIST.resolve()):route.fulfill(path=f)
                else:route.fulfill(status=404,body="not found")
            ctx.route(SITE+"**",serve)
            popup=page();popup.goto("chrome-extension://"+bridge+"/popup.html")
            expect(popup.locator("#mode")).to_have_text("v"+release["version"])
            popup.get_by_role("button",name="Connections",exact=True).click()
            expect(popup.locator("#extension-id")).to_have_value(bridge)
            popup.locator("#echo").fill("internal relay")
            popup.locator("#send").click()
            expect(popup.locator("#result")).to_contain_text("internal relay")
            print("Popup and internal relay PASS",flush=True)
            alpha,beta=page(),page()
            for pg,role in ((alpha,"alpha"),(beta,"beta")):
                pg.goto(SITE+"bridge-lab/"+role+".html")
                pg.locator("#id").fill(bridge);pg.locator("#connect").click()
                expect(pg.locator("#status")).to_contain_text("Waiting for approval")
            for name in ("Lab Alpha","Lab Beta"):
                item=popup.locator("#lab-endpoints .item").filter(has_text=name)
                expect(item).to_contain_text("Text statistics")
                item.get_by_role("button",name="Approve selected").click()
                expect(item.get_by_role("button",name="Disconnect")).to_be_visible()
            alpha.locator("#message").fill("Hello world")
            alpha.locator("#capability").select_option("text.stats");alpha.locator("#send").click()
            expect(alpha.locator("#result")).to_contain_text('"characters": 11')
            beta.locator("#message").fill("reverse message")
            beta.locator("#capability").select_option("echo");beta.locator("#send").click()
            expect(beta.locator("#result")).to_have_text("reverse message")
            print("External web lab, both directions, structured result PASS",flush=True)
            adapters=[]
            for role in ("a","b"):
                eid=workers["adapter-"+role+"-worker.js"]
                pg=page();pg.goto("chrome-extension://"+eid+"/adapter.html")
                expect(pg.locator("#own")).to_have_value(eid)
                pg.locator("#bridge").fill(bridge)
                pg.locator("#connect").click()
                expect(pg.locator("#status")).to_have_text("Disconnected")
                popup.locator("#adapter-name").fill("Test "+role)
                popup.locator("#adapter-id").fill(eid);popup.get_by_role("button",name="Register adapter").click()
                item=popup.locator("#lab-endpoints .item").filter(has_text="Test "+role)
                expect(item).to_contain_text(eid)
                pg.locator("#connect").click()
                expect(pg.locator("#status")).to_contain_text("Waiting for approval")
                expect(item).to_contain_text("Text statistics")
                item.get_by_role("button",name="Approve selected").click()
                expect(pg.locator("#status")).to_have_text("Approved · 0 linked peer(s)")
                adapters.append((pg,eid,item))
            pa,ea,ia=adapters[0];pb,eb,ib=adapters[1]
            expect(pa.locator("#send")).to_be_disabled()
            expect(pb.locator("#send")).to_be_disabled()
            popup.locator("#link-from").select_option("ext-"+ea);popup.locator("#link-to").select_option("ext-"+eb)
            popup.locator("#link-create").click()
            expect(pa.locator("#peer")).to_have_value("ext-"+eb)
            expect(pb.locator("#peer")).to_have_value("ext-"+ea)
            pa.locator("#message").fill("adapter message");pa.locator("#send").click()
            expect(pa.locator("#result")).to_contain_text("adapter message")
            pb.locator("#message").fill("adapter reverse");pb.locator("#send").click()
            expect(pb.locator("#result")).to_contain_text("adapter reverse")
            popup.get_by_role("button",name="Unlink",exact=True).click()
            expect(pa.locator("#send")).to_be_disabled()
            expect(pb.locator("#send")).to_be_disabled()
            ib.get_by_role("button",name="Remove",exact=True).click()
            expect(pb.locator("#status")).to_have_text("Disconnected")
            print("Adapter registration, denied unregistered connection, explicit links, bidirectional relay and revocation PASS",flush=True)
            assert not errors,errors
        finally:ctx.close()
if __name__=="__main__":run()
