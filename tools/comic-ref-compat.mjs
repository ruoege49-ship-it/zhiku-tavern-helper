import assert from 'node:assert/strict';
// 漫画页角色参考
export function applyComicRefCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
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
