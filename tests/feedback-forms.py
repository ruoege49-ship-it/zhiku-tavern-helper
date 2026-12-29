from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
import sqlite3, json, sys
from playwright.sync_api import sync_playwright
sys.dont_write_bytecode=True
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'server'))
from forms.inbox import serve

out=Path(sys.argv[1]) if len(sys.argv)>1 else None
with TemporaryDirectory() as d,sync_playwright() as pw:
    db=Path(d)/'private.sqlite'
    srv=serve(db,0)
    Thread(target=srv.serve_forever,daemon=True).start()
    base=srv.origin+'/zhiku/forms/'
    b=pw.chromium.launch(channel='msedge',timeout=60000)
    for width,scheme in [(390,'light'),(320,'dark'),(1240,'light')]:
        pg=b.new_page(viewport={'width':width,'height':820},color_scheme=scheme,has_touch=width<500)
        pg.set_default_timeout(60000)
        errors=[]
        pg.on('pageerror',lambda e:errors.append(str(e)))
        for name in ['feedback','survey']:
            pg.goto(base+name,timeout=60000)
            if out:pg.screenshot(path=str(out/f'v60-{width}-{name}.png'),full_page=True,timeout=60000)
            assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth")
            if name=='feedback':
                pg.select_option('[name=area]',label='聊天插图')
                pg.fill('textarea[name=description]','离线测试')
            else:
                pg.locator('.device label').first.click()
                pg.locator('.choices label').nth(4).click()
                pg.locator('.choices label').nth(5).click()
                pg.select_option('[name=priority]',label='生成稳定性')
                if out:pg.screenshot(path=str(out/f'v60-{width}-answered.png'),full_page=True,timeout=60000)
            endpoint=base+'submit/'+name
            pg.route(endpoint,lambda route:route.fulfill(status=503,body='{}'),times=1)
            pg.click('button')
            pg.locator('[role=alert]:not(:empty)').wait_for(state='visible',timeout=60000)
            assert pg.locator('form').is_visible()
            with pg.expect_response(endpoint,timeout=60000) as response:
                pg.click('button')
            assert response.value.status==200,(response.value.status,response.value.request.headers.get('origin'),errors)
            pg.wait_for_selector('#done',timeout=60000)
            assert not pg.locator('form').is_visible()
            assert not errors,errors
            req=response.value.request
            hdr={'Origin':srv.origin,'Content-Type':'application/json'}
            assert pg.request.post(endpoint,data=req.post_data,headers=hdr,timeout=60000).ok
            assert pg.request.post(endpoint,data=req.post_data,headers={**hdr,'Origin':'https://example.invalid'},timeout=60000).status==403
            assert pg.request.post(endpoint,data={'id':'a'*32,'answers':{}},headers=hdr,timeout=60000).status==400
            for path in [endpoint,base+'results',base+'private.sqlite',base+'admin',base+'export']:
                assert pg.request.get(path,timeout=60000).status==404
        print('PASS forms',width)
    with sqlite3.connect(db) as con:
        rows=con.execute('SELECT kind,answers FROM inbox').fetchall()
        assert len(rows)==6 and len(json.loads(rows[1][1])['features'])==2
    con.close()
    b.close()
    srv.shutdown()
    srv.server_close()
    import subprocess
    result=subprocess.run([sys.executable,'-X','utf8',str(Path(__file__).resolve().parents[1]/'server/forms/inbox.py'),'--db',str(db),'--export','survey'],check=True,stdout=subprocess.PIPE)
    exported=[json.loads(line) for line in result.stdout.splitlines()]
    assert len(exported)==3 and all(x['kind']=='survey' for x in exported)
    print('PASS private survey export')
