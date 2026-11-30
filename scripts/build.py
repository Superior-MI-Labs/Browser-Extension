from pathlib import Path
import hashlib, json, shutil, zipfile
root=Path(__file__).resolve().parents[1]
dist=root/'dist'
ext=root/'extension'
if dist.exists(): shutil.rmtree(dist)
shutil.copytree(root/'website',dist)
# Share UI and protocol, without publishing an executable privileged worker as part of the demo.
preview=dist/'workspace'
preview.mkdir()
for name in ('index.html','style.css','ui.js','core.js','layout.js','updates.js'): shutil.copy2(ext/name,preview/name)
archive=dist/'superior-mi-extension.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
    for p in sorted(ext.rglob('*')):
        if p.is_file(): z.write(p,Path('extension')/p.relative_to(ext))
version=json.loads((ext/'manifest.json').read_text())['version']
(dist/'release.json').write_text(json.dumps({'schema':1,'version':version,'package':archive.name,'sha256':hashlib.sha256(archive.read_bytes()).hexdigest()},indent=2)+'\n')
(dist/'.nojekyll').touch()
print('Built',version,archive)
