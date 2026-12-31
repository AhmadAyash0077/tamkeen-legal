/* يحوّل عناصر pdf.js إلى أسطر مرتبة من اليمين لليسار */
(function (root) {
'use strict';
const AR = /[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF]/, LT = /[A-Za-z0-9]/;
function pageText(items) {
  const it = items.filter(x => x.str && x.str.trim()).map(x => ({ s: x.str, x: x.transform[4], y: x.transform[5], w: x.width || 0, h: Math.abs(x.transform[3]) || x.height || 10 }));
  if (!it.length) return '';
  it.sort((a, b) => b.y - a.y); const rows = [];
  for (const t of it) { const r = rows.find(r => Math.abs(r.y - t.y) < Math.max(2.5, t.h * .42)); if (r) { r.t.push(t); } else rows.push({ y: t.y, t: [t] }); }
  rows.sort((a, b) => b.y - a.y);
  const out = []; let prev = null;
  for (const r of rows) {
    const all = r.t.map(t => t.s).join(' '), rtl = (all.match(new RegExp(AR.source, 'g')) || []).length >= (all.match(/[A-Za-z]/g) || []).length && AR.test(all);
    let t = r.t.sort((a, b) => rtl ? (b.x + b.w) - (a.x + a.w) : a.x - b.x);
    if (rtl) { const z = []; let run = []; const fl = () => { if (run.length) z.push(...run.reverse()); run = []; }; for (const k of t) { if (!AR.test(k.s) && /[A-Za-z]/.test(k.s)) run.push(k); else { fl(); z.push(k); } } fl(); t = z;
      // رقم مقطّع على قطعتين (202 و 6): يرجع بترتيبه الأصلي
      const NUM = /^[\d.,\/\-]+$/, g = []; for (const k of t) { const q = g[g.length - 1]; if (q && NUM.test(q.s.trim()) && NUM.test(k.s.trim()) && !/\s$/.test(k.s) && !/^\s/.test(q.s) && q.x - (k.x + k.w) < k.h * .12 && q.x - (k.x + k.w) > -k.h * .3) { q.s = k.s + q.s; q.w = q.x + q.w - k.x; q.x = k.x; } else g.push(Object.assign({}, k)); } t = g; }
    let line = '', p = null;
    for (const k of t) { if (p) { const gap = rtl ? p.x - (k.x + k.w) : k.x - (p.x + p.w); if (gap > k.h * .12 || /\s$/.test(p.s) || /^\s/.test(k.s) || (LT.test(p.s.slice(-1)) !== LT.test(k.s[0]))) line += ' '; } line += k.s; p = k; }
    if (prev !== null && prev - r.y > r.t[0].h * 2.6) out.push('');
    prev = r.y; out.push(line.replace(/\s+/g, ' ').trim());
  }
  return out.join('\n');
}
/* خط الملف خربان: الحروف مفرّقة، فالصفحة تنقرا كصورة أصح */
function broken(t) { const w = t.match(/[\u0621-\u064A\u064B-\u0652]+/g) || []; return w.length > 25 && w.filter(x => x.replace(/[\u064B-\u0652]/g, '').length < 2 && x !== 'و').length / w.length > .06; }
const api = { pageText, broken };
if (typeof module === 'object' && module.exports) module.exports = api; root.CR_PDF = api;
})(typeof window !== 'undefined' ? window : globalThis);
