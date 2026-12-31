/* يجمع قراءة الصفحة بالعربي مع قراءة ثانية بالإنجليزي إذا كانت الصفحة بلغتين */
(function (root) {
'use strict';
const AR = /[\u0621-\u064A]/;
const linesOf = d => { const o = []; (d.blocks || []).forEach(b => (b.paragraphs || []).forEach(p => (p.lines || []).forEach(l => o.push(l)))); return o.length ? o : (d.lines || []); };
// هل الصفحة فيها عمود إنجليزي انقرا غلط؟
function needsEnglish(ar) { let low = 0, all = 0; linesOf(ar).forEach(l => (l.words || []).forEach(w => { if (w.text.length > 2) { all++; if (w.confidence < 45) low++; } })); return all > 25 && low / all > .22; }
function enZone(en) {
  const ws = []; linesOf(en).forEach(l => (l.words || []).forEach(w => { if (w.confidence >= 55 && /^[("“'‘]?[A-Za-z][a-z]{2,}/.test(w.text)) ws.push(w.bbox); }));
  if (ws.length < 15) return null;
  let right = 0; linesOf(en).forEach(l => { if (l.bbox && l.bbox.x1 > right) right = l.bbox.x1; });
  const xs = ws.map(b => b.x1).sort((p, q) => p - q), edge = xs[Math.floor(xs.length * .95)], lo = ws.map(b => b.x0).sort((p, q) => p - q)[Math.floor(ws.length * .05)];
  return { ws, edge, lo, right };
}
function arText(ar, z) {
  const out = []; let prev = null, W = 0; linesOf(ar).forEach(l => { if (l.bbox && l.bbox.x1 > W) W = l.bbox.x1; });
  // عمودين: الإنجليزي يسار والعربي يمين (أو العكس)
  const left = z && z.edge < W * .62, rightCol = z && !left && z.lo > W * .42;
  const inEn = b => left ? (b.x0 + b.x1) / 2 < z.edge : rightCol ? (b.x0 + b.x1) / 2 > z.lo : z.ws.some(e => b.x0 < e.x1 && b.x1 > e.x0 && b.y0 < e.y1 - 4 && b.y1 > e.y0 + 4);
  for (const l of linesOf(ar)) {
    let t = l.text;
    if (z) t = (l.words || []).filter(w => !inEn(w.bbox)).map(w => w.text).join(' ');
    t = t.replace(/\s+/g, ' ').trim(); if (!t) continue;
    if (z && !(t.match(/[\u0621-\u064A]{3,}/g) || []).length && !/^\d{1,2}[.\-)]/.test(t)) continue;
    if (prev && l.bbox && l.bbox.y0 - prev.y1 > (prev.y1 - prev.y0) * 1.1) out.push('');
    out.push(t); prev = l.bbox || prev;
  }
  return out.join('\n');
}
function enText(en) {
  const out = [];
  for (const l of linesOf(en)) { const g = (l.words || []).filter(w => w.confidence >= 55 && !AR.test(w.text)); const real = g.filter(w => /^[("“'‘]?[A-Za-z][a-z]{2,}/.test(w.text) && w.confidence >= 70).length; if (real < 3) continue; out.push(g.map(w => w.text).join(' ').replace(/\s+/g, ' ').trim()); }
  return out.join('\n');
}
function join(ar, en) { const z = en && enZone(en); if (!z) return { ar: arText(ar, null), en: '' }; return { ar: arText(ar, z), en: enText(en) }; }
const api = { needsEnglish, join, linesOf }; if (typeof module === 'object' && module.exports) module.exports = api; root.CR_OCR = api;
})(typeof window !== 'undefined' ? window : globalThis);
