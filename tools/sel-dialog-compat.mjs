import assert from 'node:assert/strict';
// 0.9.24：双击段落弹出的「为这段生成图片」改成和「修改提示词」一样的纸页样子：
// 宋体标题 + 一行小字说明，选中的这段放在浅底框里（小标签「选中的这段」），右上角小「收起」，右下深色胶囊「生成图片」。
const CSS = [
    '.pc-modal.pc-sel-c{position:relative;max-width:520px;padding:20px 20px 18px;border:0;border-radius:16px;background:var(--pc-paper,#f4efe4);color:var(--pc-ink,#3a2a22);font-family:var(--pc-font,serif);box-shadow:0 18px 50px rgba(0,0,0,.35)}',
    '.pc-sel-c .pc-c-head{font-family:var(--pc-font-name,var(--pc-font,serif));font-size:19px;font-weight:600;letter-spacing:.04em;line-height:1.3;padding-right:56px}',
    '.pc-sel-c .pc-c-headsub{margin-top:3px;font-size:13px;color:var(--pc-ink-soft,#6e5a4d)}',
    '.pc-sel-c .pc-c-label{margin-top:18px;font-family:var(--pc-font-label,monospace);font-size:11px;letter-spacing:.22em;color:var(--pc-ink-soft,#6e5a4d)}',
    '.pc-sel-c textarea.pc-sel-text{display:block;width:100%;box-sizing:border-box;min-height:110px;max-height:36vh;margin:8px 0 0;padding:10px 12px;border:0;border-radius:10px;outline:none;background:var(--pc-paper-2,#ebe4d2);color:var(--pc-ink,#3a2a22);font:14px/1.75 var(--pc-font,serif);resize:none;box-shadow:none;scrollbar-width:none}',
    '.pc-sel-c textarea.pc-sel-text::-webkit-scrollbar{display:none}',
    '.pc-sel-c .pc-selection-status{margin-top:10px;font-size:12.5px;line-height:1.6;color:var(--pc-ink-soft,#6e5a4d);white-space:pre-wrap;overflow-wrap:anywhere}',
    '.pc-sel-c .pc-selection-status:empty{display:none}',
    '.pc-sel-c .pc-c-actions{display:flex;justify-content:flex-end;margin-top:14px}',
    '.pc-sel-c button.pc-c-btn{width:auto;min-height:0;margin:0;padding:7px 22px;border-radius:999px;border:1px solid var(--pc-ink,#3a2a22);background:var(--pc-ink,#3a2a22);color:var(--pc-paper,#f4efe4);font:500 14px/1.4 var(--pc-font,serif);letter-spacing:.06em;cursor:pointer;box-shadow:none}',
    '.pc-sel-c button.pc-c-btn:disabled{opacity:.5;cursor:wait}',
    '.pc-sel-c button.pc-sel-close{position:absolute;top:16px;right:16px;width:auto;min-height:0;margin:0;padding:3px 10px;border:0;border-radius:999px;background:var(--pc-paper-2,#ebe4d2);color:var(--pc-ink-soft,#6e5a4d);font:13px/1.5 var(--pc-font,serif);cursor:pointer;box-shadow:none}',
].join('');

export function applySelDialogCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    patch(`            box=modal('<h3 class="pc-h3">为这段生成图片？</h3><textarea class="pc-textarea" readonly aria-label="选中段落" style="height:140px"></textarea><div class="pc-hint">结合整篇正文，为这段生成一张图片，插在这段之后。</div><div class="pc-selection-status pc-dim small" role="status" style="white-space:pre-wrap;overflow-wrap:anywhere"></div><div class="pc-actions"><button type="button" class="pc-btn" data-close>取消</button><button type="button" class="pc-btn dark" data-generate>生成图片</button></div>');`,
        `            box=modal('<button type="button" class="pc-sel-close" data-close>收起</button><div class="pc-c-head">为这段生成图片</div><div class="pc-c-headsub">结合整篇正文画一张，插在这段后面</div><div class="pc-c-label">选中的这段</div><textarea class="pc-sel-text" readonly aria-label="选中段落"></textarea><div class="pc-selection-status" role="status"></div><div class="pc-c-actions"><button type="button" class="pc-c-btn" data-generate>生成图片</button></div>');\n            box.classList.add('pc-sel-c');`);
    patch("    DOC.head.appendChild(markerStyle);cleanups.push(()=>markerStyle.remove());",
        "    markerStyle.textContent += " + JSON.stringify(CSS) + ";\n    DOC.head.appendChild(markerStyle);cleanups.push(()=>markerStyle.remove());");
    return s;
}
