/* يربط صفحة «عقود الموردين» بالمساعد القانوني اللي فاتحها: نفس الدخول ونفس قاعدة البيانات، بدون شاشة دخول ثانية. */
(() => {
'use strict';
let P = null; try { if (window.parent !== window && window.parent.__SUP) P = window.parent.__SUP; } catch (e) { P = null; }
if (!P) { location.replace('../#supplier'); window.claude = { use: () => new Promise(() => {}) }; return; }
document.documentElement.classList.add('embed');
const KIND = { reviews: 'review', texts: 'text', settings: 'setting' }, cut = p => { const i = p.indexOf('/'); return [KIND[p.slice(0, i)], p.slice(i + 1)]; };
const snap = (id, d) => ({ id, exists: d != null, data: () => d == null ? undefined : JSON.parse(JSON.stringify(d)) });
const db = {
  doc: p => { const [k, id] = cut(p); return { get: async () => snap(id, await P.get(k, id)), set: v => P.set(k, id, v), delete: () => P.del(k, id) }; },
  collection: c => ({ onSnapshot: (fn, bad) => {
    let last = 0, busy = false;
    const pull = async first => { if (busy || (!first && Date.now() - last < 20000)) return; busy = true; try { const r = await P.list(KIND[c]); last = Date.now(); fn({ docs: r.map(x => snap(x.id, x.data)), metadata: { fromCache: false } }); } catch (e) { if (first && bad) bad(e); } finally { busy = false; } };
    pull(true); window.addEventListener('focus', () => pull(false)); document.addEventListener('visibilitychange', () => { if (!document.hidden) pull(false); });
    return () => {};
  } })
};
window.claude = { use: async n => n === 'db' ? db : n === 'downloads' ? { save: o => P.save(o.filename, o.data) } : null };
window.CR_HOST = { mail: P.mail || null };
})();
