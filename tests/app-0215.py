"""Run with: python tests/app-merged.py (requires Playwright and Chrome)."""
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
        shots=pathlib.Path(tempfile.mkdtemp(prefix='zk215-'))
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
        click('#openDraw')
        page.wait_for_timeout(600)
        shot('draw')
        page.mouse.move(190,340);page.mouse.down();page.mouse.move(220,400,steps=10);page.mouse.up()
        src='dwCanvas.toDataURL()'
        painted=ev(src)
        page.mouse.move(255,310);page.mouse.down();page.wait_for_timeout(550)
        assert ev('!loupe.hidden')
        page.mouse.up()
        assert ev(src)==painted and ev("ui.A().brush.color")=='#FFFFFF'
        click('[data-tool="5"]')
        PNG=base64.b64decode(ev("(()=>{const c=document.createElement('canvas'),x=c.getContext('2d');x.fillStyle='#ff0000';x.fillRect(0,0,300,150);x.fillStyle='#0044ff';x.fillRect(0,0,70,150);return c.toDataURL().split(',')[1]})()"))
        page.set_input_files('#paletteFile',{'name':'测试.png','mimeType':'image/png','buffer':PNG})
        page.wait_for_timeout(650)
        assert not ev('!!app.G().palette')
        click('#useScheme')
        assert ev('!!app.G().palette'),ev('toastT.textContent')
        assert ev("app.G().palette.colors[0]")=='#FF0000'
        page.wait_for_timeout(2000)
        shot('color')
        assert ev("ui.A().brush.palettes.some(p=>p.picked&&p.colors.includes('#FFFFFF'))")
        click('#layerScheme')
        assert ev(src)!=painted
        click('#dwUndo')
        assert ev(src)==painted
        click('#projects')
        click('#projectNew')
        page.fill('#askField','同尺寸作品')
        click('#askYes')
        page.wait_for_timeout(600)
        assert ev(src)!=painted
        ev("ui.A().nai.novelai_seed='456';ui.D().outfits.a.tags=['green shirt']")
        click('#projects')
        shot('projects')
        click('[data-art="1"]')
        page.wait_for_timeout(700)
        assert ev(src)==painted
        assert ev("ui.A().nai.novelai_seed")=='123'
        assert 'red dress' in ev("async()=>(await app.composeNow()).positive")
        click('#localEdit');click('#pickList [data-i="0"]')
        page.wait_for_timeout(400)
        page.mouse.move(160,310);page.mouse.down()
        for x,y in [(260,310),(260,445),(160,445),(160,310)]:page.mouse.move(x,y,steps=5)
        page.mouse.up()
        assert ev("!!document.querySelector('#scaleX')")
        ev("scaleX.value=140;scaleX.dispatchEvent(new Event('input',{bubbles:true}))")
        click('#editBar [data-ok]')
        assert ev(src)!=painted
        click('#dwUndo')
        assert ev(src)==painted
        back()
        ev("async()=>await app.genOne(app.snapshot())")
        assert ev("calls.some(c=>c.input?.includes('limited color palette'))")
        ev("ui.push('inpaint',{path:orig})")
        page.wait_for_timeout(650)
        b=page.locator('#ipMask').bounding_box()
        page.mouse.move(b['x']+b['width']/2,b['y']+b['height']/2);page.mouse.down();page.mouse.move(b['x']+b['width']/2+15,b['y']+b['height']/2,steps=4);page.mouse.up()
        click('#tryOn')
        page.wait_for_timeout(500)
        assert ev("!!document.querySelector('#fitRun')"),ev('toastT.textContent')
        click('[data-fit="0"]');click('[data-fit="1"]')
        shot('fitting')
        click('#fitRun')
        page.wait_for_timeout(2400)
        assert ev("ui.D().history.filter(h=>h.from==='换装').length===2"),ev('toastT.textContent')
        assert ev("calls.at(-1).parameters.seed===calls.at(-2).parameters.seed")
        assert ev('''async()=>{
            const im=new Image();im.src=await ui.db.imageDataUrl(ui.D().history[0].url);await im.decode();
            const t=document.createElement('canvas');t.width=512;t.height=768;
            const x=t.getContext('2d');x.drawImage(im,0,0);
            return x.getImageData(1,1,1,1).data[0]===102&&x.getImageData(256,384,1,1).data[1]===204;
        }''')
        back()
        ev('''()=>{
            ui.D().comicStudio={books:[{id:'episode',name:'第一话',cast:[],pages:[{image:orig,dialogue:'你好！'},{image:orig,dialogue:'第二格'}]}]};
            ui.push('comicEdit','episode');
        }''')
        page.wait_for_timeout(600)
        click('#comicRead');shot('reader');back()
        click('#episode')
        with page.expect_download() as dl:
            click('#pickList [data-i="1"]')
        with zipfile.ZipFile(dl.value.path()) as z:
            assert len(z.namelist())==2 and z.read('001.png')!=z.read('002.png')
        assert not errors,errors
        print('app-0215 ok')
        browser.close()
finally:
    server.shutdown()
