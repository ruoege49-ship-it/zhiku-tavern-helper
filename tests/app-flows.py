from playwright.sync_api import sync_playwright
import json

with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',headless=True)
 page=b.new_page(viewport={'width':390,'height':844},has_touch=True)
 errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:8765/',wait_until='networkidle')
 page.evaluate('''async()=>{let u=await import('/js/ui.js');let l=await import('/js/lib.js');let r=u.M.createFromString(u.D(),{name:'测试画师串',text:'artist:foo, artist:bar',forceGroup:true});u.save({flush:true});l.renderLib();window.testRef=r;}''')
 page.evaluate('''async()=>{let m=await import('/js/block-ui.js');m.openBlock('group',window.testRef.id,'测试画师串');}''')
 assert page.locator('#sh-block').evaluate('(x)=>x.classList.contains("on")')
 page.locator('[data-reason="不稳定"]').click()
 page.locator('#blockNote').fill('测试原因')
 page.locator('#blockSave').click()
 assert page.evaluate('''async()=>{let u=await import('/js/ui.js');return u.D().app.blocked['group:'+window.testRef.id].reasons.includes('不稳定')}''')
 page.locator('[data-page="settings"]').first.click()
 page.locator('#setList [data-go="blacklist"]').click()
 assert page.locator('#blackBody').inner_text().find('测试画师串')>=0
 page.locator('#blacklist [data-back]').click()
 page.locator('#settings [data-back]').click()
 page.locator('#tabs [data-tab="lib"]').click()
 card=page.locator(f'#lib .art[data-id="{page.evaluate("window.testRef.id")}"]').first
 card.dispatch_event('pointerdown',{'clientX':100,'clientY':100,'pointerId':1})
 page.wait_for_timeout(550)
 card.dispatch_event('pointerup',{'clientX':100,'clientY':100,'pointerId':1})
 page.locator('#pickList').get_by_text('删除').click()
 page.locator('#askYes').click()
 assert page.evaluate('''async()=>{let u=await import('/js/ui.js');return u.D().app.trash.some(x=>x.name==='测试画师串')}''')
 page.locator('#tabs [data-tab="gen"]').click()
 page.locator('[data-page="settings"]').first.click()
 page.locator('#setList [data-go="trash"]').click()
 page.locator('#trashBody [data-restore]').first.click()
 assert page.evaluate('''async()=>{let u=await import('/js/ui.js');return !!u.D().groups[window.testRef.id]}''')
 assert not errors,errors
 print('app-flows ok')
 b.close()
