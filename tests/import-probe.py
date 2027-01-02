"""Browser regression for the visible ZIP buttons, file chooser and legacy local records."""
from pathlib import Path
import io, zipfile, json
from playwright.sync_api import sync_playwright

src=Path(__file__).resolve().parents[1].joinpath('runtime.js').read_text('utf8')
# Use the actual startup palette code, without starting unrelated chat services.
colors=src[src.index('    const NIGHT_THEMES ='):src.index('    // 第一次用：装过智绘姬')]
src=src.replace('export function createRuntime()', 'function createRuntime()').replace(
    'async function start() {', 'window.applyColors=()=>{injectCss();'+colors+'};\nasync function start() {').replace(
    'start: update => { pcManualUpdate', 'ui:__mod_ui,N:__mod_nai,D:__mod_store,comic:createComicController,start: update => { pcManualUpdate')
src=src.replace('const pcHist =', 'window.localImages=pcLocal;const pcHist =')
with sync_playwright() as p:
    b=p.chromium.launch(channel='chrome',timeout=60000)
    for w,classic in [(390,False)]:
        page=b.new_page(viewport={'width':w,'height':820},has_touch=w<500)
        page.set_default_timeout(60000)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><body style="color:#222"><div id="host">酒馆</div>'))
        ev=page.evaluate
        loc=page.locator
        def start():
            page.goto('http://localhost/',timeout=60000)
            ev("""async classic=>{
            window.cfg={extensionSettings:{},chat:[],characters:[{name:'林雨',avatar:'lin.png'}],characterId:0,getCurrentChatId:()=>'test',getRequestHeaders:()=>({}),saveSettingsDebounced(){}};
            window.SillyTavern={getContext:()=>cfg};window.toastr={error:console.error,info:console.log,warning:console.warn,success:console.log};
            """+src+"""
            window.r=createRuntime();window.msg=[];for(const k of ["error","warning","info","success"])toastr[k]=(...args)=>msg.push([k,...args]);
            await r.D.replaceData(JSON.parse(localStorage.getItem('piaoce_data_backup')||'{}'));
            const d=r.D.getData();
            r.N.settings().classicLayout=classic;
            applyColors();r.ui.openWindow('settings');
            }""",classic)

        start()
        def manage():
            loc('.categories button').nth(3).click(timeout=60000)
            fold=loc('[data-sfold=data]')
            if not fold.evaluate('e=>e.open'):fold.locator('summary').first.click(timeout=60000)

        manage()
        mid=ev("localImages.put('data:image/png;base64,aGVsbG8=')")
        with page.expect_download(timeout=60000) as dl:
            loc('[data-act=exportdata][data-mode=full]').click(timeout=60000)
        f=dl.value
        def restore(data,name):
            with page.expect_file_chooser(timeout=60000) as fc:
                loc('[data-importdata]').locator('..').click(timeout=60000)
            fc.value.set_files({'name':name,'mimeType':'application/zip','buffer':data},timeout=60000)
            page.wait_for_timeout(400)
            assert loc('[data-m=ok]').count(),(name,errors,ev('msg'))
            loc('[data-m=ok]').first.click(timeout=60000)
            page.wait_for_timeout(500)
        ev('id=>localImages.del(id)',mid)
        restore(f.path().read_bytes(),f.suggested_filename)
        assert ev('id=>localImages.url(id)',mid)
        legacy=io.BytesIO()
        with zipfile.ZipFile(legacy,'w',compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr('data.json',json.dumps(dict(app='piaoce',kind='backup',data={'artists':{},'groups':{}},images=[{'ref':'idb:old123','file':'images/1.png'}])))
            z.writestr('images/1.png',b'old image')
        restore(legacy.getvalue(),'old.zip')
        assert ev("localImages.url('idb:old123')"),'old images[] idb record lost'
        ev("()=>{File.prototype.arrayBuffer=()=>Promise.reject(Error('whole file read disabled'))}")
        ev('id=>localImages.del(id)',mid)
        restore(f.path().read_bytes(),'limited.zip')
        assert ev('id=>localImages.url(id)',mid)
        ev('''()=>{window.__twintailPlugin__={instanceId:'tt',getStatus:()=>({installed:true,instanceId:'tt'}),getSettings:()=>({pluginEnabled:true,externalPluginEnabled:true,toolTransport:true})};r.ui.openWindow('settings')}''')
        loc('.categories button').nth(1).click(timeout=60000)
        fold=loc('[data-sfold=ai]')
        if not fold.evaluate('e=>e.open'):fold.locator('summary').first.click(timeout=60000)
        assert '跟随双马尾（已开启）' in fold.inner_text(),fold.inner_text()[:140]
        assert not errors,errors
        b.close()
        print('PASS: browser backup roundtrip, legacy compressed local images and limited File reads')
