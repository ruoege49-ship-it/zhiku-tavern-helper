import assert from 'node:assert/strict';
import { applyFreeOnlyCompatibility } from './free-only-compat.mjs';

/** Port the Anlas cost guard to the App without changing the Tavern extension path. */
export function applyAndroidFreeOnlyCompatibility(source) {
  let s = applyFreeOnlyCompatibility(source);
  const change = (before, after) => { assert(s.includes(before), `Android free-only anchor missing: ${before.slice(0, 60)}`); s = s.replace(before, after); };
  change("if (String(s.naiFreeOnly) !== 'false' && s.naiMode !== 'site')", "if (globalThis.__ZK_APP__ && String(s.naiFreeOnly) !== 'false' && s.naiMode !== 'site')");
  change('if (/recaptcha|trial generation/i.test(msg))', 'if (globalThis.__ZK_APP__ && /recaptcha|trial generation/i.test(msg))');
  change("if (status === 402) return 'NovelAI 点数不够，或者订阅不支持这个尺寸/步数（打开「只出不花 Anlas 的图」会自动压回免费范围）';", "if (status === 402) return globalThis.__ZK_APP__ ? 'NovelAI 点数不够，或者订阅不支持这个尺寸/步数（打开「只出不花 Anlas 的图」会自动压回免费范围）' : 'NovelAI 点数不够，或者订阅不支持这个尺寸/步数';");
  const label = /      <label class="pc-switch"><input type="checkbox" data-st-check="naiFreeOnly"[^\n]+<\/label>\n/;
  assert(label.test(s), 'Android free-only setting anchor missing');
  s = s.replace(label, match => `      \${globalThis.__ZK_APP__ ? \`${match.trim()}\` : ''}\n`);
  return s;
}
