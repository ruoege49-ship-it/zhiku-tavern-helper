from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    page=browser.new_page(viewport={'width':390,'height':844})
    errors=[]; page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:8765/',wait_until='networkidle')
    result=page.evaluate('''async()=>{
      const m=await import('/js/code-share.js');
      const code=await m.makeCode({type:'group',name:'测试串',value:{text:'artist:test',apiKey:'SECRET',nested:{token:'SECRET2'}}});
      const parsed=await m.readCode(code);
      return {code,parsed};
    }''')
    assert result['parsed']['value']['text']=='artist:test'
    assert 'SECRET' not in result['code']
    assert 'apiKey' not in result['parsed']['value']
    qr=page.evaluate('''async code=>{
      const m=await import('/js/vendor/qrcode.mjs');const u=await import('/js/vendor/qrcode_UTF8.mjs');m.default.stringToBytes=u.stringToBytes;
      const q=m.default(0,'L');q.addData(code);q.make();const im=new Image();im.src=q.createDataURL(5,4);await im.decode();
      const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);
      const p=x.getImageData(0,0,c.width,c.height);return globalThis.jsQR(p.data,c.width,c.height)?.data || '';
    }''',result['code'])
    assert qr==result['code']
    page.evaluate('''async()=>{const u=await import('/js/ui.js');const m=await import('/js/code-share.js');const r=u.M.createFromString(u.D(),{name:'分享测试',text:'artist:foo,artist:bar',forceGroup:true});m.shareItem('group',r.id);}''')
    page.locator('#codeTabs [data-kind="qr"]').click()
    page.wait_for_timeout(500)
    assert page.locator('#codeQr img').count()==1,page.locator('#codeNote').inner_text()
    page.locator('#codeTabs [data-kind="card"]').click()
    page.wait_for_timeout(500)
    assert page.locator('#codeCard').evaluate('(x)=>x.width>0')
    assert not errors,errors
    print('app-code-share ok')
    browser.close()
