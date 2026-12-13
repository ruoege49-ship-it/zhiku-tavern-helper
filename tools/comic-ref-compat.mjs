import assert from 'node:assert/strict';
// 0.9.30：
// ① 双击段落的弹窗里多一个「整楼生图」，跟楼层 🖼 一样（没出的图一起生成；没标记就让 AI 读这楼选画面；都有了问要不要再加几张）
// ② 漫画也带角色参考（坎离问的）：这一页里画到了谁（他的外貌词有一半以上写进了这一页），就带上他在角色页绑的参考，最多 4 组
const CSS = '.pc-sel-c .pc-c-actions{gap:8px}.pc-sel-c button.pc-c-btn.soft{background:transparent;color:var(--pc-ink,#3a2a22)}';
export function applyComicRefCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    // ① 整楼生图
    patch('<div class="pc-c-actions"><button type="button" class="pc-c-btn" data-generate>生成图片</button></div>',
        '<div class="pc-c-actions"><button type="button" class="pc-c-btn soft" data-floor>整楼生图</button><button type="button" class="pc-c-btn" data-generate>生成这段</button></div>');
    patch("        box.querySelector('[data-close]').onclick=dismiss;\n",
        "        box.querySelector('[data-close]').onclick=dismiss;\n"
        + "        const floorBtn=box.querySelector('[data-floor]');\n"
        + "        if(floorBtn){if(!globalThis.__zkFloorGen)floorBtn.hidden=true;else floorBtn.onclick=()=>{if(busy)return;const id=shot.id;dismiss();Promise.resolve(globalThis.__zkFloorGen(id)).catch(e=>notify(e?.message||String(e)));};}\n");
    patch("    globalThis.__zkIllustRetry = id => illustrationPlanner.after(id, null, { force: true });",
        "    globalThis.__zkIllustRetry = id => illustrationPlanner.after(id, null, { force: true });\n"
        + "    globalThis.__zkFloorGen = id => genFor(id);\n"
        + "    cleanups.push(() => { delete globalThis.__zkFloorGen; });");
    patch("markerStyle.textContent += \".pc-modal.pc-sel-c{", "markerStyle.textContent += " + JSON.stringify(CSS) + ";\n    markerStyle.textContent += \".pc-modal.pc-sel-c{");
    // ② 漫画带角色参考
    patch("        generatePage: (req, o = {}) => N.generate({ ...req, comic: true, ...(o.backend === 'comfy' ? { backend: 'comfy', src: '漫画' } : { src: '漫画' }) }),",
        "        generatePage: async (req, o = {}) => { let director = null; if (o.backend !== 'comfy') { try { director = await pcComicRefs(req); } catch (e) { console.warn('[智库] 漫画角色参考', e); } } return N.generate({ ...req, comic: true, ...(director ? { director } : {}), ...(o.backend === 'comfy' ? { backend: 'comfy', src: '漫画' } : { src: '漫画' }) }); },");
    patch("async function start() {",
        "/** 0.9.30：漫画这一页画到了谁（他的外貌词有一半以上写进了这一页），就带上他绑的角色参考 */\n"
        + "async function pcComicRefs(req) {\n"
        + "    const d = __mod_store.getData();\n"
        + "    const cast = __mod_chars.currentCast().filter(x => x.on && x.char?.charRef && d.charRefGroups?.[x.char.charRef]?.refs?.length);\n"
        + "    if (!cast.length || !__mod_nai.charRefSupported()) return null;\n"
        + "    const norm = t => String(t || '').trim().toLowerCase().replace(/_/g, ' ').replace(/^[\\d.]+::|::$/g, '');\n"
        + "    const have = new Set([req.positive, ...(req.chars || []).map(c => c.prompt || c.positive || '')].join(',').split(',').map(norm).filter(Boolean));\n"
        + "    const COMMON = /^(?:\\d?(?:girl|boy|other)s?|solo|male|female|man|woman)$/;\n"
        + "    const hit = cast.filter(x => {\n"
        + "        const own = String(__mod_chars.fixedTags(x.char) || '').split(',').map(norm).filter(t => t && !COMMON.test(t));\n"
        + "        if (!own.length) return false;\n"
        + "        const n = own.filter(t => have.has(t)).length;\n"
        + "        return n >= Math.min(2, own.length) && n / own.length >= 0.5;\n"
        + "    });\n"
        + "    const ids = [...new Set(hit.map(x => x.char.charRef))].slice(0, 4);\n"
        + "    return ids.length ? E.charRefs(ids) : null;\n"
        + "}\n"
        + "async function start() {");
    return s;
}
