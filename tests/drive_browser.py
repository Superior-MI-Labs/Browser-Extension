"""Local, disposable browser loop. No Google requests, accounts or secret files."""
from pathlib import Path
import subprocess, os, sys
from urllib.parse import urlparse,parse_qs
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright,expect
from first_party_browser import launch,unpack,ORIGIN,gate

ROOT=Path(__file__).resolve().parents[1]
def exercise(pw,local,tmp):
    out=ROOT/'visual-evidence'
    out.mkdir(exist_ok=True)
    package=tmp/'extension'
    package.mkdir()
    unpack(package)
    errors=[]
    src=tmp/'theme.json'
    dst=tmp/'from-drive.json'
    config={'channel':'chromium'}
    def b(name):return p.get_by_role('button',name=name,exact=True)
    ctx=launch(pw,config,tmp/'source',package)
    try:
        p=ctx.new_page();p.goto(ORIGIN+'/desktop.html');gate(p)
        b('Continue locally').click();b('Appearance settings').click()
        b('Azure HUD').click()
        expect(b('Azure HUD')).to_have_attribute('aria-pressed','true')
        p.get_by_label('Wallpaper',exact=True).select_option('stars')
        expect(p.get_by_text('Appearance updated.',exact=True)).to_be_visible()
        b('My themes').click()
        with p.expect_download() as d:b('Export current theme').click()
        d.value.save_as(src)
    finally:ctx.close()
    with pw.chromium.launch(headless=True,channel='chromium',args=['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1','--no-proxy-server']) as browser:
        def route(r):
            url=r.request.url
            if url.startswith(local+'/'):return r.continue_()
            if url.startswith('https://accounts.google.com/test?state='):
                state=parse_qs(urlparse(url).query)['state'][0]
                return r.fulfill(status=302,headers={'Location':local+'/oauth/google/callback?state='+state+'&code=test-code'})
            errors.append('Unexpected external request')
            return r.abort()
        for width in [1120,375]:
            p=browser.new_page(viewport={'width':width,'height':860})
            p.set_default_timeout(6000)
            p.route('**/*',route)
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.goto(local)
            b('Connect Google Drive').click()
            expect(p.get_by_text('test-A@example.test',exact=True)).to_be_visible()
            p.locator('#input').set_input_files({'name':'wrong.json','mimeType':'application/json','buffer':b'{"note":"private"}'})
            expect(p.locator('#message')).to_contain_text('supported')
            p.locator('#input').set_input_files(src)
            expect(p.locator('#values')).to_contain_text('stars')
            b('Cancel').click()
            expect(p.locator('#message')).to_contain_text('Cancelled')
            p.locator('#input').set_input_files(src)
            expect(p.locator('#review')).to_be_visible()
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            p.screenshot(path=str(out/f'drive-review-{width}.png'),full_page=True)
            b('Save to My Drive').click()
            expect(p.locator('#message')).to_contain_text('Copy confirmed')
            expect(p.locator('#history code')).to_have_count(1 if width==1120 else 2)
            p.locator('#history button').first.click()
            b('Read and preview').click()
            expect(p.locator('#values')).to_contain_text('stars')
            with p.expect_download() as d:b('Download theme').click()
            d.value.save_as(dst)
            assert src.read_bytes()==dst.read_bytes()
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            b('End local session').click()
            expect(p.locator('#state')).to_have_text('Ready to connect')
            expect(p.locator('#history code')).to_have_count(0)
            p.close()
    assert errors==[],errors
    ctx=launch(pw,config,tmp/'recipient',package)
    try:
        p=ctx.new_page();p.goto(ORIGIN+'/desktop.html');gate(p)
        b('Continue locally').click();b('Appearance settings').click();b('My themes').click()
        p.locator('.theme-transfer input[type=file]').set_input_files(dst)
        p.get_by_label('Imported theme name',exact=True).fill('Borealis')
        b('Add to My themes').click();b('Apply theme Borealis').click()
        expect(p.get_by_text('Theme applied.',exact=True)).to_be_visible()
        b('Themes').click()
        expect(p.get_by_label('Wallpaper',exact=True)).to_have_value('stars')
    finally:ctx.close()
    print('PASS Desktop export, preview, cancel, simulated Drive create and read at two widths, byte equality, end session, import and apply in a clean Desktop profile')

if __name__=='__main__':
    child=subprocess.Popen(['node','--input-type=module','-e',
        'import {fixture} from "./qualification/drive/test/fixture.mjs";const f=await fixture();console.log(f.local);process.stdin.resume();process.stdin.on("end",()=>f.close())'],
        cwd=ROOT,stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
    try:
        local=child.stdout.readline().strip()
        assert local.startswith('http://127.0.0.1:')
        with sync_playwright() as pw,TemporaryDirectory(prefix='smi-drive-ui-') as tmp:
            exercise(pw,local,Path(tmp))
    finally:
        child.stdin.close()
        child.wait(timeout=10)
