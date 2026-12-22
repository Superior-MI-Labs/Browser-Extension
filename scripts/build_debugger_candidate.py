"""Build a separately labelled debugger-permission candidate, never in public Pages dist."""
from pathlib import Path
import json
import zipfile
root=Path(__file__).resolve().parents[1]
source=root/"dist"/"superior-mi-extension.zip"
target=root/"dist-debugger"/"superior-mi-debugger-development.zip"
target.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(source) as src,zipfile.ZipFile(target,"w",zipfile.ZIP_DEFLATED) as dst:
    for item in src.infolist():
        data=src.read(item.filename)
        if item.filename=="extension/manifest.json":
            manifest=json.loads(data)
            assert "debugger" not in manifest["permissions"] and "debugger" not in manifest["optional_permissions"]
            manifest["name"]="Superior MI Browser Extension - Debugger Development"
            manifest["permissions"].append("debugger")
            data=(json.dumps(manifest,indent=2)+"\n").encode()
        dst.writestr(item.filename,data)
print("Built debugger development candidate",target)
