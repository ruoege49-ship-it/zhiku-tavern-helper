"""Offline feedback link checks using installed Edge. No SillyTavern account or network."""
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import sqlite3
from contextlib import closing
import sys
from playwright.sync_api import sync_playwright

sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
from forms.inbox import serve

src=Path(__file__).resolve().parents[1].joinpath('runtime.js').read_text('utf8')
# Use the actual startup palette code, without starting unrelated chat services.
colors=src[src.index('    const NIGHT_THEMES ='):src.index('    // 第一次用：装过智绘姬')]
src=src.replace('export function createRuntime()', 'function createRuntime()').replace(
    'async function start() {', 'window.applyColors=()=>{injectCss();'+colors+'};\nasync function start() {').replace(
    'start: update => { pcManualUpdate', 'ui:__mod_ui,N:__mod_nai,D:__mod_store,comic:createComicController,start: update => { pcManualUpdate')
with TemporaryDirectory() as store,sync_playwright() as p:
    db=Path(store)/'private.sqlite'
    server=serve(db,0)
    Thread(target=server.serve_forever,daemon=True).start()
    def route_request(route):
        url=route.request.url
        if url.startswith(server.origin+'/zhiku/forms/'):
            return route.continue_()
        return route.fulfill(status=200,content_type='text/html',body='<!doctype html><body style="color:#222"></body>')
    # Route both buttons to an isolated, local collector.
    src=src.replace('https://soundbox.192-255-236-219.sslip.io:8443/zhiku/forms/',server.origin+'/zhiku/forms/')
    b=p.chromium.launch(channel='msedge',timeout=60000)
    for w,classic in [(390,False),(320,True),(1240,False),(320,False)]:
        page=b.new_page(viewport={'width':w,'height':820},has_touch=w<500)
        page.set_default_timeout(60000)
        errors=[]
        page.on('pageerror',lambda err:errors.append(str(err)))
        page.context.route('**/*',route_request)
        ev=page.evaluate
        loc=page.locator
        def start():
            page.goto('http://localhost/',timeout=60000)
            ev("""async classic=>{
            window.cfg={extensionSettings:{},chat:[],characters:[{name:'林雨',avatar:'lin.png'}],characterId:0,getCurrentChatId:()=>'test',getRequestHeaders:()=>({}),saveSettingsDebounced(){}};
            window.SillyTavern={getContext:()=>cfg};window.toastr={error:console.error,info:console.log,warning:console.warn,success:console.log};
            """+src+"""
            window.r=createRuntime();
            await r.D.replaceData(JSON.parse(localStorage.getItem('piaoce_data_backup')||'{}'));
            const d=r.D.getData();
            r.N.settings().classicLayout=classic;
            ['林雨','叶明','林间小店的老板娘','秦明'].forEach((name,i)=>{
              const key=i?'side:'+i:'char:lin.png';
              d.characters[key]={name,key,kind:i?'side':'char',card:'lin.png',appearance:i<2?[{en:'blue eyes, black hair, long braid, red coat'}]:[],outfitMode:'story',outfits:[]};
            });
            d.comicStudio.story='夜里下了雨，街上路灯刚刚亮起。';
            window.__zhikuComic=r.comic({document,getContext:()=>cfg,getData:r.D.getData,commit:r.D.commit,model:{},esc:r.ui.esc,notify(){}});
            d.options.nightMode='day';
            d.options.dayTheme='claude';
            applyColors();r.ui.openWindow('settings');
            }""",classic)
        def snap(name):
            page.wait_for_timeout(300)
            if len(sys.argv)>1:
                page.screenshot(path=str(Path(sys.argv[1])/f'v60-{w}{"-classic" if classic else ""}-{name}.png'),timeout=60000)
            assert ev("""()=>{const b=document.querySelector('.pc-body');return b.scrollWidth<=b.clientWidth+1&&getComputedStyle(b).scrollbarWidth==='none'}"""),name
            assert not errors,errors
        start()
        snap('settings')
        if classic:
            assert ev("getComputedStyle(document.querySelector('.pc-pagetitle')).color==='rgb(51, 47, 42)'")
        links=loc('.pc-contact a')
        assert links.count()==2 and loc('.pc-contact svg').count()==2
        assert not page.evaluate("performance.getEntriesByType('resource').some(r=>r.name.includes('/zhiku/forms/'))")
        for i,name in enumerate(['feedback','survey']):
            link=links.nth(i)
            assert link.is_visible() and link.bounding_box()['height']>=44
            assert link.get_attribute('rel')=='noopener noreferrer'
            assert link.get_attribute('referrerpolicy')=='no-referrer'
            url=link.get_attribute('href')
            assert url.endswith('/zhiku/forms/'+name)
            with page.expect_popup(timeout=60000) as pop:
                if i==0: link.click(timeout=60000)
                else: link.press('Enter',timeout=60000)
            tab=pop.value
            tab.wait_for_load_state(timeout=60000)
            assert tab.url==url and tab.evaluate("window.opener===null&&document.referrer===''")
            assert tab.locator('form').get_attribute('data-kind')==name
            if name=='feedback':
                tab.select_option('[name=area]',label='聊天插图',timeout=60000)
                tab.fill('[name=description]','本地模拟测试',timeout=60000)
            else:
                tab.locator('.device label').first.click(timeout=60000)
                tab.locator('.features label').first.click(timeout=60000)
                tab.select_option('[name=priority]',label='生成稳定性',timeout=60000)
            tab.click('button',timeout=60000)
            tab.wait_for_selector('#done',timeout=60000)
            tab.close()
        assert loc('[placeholder="搜索设置"]').is_visible()
        assert not errors,errors
        page.close()
        print('PASS contacts',w,'classic' if classic else 'desk')
    with closing(sqlite3.connect(db)) as con:
        assert con.execute('SELECT kind,COUNT(*) FROM inbox GROUP BY kind ORDER BY kind').fetchall()==[('feedback',4),('survey',4)]
    server.shutdown()
    server.server_close()
    b.close()
