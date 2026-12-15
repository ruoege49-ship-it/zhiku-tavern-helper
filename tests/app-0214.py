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
        shots=pathlib.Path(tempfile.mkdtemp(prefix='zk214-'))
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
            window.ui=await import('/js/ui.js');
            window.app=await import('/js/app.js');
            window.wear=await import('/js/wardrobe.js');
            const d=ui.D();
            d.characters.a={name:'小朵',key:'a',appearance:[],outfitMode:'story',outfits:[]};
            d.outfits={
                dress:{id:'dress',kind:'set',name:'裙子',tags:['dress'],accessories:['hat']},
                hat:{id:'hat',kind:'accessory',name:'帽子',tags:['hat']},
                suit:{id:'suit',kind:'set',name:'西装',tags:['suit']}
            };
            ui.tab('char');
        }''')
        click('#charTabs [data-t=outfits]')
        def toggle(item):
            click('[data-outfit-id='+item+']')
            click('[data-wearer=a]')
            back()
        toggle('dress')
        prompt="app.charPrompt(ui.D().characters.a)"
        assert ev(prompt).endswith('dress, hat'),ev(prompt)
        click('#wardrobeFilters [data-filter=accessory]')
        toggle('hat')
        assert 'hat' not in ev(prompt)
        click('#wardrobeFilters [data-filter=all]')
        toggle('suit')
        assert ev(prompt).endswith('suit')
        click('#wardrobeFilters [data-filter=unworn]')
        assert page.locator('[data-outfit-id=dress]').count()==1
        assert page.locator('[data-outfit-id=suit]').count()==0
        click('#tabs [data-tab=gen]')
        click('#openDraw')
        page.wait_for_timeout(600)
        click('#brushList')
        shot('brushes')
        assert page.locator('#brushGrid button').count()==12
        click('[data-pen="6"]')
        def stroke(y):
            page.mouse.move(90,y)
            page.mouse.down()
            page.mouse.move(280,y+70,steps=16)
            page.mouse.up()
        content='dwCanvas.toDataURL()'
        blank=ev(content)
        stroke(230)
        first=ev(content)
        assert first!=blank
        click('#dwLayers')
        click('#layerAdd')
        shot('layers')
        back()
        stroke(350)
        second=ev(content)
        assert first!=second
        click('#dwUndo')
        assert ev(content)==first
        click('#dwRedo')
        assert ev(content)==second
        session=page.context.new_cdp_session(page)
        def touch(kind,pts):
            session.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[dict(x=x,y=y,id=i) for i,(x,y) in enumerate(pts)]})
        touch('touchStart',[(150,260),(240,260)])
        touch('touchMove',[(90,210),(305,330)])
        touch('touchEnd',[])
        assert ev(content)==second
        assert '°' in ev('zoom.textContent'),ev('zoom.textContent')
        click('#zoom')
        assert ev('zoom.textContent')=='100%'
        click('#dwExport')
        click('#pickList [data-i="1"]')
        page.fill('#wmText','测试水印')
        page.select_option('#wmCorner','tile')
        shot('watermark')
        click('#wmSave')
        page.wait_for_timeout(500)
        with page.expect_download() as dl:
            click('#dwExport')
            click('#pickList [data-i="0"]')
        png=dl.value.path().read_bytes()
        assert png.startswith(b'\x89PNG') and png!=base64.b64decode(second.split(',')[1])
        assert ev(content)==second
        ev("async()=>await ui.save({flush:true})")
        page.reload(wait_until='networkidle')
        click('#openDraw')
        page.wait_for_timeout(650)
        assert ev(content)==second
        assert ev("__zk.A().watermark.text")== '测试水印'
        click('#dwLayers')
        assert page.locator('.layerRow').count()==2
        assert not errors,errors
        print('app-0214 ok')
        browser.close()
finally:
    server.shutdown()
