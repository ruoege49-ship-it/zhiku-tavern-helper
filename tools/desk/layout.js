const settingGroups=[['正文','chat','illprompt','aip','comic'],['连接','nai','ai'],['偏好','look','entry','dl','tpl'],['管理','data','share','ban','deleted','about']]
const layoutState={tab:0,library:false,folds:new Set(),seen:new WeakSet()}
function neutralStyle(style){
 for(const key of Array.from(style)){
  if(!/color|background|shadow|border|^--pc-/.test(key))continue
  const v=style.getPropertyValue(key)
  if(v.includes('url('))continue
  const updated=v.replace(/rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)([^)]*)\)|#([\da-f]{6})\b/gi,(raw,r,g,b,rest,h)=>{
   if(h)[r,g,b]=h.match(/../g).map(x=>parseInt(x,16))
   if(+r===+g&&+g===+b)return raw
   const gray=Math.round(.3*r+.59*g+.11*b)
   return 'rgba('+[gray,gray,gray].join(',')+(rest||',1')+')'
  })
  if(updated!==v)style.setProperty(key,updated,style.getPropertyPriority(key))
 }
}
function cleanStyles(root){

 function walk(sheet){if(layoutState.seen.has(sheet))return;layoutState.seen.add(sheet)
  for(const r of sheet.cssRules){if(r.style)neutralStyle(r.style);if(r.cssRules)walk(r)}}
 const sheet=document.getElementById('pc-css')?.sheet
 if(sheet)walk(sheet)
 root.querySelectorAll('[style]').forEach(el=>{if(!el.closest('[data-act=nighttheme]'))neutralStyle(el.style)})
}
function refine(root,ui,d){
 const page=root.querySelector('.pc-page'),view=ui.view
 page.dataset.screen=view
 const q=(s,el=page)=>el.querySelector(s),all=(s,el=page)=>Array.from(el.querySelectorAll(s))
 function label(el,t){if(el)el.textContent=t}
 function box(tag,c,t){const el=document.createElement(tag);el.className=c;if(t)label(el,t);return el}
 function fold(id,title,nodes){
  if(!nodes.length)return
  const det=box('details','extra'),summary=box('summary','',title)
  nodes[0].before(det);det.append(summary,...nodes)
  det.open=layoutState.folds.has(id)
  det.ontoggle=()=>{if(det.isConnected)det.open?layoutState.folds.add(id):layoutState.folds.delete(id)}
  return det
 }
 function shorten(el,t){if(el){const n=Array.from(el.childNodes).find(x=>x.nodeType===3&&x.data.trim());if(n)n.data=t}}
 function simple(el,t){if(el&&!el.childElementCount)label(el,t)}
 label(root.querySelector('[data-navk=comfy]:not(.ed)'),'ComfyUI')
 if(view==='settings'){
  q('[data-sfold=comic] [data-view=comic]')?.addEventListener('click',()=>comicPage9='漫画设置')
  const groups=settingGroups
  const names={chat:'聊天插图',illprompt:'场景词与提示词',aip:'AI 预设',comic:'漫画',nai:'生图接口与模型',ai:'翻译与 AI 接口',dl:'下载与水印',entry:'快捷入口',tpl:'画师例图提示词',data:'存储与备份',deleted:'已删除的画师',share:'共享大厅',about:'版本与日志'}
  const rows=all('[data-sfold]'),nav=box('div','pc-seg four categories')
  const heading=q('.pc-pagetitle'),bar=box('div','pc-version-bar'),status=box('div','pc-version-status')
  heading.before(bar)
  bar.append(box('span','', 'v'+globalThis.__PC_VERSION),heading)
  const update=box('button','')
  update.type='button';bar.append(update);bar.after(status,nav)
  status.setAttribute('role','status')
  function paintUpdate(){
   const state=layoutState.update||{}
   update.disabled=!!state.busy
   const caption=state.busy?'更新中…':state.reload?'刷新生效':'快速更新'
   tool9(update,'refresh',caption,caption)
   status.textContent=state.message||''
  }
  layoutState.paintUpdate=paintUpdate
  paintUpdate()
  update.onclick=async()=>{
   if(layoutState.update?.busy)return
   if(layoutState.update?.reload){window.location.reload();return}
   layoutState.update={busy:true};paintUpdate()
   try{
    if(typeof pcManualUpdate!=='function')throw new Error('请在酒馆中更新智库。')
    const reload=await pcManualUpdate()
    layoutState.update={reload,message:reload?'已更新。保存未发送的内容后再刷新。':'已是最新版本'}
   }catch(error){
    layoutState.update={message:error.name==='TimeoutError'?'等待超时，请稍后检查版本。':error.name==='TypeError'?'无法连接酒馆，请检查网络后重试。':error.message}
   }
   layoutState.paintUpdate()
  }
  const find=k=>rows.find(e=>e.dataset.sfold===k)
  for(const row of rows){
   const key=row.dataset.sfold
   if(names[key])label(q('summary b',row),names[key])
   row.open=!!ui.setOpen[key]
   const status=q('summary i',row)
   if(status)status.textContent=status.textContent.replaceAll(' · ',' / ').replace('还没填 key','未配置').replace('没起昵称','未设置昵称').replace('关着','已关闭').replace('跟酒馆预设','跟随酒馆').replace('酒馆现在连接的 API','跟随酒馆')
  }
  function show(i){
   layoutState.tab=i
   rows.forEach(row=>row.hidden=!groups[i].includes(row.dataset.sfold))
   all('button',nav).forEach((b,j)=>{b.classList.toggle('on',i===j);b.setAttribute('aria-pressed',i===j)})
  }
  groups.forEach(([t,...keys],i)=>{
   const b=box('button','',t);b.onclick=()=>{show(i);q('.pc-body',root).scrollTop=0};nav.append(b)
   keys.forEach(k=>{if(find(k))page.append(find(k))})
  })
  show(layoutState.tab)
  page.append(...all(':scope>div:empty'))
  rows.forEach(el=>{
   let wasOpen=el.open
   el.addEventListener('toggle',()=>{
   if(!el.isConnected||el.open===wasOpen)return
   wasOpen=el.open
   if(el.open&&!el.hidden){
    for(const other of rows)if(other!==el&&!other.hidden){other.open=false;ui.setOpen[other.dataset.sfold]=false}
    requestAnimationFrame(()=>{if(!el.isConnected||!el.open||el.hidden)return;const box=root.querySelector('.pc-body');if(el.getBoundingClientRect().top<box.getBoundingClientRect().top+64||el.getBoundingClientRect().top>box.getBoundingClientRect().bottom-180)el.scrollIntoView({block:'start'})})
   }
   })
  })
  const chat=find('chat'),body=q('.pc-fold-in',chat),nodes=[...body.children].filter(el=>!el.hasAttribute('data-channel-group'))
  const modes=q('[data-act=illmode]',body).parentElement,mode=q('.on',modes)?.dataset.mode
  label(q('summary i',chat),imageModeStatus(d.options))
  modes.previousElementSibling.querySelector('span')?.remove()
  label(modes.nextElementSibling,mode==='after'?'回复结束后额外请求一次 AI。':mode==='inline'?'聊天模型在回复中写入插图标记。':'选中正文后仍可手动生图。')
  label(q('[data-mode=off]',modes),'手动')
  label(q('[data-illmax]',body)?.previousElementSibling,'每条回复的插图数')
  shorten(nodes[0],'识别标记后自动生图')
  label(q('small',nodes[0]),'关闭后，点标记手动生成。')
  label(q('small',nodes[1]),'立即应用到已有图片。')
  fold('markers','自定义标记',nodes.slice(2,6))
  const roles=fold('roles','角色提示词',nodes.slice(6,8))
  if(roles){
   roles.classList.add('pc-roles')
   const row=box('div','pc-role-row'),step=box('div','pc-role-step')
   const input=box('input',''),unit=box('label','','×')
   Object.assign(input,{type:'text',inputMode:'decimal',enterKeyHint:'done',autocomplete:'off'})
   input.setAttribute('aria-label','正文角色权重')
   input.title='0.5 至 2.0，最多两位小数'
   unit.prepend(input)
   const saved=()=>__mod_chars.chatRoleScale(d.options)
   const paint=()=>{
    const n=saved()
    input.value=n.toFixed(2).replace(/0$/,'')
    minus.disabled=n<=0.5
    plus.disabled=n>=2
   }
   function save(n){
    if(n!==saved()){
     d.options.chatRoleWeight=n
     __mod_store.commit({immediate:true,silent:true})
    }
    paint()
   }
   function button(delta,name){
    const btn=box('button','',delta<0?'−':'+')
    btn.type='button'
    btn.setAttribute('aria-label',name)
    btn.onclick=()=>save(Math.min(2,Math.max(0.5,Math.round(saved()*100+delta)/100)))
    return btn
   }
   const minus=button(-10,'减小角色权重'),plus=button(10,'增大角色权重')
   input.onfocus=()=>input.select()
   input.onblur=()=>{
    const text=input.value.normalize('NFKC').trim().replace(/[,，]/,'.').replace(/\s*×$/,'')
    if(!/^(?:\d+\.?\d{0,2}|\.\d{1,2})$/.test(text)||Number(text)<0.5||Number(text)>2){
     paint()
     toastr.warning('请输入 0.5 至 2.0，最多两位小数。已恢复原值。')
     return
    }
    save(Number(text))
   }
   input.onkeydown=e=>{
    if(e.isComposing||!['Enter','Escape'].includes(e.key))return
    e.preventDefault()
    e.stopPropagation()
    if(e.key==='Escape')paint()
    input.blur()
   }
   paint()
   step.append(minus,unit,plus)
   row.append('外貌权重',step)
   roles.querySelector('summary').after(row)
   function choice(key,title,off,on){
    const check=q('[data-opt="'+key+'"]',roles),item=check.closest('label')
    const value=box('span','pc-role-value')
    const sync=()=>{value.textContent=check.checked?on:off}
    check.addEventListener('change',sync)
    sync()
    item.className='pc-role-row'
    item.replaceChildren(check,title,value)
   }
   choice('frameKeep','外貌范围','跟随景别','完整外貌')
   choice('chatNoSplit','多人提示词','分开','合并')
  }
  fold('terms','聊天专用正负面词',nodes.slice(8,11))
  body.prepend(q('[data-channel-group]',body),...nodes.slice(11))
  label(q('[data-storylookauto]',body)?.parentElement.querySelector('small'),'每 '+(d.options.storyLookEvery||5)+' 楼调用一次 AI，记录发型、服装等变化。')
  const editor=q('.pc-illust-editor')
  if(editor){const area=q('textarea',editor)?.closest('label');if(area)fold('prompt','编辑正文转图指令',[...editor.children].slice([...editor.children].indexOf(area)))}
  const pre=find('aip')
  label(q('[data-view=aipreset]',pre),'管理 AI 预设')
  const key=find('nai')
  all('button',key).forEach(b=>{const t=b.textContent.trim();simple(b,({'填我的 key':'使用密钥','用酒馆里的':'跟随酒馆','复制账户信息（V5 额度没显示时发我）':'复制账户信息','测试':'测试连接'})[t]||t)})
 }
 if(view==='cast'){
  const bar=q('.pc-seg'),ward=q('[data-v=wardrobe]',bar),chat=q('[data-v=chars]',bar)
  const isWard=ward.classList.contains('on')
  bar.classList.add('three')
  label(chat,'当前聊天');label(ward,'衣柜')
  const library=box('button','','角色库');ward.before(library)
  function switchTo(lib){
   layoutState.library=lib
   if(isWard){layoutState.fromLibrary=true;chat.click();return}
   chat.classList.toggle('on',!lib);library.classList.toggle('on',lib)
   for(const e of [...page.children].slice(1))e.hidden=(e.tagName==='SECTION')===lib
  }
  library.onclick=()=>switchTo(true)
  chat.onclick=()=>{if(!isWard)switchTo(false);else{layoutState.library=!!layoutState.fromLibrary;layoutState.fromLibrary=false}}
  if(!isWard){
   const panels=all(':scope>section')
   label(q('h2',panels[0]),'入画人物')
   label(q('.pc-dim',panels[0]),'')
   all('.pc-grouplbl').forEach(e=>{if(e.textContent.includes('user'))label(e,'玩家人设');else if(e.textContent.includes('char'))label(e,'角色卡')})
   all('.pc-who-main small,.pc-state.todo').forEach(e=>{if(e.textContent.includes('还没写外貌'))label(e,'补充外貌')})
   label(q('[data-act=castpreview]'),'预览外貌');label(q('[data-act=addside]'),'添加配角');label(q('[data-act=outdesign]'),'按剧情设计服装')
   if(panels[1]){
    label(q('h2',panels[1]),'剧情中的外貌变化')
    const toggle=q('[data-storylookauto]')?.parentElement
    shorten(toggle,'自动记录变化')
    if(toggle)label(q('small',toggle),'每 '+(d.options.storyLookEvery||5)+' 楼更新一次，仅用于当前聊天。固定服装不变。')
    label(q('[data-act=storylook]'),'立即更新')
    all('.pc-dim',panels[1]).forEach(n=>{if(n.textContent.includes('没有开着'))label(n,'请先开启上方的角色。');if(n.textContent.includes('最近 12'))label(n,'读取最近 12 楼，调用一次 AI。')})
   }
   all('[data-act=casttab]').forEach(b=>label(b,({char:'角色卡',user:'玩家人设',free:'自建角色'})[b.dataset.tab]+' '+(b.textContent.match(/\d+$/)?.[0]||'0')))
   switchTo(layoutState.library)
  }
 }
 if(view==='charedit'){
  all('.pc-addrow textarea').forEach(el=>{if(el.placeholder.includes('自己加'))el.placeholder='输入外貌标签，支持中文'})
  simple(q('.pc-dhead .pc-tip'),q('.pc-dhead .pc-tip')?.textContent.replace('（char）','').replace('（user）',''))
  const sections=all(':scope>section')
  for(const sec of sections){
   const h=q(':scope>b,:scope>.pc-row-between>b',sec),name=h?.textContent.trim()
   if(name==='固定外貌'){
    const fields=[...sec.children]
    label(fields[1],'先写 1boy 或 1girl，再写发色、眼睛和体型。')
    const sub=fold('readmore','更多读取方式与别名',fields.slice(2,-2))
    if(sub)sec.append(sub)
   }else if(['NSFW 身体','长相参考','生成这个角色的图'].includes(name)){
    const det=fold('char'+name,name==='生成这个角色的图'?'角色试画':name,[sec])
    h.hidden=true;det.classList.add('pc-card','pc-pad','pc-mt')
   }
  }
 }
 if(view==='studio'){
  const setup=q('.pc-warn-card [data-view=settings]')
  if(setup){
   const card=setup.closest('.pc-warn-card')
   label(q('b',card),'未连接 NovelAI')
   q('.pc-hint',card)?.remove()
   label(setup,'设置连接')
   setup.addEventListener('click',()=>{layoutState.tab=1;ui.setOpen.nai=true})
  }
  const idea=q('[data-act=ideapose]')
  if(idea){
   const tools=idea.parentElement
   tools.classList.add('prompt-tools')
   shorten(tools.firstElementChild,'看图提词');shorten(tools.lastElementChild,'提取构图');label(idea,'构思姿势')
  }
  for(const item of all('.pc-fold>summary i'))if(!item.children.length)item.textContent=item.textContent.replaceAll(' · ',' / ')
  const line=q('.pc-artline'),saveBtn=q('[data-act=saveartist]'),pos=q('#pc-pos')
  if(line&&saveBtn&&pos){
   const list=saveBtn.parentElement,action=k=>q('[data-act='+k+']',list)
   const model=q('[data-st=novelaimode]')?.parentElement.querySelector('h2')
   if(model)label(model,'模型')
   const title=q('.pc-grow>b',line),pen=title?.querySelector('span')
   if(pen){pen.innerHTML=svg9('edit');title.tabIndex=0;title.setAttribute('role','button');title.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();title.click()}}}
   const stats=q('.pc-grow>small',line)
   if(stats){line.title=stats.textContent.split(' · 点图')[0].replace(' · ','，').replace('个别的词','个其他词');stats.remove()}
   label(q('[data-act=pickartist]',line),'换串')
   const note=q('[data-act=studionote]',line),del=action('delete'),clear=action('clearstudio')
   const extra=fold('manage','更多',[clear,del].filter(Boolean))
   if(extra){
    tool9(q('summary',extra),'dots','更多画师串操作')
    if(note?.matches('button'))q('summary',extra).after(note)
   }
   tool9(saveBtn,'save','保存画师串')
   list.classList.add('compact16')
   const tools=q('.prompt-tools'),head=tools?.parentElement
   if(head){
    const field=q('.pc-label',head)
    if(field){label(field,'正面词');list.prepend(field)}
    head.after(line);pos.after(tools);if(!head.children.length)head.remove()
   }
   label(q('[for=pc-neg]'),'负面词')
   const undo=action('undoclearstudio')
   if(undo)list.after(undo)
  }
 }
 if(view==='comfy'){
  const conn=q('.pc-cf-conn'),sec=conn?.parentElement
  if(!sec)return
  const addr=q('details',sec)
  label(sec.firstElementChild,'ComfyUI 连接')
  label(q('[data-act=cfyconnect]'),'重新连接')
  label(q('summary',addr),'服务器地址');addr.open=layoutState.folds.has('server')
  addr.ontoggle=()=>{if(addr.isConnected)addr.open?layoutState.folds.add('server'):layoutState.folds.delete('server')}
  label(q('.pc-hint',addr),'默认使用酒馆的图片生成地址。手机连接电脑时，填写电脑的局域网地址，启动 ComfyUI 时加 --listen。')

  const sum=q('.pc-row-between .small',sec)
  if(sum)label(sum,sum.textContent.split(' · ').join(' / ').replace('euler_ancestral','Euler a'))
  all('textarea',page).forEach((e,i)=>{if(!e.closest('details'))e.placeholder=e.classList.contains('big')?'描述人物、场景和动作':'填写需要排除的内容'})
  shorten(q('[data-cfyfile]')?.parentElement,'导入工作流')
  const model=q('[data-st=comfyModel]')
  if(model&&model.tagName==='INPUT')model.placeholder='连接后选择模型'
  all('button,.pc-label,.pc-dim,.pc-h2,small',page).forEach(e=>{
   const t=e.textContent.trim(),v={'正面':'正面提示词','负面':'负面提示词','聊天里':'聊天插图','＋ 用正文画师串':'加入正文画师串','＋ 用生图页的正面':'导入正面提示词','还没选模型':'未选择模型','竖':'竖图','横':'横图','方':'方图','生成':'生成图片','ComfyUI 里有 0 个工作流':'暂无远程工作流','关着就还是 NovelAI。漫画一直用 NovelAI。NovelAI 的生图页和这页互不影响。':'关闭后聊天插图使用 NovelAI，漫画始终使用 NovelAI。'}[t]
   if(v)simple(e,v)
  })
 }
 all('.pc-tip,.pc-dim.small,.pc-pagetitle',page).forEach(e=>{if(!e.childElementCount&&!e.closest('textarea,pre')&&e.textContent.includes(' · '))e.textContent=e.textContent.replaceAll(' · ',' / ')})
 library9(page,view,ui)
 cleanStyles(root)
}
