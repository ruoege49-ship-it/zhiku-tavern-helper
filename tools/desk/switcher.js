function openSwitcher({ onPick } = {}) {
    const d = getData();
    const openedAt = Date.now();
    DOC.querySelector('.pc-sheet-backdrop')?.remove();
    const back = DOC.createElement('div');
    back.className = 'pc-sheet-backdrop fresh'; setTimeout(() => back.classList.remove('fresh'), 400);
    pcMount(back);
    let picked = d.active;
    const charName = E.currentCharacterName();
    let query = '';
    const refsNow = () => {
        const q = query.trim().toLowerCase();
        if (q) {
            const all = [...Object.values(d.groups).sort((a, b) => (b.usedAt || b.createdAt || 0) - (a.usedAt || a.createdAt || 0)).map(g => ({ type: 'group', id: g.id })), ...Object.values(d.artists).map(a => ({ type: 'artist', id: a.id }))];
            return all.filter(r => { try { return (M.ticketName(d, r) + '\n' + M.ticketString(d, r)+'\n'+(M.resolveTicket(d,r)?.item.note||'')).toLowerCase().replace(/_/g, ' ').includes(q.replace(/_/g, ' ')); } catch { return false; } });
        }
        let refs = [];
        if (sheetFilter === 'recent') refs = d.recent.filter(r => M.resolveTicket(d, r));
        else if (sheetFilter === 'fav') refs = Object.values(d.groups).filter(g => g.fav).map(g => ({ type: 'group', id: g.id }));
        else if (sheetFilter === 'artists') refs = Object.values(d.artists).map(a => ({ type: 'artist', id: a.id }));
        else if (sheetFilter === 'groups') refs = Object.values(d.groups).sort((a, b) => (b.usedAt || b.createdAt) - (a.usedAt || a.createdAt)).map(g => ({ type: 'group', id: g.id }));
        else refs = Object.values(d.groups).filter(g => g.collections.includes(sheetFilter)).map(g => ({ type: 'group', id: g.id }));
        return refs;
    };
    const listHtml = refs => `<div class="pc-hscroll"><small class="pc-count" role="status" hidden>${refs.length} 项</small>${refs.map(r => { const c = M.ticketCover(d, r); return `<button class="pc-mini-stub ${M.sameRef(r, picked) ? 'picked' : ''} ${M.sameRef(r, d.active) ? 'active' : ''}" data-s="pick" ${refAttr(r)}>
              <span class="pc-mini-img">${c ? `<img loading="lazy" decoding="async" src="${esc(imgUrl(c))}" alt="">` : ''}</span>
              <b>${esc(M.ticketName(d, r))}</b></button>`; }).join('') || `<div class="pc-dim">${query.trim() ? '没搜到，换个词试试' : '这里还没有画师串'}</div>`}</div>`;
    const bound=E.boundTicketForCurrent()
    let onceNext=!!d.oneShot,rotate=d.rotate!=='off',bind=!!bound
    const same=(a,b)=>a===b||M.sameRef(a,b)
    const dirty=()=>!same(picked,d.active)||bind!==!!bound||rotate!==(d.rotate!=='off')||onceNext!==!!d.oneShot
    const draw = () => {
        const refs = refsNow();

        const filters = [['recent', '最近'], ['fav', '收藏'], ['groups', '全部串'], ['artists', '单画师'], ...Object.values(d.collections).map(c => [c.id, c.name])];
        back.innerHTML = `<section class="pc-sheet pc-picker" role="dialog" aria-label="切换画师串">
          <div class="pc-sheet-grip" aria-hidden="true"></div>
          <div class="pc-row-between"><div><h3 class="pc-h3">切换画师串</h3></div>
            <button class="pc-icon-btn" data-s="close" aria-label="关闭">${ICON.close}</button></div>
          ${onPick?'':'<div class="pc-current"><div class="pc-grow">在用　<b>'+esc(M.ticketName(d,d.active)||'无')+'</b></div>'+(d.active?'<button class="pc-pill" data-s="none">停用</button>':'')+'</div>'}
          <div class="pc-chips">${filters.map(([k, t]) => `<button class="pc-pill ${sheetFilter === k ? 'on' : 'dashed'}" data-s="filter" data-f="${esc(k)}">${esc(t)}</button>`).join('')}</div>
          <input class="pc-input" data-s-q value="${esc(query)}" placeholder="搜索画师串、画师或标签" aria-label="搜索画师串、画师、质量词或备注" style="margin-top:10px;width:100%" autocomplete="off">
          ${listHtml(refs)}
          ${onPick?'':'<div class="modes14"><button data-s="normal">持续使用</button><button data-s="once">只用一张</button><button data-s="rotate">每张轮换</button></div>'+(charName?'<label class="pc-switch bind14"><input type="checkbox" data-s-check="bind"><span></span>绑定到「'+esc(charName)+'」</label>':'')+'<small class="hint14"></small>'}
          <button class="pc-btn dark big" data-s="apply"></button>
        </section>`;
        sync()
    };
    function sync(){
      const apply=back.querySelector('[data-s=apply]')
      const name=M.ticketName(d,picked)
      apply.disabled=!!onPick&&!picked
      apply.textContent=onPick?(picked?'用于本次生图　'+name:'请选择画师串'):!dirty()?'完成':!picked?'停用正文画师串':same(picked,d.active)?'保存设置':'使用「'+name+'」'
      if(onPick)return
      const mode=onceNext?'once':rotate?'rotate':'normal'
      for(const btn of back.querySelectorAll('.modes14 button')){
        btn.setAttribute('aria-pressed',btn.dataset.s===mode)
        btn.disabled=!picked||(btn.dataset.s==='once'&&same(picked,d.active)&&!d.oneShot)
      }
      const chk=back.querySelector('[data-s-check=bind]')
      if(chk){chk.checked=onceNext?!!bound:bind;chk.disabled=onceNext||!picked}
      back.querySelector('.hint14').textContent=!picked?(d.active?'确认后同时解除当前角色绑定。':''):onceNext?'生成一张后恢复原串，角色绑定不变。':rotate?'每张生成后从收藏随机换串，没有收藏时用最近。':''
    }
    const escape=e=>{if(!back.isConnected||e.key==='Escape'){document.removeEventListener('keydown',escape,true);if(back.isConnected){e.stopImmediatePropagation();back.remove()}}}
    document.addEventListener('keydown',escape,true)
    const cleanup=new MutationObserver(()=>{if(!back.isConnected){document.removeEventListener('keydown',escape,true);cleanup.disconnect()}})
    cleanup.observe(back.parentNode,{childList:true})
        back.addEventListener('click', ev => {
        // 手机上松手后浏览器会补发一次点击，刚打开的 0.4 秒内不响应点空白处关闭
        if (ev.target === back) { if (Date.now() - openedAt > 400) back.remove(); return; }
        const el = ev.target.closest('[data-s]');
        if (!el) return;
        const s = el.dataset.s;
        if (s === 'close') back.remove();
        if (s === 'filter') { sheetFilter = el.dataset.f; query = ''; draw(); }
        if(s==='pick'||s==='none'){
          if(!picked&&s==='pick'){bind=!!bound;rotate=d.rotate!=='off';onceNext=!!d.oneShot}
          picked=s==='none'?null:refFrom(el)
          if(!picked){bind=rotate=onceNext=false}
          if(same(picked,d.active)&&!d.oneShot)onceNext=false
          back.querySelector('.picked')?.classList.remove('picked')
          if(picked)el.classList.add('picked')
          sync()
        }
        if(['normal','once','rotate'].includes(s)){onceNext=s==='once';rotate=s==='rotate';sync()}
        if(s==='apply'){
          back.remove()
          if(onPick){if(picked)onPick(picked);return}
          if(!dirty())return
          if(!onceNext){
            d.rotate=rotate?'random':'off'
            if(rotate)d.rotatePool=Object.values(d.groups).some(g=>g.fav)?'fav':'recent'
            if(charName&&!same(bound,bind?picked:null))E.bindCurrentCharacter(bind?picked:null)
          }
          E.setActive(picked,{oneShot:onceNext})
        }
    });
        // 打字时只换下面的列表，输入框不重画（中文输入法打到一半不会被打断）
    const relist = () => { const old = back.querySelector('.pc-hscroll'); if (!old) return; old.outerHTML = listHtml(refsNow()); const n = back.querySelector('.pc-hscroll'); if (n) n.scrollTop = 0; };
    back.addEventListener('input', ev => { if (!ev.target.matches?.('[data-s-q]')) return; query = ev.target.value; if (!ev.isComposing) relist(); });
    back.addEventListener('compositionend', ev => { if (ev.target.matches?.('[data-s-q]')) { query = ev.target.value; relist(); } });
    back.addEventListener('change', ev => {
        if(ev.target.dataset.sCheck==='bind'){bind=ev.target.checked;sync()}
    });
    draw();
}
