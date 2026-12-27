"""Offline palette checks using installed Edge. No SillyTavern account or network."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

src=Path(__file__).resolve().parents[1].joinpath('runtime.js').read_text('utf8')
# Use the actual startup palette code, without starting unrelated chat services.
colors=src[src.index('    const NIGHT_THEMES ='):src.index('    // 第一次用：装过智绘姬')]
src=src.replace('export function createRuntime()', 'function createRuntime()').replace(
    'async function start() {', 'window.applyColors=()=>{injectCss();'+colors+'};\nasync function start() {').replace(
    'start: update => { pcManualUpdate', 'ui:__mod_ui,N:__mod_nai,D:__mod_store,comic:createComicController,start: update => { pcManualUpdate')
with sync_playwright() as p:
    b=p.chromium.launch(channel='msedge',timeout=60000)
    for w,classic in [(390,False),(320,True),(1240,False),(320,False)]:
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
            applyColors();r.ui.openWindow('settings');
            }""",classic)
        def contrast(selector):
            ratio=loc(selector).first.evaluate("""e=>{
                function luminance(rgb){
                    const [r,g,b]=rgb.match(/[0-9.]+/g).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
                    return .2126*r+.7152*g+.0722*b;
                }
                let t=e;
                while(t && getComputedStyle(t).backgroundColor==='rgba(0, 0, 0, 0)')t=t.parentElement;
                const a=luminance(getComputedStyle(e).color), b=luminance(getComputedStyle(t).backgroundColor);
                return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
            }""")
            assert ratio>=4.5,(selector,ratio)
            return round(ratio,2)
        def snap(name):
            page.wait_for_timeout(300)
            if len(sys.argv)>1:
                page.screenshot(path=str(Path(sys.argv[1])/f'v59-{w}{"-classic" if classic else ""}-{name}.png'),timeout=60000)
            assert ev("""()=>{const b=document.querySelector('.pc-body');return b.scrollWidth<=b.clientWidth+1&&getComputedStyle(b).scrollbarWidth==='none'}"""),name
            assert not errors,errors
        def look():
            if not classic:loc('.categories button').nth(2).click(timeout=60000)
            fold=loc('[data-sfold=look]')
            if not fold.evaluate('e=>e.open'):fold.locator('summary').first.click(timeout=60000)
            fold.evaluate("e=>e.scrollIntoView({block:'start'})")
        def warm():
            return ev("document.documentElement.classList.contains('pc-day-claude')")
        def click(action,value):
            key='mode' if action=='nightmode' else 'theme'
            loc(f'[data-act="{action}"][data-{key}="{value}"]').click(timeout=60000)
        start()
        look()
        assert not warm()
        loc('[data-act=daytheme][data-theme=claude]').press('Enter',timeout=60000)
        assert ev("document.activeElement.matches('[data-act=daytheme][aria-pressed=true]')")
        assert warm() and loc('[data-act=daytheme][aria-pressed=true]').inner_text()=='Claude 暖纸'
        assert ev("getComputedStyle(document.querySelector('#host')).color==='rgb(34, 34, 34)'")
        ev("document.activeElement.blur()")
        snap('look')
        contrast('.pc-day-options .on')
        assert ev("""()=>[...document.querySelectorAll('.pc-day-options button')].every(e=>e.scrollWidth<=e.clientWidth+1 && e.offsetHeight>=44)""")
        if w==320:
            ev("document.documentElement.style.fontSize='20px'")
            snap('look-large')
            assert ev("""()=>[...document.querySelectorAll('.pc-day-options button')].every(e=>e.scrollWidth<=e.clientWidth+1)""")
        ev("window.dispatchEvent(new Event('pagehide'))")
        assert ev("JSON.parse(localStorage.getItem('piaoce_data_backup')).options.dayTheme==='claude'")
        start()
        assert warm()
        for view in ['cast','studio','comic']:
            ev('v=>r.ui.openWindow(v)',view)
            ev("document.querySelector('.pc-body').scrollTop=0")
            snap(view)
            if view=='comic' and not classic:
                contrast('[data-s-go]')
                assert ev("getComputedStyle(document.querySelector('[data-act=comicbook]')).backgroundColor==='rgb(250, 249, 245)'")
            if view=='studio':
                print('generate',contrast('[data-act=generate]'))
            if view=='cast':
                assert loc('.pc-av').count()>=4
                print('name / detail / nav',contrast('.pc-who-main b'),contrast('.pc-who-main small'),contrast('.pc-nav .on'))
                assert ev("getComputedStyle(document.querySelector('.pc-who').closest('section')).backgroundColor==='rgb(250, 249, 245)'")
        ev("r.ui.openWindow('settings')")
        look()
        click('nighttheme','claude')
        assert warm()
        ev("document.body.style.color='#eee'")
        page.wait_for_function("document.documentElement.matches('.pc-night.pc-nt-claude')",timeout=60000)
        assert not warm()
        snap('night')
        click('nightmode','day')
        assert warm() and not loc('[data-act=nighttheme]').count()
        click('daytheme','default')
        assert not warm()
        click('daytheme','claude')
        click('nightmode','night')
        assert not warm() and not loc('[data-act=daytheme]').count()
        click('nightmode','auto')
        ev("document.body.style.color='#222'")
        page.wait_for_function("document.documentElement.matches('.pc-day-claude')",timeout=60000)
        ev('r.stop()')
        assert not warm() and not loc('#pc-day-style').count()
        assert not errors,errors
        print('PASS',w,'classic' if classic else 'desk')
        page.close()
    b.close()
