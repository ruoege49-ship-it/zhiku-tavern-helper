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
        shots=pathlib.Path(tempfile.mkdtemp(prefix='zk221-'))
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
            const {A,D,db}=__zk;
            window.api=await import('/js/app.js');
            window.ui=await import('/js/ui.js');
            const c=document.createElement('canvas');c.width=416;c.height=608;
            const x=c.getContext('2d');x.fillStyle='#AAB4BD';x.fillRect(0,0,416,608);
            const data=c.toDataURL();window.source=data;
            window.calls=[];
            window.ZK_DEMO={fake:async(url,o)=>{
                const body=JSON.parse(o.body||'{}');calls.push({url,body});
                if(url.includes('encode-vibe'))return {status:200,body:new Uint8Array([1,2,3])};
                if(url.includes('generate-image'))return {status:200,body:new Uint8Array(await (await fetch(data)).arrayBuffer())};
                return {status:200,body:'{}'};
            }};
            A().nai.naiKey='demo';A().gen.pos='garden';A().gen.size='横';
            const {path}=await db.putImage(data);
            await api.placeRef(path);await api.storeResult({image:data,sent:{prompt:'garden'}},'测试');
            await api.showHero();api.renderGen();
        }''')
        assert ev("api.sizeOf().join('x')")== '832x1216'
        assert ev('api.currentModel()').endswith('5-full') and '4-5' not in ev('api.currentModel()')
        click('#entRefB')
        ev("document.querySelector('.gen-scroll').scrollTop=9999")
        click('#modelBtn')
        shot('gen')
        click('[data-model="nai-diffusion-4-5-full"]')
        click('#entVibe')
        import sys
        ev('''async b=>{
            const path=(await ui.db.putImage(b?'data:image/jpeg;base64,'+b:source)).path;
            ui.D().vibeGroups=Object.fromEntries(['二次元','黑白平涂','电影','糖果'].map((name,i)=>['g'+i,{id:'g'+i,name,vibes:Array.from({length:[4,3,2,0][i]},(_,j)=>({
                id:'r'+i+j,name:'lofter_1740978941277',strength:.1,info:1,encodings:{'v4-5full':'YWJj'},
                ...(i===2?{}:j?{thumb:path}:{thumb:'app:missing',path})
            }))}]));
            ui.tab('gen');ui.tab('vibe')
        }''',base64.b64encode(pathlib.Path(sys.argv[1]).read_bytes()).decode() if len(sys.argv)>1 else '')
        assert page.locator('[data-use-group]').count()==4 and not page.locator('[data-vibe]').count()
        click('[data-use-group=g0]')
        page.wait_for_timeout(1400)
        shot('groups')
        assert ev("api.snapshot().vibes.length===4&&document.querySelectorAll('.vMosaic .hasImage').length===7")
        click('[data-use-group=g1]')
        assert ev("api.snapshot().vibes.length===3")
        click('[data-use-group=g1]')
        assert ev("api.snapshot().vibes.length===0")
        click('[data-use-group=g0]')
        click('[data-group=g0]')
        shot('group')
        assert 'lofter_' not in page.inner_text('#vc')
        click('[data-adjust=r00]')
        page.locator('.vValue').first.fill('0.23')
        click('#v-info')
        shot('slider')
        assert ev("document.querySelector('#v-info').value==='0.5'")
        click('#vs')
        click('#vGo')
        ev('async()=>{await api.genOne(api.snapshot());await ui.save({flush:true})}')
        assert ev("calls.find(c=>c.url.includes('encode-vibe')).body.information_extracted===0.5")
        assert ev("JSON.stringify(calls.find(c=>c.url.includes('generate-image')).body.parameters.reference_strength_multiple)==='[0.23,0.1,0.1,0.1]'")
        page.reload(wait_until='networkidle')
        ev("async()=>{window.ui=await import('/js/ui.js');window.api=await import('/js/app.js');ui.tab('vibe')}")
        assert ev("api.snapshot().vibes.length===4&&ui.D().vibeGroups.g0.vibes[0].strength===.23")
        page.set_viewport_size({'width':360,'height':780})
        ev("document.documentElement.dataset.theme='dark'")
        click('[data-group=g2]')
        click('[data-adjust=r20]')
        shot('encoded')
        assert page.is_disabled('#v-info')
        back()
        shot('dark')
        assert ev("document.querySelector('#vc').scrollWidth<=innerWidth") and not errors,errors
        ev("ui.push('data')")
        payload={'kind':'backup','images':[{'ref':'user/files/old.png','file':'images/old.png'}],
                 'data':{'artists':{},'groups':{},'vibeGroups':{'old':{'id':'old','name':'导入组','vibes':[{'id':'old1','thumb':'/user/files/old.png','encodings':{'v4-5full':'YWJj'}}]}}}}
        buf=io.BytesIO()
        with zipfile.ZipFile(buf,'w') as z:
            z.writestr('data.json',json.dumps(payload))
            z.writestr('images/old.png',PNG)
        page.set_input_files('#dImp',{'name':'old.zip','mimeType':'application/zip','buffer':buf.getvalue()})
        click('#diGo')
        page.wait_for_timeout(1200)
        assert ev("ui.D().vibeGroups.old.vibes[0].thumb.startsWith('app:')"),ev('toastT.textContent')
        assert not errors,errors
        print('app-0221 ok')
        browser.close()
finally:
    server.shutdown()
