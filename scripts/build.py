"""Build an isolated development archive; never publishes or packages legacy services."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib, json
root = Path(__file__).resolve().parents[1]
source=root/"extension"
out=root/"dist"
out.mkdir(exist_ok=True)
manifest=json.loads((source/"manifest.json").read_text())
for forbidden in ("optional_permissions","host_permissions","optional_host_permissions","content_scripts","externally_connectable","web_accessible_resources","update_url"):
    assert forbidden not in manifest, forbidden
assert manifest["permissions"]==["storage"]
assert manifest["background"]=={"service_worker":"background.js","type":"module"}
assert manifest["action"]["default_popup"]=="popup.html"
name="superior-mi-desktop-development.zip"
archive=out/name
with ZipFile(archive,"w",compression=ZIP_DEFLATED,compresslevel=9) as z:
    for file in sorted(source.rglob("*")):
        if file.is_symlink(): raise ValueError(f"Symlink: {file}")
        if file.is_file():
            item=ZipInfo(file.relative_to(source).as_posix(),(2020,1,1,0,0,0))
            item.compress_type=ZIP_DEFLATED
            item.external_attr=0o100644<<16
            z.writestr(item,file.read_bytes(),compresslevel=9)
with ZipFile(archive) as z:
    assert z.testzip() is None
    assert "manifest.json" in z.namelist()
    assert set(z.namelist())=={p.relative_to(source).as_posix() for p in source.rglob("*") if p.is_file()}
    for path in z.namelist():
        assert z.read(path)==(source/path).read_bytes()
digest=hashlib.sha256(archive.read_bytes()).hexdigest()
(out/"development-receipt.json").write_text(json.dumps({"version":manifest["version"],"package":name,"sha256":digest,"track":"isolated-desktop-development"},indent=2)+'\n')
print(f"Built {name}: {digest}")
