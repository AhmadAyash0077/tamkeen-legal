/* استقبال طلب جملة: تلصق نص رسالة واتساب وتختار كل ملفات الطلب دفعة واحدة، فيقرأها البرنامج محليًا
   (نص PDF أو OCR) ويصنّف كل ورقة ويستخرج البيانات، وتراجعها وتعدّلها، ثم يُفتح ملف الجملة في المرحلة الأولى
   والأوراق مرفقة بتصنيفاتها. لا يُرسل شيء خارج المتصفح للقراءة. القيم المشكوك فيها تُترك فاضية ولا تُخمَّن.
   واتساب لا يسمح بقراءة القروبات تلقائيًا، لذلك الإدخال بالصق النص واختيار الملفات. */
(function (root) {
  'use strict';
  const TYPE_CAT = {
    cr: 'السجل التجاري', vat: 'شهادة ضريبة القيمة المضافة', license: 'رخصة النشاط التجاري (بلدي)',
    address: 'إثبات العنوان الوطني', national_id: 'الهوية الوطنية للشخص المسؤول', shop_photo: 'صورة المحل',
    bond: 'سند لأمر أو ضمان', internal_approval: 'نموذج الاعتماد الداخلي'
  };
  const TYPE_LABEL = {
    cr: 'سجل تجاري', vat: 'شهادة ضريبة', license: 'رخصة', address: 'عنوان وطني', national_id: 'هوية',
    shop_photo: 'صورة محل', bond: 'سند', internal_approval: 'اعتماد داخلي', contract_auth: 'نموذج تفويض', contract_cover: 'غلاف ملف', other: 'غير معروف'
  };
  const REQUIRED = ['السجل التجاري', 'الهوية الوطنية للشخص المسؤول', 'رخصة النشاط التجاري (بلدي)', 'شهادة ضريبة القيمة المضافة', 'إثبات العنوان الوطني', 'صورة المحل'];
  const FIELD_LABELS = [
    ['trade_name', 'الاسم التجاري'], ['cr_no', 'رقم السجل التجاري'], ['cr_city', 'المدينة'], ['manager_name', 'الشخص المسؤول'],
    ['manager_mobile', 'الجوال'], ['national_address', 'العنوان الوطني المختصر'], ['activity', 'النشاط'], ['cr_entity', 'نوع الكيان']
  ];
  const HINT_TYPES = ['cr', 'vat', 'license', 'address', 'national_id', 'shop_photo', 'bond', 'internal_approval', 'contract_auth', 'contract_cover', 'other'];

  const extName = f => (String(f.name || '').split('.').pop() || '').toLowerCase();

  /* قراءة نصوص صفحات الملف: طبقة النص في PDF إن وُجدت، وإلا OCR محلي */
  async function pageTexts(file, onStep) {
    const ext = extName(file), out = [];
    if (ext === 'pdf') {
      const buf = await file.arrayBuffer();
      const pdfjs = await pdfLib();
      const pdf = await pdfjs.getDocument({ data: buf.slice(0) }).promise;
      const n = Math.min(pdf.numPages, 4);
      for (let p = 1; p <= n; p++) {
        const tc = await (await pdf.getPage(p)).getTextContent();
        const t = tc.items.map(i => i.str + (i.hasEOL ? '\n' : ' ')).join('');
        out.push(/[ء-ي]{3}/.test(t) ? t : null);
      }
      if (out.some(t => t === null)) {
        onStep && onStep('OCR');
        const r = await renderPdfPages(buf, n);
        const w = await uxLangWorker();
        for (let i = 0; i < out.length; i++) if (out[i] === null) out[i] = ((await w.recognize(r.pages[i].blob)).data.text) || '';
      }
    } else if (/^(png|jpe?g|webp)$/.test(ext)) {
      onStep && onStep('OCR');
      const w = await uxLangWorker();
      out.push(((await w.recognize(file)).data.text) || '');
    }
    return out;
  }

  /* يحدد نوع الملف من صفحاته: أقوى نوع غير «other» */
  function fileType(pages) {
    const cnt = {};
    for (const t of pages) { const x = uxReadPage(t || ''); if (x.type !== 'other') cnt[x.type] = (cnt[x.type] || 0) + 1; }
    const best = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : 'other';
  }

  /* مسودة الملف من الرسالة والملفات المقروءة. read = [{file, pages:[نص…]}]. بلا كتابة في أي مكان. */
  function draft(message, read) {
    const F = {}, src = {};
    const put = (k, v, s, vet) => {
      if (v == null) return; v = String(v).trim(); if (!v || F[k]) return;
      if (vet && typeof uxOcrSane === 'function' && !uxOcrSane(k, v)) return;
      F[k] = v; src[k] = s;
    };
    const docs = [];
    const typed = read.map(r => ({ ...r, type: fileType(r.pages || []) }));
    const gen = (root.TamkeenContractReader && root.TamkeenContractReader.genericFields) ? root.TamkeenContractReader.genericFields(message || '') : {};
    for (const [k] of FIELD_LABELS) put(k, gen[k], 'الرسالة', false);
    const idFiles = typed.filter(r => r.type === 'national_id');
    for (const r of typed.sort((a, b) => (a.type === 'cr' ? -1 : 0) - (b.type === 'cr' ? -1 : 0))) {
      const txt = (r.pages || []).join('\n'), label = r.file.name;
      if (r.type === 'cr' || r.type === 'other') {
        const c = uxCrParse(txt);
        put('trade_name', c.name, 'السجل: ' + label, true); put('cr_no', c.unified || c.oldCr, 'السجل: ' + label, true);
        put('cr_entity', c.entity, 'السجل: ' + label, false); put('cr_city', c.city, 'السجل: ' + label, false);
      } else if (r.type === 'national_id') {
        const c = uxCrParse(txt); put('manager_name', c.owner, 'الهوية: ' + label, true);
      }
      const info = {}; (r.pages || []).forEach((t, i) => { info[i + 1] = uxReadPage(t || ''); });
      const merged = mergeClientData(info, null, null);
      for (const [fk, it] of Object.entries(merged)) {
        const ck = CD_TO_CONTRACT[fk]; if (!ck || !it || it.alt && it.alt.length) continue;
        if (['customer_code', 'ref_no', 'date'].includes(ck)) continue;
        if (!FIELD_LABELS.some(x => x[0] === ck)) continue;
        put(ck, it.v, TYPE_LABEL[r.type] + ': ' + label, true);
      }
    }
    // إثبات العنوان هو المرجع للعنوان الوطني: يغلب ما قُرئ من الرسالة أو السجل
    const addrDoc = typed.find(r => r.type === 'address');
    if (addrDoc && root.TamkeenContractReader) { const v = root.TamkeenContractReader.shortAddr((addrDoc.pages || []).join('\n')); if (v) { F.national_address = v; src.national_address = 'العنوان الوطني: ' + addrDoc.file.name; } }
    if (typeof uxOcrClean === 'function') { const c = uxOcrClean({ fields: F }); for (const k of Object.keys(F)) if (!(k in c.fields)) { delete F[k]; delete src[k]; } else F[k] = c.fields[k]; }
    let firstId = true;
    for (const r of typed) {
      let cat = TYPE_CAT[r.type] || 'أخرى';
      if (r.type === 'national_id' && idFiles.length > 1 && !firstId) cat = 'هوية المفوض الأول';
      if (r.type === 'national_id') firstId = false;
      docs.push({ file: r.file, type: r.type, cat });
    }
    return { fields: F, src, docs };
  }

  const missingDocs = docs => { const have = new Set(docs.map(d => d.cat)); return REQUIRED.filter(c => !have.has(c)); };

  /* ملفات موجودة بنفس السجل أو باسم مشابه جدًا */
  function duplicates(fields) {
    const out = [];
    for (const c of recs('contracts')) {
      if (fields.cr_no && String(c.cr_no || '').replace(/\D/g, '') === String(fields.cr_no).replace(/\D/g, '')) out.push({ c, why: 'نفس رقم السجل' });
      else if (fields.trade_name && c.trade_name && uxSim(fields.trade_name, c.trade_name) >= 0.88) out.push({ c, why: 'اسم مشابه جدًا' });
    }
    return out.slice(0, 5);
  }

  async function create(message, fields, docs, report, extra) {
    const id = uid(), today = todayISO(), D = g => ({ orig: 'g', g, h: g2h(g), verified: true });
    const rec1 = {
      fileKind: 'جملة', ctype: 'توريد بضاعة آجل', status: 'طلب', date: D(today), source: 'استقبال طلب جملة', receivedAt: new Date().toISOString(),
      ref_no: (typeof uxNextRef === 'function' ? uxNextRef('جملة', new Date().getFullYear()) : '') || null, notes: (message || '').trim() || null
    };
    for (const [k] of FIELD_LABELS) if (fields[k]) rec1[k] = fields[k];
    if (extra && extra.exception) rec1.whException = { since: today, inbox: extra.inboxId || null, missing: (extra.missing || []).slice(0, 12) };
    const res = await writeDoc('contracts', id, rec1, null, { create: true });
    if (!res || !res.ok) return { ok: false };
    try { if (typeof uxRefRemember === 'function') await uxRefRemember(rec1); } catch (e) { /* رقم الملف التالي اختياري */ }
    audit('استقبال طلب جملة', 'contracts', id, fields.trade_name || '');
    if (typeof root.__paperUpload === 'function') {
      // نفس النوع في ملف واحد، وفوقها نسخة مكتملة بنفس الترتيب اللي رتبته
      await root.__paperUpload(docs.map(d => ({ file: d.file, cat: d.cat })), ['contracts:' + id], report || (() => {}), fields.trade_name || '');
    } else {
      const byCat = new Map();
      for (const d of docs) { if (!byCat.has(d.cat)) byCat.set(d.cat, []); byCat.get(d.cat).push(d.file); }
      for (const [cat, files] of byCat) await uploadFiles(files, ['contracts:' + id], report || (() => {}), cat === 'أخرى' ? '' : cat);
      try { if (typeof root.__whMergePdf === 'function') { const m = await root.__whMergePdf(docs.map(d => d.file), fields.trade_name || ''); if (m) await uploadFiles([m], ['contracts:' + id], report || (() => {}), root.__whMergedCat || 'أوراق العميل مجمّعة'); } } catch (e) { /* الجمع اختياري */ }
    }
    return { ok: true, id };
  }

  /* ===== الواجهة ===== */
  function open(pre) {
    if (S.readOnly) { toast('صلاحيتك مشاهدة فقط'); return; }
    const state = { files: [], read: [], busy: false, last: null };
    const msg = h('textarea', { rows: 5, placeholder: 'ألصق نص رسالة واتساب هنا (اختياري)', id: 'wrMsg', style: 'width:100%;background:transparent;color:inherit;border:1px solid rgba(130,140,180,.45);border-radius:10px;padding:8px;font:inherit' });
    const fin = h('input', { type: 'file', multiple: true, accept: '.pdf,.png,.jpg,.jpeg,.webp', id: 'wrFiles' });
    const list = h('div', { class: 'small' }), status = h('p', { class: 'small', role: 'status' }), review = h('div');
    const paintList = () => list.replaceChildren(...state.files.map(f => h('span', { class: 'chip', style: 'margin:2px' }, f.name)));
    fin.onchange = () => { state.files = [...fin.files]; state.read = []; review.replaceChildren(); paintList(); };
    const drop = h('div', { class: 'panel', style: 'border:2px dashed rgba(130,140,180,.5);text-align:center;padding:14px;margin:8px 0' }, 'اسحب ملفات الطلب هنا أو اخترها', h('div', null, fin), list);
    drop.addEventListener('dragover', e => e.preventDefault());
    drop.addEventListener('drop', e => { e.preventDefault(); state.files = [...e.dataTransfer.files]; state.read = []; review.replaceChildren(); paintList(); });
    const fieldInputs = {};
    const paintReview = () => {
      const d = state.last = draft(msg.value, state.read);
      const warn = [];
      const dups = duplicates(d.fields);
      const typeSel = d.docs.map(doc => {
        const sel = h('select', { 'aria-label': 'نوع الورقة' }, HINT_TYPES.map(t => h('option', { value: t, selected: doc.type === t }, TYPE_LABEL[t])));
        sel.onchange = () => { doc.type = sel.value; doc.cat = TYPE_CAT[sel.value] || 'أخرى'; refreshMissing(); };
        return h('tr', null, h('td', null, doc.file.name), h('td', null, sel));
      });
      const miss = h('p', { class: 'small', style: 'color:#c0392b' });
      const refreshMissing = () => { const m = missingDocs(d.docs); miss.textContent = m.length ? 'أوراق ناقصة (اطلبها من موظف الجملة): ' + m.join('، ') : 'كل الأوراق الأساسية موجودة.'; if (!m.length) miss.style.color = '#1f7a4a'; else miss.style.color = '#c0392b'; };
      refreshMissing();
      for (const [k, l] of FIELD_LABELS) {
        const inp = fieldInputs[k] = h('input', { value: d.fields[k] || '', dir: ['cr_no', 'manager_mobile', 'national_address'].includes(k) ? 'ltr' : null });
        inp.dataset.k = k;
      }
      const grid = h('div', { class: 'ux-form-g' }, FIELD_LABELS.map(([k, l]) => h('label', null, h('span', null, l + (d.src[k] ? '  (' + d.src[k] + ')' : '  — لم يُقرأ')), fieldInputs[k])));
      const dupBox = dups.length ? h('div', { class: 'note', style: 'background:#fbf6ea;border:1px solid #eadfbf;border-radius:10px;padding:8px 12px' }, h('b', null, 'يوجد ملف بنفس العميل:'), dups.map(x => h('div', null, h('a', { href: '#contracts-' + x.c.id }, x.c.trade_name || x.c.id), ' — ' + x.why))) : null;
      const go = h('button', { class: 'btn primary', onclick: async () => {
        const fields = {}; for (const [k] of FIELD_LABELS) { const v = fieldInputs[k].value.trim(); if (v) fields[k] = v; }
        if (!fields.trade_name) { status.textContent = 'اكتب الاسم التجاري.'; return; }
        go.disabled = true; status.textContent = 'جاري إنشاء الملف ورفع الأوراق…';
        const r = await create(msg.value, fields, d.docs, m => { if (typeof m === 'string') status.textContent = m; }, pre && pre.exception ? { exception: true, inboxId: pre.inboxId, missing: pre.missing } : null);
        if (r.ok) { if (pre && pre.inboxId && typeof root.__inboxLink === 'function') { try { await root.__inboxLink(pre.inboxId, 'contracts/' + r.id); } catch (e) { /* الربط يعاد من «مهامي» */ } } toast('اتفتح ملف الجملة في المرحلة ١'); dlg.close(); location.hash = '#contracts-' + r.id; } else { go.disabled = false; status.textContent = 'تعذر إنشاء الملف، حاول مرة ثانية.'; }
      } }, icon('check'), 'افتح الملف');
      review.replaceChildren(h('h3', { style: 'margin:10px 0 4px' }, 'البيانات المستخرجة (راجعها وعدّلها)'), grid, h('h3', { style: 'margin:10px 0 4px' }, 'الأوراق (رتّبها وغيّر نوعها)'), typeof root.__paperList === 'function' ? root.__paperList(d.docs, [...REQUIRED, 'هوية المفوض الأول', 'هوية المفوض الثاني', 'هوية الكفيل الضامن', 'عقد التأسيس', 'سند لأمر أو ضمان', 'نموذج الاعتماد الداخلي'], refreshMissing) : h('div', { class: 'tw', style: 'overflow-x:auto' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'الملف'), h('th', null, 'نوع الورقة'))), h('tbody', null, typeSel))), miss, dupBox, h('div', { class: 'row', style: 'margin-top:8px' }, go));
    };
    const readBtn = h('button', { class: 'btn primary', onclick: async () => {
      if (state.busy) return; if (!state.files.length && !msg.value.trim()) { status.textContent = 'ألصق الرسالة أو اختر الملفات.'; return; }
      state.busy = true; readBtn.disabled = true; state.read = [];
      try {
        for (let i = 0; i < state.files.length; i++) {
          const f = state.files[i]; status.textContent = `قراءة ${i + 1} من ${state.files.length}: ${f.name}…`;
          let pages = []; try { pages = await pageTexts(f, s => { status.textContent = `قراءة ${i + 1} من ${state.files.length}: ${f.name} (${s}، قد تأخذ دقيقة)…`; }); } catch (e) { pages = []; }
          state.read.push({ file: f, pages });
        }
        status.textContent = ''; paintReview();
      } finally { state.busy = false; readBtn.disabled = false; }
    } }, icon('sparkles'), 'اقرأ الطلب');
    const body = h('div', null, h('p', { class: 'small muted' }, 'ألصق رسالة واتساب وأسقط كل الأوراق. القراءة داخل متصفحك، وما تُرفع الأوراق إلا بعد ما تضغط «افتح الملف».'), msg, drop, h('div', { class: 'row' }, readBtn), status, review);
    const dlg = uxModal('استقبال طلب جملة', body, [h('button', { class: 'btn ghost', onclick: () => dlg.close() }, 'إغلاق')]);
    if (pre) {
      if (pre.message) msg.value = pre.message;
      if (pre.files && pre.files.length) { state.files = [...pre.files]; paintList(); }
      if (state.files.length || msg.value.trim()) setTimeout(() => readBtn.click(), 50);
    }
  }

  function route() { if (location.hash === '#reception') { location.hash = '#contracts'; setTimeout(open, 150); } }
  root.addEventListener('hashchange', route);
  setTimeout(route, 1500);
  root.WholesaleReception = { draft, create, missingDocs, duplicates, open, TYPE_CAT, REQUIRED };
})(window);
