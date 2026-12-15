"""Run with: python tests/app-0222.py (requires Playwright and Chrome)."""
import base64
import functools
import http.server
import io
import json
import pathlib
import threading
import zipfile

from playwright.sync_api import sync_playwright


ROOT = pathlib.Path(__file__).resolve().parents[1]
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==')
class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


handler = functools.partial(QuietHandler, directory=str(ROOT / 'www'))
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{server.server_port}/'

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        page = browser.new_page(viewport={'width': 390, 'height': 844}, accept_downloads=True, has_touch=True)
        page.set_default_timeout(60000)
        page.add_init_script('window.ZK_DEMO=true')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on("pageerror",lambda e:print(e,flush=True))
        page.goto(url, wait_until='networkidle')


        import tempfile
        shots=pathlib.Path(tempfile.mkdtemp(prefix='zk222-'))
        print(shots,flush=True)
        ev=page.evaluate
        click=page.click
        def shot(name):
            page.wait_for_timeout(520)
            page.screenshot(path=str(shots/(name+'.png')))
        def long(selector):
            page.locator(selector).first.click(delay=520)
            page.wait_for_timeout(350)
        def back():
            ev("async()=> (await import('/js/ui.js')).handleBack()")
            page.wait_for_timeout(490)
        ev("async()=>{window.ui=await import('/js/ui.js');ui.push('data')}")
        data={'artists':{},'groups':{'g':{'id':'g','name':'薄雾','members':[],'cover':'/user/images/青 空.png','images':[{'id':'i','path':'/user/images/青 空.png'}]},'e':{'id':'e','name':'雨夜','members':[],'images':[{'id':'broken','path':'user/images/bad.png'}]}},
              'history':[{'id':'h','url':'idb:orig','thumb':'idb:t','at':1200},{'id':'lost','url':'idb:missing','at':1240}],
              'vibeGroups':{'v':{'id':'v','name':'雾','vibes':[{'id':'r','path':'app:missing','name':'云','strength':.6},{'id':'x','encodings':{'v4-5full':'YWJj'}}]}}}
        page.set_input_files('#dImp',{'name':'old.json','mimeType':'application/json','buffer':json.dumps(data).encode()})
        click('#diGo')
        page.wait_for_function("!!__zk.D().groups.g")
        ev("ui.D().groups.g.name='我改的名字';ui.D().vibeGroups.v.vibes[0].strength=.32")
        data['vibeGroups']['v']['vibes'][0]['path']='idb:ref'
        payload={'kind':'backup','data':data,'images':[{'ref':'user/images/%E9%9D%92%20%E7%A9%BA.png','file':'images/1.png'},{'ref':'user/images/bad.png','file':'images/2.png'}],
                 'local':[{'id':'t','file':'local/t.png'},{'id':'idb:ref','file':'local/ref.png'}]}
        buf=io.BytesIO()
        with zipfile.ZipFile(buf,'w',zipfile.ZIP_DEFLATED) as z:
            z.writestr('data.json',json.dumps(payload))
            z.writestr('images/2.png',b'invalid')
            for f in ['images/1.png','local/t.png','local/ref.png']:z.writestr(f,PNG)
        page.set_input_files('#dImp',{'name':'full.zip','mimeType':'application/zip','buffer':buf.getvalue()})
        click('#diGo')
        page.wait_for_timeout(1200)
        print(ev('toastT.textContent'),flush=True)
        assert ev("toastT.textContent.includes('损坏 1 张')")
        page.reload(wait_until='networkidle')
        ev("async()=>{window.ui=await import('/js/ui.js');ui.tab('lib')}")
        page.wait_for_timeout(700)
        assert ev("ui.D().groups.g.images.length===1&&ui.D().groups.g.name==='我改的名字'&&ui.D().groups.g.cover.startsWith('app:')&&ui.D().groups.g.cover===ui.D().groups.g.images[0].path")
        assert ev("ui.D().history.length===2&&ui.D().history.find(x=>x.id==='h').thumb.startsWith('app:')")
        assert ev("ui.D().vibeGroups.v.vibes[0].strength===.32&&ui.D().vibeGroups.v.vibes[0].path.startsWith('app:')")
        assert page.locator('#vc .noimg,#lib .noimg,#lib [data-id=e] .ph').count()==0
        ev("ui.tab('gen');ui.openSheet('history')")
        page.wait_for_timeout(700)
        assert page.locator('#hisGrid button').count()==1
        back()
        ev("ui.tab('vibe')")
        click('[data-group=v]')
        assert not page.locator('[data-vibe=x] i').count()
        click('[data-adjust=r]')
        page.wait_for_timeout(420)
        r=page.locator('#v-strength')
        r.focus()
        r.press('ArrowRight')
        assert r.input_value()=='0.33'
        box=r.bounding_box()
        page.touchscreen.tap(box['x']+box['width']/2,box['y']+box['height']/2)
        assert abs(float(r.input_value())-.5)<.02
        click('#vs')
        assert not errors,errors
        print('app-0222 ok')
        browser.close()
finally:
    server.shutdown()
