/* تقرير المخاطر (عرضي) وخطاب التعديلات (طولي): ينرسم على canvas ويتحول PDF */
(function (root) {
'use strict';
const node = typeof module === 'object' && module.exports, M = root.CR_MODEL || require('./model.js'), CR = root.CR || require('./engine.js');
const env = { // يتبدل وقت الاختبار خارج المتصفح
  scale: 2.2,
  canvas: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
  logo: () => fetch(root.CR_READ.url('img/logo.png')).then(r => { if (!r.ok) throw new Error('logo'); return r.blob(); }).then(b => createImageBitmap(b)).catch(() => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('ما قدرت أحمّل الشعار')); i.src = root.CR_READ.url('img/logo.png'); })),
  fonts: () => Promise.all([400, 500, 700, 800].map(w => document.fonts.load(w + ' 14px Tajawal', 'تمكين Ab12'))),
  pdf: async () => { if (!root.jspdf) await root.CR_READ.load('lib/jspdf.umd.min.js'); return root.jspdf.jsPDF; }
};
const C = { c: '#c0392b', h: '#d9822b', m: '#ae9118', l: '#7a8794' }, NAVY = '#1d2a5b', INK = '#1d2433', MUT = '#5d6679', LINE = '#dfe3ec', dmy = CR.dmy;
const now = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' '); if (s.length <= n) return s; const k = s.lastIndexOf(' ', n); return s.slice(0, k > 0 ? k : n) + '…'; };

class Page {
  constructor(w, h, logo) { this.w = w; this.h = h; this.cv = env.canvas(Math.round(w * env.scale), Math.round(h * env.scale)); const g = this.g = this.cv.getContext('2d'); g.scale(env.scale, env.scale); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.direction = 'rtl'; g.textBaseline = 'alphabetic'; this.logo = logo; g.globalAlpha = .045; const W = w * .5; g.drawImage(logo, (w - W) / 2, (h - W * 166 / 440) / 2, W, W * 166 / 440); g.globalAlpha = 1; }
  font(z, w) { this.g.font = `${w || 400} ${z}px Tajawal, TajawalL, sans-serif`; }
  rect(x, y, w, h, c, r) { const g = this.g; g.fillStyle = c; g.beginPath(); if (r) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); }
  box(x, y, w, h, r) { const g = this.g; g.strokeStyle = LINE; g.lineWidth = 1; g.beginPath(); g.roundRect(x, y, w, h, r || 9); g.stroke(); }
  /* x = الحافة اليمين */
  text(s, x, y, z, w, c, al, dir) { const g = this.g; this.font(z, w); g.fillStyle = c || INK; g.direction = dir || 'rtl'; g.textAlign = al || 'right'; g.fillText(String(s), x, y); g.direction = 'rtl'; }
  width(s, z, w) { this.font(z, w); return this.g.measureText(String(s)).width; }
  wrap(s, W, z, w, max) { this.font(z, w); const out = []; for (const par of String(s || '').split('\n')) { let l = ''; for (const t of par.split(/\s+/)) { const n = l ? l + ' ' + t : t; if (l && this.g.measureText(n).width > W) { out.push(l); l = t; } else l = n; } out.push(l); } if (max && out.length > max) { out.length = max; let l = out[max - 1]; while (l && this.g.measureText(l + '…').width > W) l = l.slice(0, l.lastIndexOf(' ')); out[max - 1] = l + '…'; } return out; }
  para(s, x, y, W, z, o) { o = o || {}; const L = this.wrap(s, W, z, o.w, o.max), lh = o.lh || z * 1.5; if (!o.dry) L.forEach((l, i) => this.text(l, o.dir === 'ltr' ? x - W : x, y + lh * (i + .74), z, o.w, o.c, o.dir === 'ltr' ? 'left' : 'right', o.dir)); return L.length * lh; }
  chip(s, x, y, c, z) { z = z || 11; const w = this.width(s, z, 700) + 14; this.rect(x - w, y, w, z * 1.7, c, 5); this.text(s, x - 7, y + z * 1.22, z, 700, '#fff'); return w; }
  put(x, y, w, h, pad) { this.rect(x, y, w, h, '#fff', 9); const W = w - pad * 2, H = W * 166 / 440, k = Math.min(1, (h - pad * 2) / H); this.g.drawImage(this.logo, x + (w - W * k) / 2, y + (h - H * k) / 2, W * k, H * k); }
}
async function out(pages, land) { const J = await env.pdf(), d = new J({ orientation: land ? 'l' : 'p', unit: 'mm', format: 'a4', compress: true }), imgs = []; pages.forEach((p, i) => { const s = p.cv.toDataURL('image/jpeg', node ? 90 : .9); imgs.push(s); if (i) d.addPage(); d.addImage(s, 'JPEG', 0, 0, land ? 297 : 210, land ? 210 : 297); }); return { blob: d.output(node ? 'arraybuffer' : 'blob'), imgs }; }
/* جدول من اليمين لليسار: الأعمدة [عنوان، عرض]، والخلية دالة ترسم وترجع ارتفاعها */
function table(newPage, cols, rows, top, bottom, head, lineAll) {
  let pg = newPage(), y = top(pg); const W = cols.reduce((a, c) => a + c[1], 0), R = pg.w - (pg.w - W) / 2;
  const th = () => { pg.rect(R - W, y, W, 25, head); let x = R; for (const [t, w] of cols) { pg.text(t, x - 8, y + 17, 12, 700, '#fff'); x -= w; } y += 25; };
  th(); let k = 0;
  for (const row of rows) {
    const cells = row.span ? [[row.span[0], cols[0][1]], [row.span[1], W - cols[0][1]]] : row.map((c, i) => [c, cols[i][1]]);
    const H = Math.max(...cells.map(([c, w]) => c(pg, 0, 0, w - 16, true))) + 11;
    if (y + H > bottom && k) { pg = newPage(); y = top(pg); th(); k = 0; }
    let x = R; for (const [c, w] of cells) { c(pg, x - 8, y + 5, w - 16, false); x -= w; }
    y += H; k++; pg.rect(R - W, y - .5, W, 1, LINE); if (lineAll) { let q = R; pg.rect(q - .5, y - H, 1, H, LINE); for (const [, w] of cells) { q -= w; pg.rect(q - .5, y - H, 1, H, LINE); } }
  }
  return { pg, y };
}
async function report(c) {
  await env.fonts(); const logo = await env.logo(), W = 1123, H = 794, pages = [], P = () => { const p = new Page(W, H, logo); pages.push(p); return p; };
  const v = M.live(c), m = c.r.meta, ord = { c: 0, h: 1, m: 2, l: 3 }, n = v.n, all = [...M.risksOf(c), ...M.missOf(c).map(x => Object.assign({}, x, { miss: 1, clause: 'ناقص', cat: 'miss' }))].filter(x => !M.closed(c, x.id)).sort((a, b) => ord[a.sev] - ord[b.sev]);
  const col = v.pos === 'no' ? C.c : v.pos === 'fix' ? C.h : v.pos === 'note' ? C.m : '#2c8a62', nm = c.name || 'المورد', good = c.r.good;
  const banner = (p, h, t, sub) => { const g = p.g.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#4a2a7b'); g.addColorStop(1, NAVY); p.rect(0, 0, W, h, g); if (sub) { p.text(t, W - 30, 46, Math.min(27, 27 * 870 / p.width(t, 27, 800)), 800, '#fff'); p.text(sub, W - 30, 74, 14, 400, '#dcd8f0'); p.put(30, 14, 172, 68, 10); } else { p.text(t, W - 30, h / 2 + 7, 19, 800, '#fff'); p.put(30, 7, 118, h - 14, 6); } };
  let p = P(); banner(p, 96, 'تقرير مخاطر عقد ' + cut(nm, 70), (c.status === 'signed' ? 'مراجعة عقد موقّع لصالح تمكين، ' : 'مراجعة قبل التوقيع لصالح تمكين، ') + dmy(now()));
  const info = [c.r.kindT, m.start || m.end ? `المدة: ${m.start ? dmy(m.start) : 'غير واضحة'} إلى ${m.end ? dmy(m.end) : 'غير واضحة'}` : 'المدة: غير واضحة', m.renew === 'auto' ? `تجديد تلقائي${m.noticeDays ? ' بإشعار ' + m.noticeDays + ' يوم' : ''}` : m.renew === 'manual' ? 'التجديد باتفاق' : '', m.payDays ? `السداد: ${m.payDays} يوم` : 'السداد: غير محدد', m.court ? 'المحكمة: ' + m.court : m.arbitration ? 'النزاع: تحكيم' : 'المحكمة: غير مذكورة'].filter(Boolean).join('   |   ');
  p.rect(0, 96, W, 31, '#f4e3b2'); p.text(info, W - 30, 117, 13.5, 500, '#4b3a0a');
  const kp = [[v.posT, 'النتيجة', col], [v.unk ? '؟' : v.score, 'درجة الخطر من 100', '#4a2a7b'], [n.c, 'حرج', C.c], [n.h, 'عالي', C.h], [n.m, 'متوسط', C.m], [good.length, 'بند لصالحنا', '#2c8a62']], kw = [252, 160, 143, 143, 143, 162]; let x = W - 30;
  kp.forEach(([a, b, k], i) => { const w = kw[i]; p.rect(x - w, 141, w, 70, '#fff', 9); p.box(x - w, 141, w, 70); p.rect(x - w, 141, w, 5, k, 3); p.text(a, x - 14, 176, i ? 27 : 20, 800, i ? INK : k); p.text(b, x - 14, 200, 13, 400, MUT); x -= w + 12; });
  // يمين: الأهم
  const bx = W - 30, bw = 640, by = 224, bh = 532; p.box(bx - bw, by, bw, bh); p.text(c.status === 'signed' ? 'أهم المخاطر في العقد' : 'أهم ما يتعدّل قبل التوقيع', bx - 16, by + 27, 16, 800, NAVY); let y = by + 40, shown = 0;
  for (const z of all) { const ch = p.width(CR.SEV[z.sev], 11, 700) + 14, tw = bw - 32 - 62, h1 = p.wrap(z.title, tw - 90, 14, 700).length * 20, h2 = p.para(z.why, 0, 0, tw, 12, { dry: 1, max: 2, lh: 17 }); if (y + h1 + h2 + 11 > by + bh - 6) break; p.chip(CR.SEV[z.sev], bx - 16, y + 1, C[z.sev]); const q = p.para(z.title, bx - 78, y, tw - 90, 14, { w: 700, lh: 20 }); p.text(cut(z.clause, 20), bx - bw + 16, y + 15, 12, 500, MUT, 'left'); p.para(z.why, bx - 78, y + q, tw, 12, { max: 2, lh: 17, c: '#3b4458' }); y += q + h2 + 11; shown++; }
  if (!all.length) p.text('ما ظهر خطر من قائمة الفحص، ويبقى القرار لك بعد القراءة.', bx - 16, y + 22, 14);
  // يسار: الدائرة والأعمدة
  const lx = bx - bw - 14, lw = lx - 30; p.box(30, by, lw, 170); const g = p.g, cx = 118, cy = by + 88, tot = n.c + n.h + n.m + n.l || 1; let a = -Math.PI / 2; for (const k of ['c', 'h', 'm', 'l']) { if (!n[k]) continue; const e = a + n[k] / tot * 2 * Math.PI; g.strokeStyle = C[k]; g.lineWidth = 25; g.beginPath(); g.arc(cx, cy, 55, a, e); g.stroke(); a = e; } p.text(all.length, cx, cy + 9, 26, 800, INK, 'center');
  p.text('الملاحظات حسب الخطورة', lx - 16, by + 27, 16, 800, NAVY); ['c', 'h', 'm', 'l'].forEach((k, i) => { p.rect(lx - 28, by + 45 + i * 27, 12, 12, C[k], 3); p.text(`${CR.SEV[k]}: ${n[k]}`, lx - 36, by + 56 + i * 27, 14, 500); });
  const cats = Object.assign({}, CR.CATS, { miss: 'بنود ناقصة' }), cnt = Object.entries(cats).map(([k, t]) => [t, all.filter(z => z.cat === k).length]).filter(z => z[1]).sort((q, r) => r[1] - q[1]), mx = Math.max(1, ...cnt.map(z => z[1])), y2 = by + 182, h2 = 44 + cnt.length * 23; p.box(30, y2, lw, h2); p.text('وين الملاحظات', lx - 16, y2 + 27, 16, 800, NAVY);
  cnt.forEach(([t, q], i) => { const yy = y2 + 50 + i * 23, L = lw - 32 - 138 - 26; p.text(t, lx - 16, yy, 12.5); p.rect(56 + 0, yy - 9, L, 11, '#edf0f6', 5); p.rect(56 + L - L * q / mx, yy - 9, L * q / mx, 11, '#4a2a7b', 5); p.text(q, 50, yy, 12.5, 700, INK, 'right'); });
  const y3 = y2 + h2 + 12, h3 = by + bh - y3; if (h3 > 50) { p.box(30, y3, lw, h3); p.text('لصالح تمكين', lx - 16, y3 + 27, 16, 800, NAVY); p.para(good.length ? good.map(z => z.title).join('، ') : 'ما ظهر بند واضح لصالح تمكين.', lx - 16, y3 + 36, lw - 32, 12.5, { lh: 18.5, max: Math.max(1, Math.floor((h3 - 42) / 18.5)) }); }
  // التفاصيل
  const details = f => { pages.length = 1; const cell = (t, o) => (q, X, Y, w, dry) => q.para(t, X, Y, w, 11.5 * f, Object.assign({ lh: 16.6 * f, dry }, o));
  const rows = all.filter(z => z.sev !== 'l').map(z => [(q, X, Y, w, dry) => { if (!dry) q.chip(CR.SEV[z.sev], X, Y, C[z.sev]); return 18; }, cell(z.clause), (q, X, Y, w, dry) => { const h = q.para(z.title, X, Y, w, 12 * f, { w: 700, lh: 17 * f, dry }); return h + q.para(cut(z.why, 190), X, Y + h, w, 11.5 * f, { lh: 16.6 * f, dry, c: '#3b4458' }); }, cell(z.miss ? 'غير موجود في العقد' : '«' + cut(z.quote, 170) + '»'), cell(cut(M.askText(c, z), 380))]);
  const low = all.filter(z => z.sev === 'l'); if (low.length) rows.push(Object.assign([], { span: [(q, X, Y, w, dry) => { if (!dry) q.chip(CR.SEV.l, X, Y, C.l); return 18; }, cell(low.map(z => z.title + (z.miss ? '' : ` (${z.clause})`)).join('، '))] }));
  if (rows.length) table(P, [['الخطورة', 72], ['البند', 88], ['الخطر على تمكين', 285], ['نص العقد', 235], ['الصياغة المطلوبة', 383]], rows, q => { banner(q, 54, 'التفاصيل والصياغة البديلة، ' + cut(nm, 50)); return 64; }, 764, NAVY); return pages.length; };
  if (all.length) { const full = details(1); let f = 1; for (const k of [.96, .92, .88, .85]) if (details(k) < full) { f = k; break; } details(f); }
  pages.forEach((q, i) => { q.text('تقرير داخلي للشؤون القانونية. فحص آلي على نص العقد، والقرار النهائي للمراجع القانوني.', W - 30, 783, 11, 400, '#7a8294'); q.text(`صفحة ${i + 1} من ${pages.length}`, 30, 783, 11, 400, '#7a8294', 'left'); });
  return out(pages, 1);
}
async function letter(c) {
  await env.fonts(); const logo = await env.logo(), W = 794, H = 1123, pages = [], P = () => { const p = new Page(W, H, logo); pages.push(p); return p; };
  const L = M.asked(c), z0 = 12, cell = (t, o) => (q, X, Y, w, dry) => q.para(t, X, Y, w, z0, Object.assign({ lh: 18.6, dry }, o));
  const rows = L.map((x, i) => [cell(String(i + 1), { w: 700 }), cell(x.clause), cell(x.quote ? cut(x.quote, 260) : 'غير موجود في العقد'), (q, X, Y, w, dry) => { const h = q.para(M.askText(c, x), X, Y, w, z0, { lh: 18.6, dry }); return h + (x.en ? 5 + q.para(x.en, X, Y + h + 5, w, 11, { lh: 15.5, dry, dir: 'ltr', c: '#444' }) : 0); }]);
  const top = q => { q.text('شركة تمكين الدولية للأجهزة المنزلية', W - 48, 62, 16, 800); q.text('الشؤون القانونية', W - 48, 84, 13, 400, '#555'); q.text(`التاريخ: ${dmy(now())}م`, W - 48, 104, 13, 400, '#555'); q.g.drawImage(logo, 48, 42, 164, 62); q.rect(48, 118, W - 96, 1.6, '#333'); if (pages.length > 1) return 134;
    q.text(`السادة / ${cut(c.name || '................', 60)}`, W - 48, 150, 15, 700); q.text('المحترمين', 48, 150, 15, 700, INK, 'left'); q.text('السلام عليكم ورحمة الله وبركاته،', W - 48, 178, 14); q.text('الموضوع: طلب تعديل بنود ' + cut(c.title || 'العقد', 60), W / 2, 212, 17, 800, INK, 'center'); return 226 + q.para('إشارة إلى مسودة العقد المرسلة إلينا، وبعد مراجعتها، نأمل منكم التكرم بتعديل البنود التالية قبل التوقيع:', W - 48, 224, W - 96, 14, { lh: 23 }) + 6; };
  let { pg, y } = table(P, [['م', 34], ['البند', 92], ['النص الحالي', 232], ['الصياغة المطلوبة', 340]], rows, top, 1078, '#3a3a3a', 1);
  if (y > 868) { pg = P(); y = top(pg); } y += 14; y += pg.para('نأمل موافاتنا بنسخة العقد المعدلة متضمنة ما ورد أعلاه لاستكمال إجراءات المراجعة، ولا يُعد هذا الخطاب قبولًا للعقد أو التزامًا بتوقيعه.', W - 48, y, W - 96, 14, { lh: 23 }); pg.text('وتفضلوا بقبول فائق التحية والتقدير،', W - 48, y + 26, 14); pg.text('شركة تمكين الدولية للأجهزة المنزلية', 48 + 300, y + 62, 14, 800); ['الاسم:', 'الصفة:', 'التوقيع:', 'الختم:'].forEach((t, i) => pg.text(t, 48 + 300, y + 90 + i * 27, 14));
  pages.forEach((q, i) => { q.text('شركة تمكين الدولية للأجهزة المنزلية', W - 48, 1106, 11, 400, '#777'); q.text(`صفحة ${i + 1} من ${pages.length}`, 48, 1106, 11, 400, '#777', 'left'); });
  return out(pages, 0);
}
const api = { report, letter, env }; if (node) module.exports = api; root.CR_REPORT = api;
})(typeof window !== 'undefined' ? window : globalThis);
