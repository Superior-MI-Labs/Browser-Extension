#!/usr/bin/python3 -I
"""One-shot native messaging host with explicit local read-only file grants."""
import argparse
import os
from pathlib import Path
import stat
import tempfile
import json
import re
import struct
import sys

MAX_FRAME = 8192
MAX_RESPONSE = 65536
MAX_FILE = 4096
MAX_PROJECTS = 8
MAX_FILES = 12
SCOPE_FILE = Path(__file__).resolve().with_name("projects.json")
PROJECT_ID = re.compile(r"[a-z0-9][a-z0-9-]{0,39}")
DIR_FLAGS = os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW | os.O_CLOEXEC
HOST = "com.superior_mi.local_bridge"
VERSION = 1

def read_exact(stream, size):
    parts = bytearray()
    while len(parts) < size:
        chunk = stream.read(size - len(parts))
        if not chunk:
            raise ValueError("truncated")
        parts.extend(chunk)
    return bytes(parts)

def unique_object(pairs):
    obj = {}
    for key, value in pairs:
        if key in obj:
            raise ValueError("duplicate key")
        obj[key] = value
    return obj

def read_frame(stream):
    size = struct.unpack("=I", read_exact(stream, 4))[0]
    if not 0 < size <= MAX_FRAME:
        raise ValueError("frame size")
    return json.loads(read_exact(stream, size).decode("utf-8"), object_pairs_hook=unique_object)

def write_frame(stream, message):
    data = json.dumps(message, ensure_ascii=True, separators=(",", ":")).encode("utf-8")
    if len(data) > MAX_RESPONSE:
        raise ValueError("response size")
    stream.write(struct.pack("=I", len(data)) + data)
    stream.flush()

def valid_relative(value):
    if not isinstance(value, str) or not 1 <= len(value.encode("utf-8")) <= 180:
        raise ValueError("relative path")
    parts = value.split("/")
    if any(not p or p.startswith(".") or p == ".." or any(ord(c) < 32 or ord(c) == 127 or c == "\\" for c in p) for p in parts):
        raise ValueError("relative path")
    return parts

def root_fd(path):
    # Open each absolute component without following symlinks.
    if not isinstance(path, str) or not path.startswith("/") or path == "/":
        raise ValueError("root")
    parts = path.split("/")[1:]
    if any(p in ("", ".", "..") for p in parts):
        raise ValueError("root")
    fd = os.open("/", DIR_FLAGS)
    try:
        for part in parts:
            next_fd = os.open(part, DIR_FLAGS, dir_fd=fd)
            os.close(fd)
            fd = next_fd
        return fd
    except BaseException:
        os.close(fd)
        raise

def read_project_file(project, relative):
    parts = valid_relative(relative)
    if relative not in project["files"]:
        raise ValueError("file not granted")
    fd = root_fd(project["root"])
    try:
        info = os.fstat(fd)
        if (info.st_dev, info.st_ino) != (project["dev"], project["ino"]):
            raise ValueError("root changed; grant again")
        for part in parts[:-1]:
            child = os.open(part, DIR_FLAGS, dir_fd=fd)
            os.close(fd)
            fd = child
        file_fd = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC, dir_fd=fd)
        try:
            info = os.fstat(file_fd)
            if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1 or info.st_size > MAX_FILE:
                raise ValueError("not a bounded regular file")
            data = bytearray()
            while len(data) <= MAX_FILE:
                chunk = os.read(file_fd, MAX_FILE + 1 - len(data))
                if not chunk:
                    break
                data.extend(chunk)
            if len(data) > MAX_FILE or b"\x00" in data:
                raise ValueError("not bounded text")
            return data.decode("utf-8", errors="strict")
        finally:
            os.close(file_fd)
    finally:
        os.close(fd)

def read_scopes(path=SCOPE_FILE):
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK | os.O_CLOEXEC)
    except FileNotFoundError:
        return {}
    with os.fdopen(fd, "rb") as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077 or info.st_nlink != 1:
            raise ValueError("unsafe scope file")
        data = stream.read(65537)
    if len(data) > 65536:
        raise ValueError("scope size")
    scopes = json.loads(data, object_pairs_hook=unique_object)
    if not isinstance(scopes, dict) or len(scopes) > MAX_PROJECTS:
        raise ValueError("scope format")
    for key, project in scopes.items():
        if not PROJECT_ID.fullmatch(key) or not isinstance(project, dict) or set(project) != {"root","dev","ino","files"}:
            raise ValueError("scope format")
        if not isinstance(project["root"], str) or not project["root"].startswith("/") or type(project["dev"]) is not int or type(project["ino"]) is not int:
            raise ValueError("scope format")
        files = project["files"]
        if not isinstance(files, list) or not 1 <= len(files) <= MAX_FILES:
            raise ValueError("scope format")
        for relative in files:
            valid_relative(relative)
        if len(set(files)) != len(files):
            raise ValueError("duplicate file grant")
    return scopes

def save_scopes(scopes, path=SCOPE_FILE):
    # Atomic replacement; no browser message can modify the scope file.
    fd, temporary = tempfile.mkstemp(prefix=".projects-", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as out:
            json.dump(scopes, out, ensure_ascii=True, indent=2)
            out.flush()
            os.fsync(out.fileno())
        os.replace(temporary, path)
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)

def make_project(root, files):
    root = str(Path(root).expanduser().resolve(strict=True))
    # Reject broad home and system roots; grant individual files in a project.
    home = Path.home().resolve()
    if not Path(root).is_relative_to(home) or Path(root) == home:
        raise ValueError("choose a project directory below your home")
    if not 1 <= len(files) <= MAX_FILES or len(set(files)) != len(files):
        raise ValueError("grant 1–12 distinct files")
    fd = root_fd(root)
    try:
        info = os.fstat(fd)
        project = {"root":root, "dev":info.st_dev, "ino":info.st_ino, "files":files}
    finally:
        os.close(fd)
    for relative in files:
        read_project_file(project, relative)
    return project

def project_cli(args):
    parser = argparse.ArgumentParser(description="Manage exact local file grants. No browser request can run this command.")
    commands = parser.add_subparsers(dest="action", required=True)
    grant = commands.add_parser("grant")
    grant.add_argument("id")
    grant.add_argument("root")
    grant.add_argument("files", nargs="+")
    revoke = commands.add_parser("revoke")
    revoke.add_argument("id")
    commands.add_parser("list")
    parsed = parser.parse_args(args)
    if os.geteuid() == 0:
        parser.error("Run as your ordinary desktop user")
    try:
        scopes = read_scopes()
        if parsed.action == "list":
            print(json.dumps({k:{"files":v["files"]} for k,v in scopes.items()}, indent=2))
            return 0
        if not PROJECT_ID.fullmatch(parsed.id):
            raise ValueError("invalid project ID")
        if parsed.action == "grant":
            if parsed.id in scopes or len(scopes) >= MAX_PROJECTS:
                raise ValueError("revoke existing grant first or reduce project count")
            scopes[parsed.id] = make_project(parsed.root, parsed.files)
        else:
            if parsed.id not in scopes:
                raise ValueError("unknown project")
            del scopes[parsed.id]
        save_scopes(scopes)
        print("Project grants updated. Revoke browser permission as an additional access stop.")
        return 0
    except (ValueError, OSError, UnicodeError) as error:
        parser.error(str(error))

def dispatch(msg):
    if not isinstance(msg, dict) or type(msg.get("version")) is not int or msg["version"] != VERSION:
        raise ValueError("protocol")
    request_id = msg.get("id")
    if not isinstance(request_id, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,80}", request_id):
        raise ValueError("id")
    op = msg.get("operation")
    if op == "diagnostic" and set(msg) == {"version", "id", "operation"}:
        output = {"host": HOST, "protocol": VERSION, "capabilities": ["diagnostic", "echo", "projects.list", "projects.read"]}
    elif op == "echo" and set(msg) == {"version", "id", "operation", "text"}:
        text = msg["text"]
        if not isinstance(text, str) or len(text.encode("utf-8")) > 1000:
            raise ValueError("text")
        output = {"text": text}
    elif op == "projects.list" and set(msg) == {"version", "id", "operation"}:
        output = {"projects": [{"id":key,"files":project["files"]} for key,project in read_scopes().items()]}
    elif op == "projects.read" and set(msg) == {"version", "id", "operation", "project", "file"}:
        scopes = read_scopes()
        key = msg["project"]
        if not isinstance(key, str) or key not in scopes:
            raise ValueError("unknown project")
        output = {"project":key,"file":msg["file"],"text":read_project_file(scopes[key],msg["file"])}
    else:
        raise ValueError("operation")
    return {"version": VERSION, "id": request_id, "output": output}

def main():
    if len(sys.argv) > 1 and sys.argv[1] == "--projects":
        return project_cli(sys.argv[2:])
    # Chromium enforces the exact allowlisted extension ID in the host manifest.
    # This argument is a sanity check, not an independent authentication mechanism.
    if len(sys.argv) < 2 or not re.fullmatch(r"chrome-extension://[a-p]{32}/?", sys.argv[1]):
        return 2
    try:
        write_frame(sys.stdout.buffer, dispatch(read_frame(sys.stdin.buffer)))
    except (ValueError, UnicodeError, OSError, RecursionError, TypeError):
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
