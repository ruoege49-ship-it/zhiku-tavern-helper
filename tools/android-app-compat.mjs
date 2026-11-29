import assert from 'node:assert/strict';

/** App-only branches. Every original Tavern branch stays byte-for-byte intact. */
export function applyAndroidAppCompatibility(source) {
  let s = source;
  const replace = (oldText, newText) => {
    assert(s.includes(oldText), `Android compat anchor missing: ${oldText.slice(0, 80)}`);
    s = s.replace(oldText, newText);
  };
  replace('function zkFetch(...args) {\n    if (zkFetchStopped)', 'function zkFetch(...args) {\n    if (globalThis.__ZK_APP__) return (zkPageWindow().fetch || fetch)(...args);\n    if (zkFetchStopped)');
  replace("function imgUrl(img) {\n    if (!img) return '';", "function imgUrl(img) {\n    if (globalThis.__ZK_APP__ && img?.path) return '/' + String(img.path).replace(/^\\/+/, '');\n    if (!img) return '';");
  replace('function saveBlob(blob, name) {\n    const url', "function saveBlob(blob, name) {\n    if (globalThis.__ZK_APP__) { globalThis.__zkAppSave(blob, name).catch(e => toastr.error(e.message || String(e), '智库')); return; }\n    const url");
  replace("async function dlImage(href, name, o, wantShare) {\n    let blob;", "async function dlImage(href, name, o, wantShare) {\n    let blob;");
  replace('    if (wantShare) {\n        const file = new File([blob], fname', "    if (globalThis.__ZK_APP__) { await globalThis.__zkAppSave(blob, fname, wantShare); return; }\n    if (wantShare) {\n        const file = new File([blob], fname");
  replace("const navHid = pcNavHidden(getData()), navs = PC_NAV_ALL.filter(([k]) => !navHid.includes(k));", "const navHid = pcNavHidden(getData()), navs = PC_NAV_ALL.filter(([k]) => !navHid.includes(k) && (!globalThis.__ZK_APP__ || !['comic','excerpt','video'].includes(k)));");
  replace("    castTab: 'char', castSearch:", "    castTab: globalThis.__ZK_APP__ ? 'free' : 'char', castSearch:");
  replace("function saveChar(c) {\n    const d = getData();", "function createAppCharacter(name) { if (!globalThis.__ZK_APP__) throw new Error('仅限 App'); const c = blank({ key: 'free:' + M.uid(''), kind: 'free', name: String(name).trim().slice(0, 30) }); saveChar(c); return c; }\nfunction saveChar(c) {\n    const d = getData();");
  replace('getChar, saveChar, descOf', 'getChar, saveChar, ...(globalThis.__ZK_APP__ ? { createAppCharacter } : {}), descOf');
  replace("    <section class=\"pc-card pc-pad pc-mt\">\n      <h2 class=\"pc-h2\" style=\"margin:0\">这次聊天</h2>", "    <section class=\"pc-card pc-pad pc-mt pc-app-chat-cast\">\n      <h2 class=\"pc-h2\" style=\"margin:0\">这次聊天</h2>");
  replace('    <div class="pc-seg three pc-mt">\n      <button class="${ui.castTab', '    ${globalThis.__ZK_APP__ ? `<button class="pc-btn dark pc-mt" data-act="appaddchar">＋ 新建角色</button>` : \'\'}\n    <div class="pc-seg three pc-mt">\n      <button class="${ui.castTab');
  replace("case 'openchar': ui.charTestRun", "case 'appaddchar': { if (!globalThis.__ZK_APP__) return false; const name = await promptText('新角色名字', ''); if (!name?.trim()) return true; const created = C.createAppCharacter(name); ui.charKey = created.key; ui.view = 'charedit'; render(); return true; }\n        case 'openchar': ui.charTestRun");
  replace("${modeBtn('key', '填我的 key')}${modeBtn('tavern', '用酒馆里的')}", "${modeBtn('key', '填我的 key')}${globalThis.__ZK_APP__ ? '' : modeBtn('tavern', '用酒馆里的')}");
  replace("${[['local', '本地浏览器'], ['server', '酒馆服务器']].map", "${[['local', '本地浏览器'], ['server', globalThis.__ZK_APP__ ? 'App 文件' : '酒馆服务器']].map");
  replace("${[{ id: 'st', name: '酒馆当前的' }, ...T.apiProfiles()].map", "${(globalThis.__ZK_APP__ ? T.apiProfiles() : [{ id: 'st', name: '酒馆当前的' }, ...T.apiProfiles()]).map");
  replace("T.apiProfiles().push({ id, name: name.slice(0, 20), url: '', key: '', model: '', bypass: false });", "T.apiProfiles().push({ id, name: name.slice(0, 20), url: '', key: '', model: '', bypass: !!globalThis.__ZK_APP__ });");
  replace("list.splice(list.indexOf(p), 1); d.options.apiActive = 'st'; commit();", "list.splice(list.indexOf(p), 1); d.options.apiActive = globalThis.__ZK_APP__ ? (list[0]?.id || '') : 'st'; commit();");
  replace("return `<h2 class=\"pc-pagetitle\">设置</h2>${nai}${ai}${chat}${setFold('illprompt'", "return `<h2 class=\"pc-pagetitle\">设置</h2>${nai}${globalThis.__ZK_APP__ ? ai0 + dlFold : ai}${globalThis.__ZK_APP__ ? '' : chat}${globalThis.__ZK_APP__ ? '' : setFold('illprompt'");
  replace("'默认', illustEditor)}${tpl}${look}${entry}${share}${ban}${data}${comic}${about}", "'默认', illustEditor)}${tpl}${look}${globalThis.__ZK_APP__ ? '' : entry}${share}${ban}${data}${globalThis.__ZK_APP__ ? '' : comic}${about}");
  replace('    await loadData();\n    if (getData().options.markerAuto', `    await loadData();
    if (globalThis.__ZK_APP__) {
        const ai = getData().options;
        __mod_translate.apiProfiles();
        if (!ai.apiActive || ai.apiActive === 'st' || !__mod_translate.apiProfiles().some(p => p.id === ai.apiActive)) {
            const first = __mod_translate.apiProfiles()[0];
            if (!first) __mod_translate.apiProfiles().push({ id: 'api_app', name: '单独填 · 直连', url: '', key: '', model: '', bypass: true });
            ai.apiActive = __mod_translate.apiProfiles()[0].id;
            __mod_store.commit({ silent: true });
        }
        globalThis.__zkOpen = view => UI.openWindow(view || 'studio');
        UI.openWindow('studio');
        ownCleanup = () => { UI.closeWindow(); delete globalThis.__zkOpen; };
        P.__piaoceCleanup = ownCleanup;
        return;
    }
    if (getData().options.markerAuto`);
  return s;
}
