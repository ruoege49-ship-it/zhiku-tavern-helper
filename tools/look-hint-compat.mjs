import assert from 'node:assert/strict';
// 0.9.24：「每 5 楼自动记」按剧情记样子没成时，不再只悄悄记进问题记录：弹一条提示，告诉去哪里点重试
export function applyLookHintCompatibility(s) {
    const patch = (a, b) => { assert.equal(s.split(a).length, 2, 'anchor: ' + a.slice(0, 90)); s = s.replace(a, () => b); };
    patch("    catch (e) { globalThis.__zkLog?.('按剧情记样子没成', String(e?.message || e)); }",
        "    catch (e) {\n"
        + "        globalThis.__zkLog?.('按剧情记样子没成', String(e?.message || e));\n"
        + "        try { toastr.warning(`${String(e?.message || e).slice(0, 120)}\\n重试：智库 → 角色 →「这次聊天」→「按剧情更新样子」`, '自动记样子没成', { timeOut: 9000 }); } catch { /* 没有 toastr 就算了 */ }\n"
        + "    }");
    return s;
}
