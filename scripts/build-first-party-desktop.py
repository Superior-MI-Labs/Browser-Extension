"""Deterministic staging-only desktop. No synthetic provider, legacy Connect
credential, or test hooks are allowed in the archive. Never publish to main."""
from pathlib import Path
from tempfile import TemporaryDirectory
from base64 import b64decode
import hashlib, json, os, re
from build import package_sources, validate_manifest, write_archive, require

ROOT=Path(__file__).resolve().parents[1]
ARCHIVE="superior-mi-desktop-first-party-test.zip"
VERSION="0.34.0"
def build(root=ROOT):
    q=root/"qualification"
    d=json.loads((q/"first-party-desktop-binding.json").read_text())
    origin="https://superior-mi-desktop-account-staging.onrender.com"
    ext="koibgedlmiccjjjoccjeabhppokdhkpo"
    require(set(d)=={"schema","track","publicKey","extensionId","redirectPath","redirectUri","origin","clientId","providerCallback","protocol","gatewayCommit","gatewayCI"},"Unexpected first-party binding fields")
    require(d["schema"]==1 and d["track"]=="first-party-desktop-staging","Not staging")
    require(hashlib.sha256(b64decode(d["publicKey"],validate=True)).hexdigest()[:32].translate(str.maketrans("0123456789abcdef","abcdefghijklmnop"))==d["extensionId"]==ext,"Unexpected extension identity")
    require(d["redirectPath"]=="desktop-auth/return" and d["redirectUri"]==origin+"/desktop-auth/return","Unexpected redirect")
    require(d["clientId"]=="client_01MAW4ZCZMYD1D23ZV2Q90CJ4Z" and d["origin"]==origin and d["providerCallback"]==origin+"/desktop-auth/callback" and d["protocol"]=="smi.desktop-auth.v8","Unexpected first-party binding")
    require(re.fullmatch("[a-f0-9]{40}",d["gatewayCommit"]) and isinstance(d["gatewayCI"],int),"Missing broker pin")
    files=package_sources(root/"extension")
    manifest=json.loads(files["manifest.json"])
    validate_manifest(manifest,json.loads((root/"package.json").read_text())["version"])
    manifest.update(name="Superior MI Desktop (First-party Account Test)",version=VERSION,description="First-party staging qualification only. No browser or device control.",
        key=d["publicKey"],permissions=["storage","alarms"],host_permissions=[origin+"/*"],incognito="not_allowed")
    manifest["content_security_policy"]["extension_pages"]=f"script-src 'self'; object-src 'none'; connect-src {origin}; base-uri 'none'; form-action 'none'"
    files["manifest.json"]=json.dumps(manifest,indent=2).encode()
    overlay=q/"first-party-desktop"
    files["main.js"]=(overlay/"main.js").read_bytes()
    files["background.js"]=(overlay/"background.js").read_bytes()
    for name in ("client.js","profile-key.js","session.js","controller.js","entry-view.js","record-keys.js"):
        files["account/"+name]=(overlay/name).read_bytes()
    files["desktop.css"]+=b"\n"+(overlay/"entry.css").read_bytes()
    client=files["account/client.js"].decode()
    for literal in (origin,ext,d["clientId"],d["protocol"],d["redirectPath"]):
        require(literal in client,"Runtime binding differs from review")
    out=root/"dist";out.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=out) as tmp:
        a,b=Path(tmp)/"a.zip",Path(tmp)/"b.zip"
        write_archive(a,files);write_archive(b,files)
        require(a.read_bytes()==b.read_bytes(),"Non-deterministic staging archive")
        digest=hashlib.sha256(a.read_bytes()).hexdigest()
        receipt={"track":"first-party-desktop-staging","version":VERSION,"archive":ARCHIVE,"sha256":digest,"extensionId":ext,"gatewayCommit":d["gatewayCommit"],"gatewayCI":d["gatewayCI"],"release":False}
        commit=os.getenv("GITHUB_SHA","")
        if re.fullmatch("[a-f0-9]{40}",commit):receipt["sourceCommit"]=commit
        a.replace(out/ARCHIVE)
        (out/"first-party-test-receipt.json").write_text(json.dumps(receipt,indent=2)+"\n")
    print("Built first-party staging candidate:",digest)
    return receipt
if __name__=="__main__":build()
