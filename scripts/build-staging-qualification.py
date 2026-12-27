"""Build an explicit unshipped operator fixture; no provider contact or secrets."""
import json
import sys
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT=Path(__file__).resolve().parents[1]
QUAL=ROOT/"qualification"
OUT=ROOT/"dist"/"superior-mi-staging-qualification.zip"
ISSUER="https://organic-school-43-staging.authkit.app"
ORIGIN="https://superior-mi-rebuild-qualification.onrender.com"
def build(out):
    binding=json.loads((QUAL/"staging-binding.json").read_text())
    manifest={
        "manifest_version":3,
        "name":"Superior MI · STAGING qualification only",
        "version":"0.0.1",
        "key":binding["publicKey"],
        "permissions":["identity"],
        "host_permissions":[ISSUER+"/*",ORIGIN+"/*"],
        "incognito":"not_allowed",
        "content_security_policy":{"extension_pages":f"script-src 'self'; object-src 'none'; connect-src {ISSUER} {ORIGIN}"},
        "action":{"default_title":"Open staging account qualification"},
        "background":{"service_worker":"background.js"},
    }
    files={"manifest.json":json.dumps(manifest,indent=2).encode()}
    for name in ("fixture.html","fixture.js","fixture.css","background.js"):
        files[name]=(QUAL/"live-fixture"/name).read_bytes()
    for name in ("oauth-core.js","oauth-transaction.js","rebuild-account-check.js"):
        files[name]=(QUAL/name).read_bytes()
    out.parent.mkdir(parents=True,exist_ok=True)
    with ZipFile(out,"w",compression=ZIP_DEFLATED,compresslevel=9) as archive:
        for name,contents in sorted(files.items()):
            item=ZipInfo(name,(2020,1,1,0,0,0))
            item.compress_type=ZIP_DEFLATED
            item.external_attr=0o100644<<16
            archive.writestr(item,contents,compresslevel=9)
    print("Built test-only staging fixture (no sign-in performed).")
if __name__=="__main__":
    if len(sys.argv)!=1:
        raise SystemExit("This script takes no live binding or credential arguments.")
    build(OUT)
