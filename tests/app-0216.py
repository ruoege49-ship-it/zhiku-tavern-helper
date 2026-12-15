"""Run with: python tests/app-0216.py (requires Playwright and Chrome)."""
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
        page = browser.new_page(viewport={'width': 390, 'height': 844}, accept_downloads=True)
        page.set_default_timeout(60000)
        page.add_init_script('window.ZK_DEMO=true')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on("pageerror",lambda e:print(e,flush=True))
        page.goto(url, wait_until='networkidle')


        import tempfile
        shots=pathlib.Path(tempfile.mkdtemp(prefix='zk216-'))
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


        ev('''async()=>{
            window.ui=await import('/js/ui.js');window.app=await import('/js/app.js');
            const d=ui.D();d.characters.c={key:'c',name:'小月',genderId:'girl',appearance:['blue eyes'],outfitId:'a',outfitMode:'fixed',outfits:[]};
            d.outfits={a:{id:'a',name:'红裙',tags:['red dress']},b:{id:'b',name:'衬衣',tags:['blue shirt']}};
            ui.A().cast=['c'];ui.A().nai.naiKey='demo';ui.A().nai.novelai_seed='123';
            const c=document.createElement('canvas');c.width=512;c.height=768;const x=c.getContext('2d');
            x.fillStyle='#665533';x.fillRect(0,0,c.width,c.height);
            window.orig=(await ui.db.putImage(c.toDataURL())).path;
            x.fillStyle='#00cc88';x.fillRect(0,0,c.width,c.height);
            const bytes=new Uint8Array(await (await fetch(c.toDataURL())).arrayBuffer());
            window.calls=[];window.ZK_DEMO={fake:async(url,o)=>{if(o.body)calls.push(JSON.parse(o.body));return {status:200,body:bytes}}};
            app.renderGen();
        }''')
        PNG=base64.b64decode(ev("(()=>{const c=document.createElement('canvas'),x=c.getContext('2d');x.fillStyle='#ff0000';x.fillRect(0,0,300,150);x.fillStyle='#0044ff';x.fillRect(0,0,70,150);return c.toDataURL().split(',')[1]})()"))
        before=ev("[ui.A().brush.color,getComputedStyle(document.body).backgroundColor]")
        click('#genPalette')
        shot('quick')
        click('[data-palette="0"]')
        assert 'blue' in ev("async()=>(await app.composeNow()).positive")
        page.set_input_files('#genColors',{'name':'落日.png','mimeType':'image/png','buffer':PNG})
        page.wait_for_selector('[data-main="#0044FF"]')
        click('[data-main="#0044FF"]')
        shot('palette')
        click('#schemeDone')
        shot('home')
        assert ev("[ui.A().brush.color,getComputedStyle(document.body).backgroundColor]")==before
        ev("async()=>await app.genOne(app.snapshot())")
        sent=ev("calls.find(c=>c.input).input")
        print(sent[:350])
        assert 'predominantly blue color scheme' in sent and 'red accents' in sent
        assert ev('''async()=>{
            const im=new Image();im.src=await ui.db.imageDataUrl(ui.D().history[0].url);await im.decode();
            const x=document.createElement('canvas').getContext('2d');x.drawImage(im,0,0);
            return [...x.getImageData(0,0,1,1).data].join()==='0,204,136,255';
        }''')
        page.reload(wait_until='networkidle')
        ev("async()=>{window.ui=await import('/js/ui.js');window.app=await import('/js/app.js')}")
        assert ev('app.G().palette.main')=='#0044FF'
        click('#genPalette')
        click('#paletteOff')
        assert 'limited color palette' not in ev("async()=>(await app.composeNow()).positive")
        click('[data-palette="0"]')
        assert ev('app.G().palette.main')=='#0044FF'
        assert not errors,errors
        print('app-0216 ok')
        browser.close()
finally:
    server.shutdown()
