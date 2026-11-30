#!/usr/bin/python3 -I
"""User-operated Linux host registration. No sudo, no browser configuration beyond one manifest."""
import argparse
import json
import os
from pathlib import Path
import re
import stat

HOST = "com.superior_mi.local_bridge"

def registration(profile, extension_id, host):
    if not re.fullmatch(r"[a-p]{32}", extension_id):
        raise ValueError("Invalid browser extension ID")
    profile = Path(profile).expanduser().resolve(strict=True)
    if not profile.is_dir():
        raise ValueError("Select an existing browser user-data directory")
    host = Path(host).resolve(strict=True)
    if not host.is_file():
        raise ValueError("Host file missing")
    path = profile / "NativeMessagingHosts" / (HOST + ".json")
    manifest = {"name": HOST, "description": "Superior MI Local Bridge diagnostic host",
                "path": str(host), "type": "stdio",
                "allowed_origins": ["chrome-extension://" + extension_id + "/"]}
    return path, manifest

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--extension-id", required=True)
    parser.add_argument("--user-data-dir", required=True)
    parser.add_argument("--uninstall", action="store_true")
    args = parser.parse_args()
    if os.geteuid() == 0:
        parser.error("Run as your ordinary desktop user, not root")
    try:
        host = Path(__file__).with_name("host.py")
        path, manifest = registration(args.user_data_dir, args.extension_id, host)
        if args.uninstall:
            if path.is_symlink() or json.loads(path.read_text(encoding="utf-8")) != manifest:
                raise ValueError("Registration does not match; remove manually after review")
            path.unlink()
            print("Removed", path)
            return
        path.parent.mkdir(mode=0o700, exist_ok=True)
        if path.parent.is_symlink() or path.exists() or path.is_symlink():
            raise ValueError("Registration already exists or is a symlink; review/uninstall first")
        if host.is_symlink() or host.stat().st_uid != os.getuid():
            raise ValueError("Host must be a regular file owned by the current user")
        host.chmod(stat.S_IRUSR | stat.S_IWUSR | stat.S_IXUSR)
        with path.open("x", encoding="utf-8") as out:
            json.dump(manifest, out, indent=2)
            out.write("\n")
        print("Registered", path)
        print("Keep this extracted companion directory in place.")
    except (OSError, ValueError) as error:
        parser.error(str(error))

if __name__ == "__main__":
    main()
