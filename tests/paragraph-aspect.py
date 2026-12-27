"""Offline Edge checks for double tap, drag selection, cancellation and retry."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

rt=Path('runtime.js').read_text('utf8')
src=rt.replace("export function createRuntime()", "function createRuntime()").replace(
    "start: update => { pcManualUpdate", "select:createSelectedImageController,excerpt:createExcerptController,start: update => { pcManualUpdate")
with sync_playwright() as p:
    browser=p.chromium.launch(channel='msedge',timeout=60000)
    for width in [390,1024,320]:
        page=browser.new_page(viewport={'width':width,'height':640},has_touch=width<500)
        page.set_default_timeout(60000)
        page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body="""<!doctype html><meta charset="utf-8">
            <style>body{margin:0;background:#f2f2f2;color:#282828;font:17px/1.8 'Microsoft YaHei',sans-serif}
            #chat{max-width:520px;margin:60px auto;padding:16px 24px}p{margin:0}#send_form{position:fixed;bottom:0;height:72px}
            ::selection{background:#cddbea;color:#222}</style>
            <main id="chat"><div class="mes" mesid="0"><div class="mes_text"><p>她把伞收起来，在门口等雨停。</p></div></div></main><div id="send_form"></div>"""))
        page.goto('http://localhost/',timeout=60000)
        page.evaluate("""()=>{window.cfg={extensionSettings:{},chat:[{mes:document.querySelector('p').textContent}],characters:[],getCurrentChatId:()=>'A',getRequestHeaders:()=>({}),saveSettingsDebounced(){}};
        window.SillyTavern={getContext:()=>cfg};window.toastr={error:console.error,info:console.log,warning:console.warn,success:console.log};
        """+src+"""
        const r=createRuntime();window.calls=[];window.fail=false;
        window.data={options:{}};
        window.deps={document,getContext:()=>cfg,getData:()=>data,esc:String,commit:()=>localStorage.setItem('data',JSON.stringify(data)),notify:console.warn,settings:()=>({start:'image###',end:'###'})};
        window.ctrl=r.select({...deps,generate:async shot=>{calls.push(shot.aspect||'default');return !fail}});
        window.reopen=()=>{window.ex?.stop();window.data=JSON.parse(localStorage.getItem('data')||'{"options":{}}');window.ex=r.excerpt(deps)};
        reopen();
        }""")
        para=page.locator('p')
        def choose():
            if width<500:
                para.tap();para.tap()
            else:para.dblclick()
            page.wait_for_timeout(420)
            assert page.locator('[data-aspect]:visible').count()==3,page.locator('.pc-selection-image').evaluate('el=>el.outerHTML')
        choose()
        assert page.evaluate('calls.length')==0
        bar=page.locator('.pc-selection-image')
        box=bar.bounding_box()
        assert box['x']>=0 and box['x']+box['width']<=width and box['y']+box['height']<568
        ex=page.locator('.pc-excerpt-btn:visible')
        assert not ex.count(), 'summary must be opt-in'
        if len(sys.argv)>1:
            page.screenshot(path=str(Path(sys.argv[1])/f'aspect-{width}.png'),clip={'x':max(0,(width-820)//2),'y':48,'width':min(820,width),'height':208},timeout=60000)
        page.keyboard.press('Escape')
        assert not bar.is_visible()
        target=para.bounding_box()
        x,y=target['x']+22,target['y']+12
        if width<500:
            touch=page.context.new_cdp_session(page)
            touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
            page.wait_for_timeout(680)
            touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        else:
            page.mouse.move(x,y);page.mouse.down();page.wait_for_timeout(620);page.mouse.up()
        page.wait_for_timeout(240)
        assert not ex.count() and page.locator('[data-aspect]:visible').count()==3
        assert page.evaluate('calls.length')==0
        page.locator('[data-aspect=landscape]').click()
        assert page.evaluate('calls.pop()')=='landscape'
        page.mouse.move(x,y);page.mouse.down();page.mouse.move(x+60,y)
        page.wait_for_timeout(550)
        assert not page.locator('[data-aspect]:visible').count()
        page.mouse.up();page.keyboard.press('Escape')
        for a in ('portrait','landscape','square'):
            choose()
            opt=page.locator(f'[data-aspect={a}]')
            if a=='square':
                opt.focus();page.keyboard.press('Enter')
            elif width<500:opt.tap()
            else:opt.click()
            assert not bar.is_visible()
        assert page.evaluate('calls')==['portrait','landscape','square']
        page.evaluate("""()=>{const range=document.createRange();range.selectNodeContents(document.querySelector('p'));const s=getSelection();s.removeAllRanges();s.addRange(range);ctrl.capture()}""")
        page.get_by_role('button',name='生图',exact=True).click()
        assert page.evaluate("calls.at(-1)")=='default'
        choose()
        page.evaluate('fail=true')
        page.locator('[data-aspect=landscape]').click()
        page.evaluate('fail=false')
        page.get_by_text('重试生图',exact=True).click()
        assert page.evaluate("calls.slice(-2)")==['landscape','landscape']
        choose()
        page.mouse.click(6,6)
        assert not bar.is_visible()
        # Exercise the actual settings controls, including persistence and listener cleanup.
        page.evaluate("""()=>{const panel=document.createElement('div');panel.id='options';panel.hidden=true;
          document.body.appendChild(panel);ex.open(panel);panel.querySelector('[data-x=settings]').click()}""")
        def toggle(key):
            page.locator(f'[data-xs={key}]').evaluate('el=>el.click()')
        assert not page.locator('[data-xs=excerptOn]').is_checked()
        toggle('excerptOn')
        choose()
        assert ex.count()==1
        eb=ex.bounding_box()
        assert eb['x']>=0 and eb['x']+eb['width']<=bar.bounding_box()['x']
        toggle('excerptSelect')
        assert not page.locator('.pc-excerpt-btn').count()
        page.keyboard.press('Escape')
        choose()
        assert not ex.count()
        toggle('excerptSelect');toggle('excerptOn')
        page.keyboard.press('Escape')
        page.evaluate('reopen()')
        choose()
        assert not ex.count() and page.evaluate('data.options.excerptOn') is False
        page.keyboard.press('Escape')
        # Double-click in a same-origin story frame, then click a parent document control.
        page.evaluate("""()=>{const f=document.createElement('iframe');document.querySelector('.mes_text').appendChild(f);
        f.contentDocument.body.innerHTML='<p>'+cfg.chat[0].mes+'</p>';ctrl.attachFrame(f.contentDocument)}""")
        page.frame_locator('iframe').locator('p').dblclick()
        page.wait_for_timeout(250)
        assert page.locator('[data-aspect]:visible').count()==3
        page.locator('[data-aspect=portrait]').click()
        assert page.evaluate("calls.at(-1)")=='portrait'
        page.evaluate('ctrl.stop();ex.stop()')
        assert not bar.count()
        print('PASS',width)
        page.close()
    browser.close()
