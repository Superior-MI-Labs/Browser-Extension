"""Independently check the exact built ZIP against its source and metadata.

This verifier is a local/CI consistency check, not a signature or an
authorization to publish. Never accept an archive or a revision from an AI
request or use this script as a remote installer.
"""
from pathlib import Path
import argparse
import hashlib
import io
import json
import re
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "superior-mi-extension.zip"
COMPANION = "extension/downloads/local-bridge-linux.zip"
SDK = ("client.js", "companion-session.js", "oauth-preflight.js", "installation-proof.js")

def digest(data):
    return hashlib.sha256(data).hexdigest()

def require(condition, message):
    if not condition:
        raise ValueError(message)

def read_source(root, path):
    require(path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(root.resolve()),
            f"Unsafe or missing source: {path}")
    return path.read_bytes()

def check_zip(data, expected, label):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        names = archive.namelist()
        # Exact set check simultaneously rejects path traversal, absolute names,
        # additional files and unexpected directories. Reject duplicates too.
        require(len(names) == len(set(names)) and set(names) == set(expected),
                f"{label}: unexpected or duplicate archive entries")
        require(archive.testzip() is None, f"{label}: bad ZIP integrity")
        for name, content in expected.items():
            require(archive.read(name) == content, f"{label}: source mismatch for {name}")

def verify(root, dist):
    root, dist = Path(root), Path(dist)
    manifest = read_source(root, root / "extension/manifest.json")
    version = json.loads(manifest)["version"]
    require(isinstance(version, str) and re.fullmatch(r"(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})", version)
            and all(int(part) <= 65535 for part in version.split(".")), "Invalid package version")
    package = (dist / PACKAGE).read_bytes()
    release = json.loads((dist / "release.json").read_text(encoding="utf-8"))
    require(release == {"schema": 1, "version": version, "package": PACKAGE, "sha256": digest(package)},
            "Release metadata does not match the source version and exact ZIP")
    native = (dist / "sdk/local-bridge-linux.zip").read_bytes()
    native_sources = {
        "local-bridge-linux/host.py": read_source(root, root / "native/host.py"),
        "local-bridge-linux/install.py": read_source(root, root / "native/install.py"),
        "local-bridge-linux/README.md": read_source(root, root / "docs/LOCAL-BRIDGE.md"),
    }
    check_zip(native, native_sources, "Native companion")
    expected = {}
    for path in sorted((root / "extension").rglob("*")):
        if path.is_symlink():
            raise ValueError(f"Unsafe package source: {path}")
        if path.is_file():
            expected[path.relative_to(root).as_posix()] = read_source(root, path)
    for name in SDK:
        target = "extension/sdk/" + name
        require(target not in expected, f"Conflicting bundled SDK path: {target}")
        expected[target] = read_source(root, root / "website/sdk" / name)
    require(COMPANION not in expected, "Conflicting native companion path")
    expected[COMPANION] = native
    check_zip(package, expected, "Extension")
    return release

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--commit", help="Expected checked-out Git commit SHA")
    parser.add_argument("--receipt", type=Path, help="Write a CI consistency receipt outside public dist")
    args = parser.parse_args()
    if args.receipt and not args.commit:
        parser.error("--receipt requires --commit")
    if args.commit:
        actual = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
        require(re.fullmatch(r"[0-9a-f]{40}", args.commit) and actual == args.commit, "Checked-out revision mismatch")
        # Untracked/modified tracked source would invalidate the source claim.
        dirty = subprocess.check_output(["git", "status", "--porcelain", "--untracked-files=all", "--",
                                        "extension", "native", "website", "scripts", "docs/LOCAL-BRIDGE.md",
                                        ".github/workflows/pages.yml"], cwd=ROOT, text=True)
        require(not dirty, "Build source has uncommitted changes")
        tracked = set(subprocess.check_output(["git", "ls-files", "-z", "--", "extension"], cwd=ROOT)
                      .decode("utf-8").rstrip("\0").split("\0"))
        packaged = {path.relative_to(ROOT).as_posix() for path in (ROOT / "extension").rglob("*")
                    if path.is_file() or path.is_symlink()}
        require(packaged == tracked, "Extension tree contains missing or untracked package sources")
    release = verify(ROOT, ROOT / "dist")
    if args.receipt:
        target = args.receipt.resolve()
        require(not target.is_relative_to((ROOT / "dist").resolve()), "Receipt must not be in public dist")
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(json.dumps({"schema": 1, "commit": args.commit, "release": release,
                                     "scope": "source-package-consistency-only; not a signature or publication approval"}, indent=2)+"\n")
    print(f"Verified {release['version']} {release['sha256']} against exact package sources")

if __name__ == "__main__":
    main()
