import {fitsCast,statedCount} from './scenes.js';
// 随机搭配：构图 姿势 动作 表情 背景 光线 衣服（加上自己的词卡），按顺序抽，后面的要和前面的对得上
import { A, D, save } from './ui.js';
import { POOLS, poolByKey, allItems, attrsOf, fits, ORDER } from './pools.js';

const PA = () => (A().pools ||= {});
export const pcfg = k => (PA()[k] ||= { use: ['pose', 'act', 'face'].includes(k), off: [], mine: [] });
/** 一类里现在用着的词 [[中文, 英文]] */
export function poolItems(k) {
    if (k.startsWith('w:')) { const w = A().wild?.[k.slice(2)]; return (w?.lines || []).map(l => [l, l]); }
    const p = poolByKey(k), c = pcfg(k); const off = new Set(c.off);
    return [...allItems(p), ...c.mine].filter(([, en]) => !off.has(en));
}
export function cats() {
    const out = POOLS.map(p => ({ k: p.k, n: p.n, ic: p.ic, total: allItems(p).length + pcfg(p.k).mine.length }));
    for (const w of Object.values(A().wild || {})) out.push({ k: 'w:' + w.id, n: w.name, ic: 'braces', total: (w.lines || []).length });
    return out;
}
export const isOn = k => k.startsWith('w:') ? !!(A().poolWild ||= {})[k] : pcfg(k).use;
export const setOn = (k, v) => { if (k.startsWith('w:')) (A().poolWild ||= {})[k] = v; else pcfg(k).use = v; save(); };
export const CHAR_CATS = ['pose', 'act', 'face', 'cloth'];
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const order = k => { const i = ORDER.indexOf(k); return i < 0 ? 99 : i; };
export const onCats = () => cats().filter(c => isOn(c.k)).map(c => ({ ...c, items: poolItems(c.k) })).filter(c => c.items.length).sort((a, b) => order(a.k) - order(b.k));

/**
 * 抽一套。slots：[{ c, who }]，按顺序抽；同一个人（或全局）抽到的词互相看着抽。
 * draw(slot, okList) 返回挑中的那条（随机或从牌堆里拿）。看不到脸之类的格子返回 { it:null, why }
 */
export function rollSet(slots, draw) {
    const count=A().cast.filter(k=>A().projectCast?.[k]||D().characters?.[k]).length||statedCount(A().gen?.pos);
    const have = { _: [] }; const out = [];
    for (const sl of slots) {
        const key = sl.who ? sl.who.key : '_';
        const mine = [...have._, ...(sl.who ? (have[key] ||= []) : [])];
        const ok = sl.c.items.filter(([n,en]) => fitsCast({n,t:en},count) && (sl.c.k.startsWith('w:') || fits(mine, sl.c.k, en)));
        if (!ok.length) { out.push({ sl, it: null, why: sl.c.k === 'face' && mine.some(s => s.has('noface')) ? '看不到脸' : '没有合适的' }); continue; }
        const it = draw(sl, ok);
        (sl.who ? (have[key] ||= []) : have._).push(attrsOf(it[1]));
        out.push({ sl, it });
    }
    return out;
}
export const randDraw = (sl, ok) => ok[Math.floor(Math.random() * ok.length)];
/** 不重复：每格一副牌，抽能用的第一张 */
export function deckDraw() {
    const decks = new Map();
    return (sl, ok) => {
        const id = sl.c.k + ':' + (sl.who?.key || '');
        let d = decks.get(id); if (!d || !d.length) { d = shuffle(sl.c.items); decks.set(id, d); }
        const okSet = new Set(ok.map(x => x[1]));
        let i = d.findIndex(x => okSet.has(x[1]));
        if (i < 0) { d = shuffle(sl.c.items); decks.set(id, d); i = d.findIndex(x => okSet.has(x[1])); }
        return d.splice(i, 1)[0];
    };
}
/** 生图页的随机搭配：locked 的不动，only 只换那一格 */
export function rollGen(prev = [], only = null) {
    const cs = onCats(), slots = cs.map(c => ({ c, who: null }));
    const keep = new Map(prev.filter(x => x.it && (x.lock || (only && x.k !== only))).map(x => [x.k, x]));
    const res = rollSet(slots, (sl, ok) => { const k = keep.get(sl.c.k); if (k && ok.some(o => o[1] === k.it[1])) return k.it; return randDraw(sl, ok); });
    return res.map(r => ({ k: r.sl.c.k, n: r.sl.c.n, ic: r.sl.c.ic, it: r.it, why: r.why, lock: !!keep.get(r.sl.c.k)?.lock }));
}
export const comboTags = list => (list || []).filter(x => x.it).map(x => x.it[1]);
void D;
