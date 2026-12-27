"""Build a separate *unqualified* account-enabled staging candidate; never publish."""
from pathlib import Path
from tempfile import TemporaryDirectory
from base64 import b64decode
import argparse
import hashlib
import json
from build import package_sources, validate_manifest, write_archive, require

ROOT=Path(__file__).resolve().parents[1]
def build(root=ROOT,controlled_test=False):
    q=root/"qualification"
    d=json.loads((q/"personal-desktop-binding.json").read_text())
    require(d["status"]=="pending-gateway" and d["scope"]=="openid","Binding not reviewed")
    issuer="https://organic-school-43-staging.authkit.app"
    origin="https://superior-mi-desktop-account-staging.onrender.com"
    require(d["issuer"]==issuer and d["resource"]==origin+"/personal-account","Unexpected staging origin")
    key=b64decode(d["publicKey"],validate=True)
    extid=hashlib.sha256(key).hexdigest()[:32].translate(str.maketrans("0123456789abcdef","abcdefghijklmnop"))
    require(extid==d["extensionId"]=="koibgedlmiccjjjoccjeabhppokdhkpo","Unexpected package identity")
    require(d["redirectPath"]=="oauth/personal-desktop" and d["redirectUri"]==f"https://{extid}.chromiumapp.org/oauth/personal-desktop","Unexpected callback")
    require(d["clientId"]=="client_01MAV6W283MZVA5DB5DSFJNKYA","Unexpected client")
    files=package_sources(root/"extension")
    manifest=json.loads(files["manifest.json"])
    validate_manifest(manifest,json.loads((root/"package.json").read_text())["version"])
    manifest.update(name="Superior MI Desktop (Account Staging)",version="0.16.4",description="Unqualified account staging candidate. No browser or device control.",key=d["publicKey"],permissions=["storage","identity","alarms"],host_permissions=[issuer+"/*",origin+"/*"],incognito="not_allowed")
    manifest["content_security_policy"]["extension_pages"]=f"script-src 'self'; object-src 'none'; connect-src {issuer} {origin}; base-uri 'none'; form-action 'none'"
    files["manifest.json"]=json.dumps(manifest,indent=2).encode()
    overlay=q/"personal-desktop"
    for name in ("main.js","background.js"):
        files[name]=(overlay/name).read_bytes()
    for name in ("personal-session.js","session-core.js","oauth-core.js"):
        files["account/"+name]=(q/name).read_bytes()
    for name in ("binding.js","provider.js","controller.js","remembered.js"):
        files["account/personal-desktop/"+name]=(overlay/name).read_bytes()
    binding={k:d[k] for k in ("issuer","clientId","resource","scope","extensionId","redirectPath","status")}
    binding["redirect"]=d["redirectUri"]
    expected="// Public staging coordinates only; checked against the registration receipt by the builder.\nexport const binding=Object.freeze("+json.dumps(binding,separators=(",",":"))+");\n"
    require(files["account/personal-desktop/binding.js"]==expected.encode(),"Binding mismatch")
    if controlled_test:
        # This opt-in builder can only emit the exact reserved, separately
        # reviewed staging binding. No dynamic endpoint or provider credential.
        require(d.get("controlledTest")=={
            "serviceId":"srv-dcochhss728c738mmolg",
            "resourceId":"authkit_oauth_resource_01MAV918ZYZZRWMEEZS8PFHHYG",
            "gatewayCommit":"a5a6f81ce765b97a030c7d09fdfcd20998b554df",
            "gatewayCiRun":52079756899,"state":"reserved-disabled"
        },"Controlled test binding not reviewed")
        binding["status"]="controlled-test"
        files["account/personal-desktop/binding.js"]=("// Public staging coordinates only; checked against the registration receipt by the builder.\nexport const binding=Object.freeze("+json.dumps(binding,separators=(",",":"))+");\n").encode()
        manifest.update(name="Superior MI Desktop (Controlled Account Test)",version="0.16.5",description="Controlled two-account staging test. Not a release. No browser or device control.")
        files["manifest.json"]=json.dumps(manifest,indent=2).encode()
    archive_name="superior-mi-desktop-account-test.zip" if controlled_test else "superior-mi-desktop-account-staging.zip"
    out=root/"dist";out.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=out) as tmp:
        a,b=Path(tmp)/"a.zip",Path(tmp)/"b.zip"
        write_archive(a,files);write_archive(b,files)
        require(a.read_bytes()==b.read_bytes(),"Non-deterministic staging archive")
        digest=hashlib.sha256(a.read_bytes()).hexdigest()
        a.replace(out/archive_name)
        if controlled_test:
            receipt={"track":"controlled-staging-test","version":manifest["version"],"sha256":digest,"archive":archive_name,"extensionId":extid,"gatewayCommit":d["controlledTest"]["gatewayCommit"],"resource":d["resource"],"release":False}
            (out/"account-test-receipt.json").write_text(json.dumps(receipt,indent=2)+"\n")
    print("Built unqualified account staging candidate:",digest)
    return digest
if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--controlled-test",action="store_true")
    build(controlled_test=parser.parse_args().controlled_test)
