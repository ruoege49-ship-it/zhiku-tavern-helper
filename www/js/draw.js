import { $, S, D, A, save, toast, errText, onPage, push, back, closeSheet, db, M } from './ui.js';
import * as N from './lib/nai.js';
import * as AI from './lib/ai.js';
import { sizeOf, renderGen } from './app.js';

let canvas, ctx, strokes = [], cursor = -1, painting = false, preview = null, working = false;
const snapshot = () => canvas.toDataURL('image/png');
function remember() {
    strokes = strokes.slice(0, cursor + 1); strokes.push(snapshot());
    if (strokes.length > 41) strokes.shift();
    cursor = strokes.length - 1;
    db.kvSet('draw-draft', strokes[cursor]).catch(console.error);
    toast('已保存');
}
function restore(url) {
    const img = new Image(); img.onload = () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height); }; img.src = url;
}
const wordCounts = () => A().drawWords ||= {};
function shortcuts() {
    const common = Object.entries(wordCounts()).sort((a,b) => b[1] - a[1]).slice(0, 5).map(x => x[0]);
    $('#drawQuick').innerHTML = (common.length ? common : ['雨夜','逆光','俯拍','特写','全身']).map(w => `<button type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>${w}</button>`).join('');
}
function resizeCanvas() {
    const [w,h] = sizeOf(); if (canvas.width === w && canvas.height === h) return;
    const old = snapshot(); canvas.width = w; canvas.height = h; restore(old);
}
export function initDraw() {
    canvas = $('#drawCanvas'); ctx = canvas.getContext('2d');
    onPage.draw = async () => {
        resizeCanvas();
        const draft = await db.kvGet('draw-draft');
        if (draft) restore(draft); else { ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height); }
        strokes = [draft || snapshot()]; cursor = 0;
        $('#drawText').value = A().drawText || '';
        $('#drawOptions').hidden = !A().drawOpen;
        $('#drawFold').textContent = A().drawOpen ? '画面描述　收起' : (A().drawText || '画面描述') + '　展开';
        shortcuts();
    };
    $('#refDraw').onclick = () => { closeSheet(); push('draw'); };
    $('#drawFold').onclick = () => { A().drawOpen = !A().drawOpen; $('#drawOptions').hidden = !A().drawOpen; $('#drawFold').textContent = A().drawOpen ? '画面描述　收起' : (A().drawText || '画面描述') + '　展开'; save(); };
    $('#drawText').oninput = () => { A().drawText = $('#drawText').value; save(); };
    $('#drawQuick').onclick = e => { const b = e.target.closest('button'); if (!b) return; const t = $('#drawText'); t.value = [t.value.trim(), b.textContent].filter(Boolean).join('，'); A().drawText = t.value; wordCounts()[b.textContent] = (wordCounts()[b.textContent] || 0) + 1; save(); shortcuts(); };
    $('#drawTools').onclick = e => { const b = e.target.closest('[data-tool]'); if (!b) return; $('#drawTools [data-tool].on')?.classList.remove('on'); b.classList.add('on'); };
    const tool = () => $('#drawTools [data-tool].on')?.dataset.tool || 'pen';
    const point = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX-r.left)/r.width*canvas.width,(e.clientY-r.top)/r.height*canvas.height]; };
    canvas.onpointerdown = async e => {
        if (e.pointerType === 'touch' && !e.isPrimary) return;
        const [x,y] = point(e);
        if (tool() === 'text') { const t = prompt('写在画纸上的文字'); if (!t) return; ctx.fillStyle = $('#drawColor').value; ctx.font = `${Math.max(24, canvas.width/24)}px sans-serif`; ctx.fillText(t,x,y); (A().drawLabels ||= []).push(t); save(); remember(); return; }
        painting = true; canvas.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(x,y);
        ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = Number($('#drawWidth').value) * canvas.width / 832;
        ctx.globalAlpha = tool() === 'marker' ? .35 : 1;
        ctx.strokeStyle = tool() === 'eraser' ? '#fff' : $('#drawColor').value;
    };
    canvas.onpointermove = e => { if (!painting) return; const [x,y] = point(e); ctx.lineTo(x,y); ctx.stroke(); ctx.beginPath(); ctx.moveTo(x,y); };
    const finish = () => { if (!painting) return; painting = false; ctx.globalAlpha = 1; remember(); };
    canvas.onpointerup = finish; canvas.onpointercancel = finish;
    $('#drawUndo').onclick = () => { if (cursor > 0) restore(strokes[--cursor]); };
    $('#drawRedo').onclick = () => { if (cursor < strokes.length-1) restore(strokes[++cursor]); };
    $('#drawUse').onclick = async () => { try { const im = preview ? {path:preview.path} : await db.putImage(snapshot()); A().ref = { path: im.path, strength: Number($('#drawStrength').value)/100 }; save(); back(); renderGen(); toast('已带回生图'); } catch(e) { toast(errText(e)); } };
    $('#drawGenerate').onclick = async () => {
        if (working) { N.stopQueue(); return; }
        working = true; const button = $('#drawGenerate'); button.querySelector('span').textContent = '停止';
        try {
            const s = A().nai || {}; if (s.naiMode !== 'site' && !s.naiKey) throw new Error('先到设置填写 NovelAI key');
            const [w,h] = sizeOf(), scale = 640 / Math.max(w,h), pw = Math.max(64,Math.round(w*scale/64)*64), ph = Math.max(64,Math.round(h*scale/64)*64);
            const small = document.createElement('canvas'); small.width=pw; small.height=ph; small.getContext('2d').drawImage(canvas,0,0,pw,ph);
            const words = [A().drawText, ...(A().drawLabels||[])].filter(Boolean).join('；');
            const positive = words ? await AI.translateToTags(words) : 'illustration';
            S.naiOver = { ...s, novelai_steps:'14', naiFreeOnly:'false' };
            const result = await N.generate({ positive, negative:'', chars:[], width:pw, height:ph, i2i:{image:small.toDataURL('image/png').split(',')[1],strength:Number($('#drawStrength').value)/100,noise:0} });
            const im = await db.putImage(result.image); preview = { path:im.path, data:result.image };
            D().history.unshift({id:M.uid('h'),url:im.path,thumb:im.path,w:im.w,h:im.h,sent:result.sent,from:'手画',at:Date.now()}); save();
            $('#drawPreview').style.backgroundImage=`url("${await db.imageUrl(im.path)}")`;
            $('#drawPreview span').textContent = '第 ' + (A().drawPreviewCount = (A().drawPreviewCount||0)+1) + ' 张';
            toast('已生成预览');
        } catch(e) { if(e?.name !== 'AbortError') toast(errText(e)); }
        finally { S.naiOver=null; working=false; button.querySelector('span').textContent='生图'; }
    };
    $('#drawPreview').onclick = () => { if (!preview) return; $('#drawPreview').classList.toggle('large'); };
}
