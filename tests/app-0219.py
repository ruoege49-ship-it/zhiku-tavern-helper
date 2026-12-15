"""Run with: python tests/app-0219.py (requires Playwright and Chrome)."""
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
        shots=pathlib.Path(tempfile.mkdtemp(prefix='zk219-'))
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
        import sys,json
        ev("app.G().model='nai-diffusion-4-5-full';app.setPos('magician, butterflies, full body');ui.A().cast=[];app.renderGen()")
        click('#genPalette')
        if len(sys.argv)>1:
            page.set_input_files('#genColors',{'name':'蝶影.jpg','mimeType':'image/jpeg','buffer':pathlib.Path(sys.argv[1]).read_bytes()})
        else:
            page.set_input_files('#genColors',{'name':'蓝紫.png','mimeType':'image/png','buffer':base64.b64decode(ev("(()=>{let c=document.createElement('canvas'),x=c.getContext('2d');x.fillStyle='blue';x.fillRect(0,0,150,150);x.fillStyle='purple';x.fillRect(150,0,150,150);return c.toDataURL().split(',')[1]})()"))})
        page.wait_for_selector('#toneVibe')
        assert not page.is_checked('#toneVibe')
        print(ev('app.G().palette'),flush=True)
        if len(sys.argv)>1:assert ev('app.G().palette.colors.length')==12
        shot('tone')
        click('[data-palette="0"]')
        assert not ev('!!app.G().palette')
        click('[data-palette="0"]')
        click('#schemeDone')
        click('#promptBtn')
        shot('prompt')
        tags=page.inner_text('#ppPos .toneTag')
        back()
        ev('async()=>await app.genOne(app.snapshot())')
        sent=ev('calls.find(c=>c.input).input')
        print(sent,flush=True)
        if len(sys.argv)==1:assert tags=='blue theme, purple theme, limited palette'
        assert tags in sent and '#' not in sent
        assert not ev('calls.some(c=>c.information_extracted!=null)')
        click('#genPalette')
        click('#toneVibe')
        shot('vibe')
        click('#schemeDone')
        ev("async()=>{window.calls.length=0;await app.genOne(app.snapshot())}")
        result=ev('''()=>({info:calls.find(c=>c.image)?.information_extracted, strength:calls.find(c=>c.input)?.parameters.reference_strength_multiple, input:calls.find(c=>c.input)?.input})''')
        print(result,flush=True)
        assert result['info']==.15 and result['strength']==[.5]
        (shots/'request.json').write_text(json.dumps(dict(colors=ev('app.G().palette.colors'),tags=tags,**result),ensure_ascii=False,indent=2),encoding='utf8')
        ev('''async()=>{
            const d=ui.D();window.orig=app.G().palette.path;window.source=await ui.db.imageDataUrl(orig);
            d.history.unshift({url:orig,at:Date.now()})
        }''')
        click('#genPalette')
        page.set_input_files('#genColors',{'name':'暮蓝.txt','mimeType':'text/plain','buffer':b'#181544 #4541a0 #4a86ed #81baf8 #e2f3ff'})
        page.wait_for_function("app.G().palette.name==='暮蓝'")
        click('[data-palette="1"]')
        shot('list')
        click('[data-palette="0"]')
        click('#schemeDone')
        ev("ui.push('viewer',{path:orig})")
        page.wait_for_timeout(2900)
        shot('before')
        n=ev("calls.length")
        click('[data-quick="grade"]')
        page.wait_for_function("ui.D().history[0].from==='AI 调色'")
        page.wait_for_timeout(3100)
        shot('after')
        assert ev("calls.length")==n+1
        assert ev("calls.at(-1).action==='img2img'&&calls.at(-1).parameters.image.length>50&&calls.at(-1).parameters.strength===.32&&calls.at(-1).input.includes('blue theme')")
        assert ev('''async()=>{
            const h=ui.D().history[0],url=await ui.db.imageDataUrl(h.url);
            const a=new Image(),b=new Image();a.src=source;b.src=url;await Promise.all([a.decode(),b.decode()]);
            return source===await ui.db.imageDataUrl(orig)&&url!==source&&b.width===512&&b.height===768&&h.original===orig;
        }''')
        page.reload(wait_until='networkidle')
        assert ev('''async()=>{const ui=await import('/js/ui.js');return ui.D().history[0].from==='AI 调色'&&ui.A().brush.palettes.length===2}''')
        assert not errors,errors
        print('app-0219 ok')
        browser.close()
finally:
    server.shutdown()
