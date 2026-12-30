/* ترتيب الأوراق قبل ما تنحفظ في ملف العميل: كل ورقة بصورتها ونوعها، وأنت ترتبها وتغيّر نوعها.
   الأوراق المتشابهة (نفس النوع) تنجمع في ملف PDF واحد، وفوقها نسخة واحدة مكتملة بنفس ترتيبك. */
(function (root) {
  'use strict';
  const OTHER = 'أخرى';
  const isPdf = f => /pdf$/i.test(f.type || '') || /\.pdf$/i.test(f.name || '');
  const isImg = f => /^image\//.test(f.type || '') || /\.(png|jpe?g|webp|gif)$/i.test(f.name || '');
  const mergeable = f => isPdf(f) || isImg(f);
  const safe = s => String(s || '').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  const KEYS = [[/سجل|cr\b/i, 'السجل التجاري'], [/كفيل|ضامن/, 'هوية الكفيل الضامن'], [/مفوض\s*(ال)?ثاني/, 'هوية المفوض الثاني'], [/مفوض/, 'هوية المفوض الأول'],
    [/هوي|إقامة|اقامة|id\b/i, 'الهوية الوطنية للشخص المسؤول'], [/رخص|بلدي/, 'رخصة النشاط التجاري (بلدي)'], [/ضريب|vat/i, 'شهادة ضريبة القيمة المضافة'],
    [/عنوان/, 'إثبات العنوان الوطني'], [/محل|واجهة|shop/i, 'صورة المحل'], [/تأسيس|تاسيس/, 'عقد التأسيس'], [/سند|نافذ/, 'سند لأمر أو ضمان'],
    [/اعتماد/, 'نموذج الاعتماد الداخلي'], [/زكا/, 'شهادة الزكاة'], [/عقد/, 'العقد الموقّع']];
  root.__paperGuess = (name, cats) => { const n = String(name || ''); for (const [re, c] of KEYS) if (re.test(n) && (!cats || cats.includes(c))) return c; return ''; };

  async function thumb(f) {
    try {
      if (isImg(f)) return URL.createObjectURL(f);
      if (isPdf(f) && typeof pdfLib === 'function') {
        const pdfjs = await pdfLib(); const pdf = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise;
        const pg = await pdf.getPage(1); const v0 = pg.getViewport({ scale: 1 }); const vp = pg.getViewport({ scale: 140 / v0.width });
        const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
        await pg.render({ canvasContext: x, viewport: vp }).promise; const n = pdf.numPages; try { pdf.destroy(); } catch (e) {}
        return { src: c.toDataURL('image/jpeg', 0.8), pages: n };
      }
    } catch (e) { /* بدون صورة */ }
    return null;
  }
  function css() {
    if (document.getElementById('psCss')) return;
    document.head.append(h('style', { id: 'psCss' }, `
.ps{display:flex;flex-direction:column;gap:8px}
.ps-row{display:grid;grid-template-columns:62px 1fr auto;gap:10px;align-items:center;padding:8px;border-radius:14px;border:1px solid rgba(130,140,180,.32);background:rgba(127,127,127,.05)}
.ps-th{width:62px;height:78px;border-radius:8px;background:#fff center/cover no-repeat;border:1px solid rgba(130,140,180,.35);position:relative;overflow:hidden;display:grid;place-items:center;font-size:22px}
.ps-th small{position:absolute;bottom:2px;inset-inline-end:3px;font-size:10px;background:rgba(0,0,0,.65);color:#fff;border-radius:6px;padding:0 4px}
.ps-mid{min-width:0;display:flex;flex-direction:column;gap:5px}
.ps-mid b{font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.85}
.ps-mid select{font:inherit;padding:6px 8px;border-radius:9px;border:1px solid rgba(130,140,180,.45);background:transparent;color:inherit;max-width:100%}
.ps-mid select.unk{border-color:#ff9f0a}
.ps-btns{display:flex;flex-direction:column;gap:4px}
.ps-btns button{width:32px;height:26px;border-radius:8px;border:1px solid rgba(130,140,180,.4);background:transparent;color:inherit;cursor:pointer;font-size:13px;line-height:1}
.ps-btns button:disabled{opacity:.3;cursor:default}
.ps-sum{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.ps-sum span{font-size:12px;padding:4px 9px;border-radius:999px;border:1px solid rgba(130,140,180,.35)}
.ps-sum span.m{border-color:#30d158;color:#30d158}
.ps-top{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:6px}`));
  }

  /* القائمة: [{file, cat}] تتعدل مكانها. cats: الأنواع المتاحة بالترتيب. */
  root.__paperList = function (list, cats, onChange) {
    css();
    const all = [...new Set([...(cats || []), OTHER])];
    const box = h('div', { class: 'ps' }); const sum = h('div', { class: 'ps-sum' });
    const thumbs = new Map();
    const paintSum = () => {
      const g = new Map(); for (const it of list) g.set(it.cat || OTHER, (g.get(it.cat || OTHER) || 0) + 1);
      sum.replaceChildren(...[...g].map(([c, n]) => h('span', { class: n > 1 ? 'm' : '' }, n > 1 ? `${c}: ${n} ← ملف واحد` : c)));
    };
    const paint = () => {
      box.replaceChildren(...list.map((it, i) => {
        const th = h('div', { class: 'ps-th' }, isPdf(it.file) ? '📄' : '🖼️');
        const t = thumbs.get(it.file);
        const put = v => { if (!v) return; const src = typeof v === 'string' ? v : v.src; th.style.backgroundImage = `url("${src}")`; th.textContent = ''; if (v.pages > 1) th.append(h('small', null, v.pages + ' ص')); };
        if (t) t.then(put); else { const p = thumb(it.file); thumbs.set(it.file, p); p.then(put); }
        const sel = h('select', { 'aria-label': 'نوع الورقة', class: it.cat ? '' : 'unk' }, [h('option', { value: '' }, 'اختر النوع…'), ...all.map(c => h('option', { value: c, selected: it.cat === c }, c))]);
        sel.onchange = () => { it.cat = sel.value; sel.classList.toggle('unk', !sel.value); paintSum(); onChange && onChange(); };
        const mv = d => () => { const j = i + d; if (j < 0 || j >= list.length) return; [list[i], list[j]] = [list[j], list[i]]; paint(); onChange && onChange(); };
        const del = () => { list.splice(i, 1); paint(); onChange && onChange(); };
        return h('div', { class: 'ps-row' }, th, h('div', { class: 'ps-mid' }, h('b', { title: it.file.name }, it.file.name), sel),
          h('div', { class: 'ps-btns' }, h('button', { type: 'button', title: 'فوق', disabled: i === 0 || null, onclick: mv(-1) }, '▲'), h('button', { type: 'button', title: 'تحت', disabled: i === list.length - 1 || null, onclick: mv(1) }, '▼'), h('button', { type: 'button', title: 'شيلها', onclick: del }, '✕')));
      }));
      paintSum();
    };
    const sortBtn = h('button', { type: 'button', class: 'btn sm', onclick: () => { const ord = c => { const k = all.indexOf(c || OTHER); return k < 0 ? 999 : k; }; list.sort((a, b) => ord(a.cat) - ord(b.cat)); paint(); onChange && onChange(); } }, '↕ رتّبها حسب النوع');
    paint();
    return h('div', null, h('div', { class: 'ps-top' }, sortBtn, h('span', { class: 'small muted' }, 'غيّر نوع أي ورقة، ورتّبها بالأسهم. نفس النوع ينجمع في ملف واحد.')), box, sum);
  };

  /* نافذة الترتيب: ترجع القائمة المرتبة أو null إذا ألغيت */
  root.__paperSort = function (files, opts) {
    opts = opts || {};
    const cats = opts.cats || [];
    const list = files.map(f => ({ file: f, cat: (opts.guess && opts.guess(f.name)) || root.__paperGuess(f.name, [...cats, OTHER]) || '' }));
    return new Promise(res => {
      let done = false; const msg = h('p', { class: 'small', role: 'status' });
      const ok = h('button', { class: 'btn primary', onclick: () => { if (!list.length) { msg.textContent = 'ما فيه أوراق.'; return; } if (list.some(x => !x.cat)) { msg.textContent = 'اختر نوع كل ورقة (المعلّم بالبرتقالي).'; return; } done = true; dlg.close(); res(list); } }, '✓ احفظها بهذا الترتيب');
      const body = h('div', null, opts.intro ? h('p', { class: 'small muted' }, opts.intro) : null, root.__paperList(list, cats, () => { msg.textContent = ''; }), msg);
      const dlg = uxModal(opts.title || 'رتّب الأوراق', body, [h('button', { class: 'btn ghost', onclick: () => dlg.close() }, 'إلغاء'), ok]);
      dlg.addEventListener('close', () => { if (!done) res(null); });
    });
  };

  /* يحفظ الأوراق في الملف: نفس النوع في PDF واحد، وفوقها نسخة مكتملة بنفس الترتيب */
  root.__paperUpload = async function (list, links, report, title, opts) {
    opts = opts || {}; const say = report || (() => {}); let bad = false;
    const rep = (m, c) => { if (c === 'bad') bad = true; say(m, c); };
    const groups = new Map();
    for (const it of list) { const c = it.cat || OTHER; if (!groups.has(c)) groups.set(c, []); groups.get(c).push(it.file); }
    for (const [cat, fs] of groups) {
      const mg = fs.filter(mergeable), rest = fs.filter(f => !mergeable(f));
      let one = null;
      if (mg.length > 1 && typeof root.__whMergePdf === 'function') { try { say(`جارٍ جمع «${cat}» في ملف واحد…`); one = await root.__whMergePdf(mg, title, `${safe(cat)}${title ? ' - ' + safe(title) : ''}.pdf`); } catch (e) { one = null; } }
      const up = one ? [one, ...rest] : fs;
      await uploadFiles(up, links, rep, cat === OTHER ? '' : cat);
    }
    if (opts.full !== false && typeof root.__whMergePdf === 'function') {
      const mg = list.map(x => x.file).filter(mergeable);
      if (mg.length > 1) { try { say('جارٍ تجهيز النسخة المكتملة…'); const m = await root.__whMergePdf(mg, title); if (m) await uploadFiles([m], links, rep, root.__whMergedCat || 'أوراق العميل مجمّعة'); } catch (e) { /* النسخة المكتملة اختيارية */ } }
    }
    return !bad;
  };
})(window);
