"""Run with: python tests/app-0218.py (requires Playwright and Chrome)."""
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
        shots=pathlib.Path(tempfile.mkdtemp(prefix='zk218-'))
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
        import sys
        if len(sys.argv)>1:
            page.set_input_files('#refFile',sys.argv[1])
            page.wait_for_timeout(650)
            ev("window.orig=ui.A().ref.path;ui.A().ref=null")
        ev('''()=>{
            const d=ui.D();window.ref=ui.M.createFromString(d,{name:'海风',text:'artist:blue, artist:red',forceGroup:true});
            window.group=ui.M.resolveTicket(d,ref).item;
            group.images=[{id:'prev',path:'app:old',template:'head'}];group.cover='app:old';
            d.history.unshift({url:orig,ref,at:Date.now()});ui.push('viewer',{path:orig});
        }''')
        page.wait_for_timeout(2200)
        shot('viewer')
        click('[data-quick="save"]')
        click('[data-quick="save"]')
        assert ev('group.images.length===2&&group.images[0].path===orig&&ui.M.ticketCover(ui.D(),ref).path===orig')
        click('[data-quick="grade"]')
        page.wait_for_timeout(550)
        print(ev("app.G().palette"))
        if len(sys.argv)>1:
            assert ev("app.G().palette.colors.length===12&&app.G().palette.main==='#AFE3E7'")
        click('#genPalette')
        page.wait_for_timeout(2350)
        shot('colors')
        click('#schemeDone')
        ev('async()=>await app.genOne(app.snapshot())')
        sent=ev("calls.find(c=>c.input).input")
        print(sent)
        assert 'limited color palette' in sent
        if len(sys.argv)>1:assert 'pastel cyan' in sent
        for action in ['vibe','vibe','artist']:
            ev("ui.push('viewer',{path:orig})")
            page.wait_for_timeout(350)
            click('[data-quick="'+action+'"]')
            page.wait_for_timeout(400)
        assert ev("ui.A().vibeIds.length===1&&app.snapshot().vibes[0]===ui.A().vibeIds[0]")
        assert ev("stText.value.includes('artist:blue')&&ui.D().active.id===ref.id")
        assert not errors,errors
        print('app-0218 ok')
        browser.close()
finally:
    server.shutdown()
