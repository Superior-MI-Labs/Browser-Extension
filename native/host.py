#!/usr/bin/python3 -I
"""One-shot diagnostic native messaging host. No filesystem, shell or network operations."""
import json
import re
import struct
import sys

MAX_FRAME = 8192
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
    if len(data) > MAX_FRAME:
        raise ValueError("response size")
    stream.write(struct.pack("=I", len(data)) + data)
    stream.flush()

def dispatch(msg):
    if not isinstance(msg, dict) or type(msg.get("version")) is not int or msg["version"] != VERSION:
        raise ValueError("protocol")
    request_id = msg.get("id")
    if not isinstance(request_id, str) or not re.fullmatch(r"[a-zA-Z0-9-]{1,80}", request_id):
        raise ValueError("id")
    op = msg.get("operation")
    if op == "diagnostic" and set(msg) == {"version", "id", "operation"}:
        output = {"host": HOST, "protocol": VERSION, "capabilities": ["diagnostic", "echo"]}
    elif op == "echo" and set(msg) == {"version", "id", "operation", "text"}:
        text = msg["text"]
        if not isinstance(text, str) or len(text.encode("utf-8")) > 1000:
            raise ValueError("text")
        output = {"text": text}
    else:
        raise ValueError("operation")
    return {"version": VERSION, "id": request_id, "output": output}

def main():
    # Chromium enforces the exact allowlisted extension ID in the host manifest.
    # This argument is a sanity check, not an independent authentication mechanism.
    if len(sys.argv) < 2 or not re.fullmatch(r"chrome-extension://[a-p]{32}/?", sys.argv[1]):
        return 2
    try:
        write_frame(sys.stdout.buffer, dispatch(read_frame(sys.stdin.buffer)))
    except (ValueError, UnicodeError, OSError, RecursionError):
        return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
