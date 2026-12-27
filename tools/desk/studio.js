Object.assign(iconPaths,{
 history44:'M3 12a9 9 0 1 0 3-6L3 9m0-5v5h5m4-2v5l3 2',
 bookmark44:'M5 3h14v18l-7-5-7 5Z',
 neg44:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m5 0h8',
 chat44:'M3 4h18v13H9l-6 4ZM8 10h8m-4-4v8',
 download44:'M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4',
 trash44:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7'
})
function studio44(page,ui){
 const q=s=>page.querySelector(s),make=(c,tag='div')=>{const e=page.ownerDocument.createElement(tag);e.className=c;return e}
 const pos=q('#pc-pos'),neg=q('#pc-neg'),line=q('.pc-artline'),run=q('[data-act=generate]'),result=q('.pc-result')
 if(!pos||!neg||!line||!run)return
 const panel=pos.closest('section'),model=panel.firstElementChild,top=make('top44'),stage=make('stage44'),rail=make('rail44'),dock=make('dock44')
 const tools=q('.prompt-tools'),options=q('.pc-cfg').parentElement,actions=q('.compact16')
 panel.classList.add('studio44')
 const selectedChannel=panel.querySelector('[data-scope=studio].on')?.dataset.v
 if(selectedChannel && !['nai','comfy'].includes(selectedChannel)){
  options.querySelector('.pc-cfg')?.remove()
  options.querySelector('[data-size="1024x1024"]')?.remove()
 }
 panel.prepend(top,stage,dock)
 top.append(line,model)
 model.querySelector('h2')?.remove()
 const select=model.querySelector('select')
 if(select){
  select.setAttribute('aria-label','模型')
  for(const opt of select.options)opt.textContent=opt.textContent.replace('NAI Diffusion ','NAI ')
 }
 const note=line.querySelector('.pc-studionote')
 if(note)actions.querySelector('details')?.append(note)
 const change=line.querySelector('[data-act=pickartist]')
 tool9(change,'shuffle','换画师串')
 const title=line.querySelector('.pc-grow>b')
 if(title){title.title=title.textContent.trim();if(!title.dataset.act)title.onclick=()=>change.click()}
 const points=q('[data-anlas]')?.parentElement
 if(points){points.classList.add('points44');top.after(points)}
 if(result){
  stage.append(result)
  const bar=result.querySelector('.pc-actions')
  const icons={saveresult:'bookmark44',i2iresult:'image',quickshare:'lobby',inpaint:'edit',insertresult:'chat44',clearresult:'trash44'}
  for(const el of bar.children)tool9(el,icons[el.dataset.act]||'download44',el.textContent.trim())
  const sent=result.querySelector('.pc-sent-box')
  if(sent)panel.after(sent)
 }
 stage.append(rail)
 const negatives=make('pc-fold','details')
 negatives.dataset.fold='negative44'
 negatives.open=!!ui.studio.open.negative44
 const summary=make('','summary')
 summary.textContent='负面词'
 const input=make('pc-fold-in')
 input.append(neg,q('#pc-neg-lint'))
 negatives.append(summary,input)
 q('[for=pc-neg]')?.remove()
 neg.setAttribute('aria-label','负面词')
 pos.setAttribute('aria-label','正面词')
 function toggle(parent,det,icon,name){
  if(!det)return
  const btn=make('btn44','button')
  btn.type='button'
  tool9(btn,icon,name,parent===rail?name:'')
  parent.append(btn)
  dock.append(det)
  const sync=()=>{btn.setAttribute('aria-expanded',String(det.open));ui.studio.open[det.dataset.fold]=det.open}
  sync()
  det.addEventListener('toggle',sync)
  btn.onclick=()=>{
   const show=!det.open
   for(const other of dock.children)if(other!==det&&other.open)other.open=false
   det.open=show;sync()
   if(show){
    det.scrollIntoView({block:'nearest'})
    if(det===negatives)neg.focus({preventScroll:true})
   }
  }
 }
 const fold=k=>q('[data-fold='+k+']')
 toggle(top,fold('history'),'history44','历史生图')
 toggle(top,fold('params'),'tune','更多参数')
 toggle(rail,fold('scene'),'bookmark44','固定词')
 toggle(rail,negatives,'neg44','负面')
 toggle(rail,fold('cast'),'cast','角色')
 if(selectedChannel==='nai'||fold('i2i')?.querySelector('img'))toggle(rail,fold('i2i'),'image','垫图');else fold('i2i')?.remove()
 const vibe=make('btn44','button')
 vibe.type='button';vibe.dataset.act='nav';vibe.dataset.view='vibe';tool9(vibe,'palette','氛围','氛围');if(selectedChannel==='nai')rail.append(vibe)
 const mini=q('.pc-mini')
 if(mini&&!mini.children.length)mini.remove()
 const foot=make('foot44')
 panel.append(foot)
 foot.append(options,run)
 if(tools){
  const more=actions.querySelector('details')
  if(more)more.querySelector('summary').after(tools)
 }
 const field=make('field44')
 pos.before(field);field.append(pos,actions)
 const indicator=actions.querySelector('[data-studio-active]')
 if(indicator)field.after(indicator)
 if(result){
  const workspace=make('work44')
  stage.after(workspace)
  workspace.append(stage)
  const editor=make('edit44')
  workspace.append(editor)
  while(workspace.nextElementSibling)editor.append(workspace.nextElementSibling)
 }
 const label=actions.querySelector('.pc-label')
 if(label)label.className='pc-sr'

 const seed=q('[data-act=seedrandom]')?.parentElement
 if(seed)foot.before(seed)
}
