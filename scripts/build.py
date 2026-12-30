"""Build and verify the isolated desktop archive; never publish it.

The packaging boundary is deliberately strict. Future permission or manifest
changes need an explicit review and an intentional change to this policy.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED
import hashlib
import json
import os
import re

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "superior-mi-desktop-development.zip"
CSP = "script-src 'self'; object-src 'none'; connect-src 'none'; base-uri 'none'; form-action 'none'"
ROOT_FILES = {"manifest.json", "background.js", "catalog.js", "main.js", "desktop.css", "desktop.html", "popup.html"}
ICONS = {str(size): f"assets/icon{size}.png" for size in (16, 32, 48, 128)}
MANIFEST_FIELDS = {"manifest_version", "name", "version", "description", "minimum_chrome_version",
                   "action", "icons", "content_security_policy", "permissions", "background"}

def require(condition, message):
    if not condition:
        raise ValueError(message)

def validate_manifest(manifest, package_version):
    require(isinstance(manifest, dict) and set(manifest) == MANIFEST_FIELDS, "Unreviewed manifest field")
    require(manifest["manifest_version"] == 3, "Expected MV3")
    require(isinstance(package_version, str) and re.fullmatch(r"\d+\.\d+\.\d+", package_version)
            and manifest["version"] == package_version, "Package and manifest versions must match")
    require(manifest["minimum_chrome_version"] == "116", "Unreviewed browser minimum")
    require(manifest["permissions"] == ["storage"], "Unreviewed browser grants")
    require(manifest["background"] == {"service_worker": "background.js", "type": "module"}, "Unreviewed background")
    require(manifest["content_security_policy"] == {"extension_pages": CSP}, "Unreviewed CSP")
    require(manifest["action"] == {"default_title": "Superior MI Desktop", "default_popup": "popup.html",
                                  "default_icon": {key: ICONS[key] for key in ("16", "32")}}, "Unreviewed toolbar action")
    require(manifest["icons"] == ICONS, "Unexpected extension icons")
    require(all(isinstance(manifest[k], str) and manifest[k] for k in ("name", "description")), "Missing metadata")

def package_sources(source):
    require(source.is_dir() and not source.is_symlink(), "Invalid extension root")
    files = {}
    for item in sorted(source.rglob("*")):
        path = item.relative_to(source)
        require(not item.is_symlink(), f"Symlink in extension: {path}")
        if item.is_dir():
            require(path.as_posix() in {"apps", "engine", "assets"}, f"Unreviewed directory: {path}")
            continue
        require(item.is_file(), f"Not a regular file: {path}")
        allowed = path.as_posix() in ROOT_FILES or len(path.parts) == 2 and (
            (path.parts[0] in {"apps", "engine"} and re.fullmatch(r"[a-z][a-z0-9-]*\.js", path.name)) or
            (path.parts[0] == "assets" and re.fullmatch(r"[a-z][a-z0-9-]*\.(png|webp)", path.name)))
        require(allowed, f"Unexpected package file: {path}")
        files[path.as_posix()] = item.read_bytes()
    require(ROOT_FILES <= files.keys() and set(ICONS.values()) <= files.keys(), "Missing required extension source")
    return files

def source_digest(files):
    paths = [{"path": name, "sha256": hashlib.sha256(data).hexdigest()} for name, data in sorted(files.items())]
    return hashlib.sha256(json.dumps(paths, separators=(",", ":")).encode()).hexdigest()

def write_archive(path, files):
    with ZipFile(path, "w", compression=ZIP_DEFLATED, compresslevel=9) as archive:
        for name, data in sorted(files.items()):
            item = ZipInfo(name, (2020, 1, 1, 0, 0, 0))
            item.create_system = 3
            item.compress_type = ZIP_DEFLATED
            item.external_attr = 0o100644 << 16
            archive.writestr(item, data, compresslevel=9)
    with ZipFile(path) as archive:
        require(archive.testzip() is None, "Corrupt ZIP")
        require(archive.namelist() == sorted(files), "Package entry mismatch")
        require(all(archive.read(name) == data for name, data in files.items()), "Package content mismatch")

def build(root=ROOT):
    source, out = root / "extension", root / "dist"
    files = package_sources(source)
    manifest = json.loads(files["manifest.json"])
    package_version = json.loads((root / "package.json").read_text())["version"]
    validate_manifest(manifest, package_version)
    out.mkdir(exist_ok=True)
    # Build twice in the same toolchain from one immutable snapshot, verify both,
    # and publish only the matching bytes to the local dist directory.
    with TemporaryDirectory(dir=out) as tmp:
        first, second = Path(tmp) / "first.zip", Path(tmp) / "second.zip"
        write_archive(first, files)
        write_archive(second, files)
        first_bytes = first.read_bytes()
        require(first_bytes == second.read_bytes(), "Non-reproducible desktop archive")
        digest = hashlib.sha256(first_bytes).hexdigest()
        receipt = {"version": manifest["version"], "package": PACKAGE, "sha256": digest,
                   "track": "isolated-desktop-development", "sourceTreeSha256": source_digest(files),
                   "sourceFiles": len(files)}
        commit = os.getenv("GITHUB_SHA", "")
        if re.fullmatch("[a-f0-9]{40}", commit):
            receipt["sourceCommit"] = commit
        receipt_path = Path(tmp) / "receipt.json"
        receipt_path.write_text(json.dumps(receipt, indent=2) + "\n")
        first.replace(out / PACKAGE)
        receipt_path.replace(out / "development-receipt.json")
    print(f"Built {PACKAGE}: {digest} (reproducible; {len(files)} files)")
    return receipt

if __name__ == "__main__":
    build()
