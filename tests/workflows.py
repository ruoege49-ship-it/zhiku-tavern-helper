"""Offline workflow tests. Use installed Edge and Playwright from the repository root."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
dst=Path(sys.argv[1]) if len(sys.argv)>1 else None
src=Path(__file__).resolve().parents[1].joinpath('runtime.js').read_text('utf8').replace('export function createRuntime()', 'function createRuntime()').replace('function injectCss() {','globalThis.css=injectCss;function injectCss() {').replace('start: update => { pcManualUpdate','ui:__mod_ui,N:__mod_nai,E:__mod_engine,D:__mod_store,C:__mod_chars,M:__mod_model,comic:createComicController,start: update => { pcManualUpdate')
with sync_playwright() as p:
 b=p.chromium.launch(channel='msedge',timeout=60000)
 for w,classic in [(390,False),(320,False),(1240,False),(390,True),(320,True)]:
  page=b.new_page(viewport={'width':w,'height':800},has_touch=w<500)
  page.set_default_timeout(60000)
  errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.route('**/*',lambda route:route.fulfill(status=200,content_type='text/html',body='<body></body>'))
  page.goto('http://localhost/',timeout=60000)
  page.evaluate("""()=>{window.cfg={extensionSettings:{},chat:[{mes:'夜里下了雨，街上路灯刚刚亮起。'}],characters:[{name:'林雨',avatar:'lin.png'}],characterId:0,getCurrentChatId:()=>'test',getRequestHeaders:()=>({}),saveSettingsDebounced(){window.saved=JSON.stringify(cfg.extensionSettings)}};
  window.SillyTavern={getContext:()=>cfg};window.toastr={error:console.error,info:console.log,warning:console.warn,success:console.log};
  """+src+"""
  window.r=createRuntime();css();const d=r.D.getData();
  for(let i=0;i<7;i++){const k=i?'side:'+i:'char:lin.png';d.characters[k]={key:k,kind:i?'side':'char',card:'lin.png',name:['林雨','叶明','林间小店的老板娘','周朗','李大夫','秦明','张佳'][i],appearance:[{en:'blue eyes, black hair, long braid, red coat'}],outfitMode:'story',outfits:[]}}
  window.ask=[];window.images=[];window.pauseAt=0;window.failAt=2;
  const mock=document.createElement('canvas');mock.width=200;mock.height=46;
  const ctx=mock.getContext('2d');ctx.fillStyle='#ddd';ctx.fillRect(0,0,200,46);
  window.pic=mock.toDataURL();
  d.options.comicPages=3;
  cfg.chat.push({mes:'not_story',is_system:true},{name:'私人信息',mes:'private_fixture',extra:{xiaobai_private_messages:true}});
  window.__zhikuComic=r.comic({document,getContext:()=>cfg,getData:r.D.getData,commit(){},model:r.M,esc:r.ui.esc,notify(){},resolveUrl:async x=>x,
  askLLM:async(s,u)=>{ask.push(u);if(ask.length===window.pausePlanAt)await new Promise(ok=>window.finishPlan=ok);return [1,2,3].map(i=>'<image>@page'+String.fromCharCode(10)+'comic'+String.fromCharCode(10)+'@panel P1'+String.fromCharCode(10)+'street '+i+'</image>').join('')},
  generatePage:async req=>{images.push(req);if(images.length===pauseAt)await new Promise(ok=>window.finish=ok);
  if(images.length===failAt)throw Error('接口超时');return {image:pic}},storeImage:async()=>({url:pic})});
  }""")
  loc=page.locator
  ev=page.evaluate
  def openview(v):
   ev("v=>r.ui.openWindow(v)",v)
   page.wait_for_timeout(150)
  def click(s):
   el=loc(s).first
   assert el.count() and el.is_visible() and el.is_enabled(),(s,errors,loc('.pc-page').inner_text()[:250])
   el.click(timeout=60000)
   page.wait_for_timeout(120)
  def snap(name):
   page.wait_for_timeout(220)
   small=ev("""()=>[...document.querySelectorAll('#pc-root :is(.pc-badge-s,.pc-cfg,.pc-grouplbl,.pc-dim.small,.pc-head-lab,.rail44 button,[data-s-log],[data-retry-notice],.pc-who-main b,.pc-input,.pc-textarea)')].filter(e=>e.getClientRects().length&&parseFloat(getComputedStyle(e).fontSize)<(e.matches('.pc-who-main b,.pc-input,.pc-textarea')?16:14)).map(e=>[e.className,getComputedStyle(e).fontSize])""")
   assert not small,(name,small[:4])
   if classic:
    assert ev("()=>{let t=document.querySelector('.pc-head-lab');return t.offsetHeight<2*parseFloat(getComputedStyle(t).lineHeight)}")
   if name=='studio':
    assert ev("""()=>[...document.querySelectorAll('[data-act=studiosize]')].every(b=>b.parentNode.scrollWidth<=b.parentNode.clientWidth+1 && b.getAttribute('aria-label') && !b.textContent.trim())""")
   if dst:page.screenshot(path=str(dst/f'v58-{w}{"-classic" if classic else ""}-{name}.png'),timeout=60000)
   assert ev("()=>{let b=document.querySelector('.pc-body');return b.scrollWidth<=b.clientWidth+1&&getComputedStyle(b).scrollbarWidth==='none'}"),(w,name)
  ev('v=>r.N.settings().classicLayout=v',classic)
  openview('studio')
  loc('#pc-pos').fill('masterpiece, best quality, outdoors, blue sky')
  click('[data-act=generate]')
  assert ev("document.querySelector('[data-sfold=nai]').open && !document.querySelector('[data-sfold=nai]').hidden"),errors
  openview('studio')
  assert loc('#pc-pos').input_value()=='masterpiece, best quality, outdoors, blue sky'
  ev("""()=>{r.N.isReady=()=>true;window.last=[];r.E.generateFull=async req=>{
  last.push(req);if(last.length===1)throw Error('请求超时');
  r.E.runtime.lastSent={prompt:req.positive,negative:req.negative,seed:73,size:req.width+'x'+req.height};return pic}}""")
  openview('studio')
  click('[data-size="1216x832"]')
  click('[data-act=generate]')
  assert loc('[data-act=generate]').first.inner_text().strip()=='重试生成',errors
  if loc('#pc-toasts > div').count():loc('#pc-toasts > div').first.click()
  assert loc('[data-act=studiosize] svg').count()==3
  snap('studio')
  click('[data-act=generate]')
  assert ev('last.length===2&&last[0].width===1216&&last[1].positive===last[0].positive')
  loc('#pc-pos').fill('mountain')
  click('[data-size="1024x1024"]')
  click('[data-reuse-studio]')
  assert loc('#pc-pos').input_value()=='masterpiece, best quality, outdoors, blue sky'
  assert ev('Number(r.N.settings().novelai_width)===1216 && Number(r.N.settings().novelai_seed)===73 && last.length===2')
  openview('cast')
  assert loc('[data-cast]').count()==7
  click('[data-batch-cast=none]')
  assert ev('r.C.currentCast().every(x=>!x.on)')
  click('[data-batch-cast=main]')
  assert ev("r.C.currentCast().filter(x=>x.on).map(x=>x.key).join()==='char:lin.png'")
  ev("document.querySelector('.pc-body').scrollTop=0")
  assert loc('[data-batch-cast] svg').count()==3
  assert ev("""()=>getComputedStyle(document.querySelector('.pc-who .pc-av:empty'),'::before').backgroundImage!=='none'""")
  snap('cast')
  ev("document.documentElement.style.fontSize='20px'")
  snap('cast-large')
  assert ev("parseFloat(getComputedStyle(document.querySelector('.pc-badge-s')).fontSize)>=17")
  ev("document.documentElement.style.fontSize=''")
  query=loc('[placeholder="搜索姓名或别名"]')
  query.fill('叶明')
  assert loc('.pc-who:visible').count()==1,errors
  openview('cast')
  query.fill('周朗')
  assert loc('.pc-who:visible').count()==1 and '周朗' in loc('.pc-who:visible').inner_text()
  query.fill('')
  click('[data-batch-cast=all]')
  assert ev("r.C.currentCast().every(x=>x.on)")
  openview('settings')
  if not classic:click('.categories button')
  search=loc('[placeholder="搜索设置"]')
  search.fill('经典布局')
  openview('settings')
  search.press('Enter')
  page.wait_for_timeout(220)
  assert loc('[data-classic-layout]').count() and ev("document.querySelector('[data-sfold=look]').open && !document.querySelector('[data-sfold=look]').hidden")
  search.fill('聊天插图' if not classic else '自动生图')
  search.press('Enter')
  page.wait_for_timeout(250)
  assert loc('[data-opt=markerAuto]').count()
  assert not loc('[data-opt=markerAuto]').is_checked()
  ev("""()=>document.querySelector('[data-opt=markerAuto]').click()""")
  assert '标记自动出图' in loc('[data-sfold=chat] summary').first.inner_text()
  ev("document.activeElement.blur()")
  snap('settings')
  click('[data-act=illmode][data-mode=off]')
  assert ev('r.D.getData().options.markerAuto===false')
  openview('comic')
  story=loc('[data-s-story]')
  story.fill('手写草稿')
  click('[data-s-take]')
  assert story.input_value()=='手写草稿'
  click('[data-s-cancel-take]')
  assert story.input_value()=='手写草稿'
  click('[data-s-take]');click('[data-s-append]')
  assert story.input_value()=='手写草稿\n\n夜里下了雨，街上路灯刚刚亮起。'
  click('[data-s-take]');click('[data-s-replace]')
  assert story.input_value()=='夜里下了雨，街上路灯刚刚亮起。'
  click('[data-s-go]')
  assert ev("ask.length===1&&!/private_fixture|not_story/.test(ask[0])&&images.length===2"),errors
  assert loc('[data-s-take] svg').count() and loc('[data-s-clear] svg').count()
  snap('comic')
  ev("""()=>{const d=r.D.getData();d.comicBoards=[{id:'abc',how:'test'}];Object.assign(d,r.M.normalizeData(JSON.parse(JSON.stringify(d))))}""")
  openview('comic')
  assert ev('r.D.getData().comicStudio.pages.length===3&&r.D.getData().comicBoards.length===1')
  loc('[data-s-aspect="1"]').select_option('landscape')
  click('[data-s-resume]')
  assert ev('ask.length===1&&images.length===4&&images[2].width===1216&&images[2].height===832&&r.D.getData().comicStudio.pages.every(p=>p.url)'),errors
  click('[data-s-clear]');click('[data-s-keep]')
  assert ev('r.D.getData().comicStudio.pages.length===3')
  click('[data-s-clear]');click('[data-s-clear]')
  assert ev('r.D.getData().comicStudio.pages.length===0')
  click('[data-s-restore]')
  assert ev('r.D.getData().comicStudio.pages.length===3')
  ev('pauseAt=5')
  click('[data-s-go]');click('[data-s-pause]');ev('finish()')
  page.wait_for_timeout(180)
  assert ev('images.length===5 && r.D.getData().comicStudio.pages[0].url!==undefined')
  ev('pauseAt=6')
  click('[data-s-resume]');click('[data-s-cancel]');ev('finish()')
  page.wait_for_timeout(180)
  assert ev('images.length===6&&ask.length===2')
  click('[data-s-restore]')
  assert ev('r.D.getData().comicStudio.pages.every(p=>p.url)')
  if w==390:
   ev("()=>{window.pausePlanAt=3;r.D.getData().options.comicPages=12}")
   story.fill('林雨在公交站等车。周朗从小店出来，朝她挥手。')
   click('[data-s-go]');click('[data-s-pause]');ev('finishPlan()')
   page.wait_for_timeout(180)
   assert ev("ask.length===3&&images.length===6&&r.D.getData().comicStudio.planning.next===1")
   ev("""()=>{const d=r.D.getData();Object.assign(d,r.M.normalizeData(JSON.parse(JSON.stringify(d))))}""")
   openview('comic')
   assert loc('[data-s-resume] svg').count()==1
   click('[data-s-resume]')
   assert ev("ask.length===4&&ask.slice(2).every(t=>t.includes('改编成 6 页'))&&ask[3].includes('<previous')&&images.length===12"),errors
   click('[data-s-take]')
   ev("cfg.getCurrentChatId=()=>'switched'")
   click('[data-s-replace]')
   assert story.input_value().startswith('林雨在公交站') and '聊天已切换' in loc('[data-s-log]').inner_text()
  assert not errors,errors
  print('PASS workflow',w,'classic' if classic else 'desk',flush=True)
  page.close()
 b.close()
