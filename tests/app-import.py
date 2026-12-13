from playwright.sync_api import sync_playwright
import json
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',headless=True)
 page=b.new_page(viewport={'width':390,'height':844});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.goto('http://127.0.0.1:8765/',wait_until='networkidle')
 page.evaluate('''async()=>{const u=await import('/js/ui.js');u.M.createFromString(u.D(),{name:'已有',text:'artist:foo',forceGroup:true});u.save({flush:true});}''')
 incoming={'app':'zhiku-app','data':{'artists':{'a2':{'id':'a2','tag':'artist:foo','images':[]}},'groups':{'g2':{'id':'g2','name':'新组','members':[{'artistId':'a2','weight':1}],'images':[]}},'characters':{},'outfits':{},'options':{'apis':[{'id':'api1','name':'导入接口','url':'https://example.test','key':'SECRET','model':'m'}]},'app':{'nai':{'naiKey':'pst-SECRETSECRET'}}}}
 page.locator('[data-page="settings"]').first.click();page.locator('#setList [data-go="data"]').click()
 page.locator('#dImp').set_input_files({'name':'test.json','mimeType':'application/json','buffer':json.dumps(incoming).encode()})
 page.locator('#dataImportGo').click();page.wait_for_timeout(500)
 result=page.evaluate('''async()=>{const u=await import('/js/ui.js');const d=u.D();const g=d.groups.g2;return {member:g?.members?.[0]?.artistId,artists:Object.values(d.artists).filter(x=>x.tag==='artist:foo').map(x=>x.id),key:d.options.apis?.find(x=>x.id==='api1')?.key,nai:d.app.nai.naiKey||''};}''')
 assert result['member'] in result['artists'],result
 assert result['key']=='',result
 assert result['nai']=='',result
 assert not errors,errors
 print('app-import ok')
 b.close()
