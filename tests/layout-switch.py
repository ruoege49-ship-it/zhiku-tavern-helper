"""Run against the built runtime using installed Edge and Playwright, with no live host."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
rt=Path(__file__).resolve().parents[1].joinpath("runtime.js").read_text("utf8")
src=rt.replace("export function createRuntime()", "function createRuntime()").replace("function injectCss() {","globalThis.css=injectCss;function injectCss() {").replace("start: update => { pcManualUpdate","ui:__mod_ui,N:__mod_nai,D:__mod_store,start: update => { pcManualUpdate")
def open_app(page):
    page.goto("http://localhost/", timeout=60000)
    page.evaluate("""()=>{
      window.cfg={extensionSettings:JSON.parse(localStorage.getItem("settings")||"{}"),chat:[],characters:[],getCurrentChatId:()=>"A",getRequestHeaders:()=>({}),saveSettingsDebounced(){localStorage.setItem("settings",JSON.stringify(cfg.extensionSettings))}};
      window.SillyTavern={getContext:()=>cfg};
      window.toastr={error:console.error,info:console.log,warning:console.warn,success:console.log};
    """+src+"""
      window.r=createRuntime();css();r.ui.openWindow("settings");
    }""")
def snap(page,name):
    page.wait_for_timeout(350)
    if len(sys.argv)>1:page.screenshot(path=str(Path(sys.argv[1])/(name+".png")),timeout=60000)
def switch(page,target):
    if page.locator('.categories').count(): page.locator('.categories button').nth(2).click(timeout=60000)
    fold=page.locator('[data-sfold=look]')
    if not fold.evaluate('e=>e.open'):fold.locator('summary').first.click(timeout=60000)
    label=page.locator('label:has([data-classic-layout])')
    label.evaluate("el=>el.scrollIntoView({block:'center'})")
    snap(page,'layout-new' if target else 'layout-classic')
    label.click(timeout=60000)
    assert page.evaluate("r.N.settings().classicLayout") == target
    assert page.evaluate("document.querySelector('#pc-desk-layout').disabled") == target
    assert page.locator('.categories').count()==int(not target)
with sync_playwright() as p:
    browser=p.chromium.launch(channel="msedge",timeout=60000)
    for w in (390,1240):
        page=browser.new_page(viewport={'width':w,'height':820})
        page.set_default_timeout(60000)
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        page.route("**/*",lambda route:route.fulfill(status=200,content_type="text/html",body="<body></body>"))
        open_app(page)
        assert page.locator('.categories').count()==1
        page.evaluate("r.N.settings().comfyChat='true'")
        switch(page,True)
        open_app(page)
        assert page.locator('[data-classic-layout]').is_checked()
        assert page.locator('.categories').count()==0
        assert page.evaluate("r.N.chatBackend()")=='comfy'
        page.evaluate("r.ui.openWindow('studio')")
        assert page.locator('#pc-pos').is_visible()
        assert not page.locator('.studio44').count()
        snap(page,'classic-'+str(w))
        assert page.evaluate('''()=>{let b=document.querySelector('.pc-body');b.scrollTop=100;return b.scrollTop>0 && b.scrollWidth<=b.clientWidth+1 && getComputedStyle(b).scrollbarWidth==='none'}''')
        if w==390:
            assert page.evaluate('''()=>{let b=document.querySelector('.pc-nav');b.scrollLeft=70;return b.scrollLeft>0 && getComputedStyle(b).scrollbarWidth==='none'}''')
        page.evaluate("r.ui.openWindow('settings')")
        switch(page,False)
        open_app(page)
        assert page.locator('.categories').count()==1
        page.evaluate("r.ui.openWindow('studio')")
        assert page.locator('.studio44').count()==1
        assert not errors,errors
        page.close()
    print('PASS layout switch and persistence')
