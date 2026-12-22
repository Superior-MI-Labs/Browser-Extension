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
for name in ('index.html','style.css','ui.js','core.js','layout.js','updates.js','shield.js','chat.js','handoff.js','commands.js','atlas-view.js','account-status.js','composer-preferences.js','spirits.js','assistant-inputs.js','site-permissions.html','site-permissions.css','site-permissions-ui.js','site-permission-catalog.js','site-settings-contract.js','browser-workbench.html','browser-workbench-ui.js','browser-workbench-contract.js','web-capabilities.html','web-capability-ui.js','web-capability-provider.js'): shutil.copy2(ext/name,preview/name)
# One manually installed companion artifact, byte-identical on both surfaces.
# The nested ZIP is a static user-download resource; never executed by the extension.
companion=dist/'sdk'/'local-bridge-linux.zip'
with zipfile.ZipFile(companion,'w',zipfile.ZIP_DEFLATED) as z:
    for name in ('host.py','install.py'): z.write(root/'native'/name,'local-bridge-linux/'+name)
    z.write(root/'docs'/'LOCAL-BRIDGE.md','local-bridge-linux/README.md')
archive=dist/'superior-mi-extension.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED) as z:
    z.write(companion,'extension/downloads/local-bridge-linux.zip')
    z.write(root/'website'/'sdk'/'client.js','extension/sdk/client.js')
    z.write(root/'website'/'sdk'/'companion-session.js','extension/sdk/companion-session.js')
    z.write(root/'website'/'sdk'/'oauth-preflight.js','extension/sdk/oauth-preflight.js')
    z.write(root/'website'/'sdk'/'installation-proof.js','extension/sdk/installation-proof.js')
    for p in sorted(ext.rglob('*')):
        if p.is_file(): z.write(p,Path('extension')/p.relative_to(ext))
for role in ('A','B'):
    source=root/'examples'/'adapter'
    with zipfile.ZipFile(dist/'sdk'/f'example-adapter-{role.lower()}.zip','w',zipfile.ZIP_DEFLATED) as z:
        manifest=json.loads((source/'manifest.json').read_text())
        manifest['name']=f'SMI Example Adapter {role}'
        manifest['background']['service_worker']=f'adapter-{role.lower()}-worker.js'
        z.writestr('manifest.json',json.dumps(manifest,indent=2))
        z.write(source/'adapter-worker.js',manifest['background']['service_worker'])
        for name in ('adapter.html','adapter.js'): z.write(source/name,name)
        z.write(root/'website'/'sdk'/'client.js','client.js')
        z.write(ext/'style.css','style.css')
source=root/'examples'/'gateway'
with zipfile.ZipFile(dist/'sdk'/'gateway-companion.zip','w',zipfile.ZIP_DEFLATED) as z:
    for name in ('manifest.json','gateway-worker.js','gateway.html','gateway.js'): z.write(source/name,name)
    z.writestr('oauth-preflight.js',(source/'oauth-preflight.js').read_text().replace('../../website/sdk/oauth-preflight.js','./oauth-core.js'))
    z.write(root/'website'/'sdk'/'oauth-preflight.js','oauth-core.js')
    z.write(root/'website'/'sdk'/'client.js','client.js')
    z.write(root/'website'/'sdk'/'companion-session.js','companion-session.js')
    z.write(ext/'style.css','style.css')
version=json.loads((ext/'manifest.json').read_text())['version']
(dist/'release.json').write_text(json.dumps({'schema':1,'version':version,'package':archive.name,'sha256':hashlib.sha256(archive.read_bytes()).hexdigest()},indent=2)+'\n')
(dist/'.nojekyll').touch()
print('Built',version,archive)
