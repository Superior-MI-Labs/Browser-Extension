"""Real Chromium qualification against built artifacts; public URLs served from the local build."""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib, json, zipfile, os, subprocess, re, base64
from queue import Queue
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
DIST=ROOT/"dist"
SITE="https://superior-mi-labs.github.io/Browser-Extension/"
def extract(path,dest):
    with zipfile.ZipFile(path) as archive: archive.extractall(dest)
class FixtureHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        body=b"<!doctype html><title>Shield fixture</title>" if self.path=="/" else b"pixel"
        self.send_response(200)
        self.send_header("Content-Type","text/html" if self.path=="/" else "text/plain")
        self.send_header("Access-Control-Allow-Origin","*")
        self.send_header("Cache-Control","no-store")
        self.end_headers();self.wfile.write(body)
    def log_message(self,*args):pass
def qualify_scroll(popup):
    # The toolbar is now a small dashboard, not the full options workspace.
    for width,height in ((370,560),(340,320)):
        popup.set_viewport_size({"width":width,"height":height})
        expect(popup.locator("#settings")).to_be_visible()
        expect(popup.locator("#account-receipt")).to_contain_text("No completed account check")
        expect(popup.locator("#shield-status")).to_have_text("Protection off")
        assert popup.locator("#adapter-form").count()==0
        assert popup.locator("#native-read").count()==0
        assert popup.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth+2")
        popup.evaluate("()=>window.scrollTo(0,0)")
        if popup.evaluate("()=>document.scrollingElement.scrollHeight>innerHeight+2"):
            popup.mouse.move(width//2,height-30)
            for _ in range(12):
                popup.mouse.wheel(0,1000)
                popup.wait_for_timeout(40)
                if popup.evaluate("()=>scrollY+innerHeight>=document.scrollingElement.scrollHeight-2"):break
            expect(popup.locator("footer")).to_be_in_viewport()
    popup.set_viewport_size({"width":370,"height":560})
    print("Compact toolbar dashboard, account state and native scroll PASS",flush=True)

def qualify_chat_setup(ctx, page, bridge):
    # Synthetic activeTab metadata only: never visit or interact with a live chat provider.
    for service,origin in (("chatgpt","https://chatgpt.com"),("gemini","https://gemini.google.com")):
        toolbar=page()
        tab={"id":21,"url":origin+"/c/fixture?example=private","incognito":False,"title":"Synthetic title"}
        toolbar.add_init_script("if(location.protocol==='chrome-extension:'){chrome.tabs.query=async()=>["+json.dumps(tab)+"];}")
        toolbar.goto("chrome-extension://"+bridge+"/popup.html")
        expect(toolbar.locator("#chat-setup")).to_be_visible()
        expect(toolbar.locator("#chat-setup-status")).to_contain_text("detected · manual draft ready")
        assert "fixture" not in toolbar.locator("#chat-setup").inner_text()
        if service=="chatgpt":
            expect(toolbar.locator("#chat-plugin-help")).to_be_visible()
            toolbar.locator("#chat-plugin-help summary").click()
            expect(toolbar.locator("#chat-plugin-help")).to_contain_text("cannot detect whether the plugin is installed")
            toolbar.evaluate("()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__fixturePluginCopy=value}}})")
            toolbar.locator("#chat-diagnostic-copy").click()
            expect(toolbar.locator("#chat-diagnostic-feedback")).to_contain_text("Copied.")
            assert "Superior MI Hosted diagnostic" in toolbar.evaluate("()=>window.__fixturePluginCopy")
        else:
            expect(toolbar.locator("#chat-plugin-help")).to_be_hidden()
        with ctx.expect_page() as opened:
            toolbar.locator("#chat-setup-open").click()
        workspace=opened.value
        workspace.wait_for_url("chrome-extension://"+bridge+"/index.html?provider="+service+"#chat")
        expect(workspace.locator("#handoff-service")).to_have_value(service)
        expect(workspace.locator("#handoff-url")).to_have_value("")
        expect(workspace.locator("#handoff-status")).to_have_text("No chat handoff connected.")
        expect(workspace.locator("#handoff-form")).to_be_visible()
        expect(workspace.locator("#chat-delivery")).to_have_value("manual")
        expect(workspace.locator("#chat-delivery-status")).to_contain_text("Nothing is sent automatically")
        expect(workspace.locator("#chat-send")).to_be_hidden()
        expect(workspace.locator("#chat-send")).to_be_disabled()
        expect(workspace.locator("#chat-copy-primary")).to_be_disabled()
        workspace.evaluate("()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__fixtureDraftCopy=value}}})")
        workspace.locator("#chat-input").fill("Synthetic manual draft")
        workspace.locator("#chat-copy-primary").click()
        expect(workspace.locator("#chat-draft-feedback")).to_contain_text("Draft copied.")
        assert workspace.evaluate("()=>window.__fixtureDraftCopy")=="Synthetic manual draft"
        expect(workspace.locator("#chat-input")).to_have_value("Synthetic manual draft")
        expect(workspace.locator("#handoff-status")).to_have_text("No chat handoff connected.")
        workspace.locator("#chat-delivery").select_option("local")
        expect(workspace.locator("#chat-send")).to_be_visible()
        expect(workspace.locator("#chat-send")).to_be_disabled()
        expect(workspace.locator("#chat-copy-primary")).to_be_hidden()
        expect(workspace.locator("#chat-input")).to_have_value("Synthetic manual draft")
        workspace.close();toolbar.close()
    print("Contextual provider setup, no URL transfer, plugin guidance and no auto-connection PASS (synthetic tab metadata)",flush=True)

def qualify_presentation(toolbar, workspace, account):
    """Presentation checks only: clean profile, no permission or account changes."""
    evidence=ROOT/"visual-evidence"
    evidence.mkdir(exist_ok=True)
    for width, height in ((370, 560), (340, 320)):
        toolbar.set_viewport_size({"width": width, "height": height})
        toolbar.evaluate("() => window.scrollTo(0,0)")
        expect(toolbar.locator("#compose-shortcut")).to_be_in_viewport()
        expect(toolbar.locator("#account")).to_be_in_viewport()
        expect(toolbar.locator("#account-expiry")).to_be_visible()
        expect(toolbar.locator(".account-check-detail")).not_to_have_attribute("open","")
        assert toolbar.locator("#launcher").count()==0
        expect(toolbar.locator("#account-expiry")).to_contain_text("expire automatically")
        expect(toolbar.locator("#account")).to_be_enabled()
        toolbar.locator("#settings").evaluate("el=>el.blur()")
        toolbar.screenshot(path=str(evidence/f"toolbar-{width}x{height}.png"),animations="disabled",caret="hide")
        toolbar.locator("#settings").focus()
        toolbar.keyboard.press("Tab")
        toolbar.keyboard.press("Shift+Tab")
        assert toolbar.locator("#settings").evaluate("el=>getComputedStyle(el).outlineStyle") != "none"
        toolbar.emulate_media(reduced_motion="reduce")
        assert toolbar.locator("#settings").evaluate("el=>getComputedStyle(el).transitionDuration") == "0s"
    toolbar.emulate_media(reduced_motion="no-preference")
    toolbar.set_viewport_size({"width": 370, "height": 560})
    for width, height in ((1280, 800), (390, 844)):
        workspace.set_viewport_size({"width": width, "height": height})
        workspace.get_by_role("button", name="Home", exact=True).click()
        expect(workspace.locator('#nav [data-view="home"]')).to_have_attribute("aria-current", "true")
        expect(workspace.locator("#home h1")).to_have_text("Workspace")
        expect(workspace.locator("#home h1")).to_be_focused()
        assert workspace.locator("#bridge-summary").evaluate("el=>getComputedStyle(el).display")=="block"
        assert workspace.locator("#bridge-summary").evaluate("el=>el.getBoundingClientRect().top>=el.previousElementSibling.getBoundingClientRect().bottom-1")
        expect(workspace.locator("#everyday-heading")).to_be_visible()
        expect(workspace.locator("#advanced-heading")).to_be_visible()
        assert workspace.locator(".home-everyday").evaluate("el=>el.getBoundingClientRect().bottom") < workspace.locator(".home-advanced").evaluate("el=>el.getBoundingClientRect().top")
        expect(workspace.locator(".home-projects")).not_to_have_attribute("open","")
        workspace.locator(".home-projects summary").click()
        expect(workspace.locator("#launcher")).to_be_visible()
        workspace.locator(".home-projects summary").click()
        workspace.evaluate("()=>window.scrollTo(0,0)")
        assert workspace.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth+2")
        for nav_button in workspace.locator("#nav button").all():
            expect(nav_button).to_be_in_viewport()
        account.set_viewport_size({"width": width, "height": height})
        expect(account.locator("#account-session-state")).to_be_visible()
        expect(account.locator("#account-expiry")).to_contain_text("expire automatically")
        expect(account.locator(".account-permissions details")).not_to_have_attribute("open", "")
        expect(account.locator("#account-revoke")).to_be_visible()
        expect(account.locator("#account-status")).to_be_visible()
        account.get_by_text("Session and permission details",exact=True).click()
        expect(account.locator(".account-permissions details p")).to_be_visible()
        account.get_by_text("Session and permission details",exact=True).click()
        account.evaluate("()=>window.scrollTo(0,0)")
        assert account.locator("#account-check").evaluate("el=>el.getBoundingClientRect().top") < account.locator("#connect").evaluate("el=>el.getBoundingClientRect().top")
        assert account.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth+2")
        workspace.screenshot(path=str(evidence/f"workspace-{width}x{height}.png"),animations="disabled",caret="hide")
        account.screenshot(path=str(evidence/f"account-{width}x{height}.png"),animations="disabled",caret="hide")
    workspace.set_viewport_size({"width": 1000, "height": 560})
    compose_shortcut=workspace.get_by_role("button",name="AI Chat Bridge")
    compose_shortcut.focus()
    workspace.keyboard.press("Enter")
    expect(workspace.locator("#chat h1")).to_be_focused()
    expect(workspace.locator("#chat-input")).to_be_enabled()
    expect(workspace.locator("#chat-send")).to_be_disabled()
    expect(workspace.locator("#chat-status")).to_have_text("Not connected")
    expect(workspace.locator("#chat-draft-copy")).to_be_disabled()
    for width, height in ((1280, 800), (390, 844)):
        workspace.set_viewport_size({"width": width, "height": height})
        assert workspace.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth+2")
        workspace.screenshot(path=str(evidence/f"composer-{width}x{height}.png"),animations="disabled",caret="hide")
    collapsed_height=workspace.locator("#chat-input").evaluate("el=>el.getBoundingClientRect().height")
    workspace.locator("#chat-input").fill("A wrapped line of synthetic text. "*35)
    assert workspace.locator("#chat-input").evaluate("el=>el.getBoundingClientRect().height")>collapsed_height
    assert workspace.locator("#chat-input").evaluate("el=>el.getBoundingClientRect().height")<=157
    workspace.locator("#chat-input").fill("Synthetic local draft")
    expect(workspace.locator("#chat-tools")).to_have_attribute("inert","")
    workspace.locator("#chat-more").click()
    expect(workspace.locator("#chat-more")).to_have_attribute("aria-expanded","true")
    expect(workspace.locator("#chat-draft-copy")).to_be_enabled()
    workspace.locator("#chat-draft-copy").click()
    expect(workspace.locator("#chat-draft-feedback")).to_have_text(re.compile(r"Draft copied|Clipboard unavailable"))
    expect(workspace.locator("#chat-input")).to_have_value("Synthetic local draft")
    expect(workspace.locator("#chat-status")).to_have_text("Not connected")
    expect(workspace.locator("#chat-send")).to_be_disabled()
    workspace.locator("#chat-draft-clear").click()
    expect(workspace.locator("#chat-input")).to_have_value("")
    expect(workspace.locator("#chat-draft-copy")).to_be_disabled()
    # Import reviewed inputs locally; neither file selection nor insertion sends.
    workspace.locator("#chat-reviewed-inputs summary").click()
    workspace.locator("#chat-review-file").set_input_files({"name":"fixture.txt","mimeType":"text/plain","buffer":b"Synthetic file context"})
    expect(workspace.locator("#chat-review-text")).to_have_value("Synthetic file context")
    expect(workspace.locator("#chat-input")).to_have_value("")
    expect(workspace.locator("#chat-send")).to_be_disabled()
    workspace.locator("#chat-review-insert").click()
    expect(workspace.locator("#chat-input")).to_have_value("Synthetic file context")
    expect(workspace.locator("#chat-review-text")).to_have_value("")
    expect(workspace.locator("#chat-send")).to_be_disabled()
    workspace.locator("#chat-draft-clear").click()
    workspace.locator("#chat-review-file").set_input_files({"name":"too-long.txt","mimeType":"text/plain","buffer":b"x"*4001})
    expect(workspace.locator("#chat-review-status")).to_contain_text("exceeds 4000")
    expect(workspace.locator("#chat-review-text")).to_have_value("")
    png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNgYGAAAAAEAAH2FzhVAAAAAElFTkSuQmCC")
    workspace.locator("#chat-image-file").set_input_files({"name":"fixture.png","mimeType":"image/png","buffer":png})
    expect(workspace.locator("#chat-image-preview")).to_be_visible()
    expect(workspace.locator("#chat-image-status")).to_contain_text("PNG ready for review")
    expect(workspace.locator("#chat-image-clear")).to_be_enabled()
    workspace.locator("#chat-image-clear").click()
    expect(workspace.locator("#chat-image-preview")).to_be_hidden()
    assert workspace.locator("#chat-image-preview").get_attribute("src") is None
    expect(workspace.locator("#chat-dictation-start")).to_be_disabled()
    workspace.locator("#chat-review-text").fill("Discard on close")
    workspace.locator("#chat-reviewed-inputs summary").click()
    expect(workspace.locator("#chat-review-text")).to_have_value("")
    workspace.locator("#chat-settings-toggle").click()
    workspace.locator("#chat-personality-toggle").click()
    expect(workspace.locator("#chat-personality-toggle")).to_have_attribute("aria-expanded","true")
    for width,height in ((1280,800),(390,844)):
        workspace.set_viewport_size({"width":width,"height":height})
        assert workspace.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth+2")
        workspace.screenshot(path=str(evidence/f"composer-settings-{width}x{height}.png"),animations="disabled",caret="hide",full_page=False)
    workspace.locator("#chat-profile-preset").select_option("lucius")
    workspace.locator("#chat-profile-load").click()
    expect(workspace.locator("#chat-profile-instructions")).to_have_value(re.compile("analytical"))
    workspace.locator("#chat-profile-instructions").fill("Synthetic saved style")
    workspace.locator("#chat-profile-save").click()
    expect(workspace.locator("#chat-profile-count")).to_have_text("(1)")
    workspace.locator("#chat-profile-instructions").fill("Temporary unsaved style")
    workspace.locator("#chat-profile-history summary").click()
    workspace.locator("#chat-profile-list button").filter(has_text="Synthetic saved style").click()
    expect(workspace.locator("#chat-profile-instructions")).to_have_value("Synthetic saved style")
    workspace.locator("#chat-profile-insert").click()
    expect(workspace.locator("#chat-input")).to_have_value("Synthetic saved style")
    expect(workspace.locator("#chat-send")).to_be_disabled()
    expect(workspace.locator("#chat-status")).to_have_text("Not connected")
    workspace.locator("#chat-profile-clear-history").click()
    expect(workspace.locator("#chat-profile-count")).to_have_text("(0)")
    if workspace.locator("#chat-voice").is_disabled():
        expect(workspace.locator("#chat-voice-preview")).to_be_disabled()
    workspace.emulate_media(reduced_motion="reduce")
    assert workspace.locator("#chat-tools").evaluate("el=>getComputedStyle(el).transitionDuration")=="0s"
    workspace.locator("#chat-profile-instructions").focus()
    workspace.keyboard.press("Escape")
    expect(workspace.locator("#chat-personality-toggle")).to_be_focused()
    expect(workspace.locator("#chat-personality")).to_have_attribute("inert","")
    workspace.keyboard.press("Escape")
    expect(workspace.locator("#chat-settings-toggle")).to_be_focused()
    workspace.keyboard.press("Escape")
    expect(workspace.locator("#chat-more")).to_be_focused()
    expect(workspace.locator("#chat-tools")).to_have_attribute("inert","")
    workspace.emulate_media(reduced_motion="no-preference")
    workspace.locator("#chat-more").click()
    workspace.locator("#chat-draft-clear").click()
    workspace.locator("#chat-more").click()
    # Fictional profiles are draft-only. Notes are deliberately separate for family and individuals.
    expect(workspace.locator("#chat-scene")).to_have_value("standard")
    expect(workspace.locator("#chat-scene-panel")).to_be_hidden()
    workspace.locator("#chat-scene").select_option("family")
    expect(workspace.locator("#chat-scene-panel")).to_be_visible()
    workspace.locator("#chat-scene-settings summary").click()
    expect(workspace.locator("#chat-scene-ratings button[aria-pressed=true]")).to_have_text("Open tone (supported content)")
    workspace.locator("#chat-scene-note").fill("Synthetic family party recap.")
    workspace.locator("#chat-scene-save").click()
    expect(workspace.locator("#chat-scene-status")).to_have_text("Continuation saved on this browser.")
    workspace.locator("#chat-scene").select_option("lucius")
    workspace.locator("#chat-scene-settings summary").click()
    expect(workspace.locator("#chat-scene-note")).to_have_value("")
    expect(workspace.locator("#chat-scene-ratings button")).to_have_count(1)
    expect(workspace.locator("#chat-scene-ratings button")).to_have_text("PG-13")
    workspace.locator("#chat-scene-note").fill("Synthetic Lucius recap.")
    workspace.locator("#chat-scene-save").click()
    workspace.locator("#chat-scene-prepare").click()
    expect(workspace.locator("#chat-input")).to_have_value(re.compile(r"FICTIONAL ROLEPLAY.*One-on-one mode: portray only Lucius.*Synthetic Lucius recap", re.S))
    expect(workspace.locator("#chat-input")).not_to_have_value(re.compile("Synthetic family party recap"))
    expect(workspace.locator("#chat-send")).to_be_disabled()
    workspace.locator("#chat-scene-prepare").click()
    expect(workspace.locator("#chat-scene-status")).to_contain_text("already contains")
    workspace.locator("#chat-input").fill("")
    workspace.locator("#chat-scene-clear").click()
    workspace.locator("#chat-scene").select_option("family")
    workspace.locator("#chat-scene-settings summary").click()
    expect(workspace.locator("#chat-scene-note")).to_have_value("Synthetic family party recap.")
    workspace.locator("#chat-scene-prepare").click()
    expect(workspace.locator("#chat-input")).to_have_value(re.compile(r"Family mode: named dialogue.*LUCIUS:.*VIRAE:.*KISHA:.*EMERSON:.*Synthetic family party recap", re.S))
    expect(workspace.locator("#chat-send")).to_be_disabled()
    expect(workspace.locator("#chat-status")).to_have_text("Not connected")
    workspace.locator("#chat-input").fill("")
    workspace.locator("#chat-scene-recap").click()
    expect(workspace.locator("#chat-input")).to_have_value(re.compile("FICTIONAL SCENE RECAP"))
    workspace.locator("#chat-input").fill("")
    workspace.locator("#chat-scene-clear").click()
    expect(workspace.locator("#chat-scene-note")).to_have_value("")
    # Inspect both sizes with only synthetic settings, no account or chat data.
    for width,height in ((1280,800),(390,844)):
        workspace.set_viewport_size({"width":width,"height":height})
        workspace.locator("#chat-scene").scroll_into_view_if_needed()
        assert workspace.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth+2")
        workspace.screenshot(path=str(evidence/f"spirits-{width}x{height}.png"),animations="disabled",caret="hide")
    workspace.locator("#chat-scene").select_option("standard")
    expect(workspace.locator("#chat-scene-panel")).to_be_hidden()
    workspace.set_viewport_size({"width": 1000, "height": 560})
    workspace.get_by_role("button",name="Home",exact=True).click()
    print("Responsive presentation, compact composer, draft-only copy/clear, local instruction history, fictional scene preparation, isolated continuation, focus and reduced motion PASS",flush=True)

def qualify_gateway_pipe(popup,pa,gp,bridge,ea,gid,ia,companion,internal=False):
    # Both real session cores, real SDK, real Chromium ports; authentication and
    # network are explicitly replaced by a synthetic trusted stdio fixture.
    if not os.environ.get("SMI_PLUGIN_SESSION_FIXTURE"):
        print("Cross-repo browser fixture skipped (set SMI_PLUGIN_SESSION_FIXTURE)",flush=True)
        return
    pa.evaluate("""async bridge=>{
        const {BridgeClient}=await import(chrome.runtime.getURL("client.js"));
        window.events=[];window.echoFixture=new BridgeClient(bridge,event=>window.events.push(event),["echo"]);
    }""",bridge)
    ia.get_by_role("button",name="Approve selected").click()
    gp.evaluate("""async ({bridge,internal})=>{
        const prefix=internal?"sdk/":"";
        const {BridgeClient}=await import(chrome.runtime.getURL(prefix+"client.js"));
        const {createEchoCompanion}=await import(chrome.runtime.getURL(prefix+"companion-session.js"));
        window.wireFrames=[];window.wireClosed=false;
        let session;
        window.wireClient=new BridgeClient(bridge,event=>session?.observe(event),[],{internal});
        session=createEchoCompanion({client:window.wireClient,send:frame=>window.wireFrames.push(frame),disconnect:()=>{window.wireClosed=true;}});
        window.wireSession=session;
    }""",{"bridge":bridge,"internal":internal})
    companion.get_by_role("button",name="Approve request-only client").click()
    gp.wait_for_function("()=>window.wireClient.registry?.approved")
    popup.locator("#link-from").select_option("internal-gateway" if internal else "ext-"+gid)
    popup.locator("#link-to").select_option("ext-"+ea)
    popup.locator("#link-create").click()
    gp.wait_for_function("target=>window.wireClient.registry?.endpoints.some(e=>e.id===target&&e.capabilities.some(c=>c.id==='echo'))",arg="ext-"+ea)
    proc=subprocess.Popen(["node",str(ROOT/"tests/fixtures/gateway-process.mjs")],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
    output=Queue()
    def read_lines():
        for line in proc.stdout:output.put(json.loads(line))
        output.put({"event":"eof"})
    Thread(target=read_lines,daemon=True).start()
    def send(**cmd):
        proc.stdin.write(json.dumps(cmd)+"\n");proc.stdin.flush()
    def read(event):
        while True:
            result=output.get(timeout=8)
            assert result["event"] not in ("eof","fixture-error"),result
            if result["event"]==event:return result
    def from_gateway(kind):
        result=read("frame")["frame"];assert result["type"]==kind,result
        gp.evaluate("frame=>window.wireSession.receiveText(JSON.stringify(frame))",result)
        return result
    def to_gateway(kind):
        gp.wait_for_function("kind=>window.wireFrames.some(f=>f.type===kind)",arg=kind)
        frame=gp.evaluate("kind=>window.wireFrames.splice(window.wireFrames.findIndex(f=>f.type===kind),1)[0]",kind)
        send(type="receive",frame=frame);return frame
    def start(id,text):
        pa.evaluate("()=>{window.events=[]}")
        send(type="echo",id=id,text=text);call=from_gateway("call")
        pa.wait_for_function("()=>window.events.some(e=>e.type==='invoke')")
        route=pa.evaluate("()=>window.events.find(e=>e.type==='invoke').route")
        return call,route
    try:
        from_gateway("offer");gp.evaluate("target=>window.wireSession.select(target)","ext-"+ea)
        ready=to_gateway("ready");assert ready["target"]=="ext-"+ea
        send(type="status");assert read("status")["status"]["echoAvailable"]
        send(type="echo",id="foreign",text="must not route",foreign=True)
        denied=read("settled");assert denied["id"]=="foreign" and denied["code"]=="denied",denied
        call,route=start("success","cross-repo browser echo")
        pa.evaluate("route=>window.echoFixture.resolve(route,{text:'cross-repo browser echo'})",route)
        result=to_gateway("result");assert result["id"]==call["id"]
        settled=read("settled");assert settled["ok"] and settled["output"]=={"text":"cross-repo browser echo"},settled
        call,route=start("cancel","cross-repo cancel")
        send(type="cancel",id="cancel");cancel=from_gateway("cancel");assert cancel["id"]==call["id"]
        settled=read("settled");assert settled["id"]=="cancel" and settled["code"]=="cancelled",settled
        pa.wait_for_function("route=>window.events.some(e=>e.type==='cancelled'&&e.route===route)",arg=route)
        # Discard late cancel acknowledgement; it cannot settle a new gateway call.
        to_gateway("error")
        call,route=start("revoke","cross-repo revoke")
        if internal:
            popup.locator("#link-list .item").filter(has_text="Integrated AI gateway",has_not_text="Built-in gateway echo").get_by_role("button",name="Unlink").click()
        else:popup.get_by_role("button",name="Unlink",exact=True).click()
        gp.wait_for_function("()=>window.wireClosed&&window.wireClient.port===null")
        to_gateway("revoked")
        settled=read("settled");assert settled["id"]=="revoke" and not settled["ok"],settled
        send(type="status");assert not read("status")["status"]["echoAvailable"]
        print("Pinned plugin gateway session to "+("integrated main extension" if internal else "packaged developer fixture")+": real Chromium handshake, echo, actor mismatch, cancel and unlink PASS (synthetic authentication/stdio)",flush=True)
    finally:
        if proc.poll() is None:
            proc.stdin.close()
            try:proc.wait(timeout=3)
            except subprocess.TimeoutExpired:proc.kill();proc.wait()
        gp.evaluate("()=>window.wireSession?.close()")

def run():
    release=json.loads((DIST/"release.json").read_text())
    archive=DIST/release["package"]
    assert hashlib.sha256(archive.read_bytes()).hexdigest()==release["sha256"]
    companion_bytes=(DIST/"sdk/local-bridge-linux.zip").read_bytes()
    with zipfile.ZipFile(archive) as packaged:
        assert packaged.read("extension/downloads/local-bridge-linux.zip")==companion_bytes
    with zipfile.ZipFile(DIST/"sdk/local-bridge-linux.zip") as companion:
        assert set(companion.namelist())=={"local-bridge-linux/host.py","local-bridge-linux/install.py","local-bridge-linux/README.md"}
        for name in ("host.py","install.py"):
            assert companion.read("local-bridge-linux/"+name)==(ROOT/"native"/name).read_bytes()
        assert companion.read("local-bridge-linux/README.md")== (ROOT/"docs/LOCAL-BRIDGE.md").read_bytes()
    with TemporaryDirectory() as work, sync_playwright() as pw, ThreadingHTTPServer(("127.0.0.1",0),FixtureHandler) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        work=Path(work)
        extract(archive,work)
        a,b=work/"adapter-a",work/"adapter-b"
        extract(DIST/"sdk/example-adapter-a.zip",a)
        extract(DIST/"sdk/example-adapter-b.zip",b)
        gateway_path=work/"gateway";extract(DIST/"sdk/gateway-companion.zip",gateway_path)
        paths=",".join(str(x) for x in (work/"extension",a,b,gateway_path))
        ctx=pw.chromium.launch_persistent_context(str(work/"profile"),channel="chromium",headless=True,args=["--disable-extensions-except="+paths,"--load-extension="+paths,"--no-proxy-server","--host-resolver-rules=MAP site.test 127.0.0.1, MAP tracker.test 127.0.0.1"])
        try:
            ctx.set_default_timeout(12000)
            workers={}
            import time
            until=time.monotonic()+15
            while time.monotonic()<until:
                workers={w.url.rsplit("/",1)[-1]:w.url.split("/")[2] for w in ctx.service_workers if w.url.startswith("chrome-extension://")}
                if {"worker.js","adapter-a-worker.js","adapter-b-worker.js","gateway-worker.js"}<=workers.keys():break
                ctx.pages[0].wait_for_timeout(150)
            assert {"worker.js","adapter-a-worker.js","adapter-b-worker.js","gateway-worker.js"}<=workers.keys(),workers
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
            landing=page();landing.goto(SITE+"index.html")
            for width,height in ((1280,800),(390,844)):
                landing.set_viewport_size({"width":width,"height":height})
                expect(landing.locator("#product-heading")).to_have_text("A workspace for your browser.")
                expect(landing.locator("#development-download")).to_have_attribute("href","superior-mi-extension.zip")
                expect(landing.get_by_role("link",name="Explore workspace preview")).to_have_attribute("href","workspace/index.html")
                expect(landing.locator(".landing-advanced")).not_to_have_attribute("open","")
                assert landing.evaluate("()=>document.scrollingElement.scrollWidth<=innerWidth+2")
            landing.close()
            # A download is an inert, matching package. It must not grant
            # nativeMessaging or launch/register a host.
            companion_preview=page();companion_preview.goto(SITE+"workspace/index.html#local")
            expect(companion_preview.locator("#native-download")).to_be_visible()
            assert companion_preview.locator("#native-download").evaluate("a=>a.href")==SITE+"sdk/local-bridge-linux.zip"
            # Chromium downloads can bypass Playwright's mocked HTTP routes.
            # Check the preview link and its fixture-served bytes without a
            # download navigation to the real published Pages site.
            assert companion_preview.locator("#native-download").get_attribute("download")=="local-bridge-linux.zip"
            digest=companion_preview.locator("#native-download").evaluate("""async a=>{
                const r=await fetch(a.href);if(!r.ok)throw Error("Missing fixture ZIP");
                return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await r.arrayBuffer())),n=>n.toString(16).padStart(2,"0")).join("");
            }""")
            assert digest==hashlib.sha256(companion_bytes).hexdigest()
            expect(companion_preview.locator("#native-enable")).to_be_disabled()
            companion_preview.close()
            local_download=page();local_download.goto("chrome-extension://"+bridge+"/index.html#local")
            expect(local_download.locator("#native-download")).to_be_visible()
            assert local_download.locator("#native-download").evaluate("a=>a.href")=="chrome-extension://"+bridge+"/downloads/local-bridge-linux.zip"
            assert not local_download.evaluate("()=>chrome.permissions.contains({permissions:['nativeMessaging']})")
            with local_download.expect_download() as download_info:
                local_download.locator("#native-download").click()
            download=download_info.value
            assert download.suggested_filename=="local-bridge-linux.zip"
            assert Path(download.path()).read_bytes()==companion_bytes
            assert not local_download.evaluate("()=>chrome.permissions.contains({permissions:['nativeMessaging']})")
            expect(local_download.locator("#native-diagnostic")).to_be_disabled()
            local_download.close()
            print("Website fixture download target and actual installed companion download byte-identical; no native permission grant PASS",flush=True)
            permissions_preview=page();permissions_preview.goto(SITE+"workspace/site-permissions.html")
            expect(permissions_preview.locator("#access-status")).to_contain_text("Website mode")
            expect(permissions_preview.locator("#grant")).to_be_disabled()
            assert permissions_preview.locator(".permission-card").count()==33
            permissions_preview.locator("#check-context").click()
            expect(permissions_preview.locator("#context-status")).to_contain_text("Current page context only")
            permissions_preview.locator("#check-storage").click()
            expect(permissions_preview.locator("#storage-status")).not_to_have_text("Not checked. Other origins’ site data is not accessible here.")
            permissions_preview.close()
            print("Website-only permission catalog and current-context observation PASS",flush=True)
            # Web-device UI uses synthetic APIs only: no real user camera,
            # microphone, clipboard, files, coordinates or hardware.
            devices=page()
            devices.add_init_script("""(() => {
                if(location.protocol!=='https:')return;
                window.showOpenFilePicker=async()=>[{getFile:async()=>new File(['Synthetic notes'],'fixture.txt',{type:'text/plain'})}];
                Object.defineProperty(navigator,'clipboard',{configurable:true,value:{readText:async()=>'Synthetic clipboard',writeText:async value=>window.__fixtureClipboard=value}});
                Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async constraints=>{
                    window.__fixtureConstraints=constraints;
                    const canvas=document.createElement('canvas');canvas.width=64;canvas.height=48;
                    const stream=canvas.captureStream(1);window.__fixtureStream=stream;return stream;
                }});
                window.__smiWebFixture=true;
            })();""")
            devices.goto(SITE+"workspace/web-capabilities.html");devices.bring_to_front()
            assert devices.evaluate("()=>window.__smiWebFixture===true")
            assert devices.locator(".permission-card").count()==15
            file_card=devices.locator(".permission-card").filter(has=devices.get_by_role("heading",name="Open text file",exact=True))
            file_card.get_by_role("button",name="Run",exact=True).evaluate("el=>el.click()")
            expect(devices.locator("#result")).to_have_text("")
            file_card.get_by_role("button",name="Run",exact=True).click()
            expect(devices.locator("#result")).to_contain_text("Synthetic notes")
            expect(devices.locator("#result")).to_contain_text("fixture.txt")
            devices.locator("#clear").click()
            expect(devices.locator("#result")).to_have_text("")
            devices.locator("#text").fill("Synthetic write")
            clipboard_card=devices.locator(".permission-card").filter(has=devices.get_by_role("heading",name="Write clipboard",exact=True))
            clipboard_card.get_by_role("button",name="Run",exact=True).click()
            expect(devices.locator("#operation-status")).to_have_text("Local operation completed.")
            assert devices.evaluate("()=>window.__fixtureClipboard")=="Synthetic write"
            devices.locator("#camera").click()
            expect(devices.locator("#media-status")).to_have_text("Camera preview active.")
            expect(devices.locator("#camera-preview")).to_be_visible()
            assert devices.evaluate("()=>window.__fixtureConstraints")=={"video":True,"audio":False}
            devices.locator("#stop-media").click()
            expect(devices.locator("#media-status")).to_have_text("Preview stopped.")
            assert devices.evaluate("()=>window.__fixtureStream.getTracks().every(t=>t.readyState==='ended')")
            devices.close()
            print("Website-only device workbench, trusted click, synthetic file/clipboard and media stop PASS (synthetic device APIs)",flush=True)
            settings=page();settings.goto("chrome-extension://"+bridge+"/site-permissions.html")
            expect(settings.locator("#access-status")).to_contain_text("not granted")
            expect(settings.locator("#inspect")).to_be_disabled()
            denied=settings.evaluate("()=>chrome.runtime.sendMessage({type:'siteSettings.inspect',origin:'https://example.com'})")
            assert "Grant" in denied.get("error",""),denied
            settings.close()
            print("Ungranted site settings rejected PASS",flush=True)
            workbench_preview=page();workbench_preview.goto(SITE+"workspace/browser-workbench.html")
            expect(workbench_preview.locator("#status")).to_contain_text("Website mode")
            expect(workbench_preview.locator("#refresh")).to_be_disabled()
            workbench_preview.close()
            workbench=page();workbench.goto("chrome-extension://"+bridge+"/browser-workbench.html")
            expect(workbench.locator("#status")).to_contain_text("not granted")
            expect(workbench.locator("#debug-status")).to_have_text("Debugger not enabled in this build.")
            denied=workbench.evaluate("()=>chrome.runtime.sendMessage({type:'workbench.list'})")
            assert "Grant" in denied.get("error",""),denied
            workbench.close()
            print("Website-only and ungranted browser workbench, default debugger disabled PASS",flush=True)
            print("Release landing page: accurate preview, narrow and wide layout, developer disclosure PASS",flush=True)
            toolbar=page();toolbar.goto("chrome-extension://"+bridge+"/popup.html")
            try:expect(toolbar.locator("#mode")).to_have_text("v"+release["version"])
            except AssertionError as error:raise AssertionError(f"Toolbar startup failed; page errors: {errors}") from error
            # Actual installed controls: a same-extension subframe must not
            # access the worker's local registry or workspace authority.
            assert toolbar.evaluate("async()=>!(await chrome.runtime.sendMessage({type:'lab.status'})).error")
            toolbar.evaluate("""()=>{const f=document.createElement('iframe');f.name='dci-denied-frame';f.src=chrome.runtime.getURL('popup.html');f.hidden=true;document.body.append(f)}""")
            toolbar.wait_for_function("()=>document.querySelector('iframe[name=dci-denied-frame]')?.contentDocument?.readyState==='complete'")
            nested=toolbar.frame(name="dci-denied-frame")
            assert nested is not None
            for command in ["state","lab.status","local.status","shield.status","chat.status","updates.status"]:
                reply=nested.evaluate("type=>chrome.runtime.sendMessage({type})",command)
                assert reply.get("error")=="Unauthorized sender",(command,reply)
            toolbar.evaluate("()=>document.querySelector('iframe[name=dci-denied-frame]').remove()")
            assert toolbar.evaluate("async()=>!(await chrome.runtime.sendMessage({type:'state'})).error")
            print("Installed DCI control boundary: same-extension subframe rejection and top-level readiness PASS",flush=True)
            qualify_scroll(toolbar)
            expect(toolbar.locator("#chat-setup")).to_be_hidden()
            qualify_chat_setup(ctx,page,bridge)
            popup=page();popup.goto("chrome-extension://"+bridge+"/index.html");popup.set_viewport_size({"width":1000,"height":560})
            account_view=page();account_view.goto("chrome-extension://"+bridge+"/gateway.html")
            qualify_presentation(toolbar,popup,account_view)
            account_view.close()
            popup.get_by_role("button",name="Home",exact=True).click()
            popup.get_by_role("button",name="Workspaces").click()
            popup.locator("#workspace-new").click()
            popup.locator("#workspace-name").fill("Research workspace")
            popup.locator("#workspace-apps").get_by_label("Nexus",exact=True).check()
            popup.locator("#workspace-apps").get_by_label("Atlas",exact=True).check()
            popup.locator("#workspace-save").click()
            expect(popup.locator("#workspace-list")).to_contain_text("Research workspace")
            expect(popup.locator("#workspace-list").get_by_role("link",name="Nexus")).to_have_attribute("href","https://superior-mi-labs.github.io/Backyard-Theorists/")
            popup.reload()
            popup.get_by_role("button",name="Home",exact=True).click()
            popup.get_by_role("button",name="Workspaces").click()
            expect(popup.locator("#workspace-list")).to_contain_text("Research workspace")
            popup.locator("#workspace-search").fill("no-match")
            expect(popup.locator("#workspace-list")).to_have_text("No matching workspaces.")
            popup.locator("#workspace-search").fill("")
            popup.locator("#workspace-list").get_by_role("button",name="Edit").click()
            popup.locator("#workspace-name").fill("Updated research")
            popup.locator("#workspace-save").click()
            expect(popup.locator("#workspace-list")).to_contain_text("Updated research")
            popup.once("dialog",lambda dialog:dialog.accept())
            popup.locator("#workspace-list").get_by_role("button",name="Remove").click()
            expect(popup.locator("#workspace-list")).to_have_text("No saved workspaces.")
            popup.get_by_role("button",name="Home",exact=True).click()
            print("Local workspace create, persistence, search, edit, remove PASS",flush=True)
            popup.get_by_role("button",name="Command Center").click()
            popup.locator("#command-search").fill("local echo")
            popup.locator("#command-input").fill("command center test")
            popup.locator("#command-list").get_by_role("button",name="Run",exact=True).click()
            expect(popup.locator("#command-result")).to_contain_text("command center test")
            popup.locator("#capability-search").fill("local echo")
            expect(popup.locator("#capability-list summary")).to_have_text("Local echo · echo · local")
            popup.locator("#capability-list summary").click()
            expect(popup.locator("#capability-list pre")).to_contain_text("maxLength")
            report=json.loads(popup.locator("#diagnostic-result").inner_text())
            assert report["surface"]=="installed" and report["relay"] is True,report
            assert report["readiness"]["hostedPlugin"]=="not-checked-in-extension"
            assert report["readiness"]["deviceAccess"]=="not-enabled"
            expect(popup.locator("#diagnostic-guidance")).to_contain_text("Hosted plugin status must be checked in the AI conversation.")
            popup.get_by_role("button",name="Home",exact=True).click()
            print("Command Center search, shared echo, capability schema and metadata-only diagnostics PASS",flush=True)
            popup.get_by_role("button",name="Connections",exact=True).click()
            expect(popup.locator("#extension-id")).to_have_value(bridge)
            expect(popup.locator("#lab-summary")).to_contain_text("0 connected")
            expect(popup.locator("#lab-summary")).to_contain_text("2 offline")
            expect(popup.locator("#lab-guidance")).to_contain_text("Account sign-in is independent")
            popup.locator("#lab-refresh").click()
            expect(popup.locator("#lab-last-check")).to_contain_text("Last registry check")
            # Inject only a failed read in the isolated fixture; restore the actual local status interface.
            popup.evaluate("""()=>{window.__smiStatusSend=chrome.runtime.sendMessage.bind(chrome.runtime);chrome.runtime.sendMessage=(q,...args)=>q?.type==='lab.status'?Promise.reject(new Error('fixture unavailable')):window.__smiStatusSend(q,...args)}""")
            popup.locator("#lab-refresh").click()
            expect(popup.locator("#lab-summary")).to_have_text("Connection status unavailable")
            expect(popup.locator("#lab-endpoints .item")).to_have_count(0)
            expect(popup.locator("#active-routes")).to_contain_text("Request status unavailable")
            popup.evaluate("()=>{chrome.runtime.sendMessage=window.__smiStatusSend;delete window.__smiStatusSend}")
            popup.locator("#lab-refresh").click()
            expect(popup.locator("#lab-summary")).to_contain_text("2 offline")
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
            expect(beta.locator("#result-state")).to_contain_text("Last request result")
            beta.locator("#disconnect").click()
            expect(beta.locator("#result-state")).to_contain_text("Previous request result")
            expect(beta.locator("#result")).to_have_text("reverse message")
            expect(beta.locator("#send")).to_be_disabled()
            print("External web lab, both directions, structured result and historical result after disconnect PASS",flush=True)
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
            # Existing-chat handoff works without Ollama or chat-site access.
            popup.get_by_role("button",name="Home",exact=True).click()
            popup.get_by_role("button",name="AI Chat Bridge").click()
            popup.locator("#handoff-service").select_option("chatgpt")
            popup.locator("#handoff-url").fill("https://chatgpt.com/c/test-conversation")
            popup.locator("#handoff-enable").click()
            expect(popup.locator("#handoff-status")).to_contain_text("ChatGPT connected")
            expect(popup.locator("#handoff-open")).to_have_attribute("href","https://chatgpt.com/c/test-conversation")
            expect(pa.locator("#send")).to_be_disabled()
            popup.get_by_role("button",name="Connections",exact=True).click()
            popup.locator("#link-from").select_option("ext-"+ea)
            popup.locator("#link-to").select_option("provider-handoff")
            popup.locator("#link-create").click()
            expect(pa.locator("#peer")).to_have_value("provider-handoff")
            pa.locator("#message").fill("Question from application");pa.locator("#send").click()
            popup.get_by_role("button",name="Home",exact=True).click()
            popup.get_by_role("button",name="AI Chat Bridge").click()
            expect(popup.locator("#handoff-prompt")).to_have_value("Question from application")
            expect(popup.locator("#handoff-source")).to_have_text("Test a")
            popup.locator("#handoff-reply").fill("Reviewed manual reply")
            popup.get_by_role("button",name="Return reviewed reply").click()
            expect(pa.locator("#result")).to_contain_text("Reviewed manual reply")
            expect(popup.locator("#handoff-request")).to_be_hidden()
            pa.locator("#message").fill("Decline this");pa.locator("#send").click()
            expect(popup.locator("#handoff-prompt")).to_have_value("Decline this")
            popup.locator("#handoff-decline").click()
            expect(pa.locator("#result")).to_have_text("declined")
            pa.locator("#message").fill("Cancel this");pa.locator("#send").click()
            expect(popup.locator("#handoff-prompt")).to_have_value("Cancel this")
            pa.locator("#cancel").click()
            expect(pa.locator("#result")).to_have_text("cancelled")
            expect(popup.locator("#handoff-request")).to_be_hidden()
            popup.locator("#handoff-disconnect").click()
            expect(pa.locator("#send")).to_be_disabled()
            popup.get_by_role("button",name="Connections",exact=True).click()
            print("Manual chat handoff, reviewed reply, decline, cancel and disconnect PASS",flush=True)
            ib.get_by_role("button",name="Remove",exact=True).click()
            expect(pb.locator("#status")).to_have_text("Disconnected")
            print("Adapter registration, denied unregistered connection, explicit links, bidirectional relay and revocation PASS",flush=True)
            # Reuse the second installed adapter as a request-only companion.
            popup.locator("#adapter-name").fill("Gateway pilot")
            popup.locator("#adapter-id").fill(eb)
            popup.locator("#adapter-role").select_option("client")
            popup.get_by_role("button",name="Register adapter").click()
            gateway=popup.locator("#lab-endpoints .item").filter(has_text="Gateway pilot")
            expect(gateway).to_contain_text(eb)
            pb.evaluate("""async bridge => {
                const {BridgeClient}=await import(chrome.runtime.getURL("client.js"));
                window.pilot=new BridgeClient(bridge,()=>{},[]);
            }""",bridge)
            gateway.get_by_role("button",name="Approve request-only client").click()
            pb.wait_for_function("()=>window.pilot.registry?.approved===true")
            assert pb.evaluate("target=>window.pilot.request(target,'echo',{text:'denied'}).then(()=>false,()=>true)","ext-"+ea)
            popup.locator("#link-from").select_option("ext-"+eb)
            popup.locator("#link-to").select_option("ext-"+ea)
            popup.locator("#link-create").click()
            pb.wait_for_function("target=>window.pilot.registry?.endpoints.some(e=>e.id===target&&e.capabilities.some(c=>c.id==='echo'))",arg="ext-"+ea)
            result=pb.evaluate("target=>window.pilot.request(target,'echo',{text:'gateway echo'})","ext-"+ea)
            assert result=={"text":"gateway echo"},result
            assert pb.evaluate("target=>window.pilot.request(target,'text.stats',{text:'denied'}).then(()=>false,()=>true)","ext-"+ea)
            expect(pa.locator("#send")).to_be_disabled()
            popup.get_by_role("button",name="Unlink",exact=True).click()
            pb.wait_for_function("target=>!window.pilot.registry?.endpoints.some(e=>e.id===target)",arg="ext-"+ea)
            assert pb.evaluate("target=>window.pilot.request(target,'echo',{text:'denied'}).then(()=>false,()=>true)","ext-"+ea)
            gateway.get_by_role("button",name="Disconnect").click()
            pb.wait_for_function("()=>window.pilot.port===null")
            print("Request-only companion: actual SDK promise echo, denied unlinked and non-echo calls, directional link, revoke PASS",flush=True)
            # Exercise real network blocking with separate local fixture origins.
            fixture=page();port=server.server_port
            fixture.goto(f"http://site.test:{port}/")
            def probe():
                return fixture.evaluate("(url)=>fetch(url+'?'+Math.random()).then(()=>true,()=>false)",f"http://tracker.test:{port}/pixel")
            assert probe(), "Unblocked fixture should be reachable"
            popup.get_by_role("button",name="Modules",exact=True).click()
            popup.locator("#module-list .item").filter(has_text="Superior MI Shield").get_by_role("button",name="Open").click()
            expect(popup.locator("#shield-status")).to_have_text("Protection off")
            popup.locator("#shield-starter").uncheck()
            popup.locator("#shield-domain").fill("tracker.test")
            popup.get_by_role("button",name="Add domain",exact=True).click()
            expect(popup.locator("#shield-domains")).to_contain_text("tracker.test")

            popup.get_by_text("Import domains in bulk",exact=True).click()
            popup.locator("#shield-import").fill("other.test\nTRACKER.TEST\n# comment")
            popup.get_by_role("button",name="Import domains",exact=True).click()
            expect(popup.locator("#shield-domains")).to_contain_text("other.test")
            popup.locator("#shield-domain-search").fill("other")
            expect(popup.locator("#shield-domains")).not_to_contain_text("tracker.test")
            popup.locator("#shield-domain-search").fill("")
            expect(popup.locator("#shield-domains")).to_contain_text("tracker.test")

            popup.locator("#shield-toggle").click()
            expect(popup.locator("#shield-status")).to_have_text("Protection active")
            assert not probe(), "Shield should block third-party tracker request"
            assert fixture.evaluate("()=>fetch('/pixel?firstparty').then(()=>true,()=>false)")
            popup.locator("#shield-exception").fill("site.test")
            popup.get_by_role("button",name="Add exception",exact=True).click()
            expect(popup.locator("#shield-exceptions")).to_contain_text("site.test")
            assert probe(), "Site exception must allow the request"
            popup.locator("#shield-exceptions").get_by_role("button",name="Remove").click()
            expect(popup.locator("#shield-exceptions")).to_have_text("No entries.")
            assert not probe(), "Removing exception must restore blocking"
            popup.locator("#shield-toggle").click()
            expect(popup.locator("#shield-status")).to_have_text("Protection off")
            assert probe(), "Disabling protection must restore requests"
            print("Shield network blocking, first-party preservation, site exception, disable PASS",flush=True)
            fixture.bring_to_front()
            denied=toolbar.evaluate("()=>chrome.runtime.sendMessage({type:'browser.inspect',mode:'details'})")
            assert "error" in denied,denied
            print("Browser inspection without host grant rejected PASS",flush=True)
            popup.get_by_role("button",name="Home",exact=True).click()
            popup.get_by_role("button",name="AI Chat Bridge").click()
            expect(popup.locator("#chat-status")).to_have_text("Not connected")
            expect(popup.locator("#chat-send")).to_be_disabled()
            result=popup.evaluate("()=>chrome.runtime.sendMessage({type:'chat.models'})")
            assert "Grant local Ollama access first" in result["error"],result
            assert not errors,errors
            print("Unmodified extension rejects ungranted Ollama access PASS",flush=True)
            denied=popup.evaluate("()=>chrome.runtime.sendMessage({type:'local.diagnostic'})")
            assert "Grant optional" in denied["error"],denied
            print("Ungranted native access rejected PASS",flush=True)
            # Dedicated packaged companion, with a delayed echo fixture on an actual port.
            popup.get_by_role("button",name="Connections",exact=True).click()
            ia.get_by_role("button",name="Disconnect").click()
            expect(pa.locator("#status")).to_have_text("Disconnected")
            pa.evaluate("""async bridge=>{
                const {BridgeClient}=await import(chrome.runtime.getURL("client.js"));
                window.events=[];
                window.echoFixture=new BridgeClient(bridge,event=>window.events.push(event),["echo"]);
            }""",bridge)
            ia.get_by_role("button",name="Approve selected").click()
            # Main extension gateway requires no separate registration, but still needs approval and link.
            internal=page();internal.goto("chrome-extension://"+bridge+"/gateway.html")
            expect(internal.locator("#callback")).to_have_value("https://"+bridge+".chromiumapp.org/oauth/companion")
            # The exact internal port must reject even another page of the same extension.
            unauthorized=popup.evaluate("""()=>new Promise(resolve=>{const p=chrome.runtime.connect({name:"smi.gateway.local.v1"});p.onDisconnect.addListener(()=>{void chrome.runtime.lastError;resolve(true)});setTimeout(()=>{p.disconnect();resolve(false)},2000)})""")
            assert unauthorized
            internal.locator("#connect").click()
            endpoint=popup.locator("#lab-endpoints .item").filter(has_text="Integrated AI gateway")
            expect(endpoint).to_contain_text("pending")
            duplicate=page();duplicate.goto("chrome-extension://"+bridge+"/gateway.html")
            duplicate.locator("#connect").click()
            expect(duplicate.locator("#status")).to_have_text("Disconnected")
            duplicate.close()
            expect(endpoint).to_contain_text("pending")
            expect(internal.locator("#send")).to_be_disabled()
            endpoint.get_by_role("button",name="Approve request-only client").click()
            expect(internal.locator("#status")).to_have_text("Approved · local echo only")
            expect(internal.locator("#peer")).to_have_value("gateway-echo")
            expect(internal.locator("#send")).to_be_enabled()
            internal.locator("#message").fill("built-in echo")
            internal.locator("#send").click()
            expect(internal.locator("#result")).to_have_text("built-in echo")
            popup.locator("#link-from").select_option("internal-gateway")
            popup.locator("#link-to").select_option("ext-"+ea)
            popup.locator("#link-create").click()
            expect(internal.locator("#send")).to_be_enabled()
            internal.locator("#peer").select_option("ext-"+ea)
            pa.evaluate("()=>{window.events=[]}")
            internal.locator("#message").fill("integrated echo")
            internal.locator("#send").click()
            pa.wait_for_function("()=>window.events.some(e=>e.type==='invoke')")
            route=pa.evaluate("()=>window.events.find(e=>e.type==='invoke').route")
            pa.evaluate("route=>window.echoFixture.resolve(route,{text:'integrated echo'})",route)
            expect(internal.locator("#result")).to_have_text("integrated echo")
            popup.locator("#link-list .item").filter(has_text="Integrated AI gateway",has_not_text="Built-in gateway echo").get_by_role("button",name="Unlink").click()
            expect(internal.locator("#send")).to_be_disabled()
            expect(internal.locator("#peer")).to_have_value("")
            internal.locator("#peer").select_option("gateway-echo")
            expect(internal.locator("#send")).to_be_enabled()
            internal.close()
            expect(endpoint).to_have_count(0)
            expect(popup.locator("#lab-endpoints .item").filter(has_text="Built-in gateway echo")).to_have_count(0)
            print("Integrated main-extension request-only gateway, approval, link, echo and close revocation PASS",flush=True)
            gid=workers["gateway-worker.js"]
            gp=page();gp.goto("chrome-extension://"+gid+"/gateway.html")
            expect(gp.locator("#own")).to_have_value(gid)
            assert gid=="bakopgdliifmlicbakeolfafgbhelekp",gid
            expect(gp.locator("#oauth-redirect")).to_have_value("https://bakopgdliifmlicbakeolfafgbhelekp.chromiumapp.org/oauth/companion")
            expect(gp.locator("#identity-status")).to_have_text("Identity permission not granted.")
            popup.locator("#adapter-name").fill("Packaged companion")
            popup.locator("#adapter-id").fill(gid)
            popup.locator("#adapter-role").select_option("client")
            popup.get_by_role("button",name="Register adapter").click()
            companion=popup.locator("#lab-endpoints .item").filter(has_text="Packaged companion")
            expect(companion).to_contain_text(gid)
            gp.locator("#bridge").fill(bridge);gp.locator("#connect").click()
            companion.get_by_role("button",name="Approve request-only client").click()
            expect(gp.locator("#status")).to_have_text("Approved · echo only")
            old_generation=gp.locator("#generation").inner_text()
            def link_companion():
                popup.locator("#link-from").select_option("ext-"+gid)
                popup.locator("#link-to").select_option("ext-"+ea)
                popup.locator("#link-create").click()
                expect(gp.locator("#send")).to_be_enabled()
            def start_request(text):
                pa.evaluate("()=>{window.events=[]}")
                gp.locator("#message").fill(text);gp.locator("#send").click()
                pa.wait_for_function("()=>window.events.some(e=>e.type==='invoke')")
                return pa.evaluate("()=>window.events.find(e=>e.type==='invoke').route")
            def late_reply(route):
                pa.evaluate("route=>window.echoFixture.resolve(route,{text:'late'})",route)
                pa.wait_for_function("()=>window.events.some(e=>e.type==='error'&&e.error==='Invalid result')")
            link_companion()
            expect(popup.locator("#link-preview")).to_contain_text("echo")
            expect(popup.locator("#link-preview")).to_contain_text("Already linked")
            expect(popup.locator("#link-create")).to_be_disabled()
            expect(popup.locator("#link-preview")).not_to_contain_text("uppercase")
            expect(popup.locator("#graph [data-authorized-edge]")).to_have_count(1)
            popup.locator("#graph [data-atlas-node=\"ext-"+gid+"\"]").click()
            expect(popup.locator("#node-relationships")).to_contain_text("Packaged companion")
            expect(popup.locator("#node-relationships")).to_contain_text("echo")
            popup.locator("#graph-zoom").fill("175")
            expect(popup.locator("#graph-zoom-value")).to_have_text("175%")
            expect(popup.locator("#graph svg")).to_have_attribute("style","width: 175%;")
            # At zoom the graph may scroll horizontally, but must never trap vertical wheel input.
            assert popup.locator("#graph").evaluate("el=>el.scrollHeight<=el.clientHeight+2")
            popup.locator("#graph").scroll_into_view_if_needed()
            graph_box=popup.locator("#graph").bounding_box()
            assert graph_box
            wheel_y=max(100,min(520,graph_box["y"]+graph_box["height"]/2))
            popup.mouse.move(max(1,min(998,graph_box["x"]+graph_box["width"]/2)),wheel_y)
            for _ in range(12):
                popup.mouse.wheel(0,1000)
                popup.wait_for_timeout(40)
                if popup.evaluate("()=>scrollY+innerHeight>=document.scrollingElement.scrollHeight-2"):break
            assert popup.evaluate("()=>scrollY+innerHeight>=document.scrollingElement.scrollHeight-2")
            expect(popup.locator("footer")).to_be_in_viewport()
            popup.locator("#graph-fit").click()
            expect(popup.locator("#graph-zoom-value")).to_have_text("100%")
            popup.locator("#endpoint-search").fill("Packaged companion")
            expect(popup.locator("#lab-endpoints .item")).to_have_count(1)
            expect(popup.locator("#endpoint-count")).to_contain_text("1 of")
            popup.locator("#endpoint-status-filter").select_option("offline")
            expect(popup.locator("#lab-endpoints")).to_contain_text("No matching endpoints")
            popup.locator("#endpoint-reset").click()
            expect(popup.locator("#lab-endpoints .item").filter(has_text="Packaged companion")).to_be_visible()
            route=start_request("cancel from atlas")
            expect(popup.locator("#active-routes")).to_contain_text("Packaged companion")
            expect(popup.locator("#active-routes")).not_to_contain_text("cancel from atlas")
            popup.locator("#active-routes").get_by_role("button",name="Cancel request").click()
            expect(gp.locator("#result")).to_have_text("cancelled")
            expect(popup.locator("#active-routes")).to_have_text("No active requests.")
            late_reply(route)
            print("Connection Atlas filtering, metadata-only live request monitor and local cancellation PASS",flush=True)
            route=start_request("cancel pending")
            gp.locator("#cancel").click()
            expect(gp.locator("#result")).to_have_text("Cancelled")
            pa.wait_for_function("route=>window.events.some(e=>e.type==='cancelled'&&e.route===route)",arg=route)
            late_reply(route)
            route=start_request("unlink pending")
            popup.get_by_role("button",name="Unlink",exact=True).click()
            expect(gp.locator("#result")).to_have_text("link-revoked")
            late_reply(route)
            link_companion()
            route=start_request("fresh result")
            pa.evaluate("route=>window.echoFixture.resolve(route,{text:'fresh result'})",route)
            expect(gp.locator("#result")).to_have_text("fresh result")
            # Force termination of only the Bridge service worker, not a simulated registry reset.
            route=start_request("worker interruption")
            cdp=ctx.new_cdp_session(popup)
            versions={}
            def update_versions(event):
                for v in event["versions"]:versions[v["versionId"]]=v
            cdp.on("ServiceWorker.workerVersionUpdated",update_versions)
            cdp.send("ServiceWorker.enable")
            until=time.monotonic()+3
            while time.monotonic()<until:
                current=next((v for v in versions.values() if v["scriptURL"]=="chrome-extension://"+bridge+"/worker.js" and v["runningStatus"]=="running"),None)
                if current:break
                popup.wait_for_timeout(50)
            assert current,versions
            cdp.send("ServiceWorker.stopWorker",{"versionId":current["versionId"]})
            expect(gp.locator("#status")).to_have_text("Disconnected")
            expect(gp.locator("#result")).to_have_text("Disconnected")
            pa.wait_for_function("()=>window.echoFixture.port===null")
            state=popup.evaluate("()=>chrome.runtime.sendMessage({type:'lab.status'})")["lab"]
            assert state["pending"]==0 and state["links"]==[],state
            assert all(e["status"]=="offline" for e in state["endpoints"]),state
            popup.reload()
            popup.get_by_role("button",name="Connections",exact=True).click()
            gp.locator("#connect").click()
            companion.get_by_role("button",name="Approve request-only client").click()
            expect(gp.locator("#status")).to_have_text("Approved · echo only")
            assert gp.locator("#generation").inner_text()!=old_generation
            expect(gp.locator("#send")).to_be_disabled()
            gp.locator("#disconnect").click()
            cdp.detach()
            expect(gp.locator("#status")).to_have_text("Disconnected")
            qualify_gateway_pipe(popup,pa,gp,bridge,ea,gid,ia,companion)
            pa.evaluate("()=>window.echoFixture?.disconnect()")
            expect(ia).to_contain_text("offline")
            main_wire=page();main_wire.goto("chrome-extension://"+bridge+"/gateway.html")
            qualify_gateway_pipe(popup,pa,main_wire,bridge,ea,gid,ia,popup.locator("#lab-endpoints .item").filter(has_text="Integrated AI gateway"),internal=True)
            main_wire.close()
            with ctx.expect_page() as opened:
                gp.locator("#open-session").click()
            session_tab=opened.value
            expect(session_tab.locator("#own")).to_have_value(gid)
            session_tab.locator("#bridge").fill(bridge)
            session_tab.locator("#connect").click()
            companion.get_by_role("button",name="Approve request-only client").click()
            expect(session_tab.locator("#status")).to_have_text("Approved · echo only")
            session_tab.close()
            expect(companion).to_contain_text("offline")
            print("Dedicated companion tab, explicit approval and close revocation PASS",flush=True)
            print("Packaged companion: pending cancel/unlink, late reply rejection, worker termination, fresh approval and no replay PASS",flush=True)
            assert not errors,errors
        finally:ctx.close()
class OllamaFixture(BaseHTTPRequestHandler):
    def reply(self,value):
        body=json.dumps(value).encode()
        self.send_response(200);self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(body)));self.end_headers();self.wfile.write(body)
    def do_GET(self):
        if self.path.startswith("/inspection"):
            body=b'<!doctype html><title>Inspection fixture</title><p id="sample">Selected sample</p><input value="private form value"><div contenteditable="true">private editable text</div><p id="after">After editable</p>'
            self.send_response(200);self.send_header("Content-Type","text/html");self.end_headers();self.wfile.write(body);return
        if self.path!="/api/tags":self.send_error(404);return
        self.reply({"models":[{"name":"fixture:latest"}]})
    def do_POST(self):
        if self.path!="/api/chat":self.send_error(404);return
        body=json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        assert body["model"]=="fixture:latest" and body["stream"] is True
        assert "tools" not in body
        import time
        text=body["messages"][-1]["content"]
        if text=="isolated adapter prompt":assert body["messages"]==[{"role":"user","content":text}]
        self.send_response(200);self.send_header("Content-Type","application/x-ndjson");self.end_headers()
        try:
            self.wfile.write((json.dumps({"message":{"role":"assistant","content":"Fixture reply: "},"done":False})+"\n").encode());self.wfile.flush()
            time.sleep(2 if text=="cancel me" else .7)
            self.wfile.write((json.dumps({"message":{"role":"assistant","content":text},"done":False})+"\n").encode());self.wfile.flush()
            self.wfile.write((json.dumps({"message":{"role":"assistant","content":""},"done":True})+"\n").encode());self.wfile.flush()
        except (BrokenPipeError,ConnectionResetError):pass
    def log_message(self,*args):pass

def qualify_chat():
    with TemporaryDirectory() as tmp,sync_playwright() as pw,ThreadingHTTPServer(("127.0.0.1",11434),OllamaFixture) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        tmp=Path(tmp);extract(DIST/"superior-mi-extension.zip",tmp)
        ext=tmp/"extension"
        # Test-only pre-grant: headless automation cannot approve the native permission dialog.
        path=ext/"manifest.json";manifest=json.loads(path.read_text())
        origin="http://127.0.0.1/*"
        manifest["optional_host_permissions"].remove(origin)
        manifest["host_permissions"]=[origin]
        manifest["optional_permissions"].remove("nativeMessaging")
        manifest["permissions"].append("nativeMessaging")
        # Test-only site settings grant; real users request optional permission.
        manifest["optional_permissions"].remove("contentSettings")
        manifest["permissions"].append("contentSettings")
        manifest["optional_permissions"].remove("tabs")
        manifest["permissions"].append("tabs")
        path.write_text(json.dumps(manifest))
        adapter=tmp/"adapter";extract(DIST/"sdk/example-adapter-a.zip",adapter)
        paths=",".join((str(ext),str(adapter)))
        ctx=pw.chromium.launch_persistent_context(str(tmp/"profile"),channel="chromium",headless=True,args=["--disable-extensions-except="+paths,"--load-extension="+paths,"--no-proxy-server"])
        try:
            ctx.set_default_timeout(12000)
            import time
            deadline=time.monotonic()+15
            workers={}
            while time.monotonic()<deadline:
                workers={w.url.rsplit("/",1)[-1]:w.url.split("/")[2] for w in ctx.service_workers if w.url.startswith("chrome-extension://")}
                if {"worker.js","adapter-a-worker.js"}<=workers.keys():break
                ctx.pages[0].wait_for_timeout(150)
            eid=workers["worker.js"];aid=workers["adapter-a-worker.js"]
            pg=ctx.new_page();errors=[];pg.on("pageerror",lambda e: errors.append(str(e)))
            pg.goto("chrome-extension://"+eid+"/index.html")
            wrong_surface=pg.evaluate("()=>chrome.runtime.sendMessage({type:'siteSettings.status'})")
            assert wrong_surface.get("error")=="Unauthorized sender",wrong_surface
            settings=ctx.new_page();settings.on("pageerror",lambda e:errors.append(str(e)));settings.goto("chrome-extension://"+eid+"/site-permissions.html")
            expect(settings.locator("#access-status")).to_contain_text("permission granted")
            settings.locator("#origin").fill("http://127.0.0.1:11434")
            settings.locator("#inspect").click()
            images=settings.locator(".permission-card").filter(has=settings.get_by_role("heading",name="Images",exact=True))
            expect(images.locator(".permission-state")).to_have_text("Selected site: allow")
            images.get_by_role("button",name="Block",exact=True).evaluate("el=>el.click()")
            expect(settings.locator("#review")).to_be_hidden()
            images.get_by_role("button",name="Block",exact=True).click()
            expect(settings.locator("#review")).to_be_visible()
            expect(settings.locator("#review-text")).to_contain_text("http://127.0.0.1:11434")
            settings.locator("#confirm").click()
            expect(images.locator(".permission-state")).to_have_text("Selected site: block")
            assert settings.evaluate("async()=> (await chrome.contentSettings.images.get({primaryUrl:'http://127.0.0.1:11435/'})).setting")=="allow"
            denied=settings.evaluate("()=>chrome.runtime.sendMessage({type:'siteSettings.change',origin:'http://127.0.0.1:11434',id:'camera',setting:'allow'})")
            assert "not supported" in denied.get("error",""),denied
            images.get_by_role("button",name="Clear our rules for this setting").click()
            expect(settings.locator("#review-text")).to_contain_text("Clear ALL rules")
            settings.locator("#confirm").click()
            expect(images.locator(".permission-state")).to_have_text("Selected site: allow")
            settings.close()
            print("Actual Chromium site settings read, reviewed per-port rule, sensitive allow denial, clear and wrong-surface rejection PASS (test-only permission grant)",flush=True)
            # Ordinary tab controls against a synthetic local test page.
            workbench=ctx.new_page();workbench.on("pageerror",lambda e:errors.append(str(e)));workbench.goto("chrome-extension://"+eid+"/browser-workbench.html")
            expect(workbench.locator("#status")).to_contain_text("Access granted")
            workbench.locator("#url").fill("http://127.0.0.1:11434/inspection?private=dci")
            with ctx.expect_page() as opening:workbench.locator("#new-tab").click()
            fixture_tab=opening.value
            fixture_tab.wait_for_load_state("domcontentloaded")
            workbench.locator("#refresh").click()
            expect(workbench.locator("#tab")).to_contain_text("Inspection fixture")
            tab_id=workbench.evaluate("async()=> (await chrome.tabs.query({})).find(t=>t.url&&t.url.includes('private=dci')).id")
            workbench.locator("#tab").select_option(str(tab_id))
            # Native Browser desktop uses the same permission and the live workbench service.
            native=ctx.new_page();native.on("pageerror",lambda e:errors.append(str(e)))
            native.goto("chrome-extension://"+eid+"/desktop.html")
            if native.get_by_role("button",name="Continue locally").is_visible():
                native.get_by_role("button",name="Continue locally").click()
            native.get_by_role("button",name="Open Browser",exact=True).click()
            app=native.get_by_role("region",name="Browser",exact=True)
            expect(app.get_by_text("Access granted. Refresh to list tabs.")).to_be_visible()
            app.get_by_role("button",name="Refresh tabs").click()
            select=app.get_by_role("combobox",name="Ordinary web tabs")
            expect(select).to_contain_text("Inspection fixture")
            select.select_option(str(tab_id))
            assert "private=dci" not in select.inner_text()
            app.get_by_role("button",name="Pin",exact=True).evaluate("el=>el.click()")
            expect(app.get_by_role("region",name="Confirm browser action")).to_be_hidden()
            app.get_by_role("button",name="Pin",exact=True).click()
            app.get_by_role("button",name="Cancel action").click()
            assert not native.evaluate("async id=>(await chrome.tabs.get(id)).pinned",tab_id)
            app.get_by_role("button",name="Pin",exact=True).click()
            app.get_by_role("button",name="Confirm action").click()
            expect(app.get_by_role("button",name="Unpin",exact=True)).to_be_enabled()
            assert native.evaluate("async id=>(await chrome.tabs.get(id)).pinned",tab_id)
            app.get_by_role("button",name="Unpin",exact=True).click()
            app.get_by_role("button",name="Confirm action").click()
            expect(app.get_by_role("button",name="Pin",exact=True)).to_be_enabled()
            app.get_by_role("button",name="Minimize Browser").click()
            expect(app).to_have_count(0)
            native.get_by_role("button",name="Restore Browser").click()
            expect(app.get_by_text("Access granted. Refresh to list tabs.")).to_be_visible()
            assert not select.input_value()
            app.get_by_role("button",name="Page inspection").click()
            expect(app.get_by_role("button",name="Page details")).to_be_disabled()
            native.close()
            print("Native desktop Browser actual tab controls, explicit review, lifecycle cleanup PASS (test-only permission grant)",flush=True)
            assert "private=dci" not in workbench.locator("#tab").inner_text()
            workbench.get_by_role("button",name="Pin",exact=True).click()
            expect(workbench.locator("#review")).to_be_visible()
            workbench.locator("#confirm").click()
            expect(workbench.locator("#tab-detail")).to_contain_text("Pinned")
            assert workbench.evaluate("async id=>(await chrome.tabs.get(id)).pinned",tab_id)
            workbench.get_by_role("button",name="Mute",exact=True).click()
            workbench.locator("#confirm").click()
            expect(workbench.locator("#tab-detail")).to_contain_text("Muted")
            assert workbench.evaluate("async id=>(await chrome.tabs.get(id)).mutedInfo.muted",tab_id)
            workbench.locator("#zoom").fill("120")
            workbench.locator("#set-zoom").click()
            workbench.locator("#confirm").click()
            expect(workbench.locator("#status")).to_contain_text("accepted")
            assert abs(workbench.evaluate("id=>chrome.tabs.getZoom(id)",tab_id)-1.2)<0.01
            # A pinned tab cannot join a group; review an unpin first.
            workbench.get_by_role("button",name="Unpin",exact=True).click()
            workbench.locator("#confirm").click()
            expect(workbench.locator("#tab-detail")).to_contain_text("Unpinned")
            workbench.get_by_role("button",name="New group",exact=True).click()
            workbench.locator("#confirm").click()
            expect(workbench.locator("#tab-detail")).to_contain_text("Group")
            workbench.get_by_role("button",name="Ungroup",exact=True).click()
            workbench.locator("#confirm").click()
            expect(workbench.locator("#tab-detail")).not_to_contain_text("Group")
            workbench.get_by_role("button",name="Close tab",exact=True).click()
            workbench.locator("#confirm").click()
            expect(workbench.locator("#tab")).not_to_contain_text("Inspection fixture")
            assert fixture_tab.is_closed()
            workbench.close()
            print("Actual Chromium locally reviewed tab creation, listing redaction, pin/mute/zoom/group/close PASS (test-only permission grant)",flush=True)
            # Actual native host registered in the isolated Chromium user-data dir.
            extract(DIST/"sdk/local-bridge-linux.zip",tmp)
            native=tmp/"local-bridge-linux"/"host.py";native.chmod(0o700)
            manifest_dir=tmp/"profile"/"NativeMessagingHosts";manifest_dir.mkdir(exist_ok=True)
            host_name="com.superior_mi.local_bridge"
            (manifest_dir/(host_name+".json")).write_text(json.dumps({"name":host_name,"description":"CI diagnostic","path":str(native),"type":"stdio","allowed_origins":["chrome-extension://"+eid+"/"]}))
            pg.get_by_role("button",name="Local Bridge").click()
            expect(pg.locator("#native-diagnostic")).to_be_enabled()
            pg.locator("#native-diagnostic").click()
            expect(pg.locator("#native-result")).to_contain_text(host_name)
            expect(pg.locator("#native-status")).to_contain_text("Last local diagnostic passed")
            pg.evaluate("()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__fixtureNativeId=value}}})")
            pg.locator("#native-copy-id").click()
            expect(pg.locator("#native-id-feedback")).to_have_text("Extension ID copied.")
            assert pg.evaluate("()=>window.__fixtureNativeId")==eid
            pg.locator("#native-text").fill("Native echo fixture")
            pg.locator("#native-echo").click()
            expect(pg.locator("#native-result")).to_contain_text("Native echo fixture")
            pg.locator("#native-clear").click()
            expect(pg.locator("#native-result")).to_have_text("")
            expect(pg.locator("#native-status")).to_contain_text("Test companion to verify installation")
            # User-side grant fixture, not an extension-created permission.
            project=tmp/"sample-project";project.mkdir()
            (project/"notes.txt").write_text("Granted local notes",encoding="utf-8")
            (project/"private.txt").write_text("Not granted",encoding="utf-8")
            info=project.stat()
            scope=native.with_name("projects.json")
            scope.write_text(json.dumps({"fixture":{"root":str(project),"dev":info.st_dev,"ino":info.st_ino,"files":["notes.txt"]}}))
            scope.chmod(0o600)
            pg.locator("#native-project-refresh").click()
            expect(pg.locator("#native-project")).to_have_value("fixture")
            expect(pg.locator("#native-file")).to_have_value("notes.txt")
            pg.locator("#native-read").click()
            expect(pg.locator("#native-file-text")).to_have_value("Granted local notes")
            denied=pg.evaluate("()=>chrome.runtime.sendMessage({type:'local.projects.read',project:'fixture',file:'private.txt'})")
            assert "error" in denied,denied
            # New candidate controls need a fresh successful capability test.
            expect(pg.locator("#native-search")).to_be_disabled()
            pg.locator("#native-diagnostic").click()
            expect(pg.locator("#native-result")).to_contain_text("projects.entries")
            pg.locator("#native-system").click()
            expect(pg.locator("#native-result")).to_contain_text("logicalCpus")
            summary=json.loads(pg.locator("#native-result").inner_text())
            assert set(summary)=={"os","architecture","logicalCpus"},summary
            pg.locator("#native-inspect").click()
            expect(pg.locator("#native-file-status")).to_have_text("Local file metadata.")
            metadata=json.loads(pg.locator("#native-file-text").input_value())
            assert metadata=={"project":"fixture","file":"notes.txt","bytes":19,"lines":1},metadata
            pg.locator("#native-query").fill("Granted")
            pg.locator("#native-search").click()
            expect(pg.locator("#native-file-status")).to_contain_text("Local matches")
            search=json.loads(pg.locator("#native-file-text").input_value())
            assert search=={"project":"fixture","matches":[{"file":"notes.txt","lines":[1],"truncated":False}],"unavailable":[]},search
            pg.locator("#native-entries").click()
            expect(pg.locator("#native-file-status")).to_contain_text("Native host unavailable")
            grant=json.loads(scope.read_text());grant["fixture"]["listDirectory"]=True
            scope.write_text(json.dumps(grant))
            pg.locator("#native-entries").click()
            expect(pg.locator("#native-file-status")).to_contain_text("Directory listing")
            listing=json.loads(pg.locator("#native-file-text").input_value())
            assert listing=={"project":"fixture","directory":"","entries":[{"name":"notes.txt","kind":"file"},{"name":"private.txt","kind":"file"}],"truncated":False},listing
            denied=pg.evaluate("()=>chrome.runtime.sendMessage({type:'local.projects.read',project:'fixture',file:'private.txt'})")
            assert "error" in denied,denied
            pg.locator("#native-directory").fill("../")
            pg.locator("#native-entries").click()
            expect(pg.locator("#native-file-status")).to_contain_text("invalid input")
            assert pg.locator("#native-file-text").input_value()==""
            print("Actual Chromium native file inspection, search, separate directory grant and system summary PASS",flush=True)
            scope.unlink()
            pg.locator("#native-read").click()
            expect(pg.locator("#native-file-status")).to_contain_text("Native host unavailable")
            expect(pg.locator("#native-file-text")).to_have_value("")
            pg.locator("#native-project-refresh").click()
            expect(pg.locator("#native-file-status")).to_have_text("No local file grants.")
            print("Actual native messaging exact file grant, local read, denial and revoke PASS",flush=True)
            pg.get_by_role("button",name="Home",exact=True).click()
            print("Actual Chromium native messaging host diagnostic and echo PASS (test-only permission grant)",flush=True)
            toolbar=ctx.new_page();toolbar.on("pageerror",lambda e:errors.append(str(e)));toolbar.goto("chrome-extension://"+eid+"/popup.html")
            toolbar.locator(".tool-disclosure > summary").click()
            page=ctx.new_page();page.goto("http://127.0.0.1:11434/inspection?private=secret")
            page.bring_to_front()
            page.evaluate("()=>{const range=document.createRange();range.selectNodeContents(document.querySelector('#sample'));getSelection().removeAllRanges();getSelection().addRange(range)}")
            # An ordinary extension tab stands in for the native toolbar in headless CI.
            # The fixture has a test-only loopback host grant; no native activeTab gesture.
            toolbar.locator("#browser-selection").evaluate("el=>el.click()")
            expect(toolbar.locator("#browser-status")).to_have_text("Inspection complete.")
            expect(toolbar.locator("#browser-title")).to_have_text("Inspection fixture")
            expect(toolbar.locator("#browser-origin")).to_have_text("http://127.0.0.1:11434")
            expect(toolbar.locator("#browser-text")).to_have_value("Selected sample")
            expect(toolbar.locator("#browser-copy")).to_be_enabled()
            # Fixture clipboard only, verifying explicit transfer of the displayed selection.
            toolbar.evaluate("()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__fixtureCopy=value}}})")
            toolbar.locator("#browser-copy").evaluate("el=>el.click()")
            expect(toolbar.locator("#browser-status")).to_have_text("Copied selected text to clipboard.")
            assert toolbar.evaluate("()=>window.__fixtureCopy")=="Selected sample"
            expect(toolbar.locator("#browser-context-copy")).to_be_enabled()
            toolbar.locator("#browser-context-copy").evaluate("el=>el.click()")
            expect(toolbar.locator("#browser-status")).to_contain_text("Page context copied")
            assert toolbar.evaluate("()=>window.__fixtureCopy")=="Page title: Inspection fixture\nSite origin: http://127.0.0.1:11434\nReviewed selected text:\nSelected sample"
            page.evaluate("()=>{const el=document.querySelector('[contenteditable]');el.focus();const range=document.createRange();range.selectNodeContents(el);getSelection().removeAllRanges();getSelection().addRange(range)}")
            toolbar.locator("#browser-selection").evaluate("el=>el.click()")
            expect(toolbar.locator("#browser-status")).to_have_text("No non-editable selection found.")
            expect(toolbar.locator("#browser-text")).to_have_value("")
            expect(toolbar.locator("#browser-copy")).to_be_disabled()
            page.evaluate("()=>{document.activeElement.blur();const range=document.createRange();range.setStart(document.querySelector('#sample').firstChild,0);range.setEnd(document.querySelector('#after').firstChild,5);getSelection().removeAllRanges();getSelection().addRange(range)}")
            toolbar.locator("#browser-selection").evaluate("el=>el.click()")
            expect(toolbar.locator("#browser-status")).to_have_text("No non-editable selection found.")
            expect(toolbar.locator("#browser-text")).to_have_value("")
            toolbar.locator("#browser-clear").evaluate("el=>el.click()")
            expect(toolbar.locator("#browser-result")).to_be_hidden()
            expect(toolbar.locator("#browser-copy")).to_be_disabled()
            expect(toolbar.locator("#browser-context-copy")).to_be_disabled()
            page.close()
            pg.bring_to_front()
            pg.get_by_role("button",name="Home",exact=True).click()
            pg.get_by_role("button",name="AI Chat Bridge").click()
            print("Read-only page inspector, selected text, editable exclusion, origin-only and clear PASS (test-only host grant)",flush=True)
            expect(pg.locator("#chat-status")).to_have_text("Discover and select a model")
            # Exercise discovery via the real worker and HTTP fixture, not a JS mock.
            result=pg.evaluate("()=>chrome.runtime.sendMessage({type:'chat.models'})")
            assert result["chat"]["models"]==["fixture:latest"],result
            pg.locator("#chat-model").select_option("fixture:latest")
            expect(pg.locator("#chat-status")).to_have_text("Model selected")
            # Explicit manual copy must not send to even an already configured local model.
            pg.locator("#chat-delivery").select_option("manual")
            pg.locator("#chat-input").fill("Do not send this fixture")
            expect(pg.locator("#chat-send")).to_be_hidden()
            expect(pg.locator("#chat-send")).to_be_disabled()
            expect(pg.locator("#chat-messages")).to_be_hidden()
            pg.locator("#chat-form").evaluate("el=>el.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}))")
            expect(pg.locator("#chat-input")).to_have_value("Do not send this fixture")
            expect(pg.locator("#chat-status")).to_have_text("Model selected")
            pg.locator("#chat-copy-primary").click()
            expect(pg.locator("#chat-draft-feedback")).to_have_text(re.compile(r"Draft copied|Clipboard unavailable"))
            pg.locator("#chat-delivery").select_option("local")
            expect(pg.locator("#chat-messages")).to_contain_text("Start a conversation")
            expect(pg.locator("#chat-send")).to_be_enabled()
            pg.locator("#chat-input").fill("first message");pg.locator("#chat-send").click()
            expect(pg.locator("#chat-messages")).to_contain_text("Fixture reply: ")
            expect(pg.locator("#chat-status")).to_have_text("Generating…")
            expect(pg.locator("#chat-messages")).to_contain_text("Fixture reply: first message")
            expect(pg.locator("#chat-status")).to_have_text("Model selected")
            pg.reload();pg.get_by_role("button",name="AI Chat Bridge").click()
            expect(pg.locator("#chat-messages")).to_contain_text("Fixture reply: first message")
            pg.locator("#chat-input").fill("second message");pg.locator("#chat-send").click()
            expect(pg.locator("#chat-messages")).to_contain_text("Fixture reply: second message")
            expect(pg.locator("#chat-status")).to_have_text("Model selected")
            pg.locator("#chat-input").fill("cancel me");pg.locator("#chat-send").click()
            expect(pg.locator("#chat-status")).to_have_text("Generating…")
            pg.locator("#chat-cancel").click()
            expect(pg.locator("#chat-error")).to_contain_text("Request cancelled")
            pg.wait_for_timeout(2300)
            expect(pg.locator("#chat-messages")).not_to_contain_text("cancel me")
            expect(pg.locator("#chat-status")).to_have_text("Model selected")
            if pg.locator("#chat-more").get_attribute("aria-expanded")!="true":pg.locator("#chat-more").click()
            pg.locator("#chat-clear").click()
            expect(pg.locator("#chat-messages")).to_contain_text("Start a conversation")
            pg.locator("#chat-input").fill("private conversation");pg.locator("#chat-send").click()
            expect(pg.locator("#chat-messages")).to_contain_text("Fixture reply: private conversation")
            expect(pg.locator("#chat-status")).to_have_text("Model selected")
            pg.get_by_role("button",name="Connections",exact=True).click()
            pg.locator("#adapter-name").fill("AI test adapter");pg.locator("#adapter-id").fill(aid)
            pg.get_by_role("button",name="Register adapter").click()
            item=pg.locator("#lab-endpoints .item").filter(has_text="AI test adapter")
            expect(item).to_contain_text(aid)
            app=ctx.new_page();app.on("pageerror",lambda e: errors.append(str(e)));app.goto("chrome-extension://"+aid+"/adapter.html")
            app.locator("#bridge").fill(eid);app.locator("#connect").click()
            expect(item).to_contain_text("Text statistics");item.get_by_role("button",name="Approve selected").click()
            expect(app.locator("#send")).to_be_disabled()
            pg.locator("#ai-endpoint-enable").click()
            expect(pg.locator("#lab-endpoints .item").filter(has_text="Ollama AI")).to_contain_text("fixture:latest")
            expect(app.locator("#send")).to_be_disabled()
            pg.locator("#link-from").select_option("ext-"+aid);pg.locator("#link-to").select_option("provider-ollama");pg.locator("#link-create").click()
            expect(app.locator("#peer")).to_have_value("provider-ollama")
            app.locator("#message").fill("isolated adapter prompt");app.locator("#send").click()
            expect(app.locator("#result")).to_contain_text("Fixture reply: isolated adapter prompt")
            pg.get_by_role("button",name="Unlink",exact=True).click();expect(app.locator("#send")).to_be_disabled()
            pg.get_by_role("button",name="Home",exact=True).click();pg.get_by_role("button",name="AI Chat Bridge").click()
            expect(pg.locator("#chat-messages")).to_contain_text("private conversation")
            expect(pg.locator("#chat-messages")).not_to_contain_text("isolated adapter prompt")
            print("Adapter AI discovery, explicit link, isolated prompt, result and revocation PASS",flush=True)
            assert not errors,errors
            print("Ollama NDJSON fixture, incremental response, cancellation, session recovery and clear PASS (test-only pre-grant)",flush=True)
        finally:ctx.close()
def qualify_identity_api():
    # Separate relocated unpacked copy; test-only pregrant, no real login.
    with TemporaryDirectory() as tmp,sync_playwright() as pw:
        root=Path(tmp);gateway=root/"relocated-companion";extract(DIST/"sdk/gateway-companion.zip",gateway)
        path=gateway/"manifest.json";manifest=json.loads(path.read_text())
        assert manifest["optional_permissions"]==["identity"]
        manifest.pop("optional_permissions");manifest["permissions"]=["identity"];path.write_text(json.dumps(manifest))
        ctx=pw.chromium.launch_persistent_context(str(root/"profile"),channel="chromium",headless=True,args=["--disable-extensions-except="+str(gateway),"--load-extension="+str(gateway),"--no-proxy-server"])
        try:
            gid="bakopgdliifmlicbakeolfafgbhelekp"
            page=ctx.new_page();page.goto("chrome-extension://"+gid+"/gateway.html")
            expect(page.locator("#identity-status")).to_have_text("Browser callback verified. Login and pairing remain disabled.")
            actual=page.evaluate("()=>chrome.identity.getRedirectURL('oauth/companion')")
            assert actual=="https://"+gid+".chromiumapp.org/oauth/companion",actual
            assert page.evaluate("()=>chrome.runtime.id")==gid
            print("Relocated companion ID and actual Chromium identity redirect API PASS (test-only permission grant; no login)",flush=True)
        finally:ctx.close()

def qualify_main_identity():
    with TemporaryDirectory() as tmp,sync_playwright() as pw:
        root=Path(tmp);extract(DIST/"superior-mi-extension.zip",root);ext=root/"extension"
        path=ext/"manifest.json";manifest=json.loads(path.read_text());assert "key" not in manifest
        hosts=["https://openai-plugin.onrender.com/*","https://organic-school-43-staging.authkit.app/*"]
        assert "host_permissions" not in manifest
        assert set(manifest["optional_host_permissions"])==set(["https://superior-mi-labs.github.io/*","http://127.0.0.1/*"]+hosts)
        # Test-only pregrants; real users must approve optional permissions.
        manifest["optional_permissions"].remove("identity");manifest["permissions"].append("identity")
        for host in hosts:manifest["optional_host_permissions"].remove(host)
        manifest["host_permissions"]=hosts;path.write_text(json.dumps(manifest))
        ctx=pw.chromium.launch_persistent_context(str(root/"profile"),channel="chromium",headless=True,args=["--disable-extensions-except="+str(ext),"--load-extension="+str(ext),"--no-proxy-server"])
        try:
            worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker");eid=worker.url.split("/")[2]
            page=ctx.new_page();page.goto("chrome-extension://"+eid+"/gateway.html")
            expect(page.locator("#identity-status")).to_have_text("Browser callback verified. Device pairing remains disabled.")
            expect(page.locator("#callback")).to_have_value("https://"+eid+".chromiumapp.org/oauth/companion")
            assert page.evaluate("()=>chrome.identity.getRedirectURL('oauth/companion')")=="https://"+eid+".chromiumapp.org/oauth/companion"
            expect(page.locator("#account-status")).to_have_text("Not checked.")
            hub_link=page.locator("#hub-account")
            expect(hub_link).to_have_attribute("href","https://superior-mi-hub.onrender.com/account#integrations")
            expect(hub_link).to_have_attribute("target","_blank")
            expect(hub_link).to_have_attribute("rel","noopener noreferrer")
            expect(hub_link).to_have_attribute("referrerpolicy","no-referrer")
            # Navigation is not a sign-in or remote connection; never follow the live link in this fixture.
            # Synthetic provider/gateway only; exercise the real built page,
            # Chromium permissions API, callback API, DOM and SDK composition.
            worker.evaluate("""()=>{
              const base="https://openai-plugin.onrender.com",issuer="https://organic-school-43-staging.authkit.app";
              const resource=base+"/companion",metadata=base+"/.well-known/oauth-protected-resource/companion";
              const redirect=chrome.identity.getRedirectURL("oauth/companion"),token="fixture.header.signature";
              globalThis.accountFixture={requests:[],launches:0,hold:false,finish:null,wrongIssuer:false,gatewayStatus:200,expiresIn:300};
              const f=globalThis.accountFixture;
              globalThis.fetch=async(url,o)=>{
               f.requests.push(url);
               if(o.credentials!=="omit"||o.redirect!=="error")throw Error("invalid network options");
               if(url===metadata){
                if(o.headers.authorization!==undefined)throw Error("unexpected credential");
                return Response.json({resource,authorization_servers:[f.wrongIssuer?"https://other.example.test":issuer],scopes_supported:["openid"],bearer_methods_supported:["header"],smi_companion:{version:1,client_id:"client_fixture",redirect_uri:redirect}});
               }
               if(url===issuer+"/oauth2/token"){
                if(o.body.get("client_secret")!==null||o.body.get("resource")!==resource||o.body.getAll("resource").length!==1||o.body.get("redirect_uri")!==redirect||!o.body.get("code_verifier"))throw Error("invalid public exchange");
                return Response.json({access_token:token,token_type:"bearer",expires_in:f.expiresIn,refresh_token:"discard-me"});
               }
               if(url===resource){
                if(o.headers.authorization!=="Bearer "+token)throw Error("missing credential");
                if(f.gatewayStatus!==200)return Response.json({error:"private provider detail"},{status:f.gatewayStatus});
                return Response.json({status:"ok",authenticated:true,deviceEnrolled:false,browserBridge:"not-connected"});
               }
               throw Error("unexpected endpoint");
              };
              chrome.identity.launchWebAuthFlow=({url,interactive},done)=>{
               const u=new URL(url);f.launches++;
               if(!interactive||u.origin!==issuer||u.pathname!=="/oauth2/authorize"||u.searchParams.get("resource")!==resource||u.searchParams.get("redirect_uri")!==redirect||u.searchParams.get("code_challenge_method")!=="S256"||!u.searchParams.get("nonce"))throw Error("invalid launch");
               const callback=redirect+"?code=fixture&state="+u.searchParams.get("state");
               if(f.hold){f.finish=()=>done(callback);return;}
               done(callback);
              };
            }""")
            assert worker.evaluate("()=>accountFixture.requests.length")==0
            expect(page.locator("#installation-status")).to_have_text("Browser not prepared.")
            assert page.evaluate("async()=>!!(await chrome.runtime.sendMessage({type:'installation.prepare',resource:'https://other.example.test/companion'})).error")
            assert page.evaluate("async()=>!!(await chrome.runtime.sendMessage({type:'installation.prove',challenge:'arbitrary'})).error")
            page.locator("#installation-prepare").click()
            expect(page.locator("#installation-status")).to_have_text("Browser prepared locally. Not enrolled; remote access disabled.")
            assert page.evaluate("async()=>{const r=await chrome.runtime.sendMessage({type:'installation.status'});return JSON.stringify(r)===JSON.stringify({installation:{status:'prepared',deviceEnrolled:false,remoteAccess:false}})}")
            assert worker.evaluate("()=>accountFixture.requests.length")==0
            page.locator("#account-check").click()
            expect(page.locator("#account-status")).to_have_text("Account authentication passed. Device not enrolled; remote access disabled.")
            assert worker.evaluate("()=>accountFixture.requests.length")==3
            assert worker.evaluate("()=>accountFixture.launches")==1
            expect(page.locator("#account-receipt")).to_contain_text("Last check: passed")
            dashboard=ctx.new_page();dashboard.goto("chrome-extension://"+eid+"/popup.html")
            expect(dashboard.locator("#account-receipt")).to_contain_text("Last check: passed")
            expect(dashboard.locator("#account-session-state")).to_contain_text("Signed in")
            expect(dashboard.locator("#account-expiry")).to_contain_text("ends on browser restart")
            expect(page.locator("#account-expiry")).to_have_text(dashboard.locator("#account-expiry").inner_text())
            assert page.evaluate("async()=>{const r=await chrome.runtime.sendMessage({type:'account.status'});return r.account.status==='signed-in'&&!JSON.stringify(r).includes('fixture.header.signature')}")
            assert dashboard.evaluate("async()=>!!(await chrome.runtime.sendMessage({type:'account.signOut'})).error")
            assert page.evaluate("async()=>!!(await chrome.runtime.sendMessage({type:'account.recheck',accessToken:'must-not-be-accepted'})).error")
            assert page.evaluate("async()=>!!(await chrome.runtime.sendMessage({type:'account.status',subject:'caller-supplied'})).error")
            # Same-extension subframe is not the top-level trusted account UI.
            page.evaluate("""()=>{const f=document.createElement('iframe');f.name='account-denied-frame';f.src=chrome.runtime.getURL('gateway.html');document.body.append(f)}""")
            page.wait_for_function("()=>document.querySelector('iframe[name=account-denied-frame]')?.contentDocument?.readyState==='complete'")
            subframe=page.frame(name="account-denied-frame")
            assert subframe is not None
            assert subframe.evaluate("async()=>!!(await chrome.runtime.sendMessage({type:'account.signOut'})).error")
            assert subframe.evaluate("async()=>!!(await chrome.runtime.sendMessage({type:'account.status'})).error")
            page.evaluate("()=>document.querySelector('iframe[name=account-denied-frame]').remove()")
            assert page.evaluate("async()=> (await chrome.runtime.sendMessage({type:'account.status'})).account.status==='signed-in'")
            assert dashboard.evaluate("async()=>!!(await chrome.runtime.sendMessage({type:'installation.prepare'})).error")
            page.locator("#account-sign-out").click()
            expect(dashboard.locator("#account-session-state")).to_have_text("Not signed in")
            expect(dashboard.locator("#account-expiry")).to_contain_text("expire automatically")
            expect(page.locator("#account-expiry")).to_have_text(dashboard.locator("#account-expiry").inner_text())
            assert page.evaluate("async()=>!(await chrome.storage.session.get('smi.account.session.v1'))['smi.account.session.v1']")
            expect(page.locator("#installation-status")).to_have_text("Browser prepared locally. Not enrolled; remote access disabled.")
            assert page.evaluate("async()=>{const r=await chrome.runtime.sendMessage({type:'installation.status'});return r.installation.status==='prepared'&&!r.installation.remoteAccess&&!r.installation.deviceEnrolled}")
            print("Packaged worker local preparation, no network, no key disclosure, sender denial and sign-out independence PASS",flush=True)
            assert "fixture.header.signature" not in page.locator("body").inner_text()
            assert page.evaluate("async()=>!JSON.stringify(await chrome.storage.local.get(null)).includes('fixture.header.signature')")
            expect(page.locator("#status")).to_have_text("Disconnected")
            worker.evaluate("()=>{accountFixture.hold=true}")
            page.locator("#account-check").click()
            expect(page.locator("#account-status")).to_contain_text("complete sign-in in the provider window")
            for _ in range(100):
                if worker.evaluate("()=>typeof accountFixture.finish==='function'"):break
                page.wait_for_timeout(50)
            assert worker.evaluate("()=>typeof accountFixture.finish==='function'")
            page.locator("#account-cancel").click()
            expect(page.locator("#account-status")).to_contain_text("Account check cancelled.")
            worker.evaluate("()=>accountFixture.finish()")
            expect(page.locator("#account-check")).to_be_enabled()
            assert worker.evaluate("()=>accountFixture.requests.length")==4
            expect(page.locator("#account-status")).to_contain_text("Account check cancelled.")
            worker.evaluate("()=>{accountFixture.hold=false;accountFixture.wrongIssuer=true}")
            page.locator("#account-check").click()
            expect(page.locator("#account-status")).to_contain_text("[metadata_mismatch]")
            expect(dashboard.locator("#account-receipt")).to_contain_text("Last check: failed (metadata_mismatch)")
            assert worker.evaluate("()=>accountFixture.launches")==2
            assert worker.evaluate("()=>accountFixture.requests.length")==5
            worker.evaluate("()=>{accountFixture.wrongIssuer=false;accountFixture.gatewayStatus=401}")
            page.locator("#account-check").click()
            expect(page.locator("#account-status")).to_contain_text("[gateway_credential_rejected]")
            expect(page.locator("#account-receipt")).to_contain_text("gateway_credential_rejected")
            assert "private provider detail" not in page.locator("body").inner_text()
            expect(page.locator("#account-session-state")).to_have_text("Not signed in")
            expect(page.locator("#account-expiry")).to_contain_text("expire automatically")
            worker.evaluate("()=>{accountFixture.gatewayStatus=200}")
            page.locator("#account-check").click()
            expect(page.locator("#account-session-state")).to_contain_text("Signed in")
            worker.evaluate("()=>{accountFixture.gatewayStatus=503}")
            page.locator("#account-recheck").click()
            expect(page.locator("#account-status")).to_contain_text("[gateway_unavailable]")
            expect(page.locator("#account-session-state")).to_have_text("Not signed in")
            assert page.evaluate("async()=>!(await chrome.storage.session.get('smi.account.session.v1'))['smi.account.session.v1']")
            # Starting an account replacement hides the old session while the
            # provider window is pending, even from a different UI surface.
            worker.evaluate("()=>{accountFixture.gatewayStatus=200;accountFixture.hold=false;accountFixture.finish=null}")
            page.locator("#account-check").click()
            expect(dashboard.locator("#account-session-state")).to_contain_text("Signed in")
            expect(page.locator("#account-check")).to_be_enabled()
            worker.evaluate("()=>{accountFixture.hold=true;accountFixture.finish=null}")
            page.locator("#account-check").click()
            for _ in range(100):
                if worker.evaluate("()=>typeof accountFixture.finish==='function'"):break
                page.wait_for_timeout(50)
            assert worker.evaluate("()=>typeof accountFixture.finish==='function'")
            expect(dashboard.locator("#account-session-state")).to_have_text("Signing in…")
            assert page.evaluate("async()=>{const r=await chrome.runtime.sendMessage({type:'account.status'});return r.account.status==='signed-out'&&r.account.busy}")
            assert page.evaluate("async()=>!(await chrome.storage.session.get('smi.account.session.v1'))['smi.account.session.v1']")
            page.locator("#account-cancel").click()
            expect(page.locator("#account-status")).to_contain_text("Account check cancelled.")
            worker.evaluate("()=>accountFixture.finish()")
            expect(page.locator("#account-check")).to_be_enabled()
            expect(dashboard.locator("#account-session-state")).to_have_text("Not signed in")
            # Short-lived synthetic credential only: an open workspace, toolbar
            # and account page must agree on expiry; no network renewal.
            workspace=ctx.new_page();workspace.goto("chrome-extension://"+eid+"/index.html#chat")
            expect(workspace.locator("#account-receipt")).to_contain_text("Not signed in")
            worker.evaluate("()=>{accountFixture.hold=false;accountFixture.finish=null;accountFixture.expiresIn=6}")
            before=worker.evaluate("()=>accountFixture.requests.length")
            page.locator("#account-check").click()
            expect(page.locator("#account-session-state")).to_contain_text("Signed in")
            expect(dashboard.locator("#account-session-state")).to_contain_text("Signed in")
            expect(workspace.locator("#account-receipt")).to_contain_text("Signed in")
            expect(workspace.locator("#account-workspace-expiry")).to_contain_text("ends on browser restart")
            expect(page.locator("#account-session-state")).to_have_text("Not signed in",timeout=15000)
            expect(dashboard.locator("#account-session-state")).to_have_text("Not signed in",timeout=10000)
            expect(workspace.locator("#account-receipt")).to_contain_text("Not signed in",timeout=10000)
            expect(page.locator("#account-recheck")).to_be_disabled()
            expect(dashboard.locator("#account")).to_have_text("Sign in")
            assert worker.evaluate("()=>accountFixture.requests.length")==before+3
            assert page.evaluate("async()=>!(await chrome.storage.session.get('smi.account.session.v1'))['smi.account.session.v1']")
            workspace.close()
            print("Three open account surfaces converge after synthetic issuer expiry; no renewal PASS",flush=True)
            print("Packaged account boundary: top-level sender, exact commands, replacement and cancellation PASS",flush=True)
            print("Packaged account feedback: credential rejection, service unavailable, fail-closed recheck and expiry guidance PASS",flush=True)
            print("Main extension worker account session, cross-surface sign-out, cancellation and callback PASS (synthetic provider; no live login)",flush=True)
        finally:ctx.close()

def qualify_debugger_candidate():
    subprocess.run(["python3",str(ROOT/"scripts/build_debugger_candidate.py")],check=True)
    archive=ROOT/"dist-debugger"/"superior-mi-debugger-development.zip"
    with TemporaryDirectory() as temp,sync_playwright() as pw,ThreadingHTTPServer(("127.0.0.1",0),FixtureHandler) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        root=Path(temp);extract(archive,root)
        ext=root/"extension";path=ext/"manifest.json";manifest=json.loads(path.read_text())
        assert "debugger" in manifest["permissions"] and "debugger" not in manifest["optional_permissions"]
        # Test-only tabs grant; debugger is a deliberate required permission
        # of the separate candidate build, not the normal package.
        manifest["optional_permissions"].remove("tabs");manifest["permissions"].append("tabs");path.write_text(json.dumps(manifest))
        ctx=pw.chromium.launch_persistent_context(str(root/"profile"),channel="chromium",headless=True,args=["--disable-extensions-except="+str(ext),"--load-extension="+str(ext),"--no-proxy-server"])
        try:
            ctx.set_default_timeout(12000)
            worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event("serviceworker")
            eid=worker.url.split("/")[2]
            fixture=ctx.new_page();fixture.goto("http://127.0.0.1:"+str(server.server_port)+"/")
            workbench=ctx.new_page();workbench.goto("chrome-extension://"+eid+"/browser-workbench.html")
            expect(workbench.locator("#debug-status")).to_contain_text("Debugger permission available")
            workbench.locator("#refresh").click()
            expect(workbench.locator("#tab")).to_contain_text("Shield fixture")
            tab_id=workbench.evaluate("async()=> (await chrome.tabs.query({})).find(t=>t.title==='Shield fixture').id")
            workbench.locator("#tab").select_option(str(tab_id))
            workbench.on("dialog",lambda d:d.accept())
            workbench.locator("#debug-run").click()
            expect(workbench.locator("#debug-result")).to_contain_text("dimensions",timeout=12000)
            result=json.loads(workbench.locator("#debug-result").inner_text())
            assert set(result)=={"origin","dimensions","metrics"},result
            assert result["dimensions"].get("viewportWidth",0)>0,result
            assert set(result["metrics"])<={"Documents","Frames","Nodes","LayoutCount","RecalcStyleCount","TaskDuration","JSHeapUsedSize","JSHeapTotalSize"}
            # The worker must have detached; a CDP command from the extension
            # without an attached session is rejected (no generic UI route).
            detached=workbench.evaluate("async id=>{try{await chrome.debugger.sendCommand({tabId:id},'Page.getLayoutMetrics');return false;}catch{return true;}}",tab_id)
            assert detached
            print("Actual Chromium debugger candidate: bounded layout/performance diagnostics and detach PASS (synthetic fixture)",flush=True)
        finally:ctx.close()

if __name__=="__main__":
    run()
    qualify_chat()
    qualify_identity_api()
    qualify_main_identity()
    qualify_debugger_candidate()

