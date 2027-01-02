/* نموذج «طلب التنفيذ» الداخلي: صفحة A4 واحدة تتعبّى من بيانات الطلب، للطباعة والتوقيع أو كملف PDF.
   تستخدمه صفحة رابط قسم الجملة («طلب تنفيذ» و«طلباتي») و«مهامي» في البرنامج.
   النموذج المطبوع هو مكان الاعتماد: التوقيعات الأربعة. إرسال الطلب من الرابط ما يعني إنه معتمد. */
(() => {
  'use strict';
  const CDN = {
    h2c: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  };
  const LH = 'icons/letterhead-a4.jpg';
  const SIGNS = ['نائب الرئيس التنفيذي', 'مدير العلاقات الحكومية', 'مدير مبيعات الجملة', 'تدقيق البيانات'];
  // أسامي الموقّعين تحت كل خانة، بنفس ترتيب SIGNS. ما تنكتب هنا (الملف مكشوف):
  // تجي من إعدادات البرنامج (meta/settings.execSigners)، وفي رابط الجملة من wh_link_mine. الفاضي يطلع «الاسم: ……».
  const signNames = d => { const a = Array.isArray(d && d.signers) ? d.signers : Array.isArray(window.__execSigners) ? window.__execSigners : []; return SIGNS.map((_, i) => String(a[i] || '').trim().slice(0, 60)); };
  const loaded = {};
  const load = src => loaded[src] || (loaded[src] = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.async = true; s.crossOrigin = 'anonymous';
    s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('load')); }; document.head.append(s);
  }));
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null && txt !== '') e.textContent = txt; return e; };
  const num = v => { const n = Number(String(v ?? '').replace(/[^0-9.]/g, '')); return isFinite(n) && n > 0 ? n : null; };
  const money = v => { const n = num(v); return n == null ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ريال'; };
  const day = v => {
    if (!v) return '';
    const s = typeof v === 'object' ? (v.g || '') : String(v);
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return m[3] + '-' + m[2] + '-' + m[1];
    try { const d = new Date(s); if (!isNaN(d)) return d.toLocaleDateString('en-GB', { timeZone: 'Asia/Riyadh' }).replace(/\//g, '-'); } catch (e) {}
    return s;
  };
  const safeName = s => String(s || '').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

  function css() {
    if (document.getElementById('xfCss')) return;
    if (!document.querySelector('link[href*="family=Tajawal"]')) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap'; document.head.append(l);
    }
    const st = document.createElement('style'); st.id = 'xfCss';
    st.textContent = `
.xf-ov{position:fixed;inset:0;z-index:99999;background:rgba(6,9,18,.82);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;flex-direction:column;align-items:center;overflow:auto;padding:12px 10px 40px;direction:rtl}
.xf-bar{position:sticky;top:0;z-index:2;display:flex;gap:8px;flex-wrap:wrap;justify-content:center;width:100%;max-width:794px;padding:8px;margin-bottom:10px;border-radius:16px;background:rgba(20,24,40,.92);border:1px solid rgba(255,255,255,.12)}
.xf-bar button{font:700 14px Tajawal,system-ui,sans-serif;border:0;border-radius:12px;padding:11px 16px;cursor:pointer;background:rgba(255,255,255,.1);color:#fff}
.xf-bar button.p{background:linear-gradient(135deg,#8f7cf5,#6c5ce7);color:#fff}
.xf-bar .m{flex-basis:100%;text-align:center;font:500 12.5px Tajawal,system-ui,sans-serif;color:#cfd3e6;min-height:16px}
.xf-fit{width:100%;max-width:794px;overflow:hidden}
.xf-a4{width:794px;height:1123px;background:#fff;color:#1a1a1a;font-family:Tajawal,"Readex Pro",system-ui,sans-serif;position:relative;overflow:hidden;box-sizing:border-box;transform-origin:top right;direction:rtl;letter-spacing:0}
.xf-a4 *{box-sizing:border-box}
.xf-lh{position:absolute;inset:0;width:794px;height:1123px;display:block}
.xf-in{position:absolute;top:150px;left:44px;right:44px;bottom:118px}
.xf-tt{text-align:center;margin-bottom:12px}
.xf-tt .k{font-size:13.5px;font-weight:500;color:#555}
.xf-tt .h{margin:0;background:none;-webkit-text-fill-color:currentColor;font-size:30px;font-weight:800;color:#1c2272;line-height:1.25}
.xf-g{display:grid;border-top:2px solid #1c2272;margin-top:12px}
.xf-c{border:1px solid #c4c4c4;margin:-1px 0 0 -1px;min-height:36px;padding:5px 10px;font-size:14px;display:flex;align-items:center;justify-content:center;text-align:center}
.xf-l{background:#f1f1f1;color:#1a1a1a;font-weight:700;font-size:13.5px}
.xf-v{font-weight:500;color:#111}
.xf-h{font-weight:800;font-size:16px;color:#1c2272}
.xf-g4{grid-template-columns:150px 1fr 150px 1fr}
.xf-g2{grid-template-columns:150px 1fr}
.xf-sig{grid-template-columns:repeat(4,1fr)}
.xf-sig .xf-l{justify-content:center;text-align:center}
.xf-sig .nm{justify-content:center;color:#9a9a9a;font-size:12.5px}
.xf-sig .nm.ok{color:#1a1a1a;font-weight:600;font-size:13px}
.xf-sig .sp{min-height:118px}
.xf-why{align-items:center;justify-content:center;text-align:center;line-height:1.65;white-space:pre-wrap;font-size:13.5px;height:130px;min-height:130px;max-height:130px;overflow:hidden;padding:6px 10px}
.xf-why>span{display:block;width:100%;text-align:center}
.xf-rsig{min-height:56px}
.xf-bot{position:absolute;left:0;right:0;bottom:0}
.xf-sub{display:block;font-size:11.5px;font-weight:500;color:#666}
.xf-notes{margin:14px 4px 0;font-size:13.5px;font-weight:700;color:#1a1a1a;line-height:1.9}
.xf-notes div{display:flex;gap:8px}
.xf-ref{position:absolute;left:44px;top:132px;font-size:10px;color:#9a9a9a;direction:ltr}
@media print{
  body.xf-printing>*:not(.xf-ov){display:none!important}
  body.xf-printing .xf-ov{position:static;background:none;padding:0;overflow:visible;backdrop-filter:none}
  body.xf-printing .xf-bar{display:none}
  body.xf-printing .xf-fit{max-width:none;width:auto;height:auto!important;overflow:visible}
  body.xf-printing .xf-a4{transform:none!important;box-shadow:none}
  @page{size:A4;margin:0}
}`;
    document.head.append(st);
  }

  // d: trade, code, created, start, last, rep, rep_mobile, unpaid, requester, reason, bond_value, req_no, filed, ref
  // التصميم: الورق الرسمي لتمكين (أبيض ورمادي، الشعار في النص) بنفس ترتيب النموذج المعتمد
  function sheet(d) {
    const a4 = el('div', 'xf-a4');
    const lh = el('img', 'xf-lh'); lh.src = LH; lh.alt = ''; a4.append(lh);
    if (d.ref) a4.append(el('div', 'xf-ref', 'Ref ' + d.ref));
    const box = el('div', 'xf-in'); a4.append(box);
    const L = (t, sub) => { const c = el('div', 'xf-c xf-l'); if (sub) { const w = el('div'); w.append(el('span', '', t), el('span', 'xf-sub', sub)); c.append(w); } else c.textContent = t; return c; };
    const V = (t, cls) => { const c = el('div', 'xf-c xf-v' + (cls ? ' ' + cls : '')); if (cls === 'xf-why') c.append(el('span', '', t || '')); else c.textContent = t || ''; return c; };
    const span = (e, c, r) => { if (c) e.style.gridColumn = 'span ' + c; if (r) e.style.gridRow = 'span ' + r; return e; };

    const tt = el('div', 'xf-tt'); tt.append(el('div', 'k', 'نموذج داخلي'), el('div', 'h', 'طلب التنفيذ')); box.append(tt);

    const g1 = el('div', 'xf-g xf-g4');
    const code = V(d.code); code.style.direction = 'ltr';
    g1.append(span(el('div', 'xf-c xf-h', 'مبيعات الجملة'), 2), L('تاريخ انشاء الطلب'), V(day(d.created)),
      L('تاريخ بداية التعامل'), V(day(d.start)), L('تاريخ اخر حركة'), V(day(d.last)),
      L('اسم العميل'), span(V(d.trade), 3),
      span(L('كود العميل'), 0, 2), span(code, 0, 2), L('المندوب المتابع'), V(d.rep), L('الجوال'), V(d.rep_mobile));
    box.append(g1);

    const g2 = el('div', 'xf-g xf-g4');
    g2.append(L('المبلغ المطلوب لم يتم السداد'), V(money(d.unpaid)), L('اسم مقدم الطلب'), V(d.requester),
      L('سبب رفع الطلب'), V(d.reason, 'xf-why'), L('توقيع مقدم الطلب'), V('', 'xf-rsig'));
    box.append(g2);

    const g3 = el('div', 'xf-g xf-g2'); g3.append(L('قيمة السند التنفيذي', 'رقماً'), V(money(d.bond_value))); box.append(g3);

    const bot = el('div', 'xf-bot');
    const g4 = el('div', 'xf-g xf-sig');
    // مقدم الطلب يوقّع جنب سبب الطلب فوق (اسمه من خانة «اسم مقدم الطلب»، مو اللي رفع الرابط)؛ تحت الأربعة بأساميهم
    const who = signNames(d);
    SIGNS.forEach(t => g4.append(L(t)));
    who.forEach(n => g4.append(el('div', 'xf-c nm' + (n ? ' ok' : ''), n || 'الاسم: ....................')));
    who.forEach(() => g4.append(el('div', 'xf-c sp')));
    bot.append(g4);

    const g5 = el('div', 'xf-g xf-g4'); g5.append(L('تم رفع الطلب بتاريخ'), V(day(d.filed)), L('رقم طلب التنفيذ'), V(d.req_no)); bot.append(g5);

    const ul = el('div', 'xf-notes'); ['قرار 34 مدته 5 ايام بعد ذلك يصدر قرار 46', 'قرار 46 يتم إيقاف خدمات المنفذ ضده الى ان يتم السداد'].forEach(t => { const r = el('div'); r.append(el('b', '', '•'), el('span', '', t)); ul.append(r); });
    bot.append(ul); box.append(bot);
    return a4;
  }

  // سبب الطلب: خانة ثابتة الحجم والنص بالنص؛ لو طال النص يصغر الخط لين يسع، والأسامي والتواقيع تحت ما تتحرك
  function fitWhy(root) {
    (root || document).querySelectorAll('.xf-why').forEach(c => {
      const sp = c.firstElementChild; if (!sp) return;
      let f = 13.5; sp.style.fontSize = f + 'px';
      while (f > 7.5 && sp.scrollHeight > c.clientHeight - 12) { f -= 0.5; sp.style.fontSize = f + 'px'; }
    });
  }

  async function fonts() {
    try { await Promise.all(['400 16px Tajawal', '700 16px Tajawal', '800 16px Tajawal'].map(f => document.fonts.load(f, 'طلب التنفيذ'))); await document.fonts.ready; } catch (e) {}
  }

  // الشعار كبيانات داخل الصفحة، عشان اللوحة ما تنقفل لو الصورة جت من عنوان ثاني
  let logoP = null;
  const logoData = () => logoP || (logoP = fetch(LH).then(r => r.ok ? r.blob() : Promise.reject(new Error('logo')))
    .then(b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(b); }))
    .catch(() => { logoP = null; return ''; }));
  async function pdfBlob(a4) {
    await load(CDN.h2c); await load(CDN.jspdf); await fonts();
    await Promise.all([...a4.querySelectorAll('img')].map(i => i.decode ? i.decode().catch(() => {}) : 0));
    const host = el('div'); host.style.cssText = 'position:fixed;left:-30000px;top:0';
    const cp = a4.cloneNode(true); cp.style.transform = 'none';
    const lg = await logoData();
    cp.querySelectorAll('img').forEach(i => { if (lg) i.src = lg; else i.remove(); });
    host.append(cp); document.body.append(host); fitWhy(cp);
    await Promise.all([...cp.querySelectorAll('img')].map(i => i.decode ? i.decode().catch(() => {}) : 0));
    try {
      const c = await window.html2canvas(cp, { scale: 3, backgroundColor: '#ffffff', useCORS: true, windowWidth: 840, windowHeight: 1180 });
      const { jsPDF } = window.jspdf; const pdf = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4', compress: true });
      pdf.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight());
      return pdf.output('blob');
    } finally { host.remove(); }
  }

  function open(d) {
    css();
    const ov = el('div', 'xf-ov'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'نموذج طلب التنفيذ');
    const bar = el('div', 'xf-bar'); const msg = el('div', 'm', 'يطبع ويوقّعه الأربعة. وصول الطلب ما يعني إنه معتمد.');
    const bPdf = el('button', 'p', '⬇️ PDF'); const bPrint = el('button', '', '🖨️ طباعة'); const bX = el('button', '', '✕ إغلاق');
    [bPdf, bPrint, bX].forEach(b => { b.type = 'button'; });
    bar.append(bPdf, bPrint, bX, msg);
    const fit = el('div', 'xf-fit'); const a4 = sheet(d); fit.append(a4); ov.append(bar, fit); document.body.append(ov); fitWhy(a4); fonts().then(() => fitWhy(a4));
    const scale = () => { const w = Math.min(fit.clientWidth || 794, 794); const k = w / 794; a4.style.transform = k < 1 ? 'scale(' + k + ')' : 'none'; fit.style.height = Math.ceil(1123 * k) + 'px'; };
    scale(); window.addEventListener('resize', scale);
    const close = () => { window.removeEventListener('resize', scale); document.body.classList.remove('xf-printing'); ov.remove(); };
    bX.onclick = close; ov.addEventListener('click', e => { if (e.target === ov) close(); });
    bPrint.onclick = async () => { await fonts(); document.body.classList.add('xf-printing'); setTimeout(() => { window.print(); setTimeout(() => document.body.classList.remove('xf-printing'), 600); }, 60); };
    bPdf.onclick = async () => {
      bPdf.disabled = true; msg.textContent = 'جارٍ تجهيز الملف…';
      try {
        const blob = await pdfBlob(a4); const name = 'طلب تنفيذ - ' + (safeName(d.trade) || 'عميل') + '.pdf';
        const url = URL.createObjectURL(blob); const a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000); msg.textContent = '✓ جاهز: ' + name;
      } catch (e) { msg.textContent = 'تعذر تجهيز الملف. جرّب «طباعة» واختر حفظ PDF.'; }
      bPdf.disabled = false;
    };
    return { close, el: a4 };
  }

  window.__execForm = { open, sheet, pdfBlob, css };
})();
