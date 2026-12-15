"""Run with: python tests/app-0220.py (requires Playwright and Chrome)."""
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
        shots=pathlib.Path(tempfile.mkdtemp(prefix='zk220-'))
        print(shots,flush=True)
        ev=page.evaluate
        click=page.click
        def shot(name):
            page.wait_for_timeout(520)
            page.screenshot(path=str(shots/(name+'.png')))
        def long(selector):
            page.locator(selector).first.click(delay=680)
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
            ev("async b=>{window.orig=(await ui.db.putImage('data:image/jpeg;base64,'+b)).path}",base64.b64encode(pathlib.Path(sys.argv[1]).read_bytes()).decode())
        ev('''async()=>{
            app.G().model='nai-diffusion-5-full';app.setPos('窗边的女孩');
            ui.A().trCache={'窗边的女孩':'wrong','蓝色天空':'wrong'};
            ui.D().history.unshift({url:orig,at:Date.now()});await app.showHero(orig);
            ui.D().characters.d={...ui.D().characters.c,key:'d',name:'云朵'};
            ui.D().outfits.h={id:'h',name:'帽子',kind:'accessory',tags:['hat']};
            app.renderGen()
        }''')
        shot('hero')
        click('#quickWear')
        click('[data-dress=b]')
        shot('wear')
        click('[data-piece="1"]');click('[data-dress=h]')
        assert ev("ui.D().characters.c.accessoryIds.includes('h')")
        click('#wearDone')
        pos=ev('async()=> (await app.composeNow()).positive')
        print(pos,flush=True)
        assert 'blue shirt' in pos and 'red dress' not in pos and ev("ui.D().characters.d.outfitId==='a'")
        click('#entFixedB')
        page.fill('#scQ','找不到的词')
        page.fill('#scT','蓝色天空')
        page.fill('#scN','模糊')
        if not ev("ui.A().scene.on"):click('#scOn')
        click('#scSave')
        click('#scSave')
        shot('fixed')
        assert ev("document.querySelector('#scList')._L.length===1&&document.querySelector('#scQ').value===''")
        back()
        assert not ev('calls.length')
        ev('app.genOne(app.snapshot()) .then(()=>true)')
        assert ev("calls.length===1&&['蓝色天空','窗边的女孩','模糊','blue shirt','nai-diffusion-5'].every(t=>JSON.stringify(calls[0]).includes(t))&&!JSON.stringify(calls[0]).includes('wrong')")
        with page.expect_download():click('#heroDownload')
        with page.expect_download():long('#heroImg')
        page.wait_for_timeout(2400)
        click('#heroImg')
        shot('viewer')
        def theme(name):
            ev("t=>{ui.A().theme=t;app.applyTheme()}",name)
        def bg(selector):
            return ev("s=>getComputedStyle(document.querySelector(s)).backgroundColor",selector)
        light=bg('#viewer')
        theme('dark')
        assert bg('#viewer')!=light
        shot('night')
        theme('light')
        page.emulate_media(color_scheme='dark')
        assert bg('#viewer')==light
        theme('auto')
        assert bg('#viewer')!=light
        page.emulate_media(color_scheme='light')
        assert bg('#viewer')==light
        with page.expect_download():long('#viewer')
        with page.expect_download():click('[data-quick=album]')
        back()
        ev('''async()=>{
            const d=ui.D();
            for(const name of ['蝶影','海风']){
                const ref=ui.M.createFromString(d,{name,text:'artist:a, artist:b',forceGroup:true});
                const g=d.groups[ref.id];g.fav=true;g.images=[{path:orig}];
            }
            await ui.save({flush:true});ui.tab('lib');__zk.renderLib()
        }''')
        page.wait_for_timeout(2400)
        shot('library')
        assert ev("document.querySelector('#lib .art img').naturalWidth>360")
        click('#batchDelete');click('#delAll');shot('batch')
        click('#delConfirm');click('#askNo')
        assert ev('Object.keys(ui.D().groups).length===2')
        click('#delConfirm');click('#askYes')
        page.wait_for_timeout(700)
        page.reload(wait_until='networkidle')
        ev("async()=>{window.ui=await import('/js/ui.js');window.app=await import('/js/app.js');window.extra=await import('/js/extra.js')}")
        assert ev("Object.keys(ui.D().groups).length===0&&ui.D().characters.c.outfitId==='b'")
        click('#entFixedB')
        assert ev("document.querySelector('#scList')._L[0].neg==='模糊'")
        back()
        ev("extra.trashRestore(ui.A().trash[0].id);ui.tab('lib')")
        for tab in ['one','fav']:
            click('#libTabs [data-t='+tab+']')
            click('#batchDelete');click('#delAll');click('#delConfirm');click('#askYes')
            page.wait_for_timeout(480)
            ev("extra.trashRestore(ui.A().trash[0].id)")
            assert ev("Object.keys(ui.D().groups).length===2&&Object.values(ui.D().groups).every(g=>g.members.length===2)")
        ev("ui.tab('gen')")
        page.wait_for_timeout(2200)
        click('#openDraw')
        shot('draw')
        assert bg('#draw')==light
        theme('dark')
        shot('drawNight')
        assert bg('#draw')!=light
        assert not errors,errors
        print('0.2.20 passed')
        browser.close()
finally:
    server.shutdown()
