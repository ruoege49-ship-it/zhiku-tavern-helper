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
        shots=pathlib.Path(tempfile.mkdtemp(prefix='zk213-'))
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
        file={'name':'雨夜.png','mimeType':'image/png','buffer':PNG}
        page.set_input_files('#vf',[file,file])
        click('#askYes')
        page.wait_for_function("document.querySelectorAll('[data-vibe]').length===2")
        page.locator('[data-vibe]').first.click()
        shot('vibe')
        long('[data-vibe]')
        assert ev("!!document.querySelector('#v-strength')")
        ev("document.querySelector('#v-strength').value=.7")
        click('#vs')
        click('#vGo')
        ev('''async()=>{
            await api.genOne(api.snapshot());await api.genOne(api.snapshot());
            const gens=calls.filter(x=>x.url.includes('generate-image'));
            const p=gens[0].body.parameters;
            if(p.strength!==.6||p.noise!==0||p.reference_strength_multiple[0]!==.7||p.reference_image_multiple_cached[0].data!=='AQID'||gens[0].body.model!=='nai-diffusion-4-5-full'||calls.filter(x=>x.url.includes('encode-vibe')).length!==1)throw Error('generation mismatch');
        }''')
        ev("ui.push('viewer',{path:__zk.D().history[0].url})")
        shot('viewer')
        session=page.context.new_cdp_session(page)
        def touch(kind,points):
            session.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[dict(x=x,y=400,id=i) for i,x in enumerate(points)]})
        touch('touchStart',[150,240]);touch('touchMove',[70,320]);touch('touchEnd',[])
        assert ev('parseFloat(vImg.style.transform.split("scale(")[1])')>1
        touch('touchStart',[70,320]);touch('touchMove',[190,200]);touch('touchEnd',[])
        page.mouse.dblclick(190,400)
        assert 'scale(2.5)' in ev('vImg.style.transform')
        page.mouse.dblclick(190,400)
        page.mouse.move(290,400);page.mouse.down();page.mouse.move(50,400,steps=8);page.mouse.up()
        assert '2 /' in ev('vTitle.textContent')
        page.click('[data-quick=more]')
        shot('actions')
        back();back()
        ev("ui.push('draw')")
        shot('draw')
        for n in [4,12,32]:
            click('[data-px="'+str(n)+'"]')
            assert ev('pixels.textContent')==str(n)+' px'
        page.mouse.move(130,250);page.mouse.down();page.mouse.move(240,310,steps=15);page.mouse.up()
        click('#dwUndo');click('#dwRedo')
        click('[data-tool="5"]')
        shot('color')
        back()
        click('#dwUse')
        page.wait_for_function('__zk.A().ref.strength===.55')
        page.wait_for_timeout(500)
        ev('''()=>{
            const c={key:'c',name:'测试角色',gender:'girl',appearance:[{en:'1boy'}]};
            __zk.D().characters.c=c;
            if(api.genderOf(c)!=='boy')throw Error('legacy');
            ui.tab('char');ui.push('charDetail','c');
        }''')
        page.wait_for_timeout(500)
        click('#charGender')
        shot('gender')
        click('[data-g="2"]')
        assert ev("api.charPrompt(__zk.D().characters.c)")=='1girl, futanari'
        back()
        click('#charTabs [data-t=outfits]')
        page.set_input_files('#wardrobeFiles',[file,file])
        page.wait_for_function("Object.values(__zk.D().outfits).filter(x=>x.recognition==='没识别').length===2")
        shot('wardrobe')
        for width in [320,360,390,412]:
            page.set_viewport_size({'width':width,'height':844})
            assert ev('''()=>{const a=charTabs.getBoundingClientRect(),b=wardrobeFilters.getBoundingClientRect();return a.right<=b.left&&b.right<=innerWidth&&[...charTabs.children,...wardrobeFilters.children].every(el=>el.scrollWidth<=el.clientWidth+1)}''')
            assert ev("go.scrollWidth<=go.clientWidth+1")
        page.set_viewport_size({'width':390,'height':844})
        ev("document.documentElement.dataset.theme='dark';ui.tab('vibe')")
        shot('dark')
        ev("async()=>{await __zk.save({flush:true})}")
        page.reload(wait_until='networkidle')
        assert ev("Object.keys(__zk.D().vibeGroups).length && __zk.A().ref.strength===.55")

        ev("async()=>{window.ui=await import('/js/ui.js');window.api=await import('/js/app.js');ui.openSheet('params')}")
        page.wait_for_timeout(400)
        page.fill('[data-num=novelai_seed]','2468')
        page.press('[data-num=novelai_seed]','Tab')
        assert ev("__zk.A().nai.novelai_seed")=='2468'
        click('#tuning [data-field="6"]')
        click('#pickList [data-i="0"]')
        assert ev("__zk.A().nai.nai3Variety")=='true'
        back()
        ev("ui.push('data')")
        payload={'artists':{},'groups':{},'vibeGroups':{'old':{'id':'old','name':'导入组','vibes':[{'id':'v','name':'导入图','encodings':{'v4-5full':'YWJj'}}]}},'characters':{'legacy':{'key':'legacy','name':'旧角色','gender':'other','appearance':[]}},'options':{'apis':[{'name':'接口一','id':'test','key':'dummy'}]}}
        page.set_input_files('#dImp',{'name':'old.json','mimeType':'application/json','buffer':json.dumps(payload).encode()})
        click('#diGo')
        page.wait_for_function("toastT.textContent.includes('重新填 key')")
        assert ev("__zk.D().characters.legacy.genderId==='other' && __zk.D().characters.legacy.gender==='other' && !__zk.D().options.apis[0].key && __zk.D().vibeGroups.old.vibes.length===1")
        back()
        ev("ui.tab('char');ui.push('charDetail','legacy')")
        page.wait_for_timeout(500)
        click('#charGender');click('#addGender')
        page.fill('#gn','自定义');page.fill('#gt','1boy, athletic');page.select_option('#gc','boy')
        click('#gs')
        assert ev("api.peopleTags(Object.values(__zk.D().characters))==='1boy, 1girl' && api.charPrompt(__zk.D().characters.legacy)==='1boy, athletic'")
        back()
        ev('''async()=>{
            const {A,D}=__zk;
            const lib=await import('/js/lib.js');
            const g=__zk.M.createFromString(D(),{name:'画师串测试',text:'artist:test, artist:sample', forceGroup:true});
            D().groups[g.id].model='nai-diffusion-3';
            D().groups[g.id].images.push({path:D().history[0].url});
            lib.setActive(g);__zk.renderLib();ui.tab('lib');
            if(A().gen.model||api.currentModel()!=='nai-diffusion-3')throw Error('model priority');
        }''')
        page.wait_for_function("!!document.querySelector('#lib .art img')")
        long('#lib .art')
        assert ev("!!document.querySelector('.sheet.on')")
        assert not errors,errors
        print('app-0213 ok')
        browser.close()
finally:
    server.shutdown()
