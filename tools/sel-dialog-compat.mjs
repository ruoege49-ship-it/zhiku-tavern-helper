import assert from 'node:assert/strict';
// Shared styles for the whole-floor image count dialog.
const CSS = [
    '.pc-modal.pc-sel-c{position:relative;max-width:520px;padding:20px 20px 18px;border:0;border-radius:16px;background:var(--pc-paper,#f4efe4);color:var(--pc-ink,#3a2a22);font-family:var(--pc-font,serif);box-shadow:0 18px 50px rgba(0,0,0,.35)}',
    '.pc-sel-c .pc-c-head{font-family:var(--pc-font-name,var(--pc-font,serif));font-size:19px;font-weight:600;letter-spacing:.04em;line-height:1.3;padding-right:56px}',
    '.pc-sel-c .pc-c-headsub{margin-top:3px;font-size:13px;color:var(--pc-ink-soft,#6e5a4d)}',
    '.pc-sel-c .pc-c-label{margin-top:18px;font-family:var(--pc-font-label,monospace);font-size:11px;letter-spacing:.22em;color:var(--pc-ink-soft,#6e5a4d)}',
    '.pc-sel-c .pc-c-actions{display:flex;justify-content:flex-end;margin-top:14px}',
    '.pc-sel-c button.pc-c-btn{width:auto;min-height:0;margin:0;padding:7px 22px;border-radius:999px;border:1px solid var(--pc-ink,#3a2a22);background:var(--pc-ink,#3a2a22);color:var(--pc-paper,#f4efe4);font:500 14px/1.4 var(--pc-font,serif);letter-spacing:.06em;cursor:pointer;box-shadow:none}',
    '.pc-sel-c button.pc-c-btn:disabled{opacity:.5;cursor:wait}',
    '.pc-sel-c button.pc-sel-close{position:absolute;top:16px;right:16px;width:auto;min-height:0;margin:0;padding:3px 10px;border:0;border-radius:999px;background:var(--pc-paper-2,#ebe4d2);color:var(--pc-ink-soft,#6e5a4d);font:13px/1.5 var(--pc-font,serif);cursor:pointer;box-shadow:none}',
].join('');

export function applySelDialogCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    patch("    DOC.head.appendChild(markerStyle);cleanups.push(()=>markerStyle.remove());",
        "    markerStyle.textContent += " + JSON.stringify(CSS) + ";\n    DOC.head.appendChild(markerStyle);cleanups.push(()=>markerStyle.remove());");
    return s;
}
