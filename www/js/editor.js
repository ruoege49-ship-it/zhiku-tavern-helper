import { $, $$, A, save, toast, ask, menu, longPress, push, onPage, esc } from './ui.js';
import { shareItem } from './code-share.js';

let source = null, values = [], index = 0, timer = null;
const box = () => $('#textEditorInput');
const sync = value => {
    if (!source?.isConnected) return;
    source.value = value;
    source.dispatchEvent(new Event('input', { bubbles: true }));
};
function checkpoint() {
    clearTimeout(timer);
    const v = box().value;
    if (values[index] === v) return;
    values = values.slice(0, index + 1); values.push(v);
    if (values.length > 50) values.shift();
    index = values.length - 1; updateButtons();
}
function updateButtons() {
    $('#textUndo').disabled = index <= 0;
    $('#textRedo').disabled = index >= values.length - 1;
    $('#saveSnippet').disabled = !box().value.slice(box().selectionStart, box().selectionEnd).trim();
}
function jump(n) {
    checkpoint(); index = Math.max(0, Math.min(values.length - 1, index + n));
    box().value = values[index]; sync(box().value); updateButtons();
}
export function openEditor(id) {
    source = document.getElementById(id);
    if (!source) return;
    values = [source.value]; index = 0;
    $('#textEditorTitle').textContent = ({ pos:'画什么', aeStr:'画师串', aeNeg:'负面' })[id] || '编辑';
    box().value = source.value; renderSnippets(); updateButtons(); push('textEditor');
    setTimeout(() => box().focus(), 100);
}
function renderSnippets() {
    $('#snippetList').innerHTML = (A().snippets || []).map((x, i) => `<button class="snippet" data-snippet="${i}"><b>${esc(x.name)}</b><small>${esc(x.text)}</small><span class="snippet-handle" aria-label="拖动排序"><svg viewBox="0 0 24 24"><path d="M6 7h12M6 12h12M6 17h12"/></svg></span></button>`).join('') || '<p class="empty">还没有片段</p>';
}
export function initEditor() {
    onPage.textEditor = () => { renderSnippets(); updateButtons(); };
    document.addEventListener('click', e => { const b = e.target.closest('[data-expand-editor]'); if (b) openEditor(b.dataset.expandEditor); });
    box().addEventListener('input', () => { sync(box().value); clearTimeout(timer); timer = setTimeout(checkpoint, 1000); updateButtons(); });
    box().addEventListener('select', updateButtons);
    $('#textUndo').onclick = () => jump(-1);
    $('#textRedo').onclick = () => jump(1);
    $('#saveSnippet').onclick = async () => {
        const t = box().value.slice(box().selectionStart, box().selectionEnd).trim(); if (!t) return;
        const name = await ask({ title:'存成常用片段', input:t.slice(0, 12), ok:'保存' }); if (!name) return;
        (A().snippets ||= []).push({ id:Date.now().toString(36), name, text:t }); save(); renderSnippets(); toast('已存片段');
    };
    $('#snippetList').onclick = e => {
        if(e.target.closest('.snippet-handle'))return;
        const b = e.target.closest('[data-snippet]'); if (!b) return;
        const t = A().snippets[+b.dataset.snippet]?.text; if (!t) return;
        const el = box(), start = el.selectionStart, end = el.selectionEnd;
        checkpoint(); el.setRangeText(t, start, end, 'end'); sync(el.value); checkpoint(); el.focus(); toast('已插入片段');
    };
    longPress($('#snippetList'), '[data-snippet]', async (e, b) => {
        if(e.target.closest('.snippet-handle'))return;
        const i = +b.dataset.snippet, x = A().snippets[i]; if (!x) return;
        const a = await menu(x.name, [{t:'改名'}, {t:'改内容'}, {t:'分享口令'}, {t:'删除'}]);
        if (a === 0 || a === 1) { const v = await ask({ title:a === 0 ? '改名' : '改内容', input:a === 0 ? x.name : x.text, ok:'保存' }); if (v != null) x[a === 0 ? 'name' : 'text'] = v; }
        if (a === 2) { shareItem('snippet',x.id); return; }
        if (a === 3) A().snippets.splice(i, 1);
        save(); renderSnippets();
    });
    const list=$('#snippetList');let dragging=null;
    list.addEventListener('pointerdown',e=>{const h=e.target.closest('.snippet-handle');if(!h)return;dragging=h.closest('.snippet');dragging.classList.add('dragging');h.setPointerCapture(e.pointerId);});
    list.addEventListener('pointermove',e=>{if(!dragging)return;const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('.snippet');if(over&&over!==dragging&&over.parentElement===list){const nodes=[...list.children],i=nodes.indexOf(dragging),j=nodes.indexOf(over);list.insertBefore(dragging,i<j?over.nextSibling:over);}});
    const finishDrag=()=>{if(!dragging)return;dragging.classList.remove('dragging');const old=A().snippets;A().snippets=[...list.querySelectorAll('[data-snippet]')].map(el=>old[+el.dataset.snippet]);dragging=null;save();renderSnippets();};
    list.addEventListener('pointerup',finishDrag);list.addEventListener('pointercancel',finishDrag);
}
