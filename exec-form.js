/* نموذج «طلب التنفيذ» الداخلي: صفحة A4 واحدة تتعبّى من بيانات الطلب، للطباعة والتوقيع أو كملف PDF.
   تستخدمه صفحة رابط قسم الجملة («طلب تنفيذ» و«طلباتي») و«مهامي» في البرنامج.
   النموذج المطبوع هو مكان الاعتماد: التوقيعات الأربعة. إرسال الطلب من الرابط ما يعني إنه معتمد. */
(() => {
  'use strict';
  const CDN = {
    h2c: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
    jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  };
  const SIGNS = ['نائب الرئيس التنفيذي', 'مدير العلاقات الحكومية', 'مدير مبيعات الجملة', 'تدقيق البيانات'];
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
.xf-a4{width:794px;height:1123px;background:#fff;color:#1d1b3a;font-family:Tajawal,"Readex Pro",system-ui,sans-serif;position:relative;overflow:hidden;box-sizing:border-box;padding:34px 38px 0;transform-origin:top right;direction:rtl;letter-spacing:0}
.xf-a4 *{box-sizing:border-box}
.xf-wm{position:absolute;left:50%;top:52%;width:430px;height:430px;margin:-215px 0 0 -215px;opacity:.05;background:url(icons/tamkeen-logo.png) center/contain no-repeat;pointer-events:none}
.xf-hd{position:relative;height:104px;border-radius:18px;background:linear-gradient(100deg,#e9e4ff 0%,#f4f1ff 55%,#ece8ff 100%);border:1px solid #d9d2fb;display:flex;align-items:center;justify-content:space-between;padding:0 26px;overflow:hidden}
.xf-hd:before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(90deg,transparent 0 46px,rgba(143,124,245,.10) 46px 47px),repeating-linear-gradient(0deg,transparent 0 26px,rgba(143,124,245,.07) 26px 27px)}
.xf-hd .tt{position:relative}
.xf-hd .k{font-size:15px;font-weight:700;color:#8f7cf5}
.xf-hd h1{margin:2px 0 0;font-size:38px;font-weight:800;color:#2a1f6b;line-height:1.1}
.xf-hd img{position:relative;height:62px;width:auto}
.xf-g{display:grid;gap:0;margin-top:14px}
.xf-c{border:1px solid #cfc7f3;min-height:40px;padding:6px 10px;font-size:14.5px;display:flex;align-items:center}
.xf-l{background:#f3f0ff;color:#2a1f6b;font-weight:800;font-size:14px;justify-content:flex-start}
.xf-v{font-weight:600;color:#1d1b3a}
.xf-dates{grid-template-columns:repeat(4,1fr);gap:10px}
.xf-dates .bx{border:1px solid #cfc7f3;border-radius:6px;overflow:hidden}
.xf-dates .bx .xf-c{border:0;min-height:0}
.xf-dates .bx .xf-l{border-bottom:1px solid #cfc7f3;padding:6px 10px}
.xf-dates .bx .xf-v{height:46px;justify-content:center}
.xf-dates .dept{border:1px solid #b9adf2;border-radius:6px;background:#efebff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:17px;color:#2a1f6b}
.xf-cust{grid-template-columns:150px 1fr 150px 1fr}
.xf-amt{grid-template-columns:150px 1fr 190px}
.xf-amt .sg{grid-row:span 1}
.xf-bond{grid-template-columns:150px 80px 1fr}
.xf-sig{grid-template-columns:repeat(4,1fr)}
.xf-sig .xf-l{justify-content:center;text-align:center}
.xf-sig .nm{justify-content:center;color:#8a85a8;font-size:12.5px;min-height:34px}
.xf-sig .sp{min-height:104px}
.xf-end{grid-template-columns:150px 1fr 150px 1fr}
.xf-why{align-items:flex-start;line-height:1.7;white-space:pre-wrap;font-size:13.5px}
.xf-notes{margin:14px 6px 0;padding:0 18px 0 0;font-size:13.5px;font-weight:700;color:#2a1f6b;line-height:1.9}
.xf-notes li::marker{color:#8f7cf5}
.xf-ft{position:absolute;left:38px;right:38px;bottom:26px;border-top:2px solid #e3defb;padding-top:12px;display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#5b5680;direction:ltr}
.xf-ft b{font-size:13.5px;color:#2a1f6b}
.xf-ft .r{text-align:right}.xf-ft .l{text-align:left}
.xf-ref{position:absolute;left:38px;top:8px;font-size:10.5px;color:#a09bc0;direction:ltr}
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
  function sheet(d) {
    const a4 = el('div', 'xf-a4'); a4.append(el('div', 'xf-wm'));
    if (d.ref) a4.append(el('div', 'xf-ref', 'Ref ' + d.ref));
    const hd = el('div', 'xf-hd'); const tt = el('div', 'tt'); tt.append(el('div', 'k', 'نموذج داخلي'), el('h1', '', 'طلب التنفيذ'));
    const logo = el('img'); logo.src = 'icons/tamkeen-logo.png'; logo.alt = 'تمكين'; hd.append(tt, logo); a4.append(hd);
    const L = t => el('div', 'xf-c xf-l', t), V = (t, cls) => el('div', 'xf-c xf-v' + (cls ? ' ' + cls : ''), t || '');

    const dates = el('div', 'xf-g xf-dates');
    const bx = (l, v) => { const b = el('div', 'bx'); b.append(L(l), V(v)); return b; };
    dates.append(bx('تاريخ انشاء الطلب', day(d.created)), el('div', 'dept', 'مبيعات الجملة'), bx('تاريخ بداية التعامل', day(d.start)), bx('تاريخ اخر حركة', day(d.last)));
    a4.append(dates);

    const cust = el('div', 'xf-g xf-cust');
    const nameV = V(d.trade); nameV.style.gridColumn = 'span 3';
    const codeL = L('كود العميل'), codeV = V(d.code); codeL.style.gridRow = codeV.style.gridRow = 'span 2'; codeV.style.direction = 'ltr'; codeV.style.justifyContent = 'flex-end';
    cust.append(L('اسم العميل'), nameV, codeL, codeV, L('المندوب المتابع'), V(d.rep), L('الجوال'), V(d.rep_mobile));
    a4.append(cust);

    const amt = el('div', 'xf-g xf-amt');
    const col = (head, body) => { const w = el('div'); w.style.cssText = 'display:grid;grid-template-rows:40px 1fr'; const hh = L(head); hh.style.justifyContent = 'center'; w.append(hh, body); return w; };
    const why = V(d.reason, 'xf-why'); why.style.minHeight = '120px';
    const sp = el('div', 'xf-c'); sp.style.minHeight = '80px';
    amt.append(L('المبلغ المطلوب لم يتم السداد'), V(money(d.unpaid)), col('اسم مقدم الطلب', V(d.requester)),
      L('سبب رفع الطلب'), why, col('توقيع مقدم الطلب', sp));
    a4.append(amt);

    const bond = el('div', 'xf-g xf-bond');
    const bv = V(money(d.bond_value)); bond.append(L('قيمة السند التنفيذي'), el('div', 'xf-c xf-l', 'رقماً'), bv);
    bond.children[1].style.justifyContent = 'center'; bond.children[1].style.background = '#fff';
    a4.append(bond);

    const sig = el('div', 'xf-g xf-sig'); sig.style.marginTop = '18px';
    SIGNS.forEach(t => sig.append(L(t)));
    SIGNS.forEach(() => sig.append(el('div', 'xf-c nm', 'الاسم: ............................')));
    SIGNS.forEach(() => sig.append(el('div', 'xf-c sp')));
    a4.append(sig);

    const end = el('div', 'xf-g xf-end'); end.style.marginTop = '18px';
    end.append(L('تم رفع الطلب بتاريخ'), V(day(d.filed)), L('رقم طلب التنفيذ'), V(d.req_no));
    a4.append(end);

    const ul = el('ul', 'xf-notes'); ul.append(el('li', '', 'قرار 34 مدته 5 ايام بعد ذلك يصدر قرار 46'), el('li', '', 'قرار 46 يتم إيقاف خدمات المنفذ ضده الى ان يتم السداد'));
    a4.append(ul);

    const ft = el('div', 'xf-ft');
    const r = el('div', 'l'); r.append(el('div', '', 'CR 4030049348'), el('div', '', 'MEMBER NO. 22540'));
    const mid = el('b', '', 'www.tamkeen-ksa.com');
    const l = el('div', 'r'); l.append(el('div', '', 'P.O. Box 30934 Jeddah 21487'), el('div', '', '+966 12 629 4444'));
    ft.append(r, mid, l); a4.append(ft);
    return a4;
  }

  async function fonts() {
    try { await Promise.all(['400 16px Tajawal', '700 16px Tajawal', '800 16px Tajawal'].map(f => document.fonts.load(f, 'طلب التنفيذ'))); await document.fonts.ready; } catch (e) {}
  }

  // الشعار كبيانات داخل الصفحة، عشان اللوحة ما تنقفل لو الصورة جت من عنوان ثاني
  let logoP = null;
  const logoData = () => logoP || (logoP = fetch('icons/tamkeen-logo.png').then(r => r.ok ? r.blob() : Promise.reject(new Error('logo')))
    .then(b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = rej; fr.readAsDataURL(b); }))
    .catch(() => { logoP = null; return ''; }));
  async function pdfBlob(a4) {
    await load(CDN.h2c); await load(CDN.jspdf); await fonts();
    await Promise.all([...a4.querySelectorAll('img')].map(i => i.decode ? i.decode().catch(() => {}) : 0));
    const host = el('div'); host.style.cssText = 'position:fixed;left:-30000px;top:0';
    const cp = a4.cloneNode(true); cp.style.transform = 'none';
    const lg = await logoData();
    cp.querySelectorAll('img').forEach(i => { if (lg) i.src = lg; else i.remove(); });
    cp.querySelectorAll('.xf-wm').forEach(w => { if (lg) w.style.backgroundImage = 'url("' + lg + '")'; else w.remove(); });
    host.append(cp); document.body.append(host);
    await Promise.all([...cp.querySelectorAll('img')].map(i => i.decode ? i.decode().catch(() => {}) : 0));
    try {
      const c = await window.html2canvas(cp, { scale: 2, backgroundColor: '#ffffff', useCORS: true, windowWidth: 840, windowHeight: 1180 });
      const { jsPDF } = window.jspdf; const pdf = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4', compress: true });
      { const im = document.createElement('img'); im.src = c.toDataURL('image/jpeg', 0.8); im.id = 'dbgimg'; im.style.cssText = 'width:100%;border:3px solid red'; document.querySelector('.xf-ov').prepend(im); }
      pdf.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight());
      return pdf.output('blob');
    } finally { host.remove(); }
  }

  function open(d) {
    css(); fonts();
    const ov = el('div', 'xf-ov'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'نموذج طلب التنفيذ');
    const bar = el('div', 'xf-bar'); const msg = el('div', 'm', 'يطبع ويوقّعه الأربعة. وصول الطلب ما يعني إنه معتمد.');
    const bPdf = el('button', 'p', '⬇️ PDF'); const bPrint = el('button', '', '🖨️ طباعة'); const bX = el('button', '', '✕ إغلاق');
    [bPdf, bPrint, bX].forEach(b => { b.type = 'button'; });
    bar.append(bPdf, bPrint, bX, msg);
    const fit = el('div', 'xf-fit'); const a4 = sheet(d); fit.append(a4); ov.append(bar, fit); document.body.append(ov);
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
      } catch (e) { msg.textContent = 'ERR ' + (e && (e.message || e)); }
      bPdf.disabled = false;
    };
    return { close, el: a4 };
  }

  window.__execForm = { open, sheet, pdfBlob, css };
})();
