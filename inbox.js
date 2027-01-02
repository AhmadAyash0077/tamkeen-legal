/* «مهامي»: طلبات تصل بالبريد (سمارت اتش ار + طلبات التنفيذ من الإدارة) تظهر لمالك النظام فقط.
   البيانات في جدول inbox_tasks على Supabase، والقراءة والتعديل عبر دوال RPC تتحقق من دور المالك في الخادم.
   لا يوجد هنا أي مفتاح أو صلاحية لقراءة البريد؛ مزامنة البريد تتم خارج المتصفح. */
(() => {
  const KIND = {
    execution: ['طلب تنفيذ', '#ff9f0a', 'executions'],
    investigation: ['تحقيق / إفادة', '#0a84ff', 'investigations'],
    attest: ['تصديق غرفة', '#64d2ff', null],
    hr: ['طلب موارد بشرية', '#8e8e93', null],
    wholesale: ['طلب جملة', '#30d158', 'contracts'],
    bond_update: ['تحديث سند', '#ff8a6b', 'contracts'],
    file_update: ['تحديث ملف', '#7ce6c0', 'contracts'],
    attest_doc: ['ورقة تصديق', '#5fe3c0', 'contracts'],
  };
  const WH_KINDS = ['wholesale', 'bond_update', 'file_update', 'attest_doc'];
  // يجمع الأوراق (PDF وصور) في ملف PDF واحد بنفس الترتيب
  const MERGED_CAT = 'أوراق العميل مجمّعة';
  window.__whMergePdf = async function (files, title, fname) {
    const ok = files.filter(f => /pdf$/i.test(f.type || '') || /\.pdf$/i.test(f.name) || /^image\//.test(f.type || ''));
    if (ok.length < 2 || typeof libLoad !== 'function' || typeof LIB === 'undefined' || !LIB.pdflib) return null;
    await libLoad(LIB.pdflib);
    const { PDFDocument } = window.PDFLib; const out = await PDFDocument.create();
    const toJpeg = async f => { const bmp = await createImageBitmap(f); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.88)); return new Uint8Array(await b.arrayBuffer()); };
    let pages = 0;
    for (const f of ok) {
      try {
        const buf = new Uint8Array(await f.arrayBuffer());
        if (/pdf$/i.test(f.type || '') || /\.pdf$/i.test(f.name)) {
          const src = await PDFDocument.load(buf, { ignoreEncryption: true });
          const cp = await out.copyPages(src, src.getPageIndices()); cp.forEach(pg => out.addPage(pg)); pages += cp.length;
        } else {
          const img = /png$/i.test(f.type) ? await out.embedPng(buf) : /jpe?g$/i.test(f.type) ? await out.embedJpg(buf) : await out.embedJpg(await toJpeg(f));
          const W = 595, H = 842, m = 28, k = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height, 1.5);
          const w = img.width * k, hh = img.height * k; const pg = out.addPage([W, H]); pg.drawImage(img, { x: (W - w) / 2, y: (H - hh) / 2, width: w, height: hh }); pages++;
        }
      } catch (e) { /* ورقة ما انقرأت تبقى منفصلة فقط */ }
    }
    if (!pages) return null;
    const bytes = await out.save();
    const name = fname || ('أوراق العميل كاملة' + (title ? ' — ' + String(title).replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60) : '') + '.pdf');
    return new File([bytes], name, { type: 'application/pdf' });
  };
  window.__whMergedCat = MERGED_CAT;

  // تصنيف أوراق تحديث السند حسب اسم الخانة في صفحة الرابط
  const DOC_CATS = [['السند الجديد', null], ['السجل التجاري', 'السجل التجاري'], ['هوية المسؤول', 'الهوية الوطنية للشخص المسؤول'], ['رخصة بلدي', 'رخصة النشاط التجاري (بلدي)'],
    ['شهادة الضريبة', 'شهادة ضريبة القيمة المضافة'], ['العنوان الوطني', 'إثبات العنوان الوطني'], ['صورة المحل', 'صورة المحل'], ['عقد التأسيس', 'عقد التأسيس'], ['هوية الكفيل الضامن', 'هوية الكفيل الضامن']];
  const bondCat = name => { const m = DOC_CATS.find(([p]) => String(name).startsWith(p)); if (!m) return ''; return m[1] === null ? (typeof BOND_CAT !== 'undefined' ? BOND_CAT : 'سند لأمر أو ضمان') : m[1]; };
  const toFiles = fs => fs.filter(f => f.b64).map(f => { const bin = atob(f.b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], f.name, { type: f.mime || '' }); });
  const money = n => Number(n || 0).toLocaleString('en-US') + ' ر.س';
  const metaLines = r => { const m = r.meta || {}; const g = m.guarantor; const x = m.exec; if (x) return [r.ref_no ? 'كود العميل: ' + r.ref_no : '', x.unpaid ? 'ما اتسدد: ' + money(x.unpaid) : '', x.bond_value ? 'قيمة السند: ' + money(x.bond_value) : '', x.applicant ? 'مقدم الطلب: ' + x.applicant : '', x.reason ? 'السبب: ' + x.reason : '', x.rep ? 'المندوب: ' + x.rep + (x.rep_mobile ? ' — ' + x.rep_mobile : '') : '', x.last ? 'آخر حركة: ' + x.last : '', m.bond_kind && BOND_TXT[m.bond_kind] ? BOND_TXT[m.bond_kind].replace(/^🧾 /, '') : '', Array.isArray(m.missing) && m.missing.length ? 'ناقص وقت الإرسال: ' + m.missing.join('، ') : ''].filter(Boolean); return [m.entity ? 'نوع المنشأة: ' + m.entity : '', m.amount ? 'مبلغ السند: ' + money(m.amount) : '', g ? 'الكفيل الضامن: ' + [g.name, g.nat, g.id, g.mobile].filter(Boolean).join(' / ') : '', m.exception ? '⚠️ عليه استثناء — بانتظار التعميد' : '', m.exception && Array.isArray(m.missing) && m.missing.length ? 'أوراق ناقصة تحت الاستثناء: ' + m.missing.join('، ') : ''].filter(Boolean); };
  // يسجّل على ملف العميل إنه عليه استثناء بانتظار التعميد
  async function markException(r, cid) {
    if (!(r.meta || {}).exception || !cid || typeof rec !== 'function') return;
    const f = rec('contracts', cid); if (!f || (f.whException && f.whException.approvedAt)) return;
    try { await writeDoc('contracts', cid, { whException: { since: todayISO(), inbox: r.id, missing: (r.meta.missing || []).slice(0, 12) } }, f.rev, { force: true }); audit('ملف عليه استثناء من قسم الجملة — بانتظار التعميد', 'contracts', cid, f.trade_name || ''); } catch (e) { /* يعاد من الملف */ }
  }
  // يرفع أوراق الطلب لملف العميل ويربط المهمة بالملف
  async function attachToContract(r, category, after, msg) {
    const cid = (r.meta || {}).contract_id;
    if (!cid || !/^[\w-]+$/.test(cid)) { msg.textContent = 'الملف غير معروف'; return false; }
    if (typeof uploadFiles !== 'function' || typeof rec !== 'function' || !rec('contracts', cid)) { msg.textContent = 'الملف غير موجود في البرنامج'; return false; }
    const fs = filesCache[r.id] || (filesCache[r.id] = await cloud().inboxFiles(r.id) || []);
    const files = toFiles(fs); if (!files.length) { msg.textContent = 'ما فيه أوراق'; return false; }
    let bad = false;
    if (typeof category === 'function' && typeof window.__paperSort === 'function') {
      // ترتيب الأوراق قبل الحفظ: نوع كل ورقة وترتيبها، ونفس النوع ينجمع في ملف واحد
      const c0 = rec('contracts', cid); const cats = [...new Set([...(typeof paperItems === 'function' && c0 ? paperItems(c0) : []), typeof BOND_CAT !== 'undefined' ? BOND_CAT : 'سند لأمر أو ضمان', 'هوية الكفيل الضامن', 'عقد التأسيس'])];
      msg.textContent = 'رتّب الأوراق في النافذة…';
      const list = await window.__paperSort(files, { title: 'رتّب أوراق «' + (r.party || '') + '»', cats, guess: n => category(n) || '', intro: 'هذي الأوراق اللي وصلت من قسم الجملة. غيّر نوع أي ورقة ورتّبها، وبعدها تنحفظ في ملف العميل.' });
      if (!list) { msg.textContent = 'ما اتحفظ شي.'; return false; }
      const ok = await window.__paperUpload(list, ['contracts:' + cid], (t, k) => { msg.textContent = typeof t === 'string' ? t : msg.textContent; if (k === 'bad') bad = true; }, r.party);
      if (!ok || bad) return false;
    } else {
      const groups = new Map();
      for (const f of files) { const c = typeof category === 'function' ? category(f.name) : category; if (!groups.has(c)) groups.set(c, []); groups.get(c).push(f); }
      for (const [c, fl] of groups) await uploadFiles(fl, ['contracts:' + cid], (t, k) => { msg.textContent = t; if (k === 'bad') bad = true; }, c);
      if (bad) return false;
      if (typeof category === 'function') { try { const m = await window.__whMergePdf(files, r.party); if (m) await uploadFiles([m], ['contracts:' + cid], t => { msg.textContent = t; }, MERGED_CAT); } catch (e) { /* الجمع اختياري */ } }
    }
    if (after) { const ok = await after(cid); if (!ok) { msg.textContent = 'اترفعت الأوراق لكن تعذر تحديث الملف'; return false; } }
    await window.__inboxLink(r.id, 'contracts/' + cid);
    return cid;
  }
  const STATUS = { new: 'جديد', done: 'تم', converted: 'تم التحويل' };
  const cloud = () => window.__CLOUD && window.__CLOUD.inboxList ? window.__CLOUD : null;
  let cache = [];
  let redrawOpen = null;
  const filesCache = {};
  const LK = 'tl_inbox_unlinked';
  const getUnlinked = () => { try { return JSON.parse(localStorage.getItem(LK) || '{}') || {}; } catch (e) { return {}; } };
  const setUnlinked = o => { try { localStorage.setItem(LK, JSON.stringify(o)); } catch (e) {} };
  const kb = n => n ? (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB') : '';

  // سند العميل اللي حدده الخادم من ملفه (بالكود) ينربط بسجل التنفيذ
  async function linkBond(row, ref) {
    const m = (row && row.meta) || {}; const did = m.bond_doc; const key = String(ref || '').replace('/', ':');
    if (!did || !/^[\w-]+$/.test(did) || !/^executions:[\w-]+$/.test(key) || typeof rec !== 'function' || typeof writeDoc !== 'function') return false;
    const d = rec('docs', did); if (!d || d.deleted) return false;
    if ((d.links || []).includes(key)) return true;
    const res = await writeDoc('docs', did, { links: [...new Set([...(d.links || []), key])] }, d.rev, { force: true });
    if (res && res.ok) { try { audit('ربط سند العميل بطلب التنفيذ', 'executions', key.split(':')[1], d.name); } catch (x) {} return true; }
    return false;
  }
  const BOND_TXT = { image: '🧾 صورة السند: تنضم من ملف العميل', file: '🧾 السند: ما فيه صورة لحالها، فينضم ملف العميل الموقّع', none: '🧾 السند: ما لقيناه في ملف العميل' };
  const SIGNED_CAT = 'نموذج طلب التنفيذ الموقّع';
  // يربط المهمة بالسجل الذي أُنشئ منها؛ عند الفشل يحتفظ بالمرجع ليعيد المحاولة دون إنشاء سجل مكرر
  window.__inboxLink = async function (id, ref) {
    try {
      await window.__CLOUD.inboxSet(id, 'converted', ref);
      const u = getUnlinked(); delete u[id]; setUnlinked(u);
      const row = cache.find(x => x.id === id); if (row) row.converted_to = ref;
      // طلب تنفيذ من الرابط: أوراقه تنحفظ في السجل مباشرة، بدون تحميل على الجهاز
      if (row && row.kind === 'execution' && row.source === 'link' && /^executions\/[\w-]+$/.test(ref) && typeof uploadFiles === 'function') {
        try { const fs = filesCache[id] || (filesCache[id] = await window.__CLOUD.inboxFiles(id) || []); const files = toFiles(fs); if (files.length) await uploadFiles(files, [ref.replace('/', ':')], () => {}, 'أوراق طلب التنفيذ من قسم الجملة'); } catch (x) { /* الأوراق تبقى في المهمة */ }
        // صورة السند من ملف العميل نفسه: تنربط بطلب التنفيذ بدون نسخة ثانية
        try { await linkBond(row, ref); } catch (x) { /* يقدر يعيدها من زر «اربط السند» */ }
      }
      try { const q = typeof rec === 'function' ? rec('requests', id) : null; if (q && q.whInbox && /^contracts\//.test(ref)) { await writeDoc('requests', id, { whInbox: { ...q.whInbox, linked: ref } }, null, { force: true }); try { audit('ربط طلب قسم الجملة بملف العميل', 'requests', id, ref); } catch (x) {} } } catch (x) { /* الربط في الطلب اختياري */ }
      return true;
    } catch (e) {
      const u = getUnlinked(); u[id] = ref; setUnlinked(u);
      try { toast('حُفظ السجل لكن تعذر ربطه بالمهمة. افتح «مهامي» واضغط «أعد ربط السجل».'); } catch (x) {}
      return false;
    }
  };
  // إلغاء نية التحويل عند مغادرة صفحة الإنشاء
  window.addEventListener('hashchange', () => { if (!/^#new-/.test(location.hash)) S.inboxPending = null; });

  // كل طلب جديد من رابط الجملة ينضاف في «الطلبات القانونية» بأوراقه (يتكرر بأمان: رقم الطلب نفس رقم المهمة)
  const REQ_KIND = { wholesale: 'فتح حساب جملة', bond_update: 'تحديث سند', file_update: 'تحديث ملف', attest_doc: 'تصديق غرفة' };
  let syncing = false;
  async function syncToRequests() {
    const c = cloud();
    if (syncing || !c || !S.me.isOwner || S.readOnly || typeof writeDoc !== 'function' || typeof uploadFiles !== 'function' || typeof rec !== 'function') return;
    syncing = true; let n = 0;
    try {
      for (const r of cache.filter(x => x.source === 'link' && x.status === 'new' && !x.converted_to && WH_KINDS.includes(x.kind) && /^[\w-]+$/.test(x.id))) {
        const id = r.id;
        if (!rec('requests', id)) {
          const lines = [r.summary, ...metaLines(r), r.ref_no ? (r.kind === 'bond_update' || r.kind === 'file_update' ? 'كود العميل: ' : r.kind === 'attest_doc' ? 'رقم الملف: ' : 'السجل التجاري: ') + r.ref_no : '', 'المرسل: ' + (r.sender || '')].filter(Boolean);
          const res = await writeDoc('requests', id, { title: r.subject, dept: 'قسم الجملة', requester: String(r.sender || '').split(' — ')[0], kind: REQ_KIND[r.kind], priority: 'عادية', status: 'مقدم',
            details: lines.join('\n'), whInbox: { id: r.id, kind: r.kind, meta: r.meta || {}, party: r.party || '', ref: r.ref_no || '' } }, null, { create: true });
          if (!res || !res.ok) continue;
          try { const fs = filesCache[r.id] || (filesCache[r.id] = await c.inboxFiles(r.id) || []); const files = toFiles(fs); if (files.length) await uploadFiles(files, ['requests:' + id], () => {}, 'أوراق من قسم الجملة'); } catch (e) { /* الأوراق تبقى في المهمة */ }
          try { audit('طلب وارد من رابط قسم الجملة', 'requests', id, r.subject); } catch (e) {}
          n++;
        }
        await c.inboxSet(r.id, 'converted', 'requests/' + id); r.status = 'converted'; r.converted_to = 'requests/' + id;
      }
    } catch (e) { /* يعيد المحاولة في التحديث الجاي */ } finally { syncing = false; }
    if (n) { try { toast(n === 1 ? 'وصل طلب جديد من قسم الجملة في «الطلبات القانونية»' : n + ' طلبات جديدة من قسم الجملة في «الطلبات القانونية»'); } catch (e) {} }
  }
  window.__whSync = syncToRequests;
  window.__whRow = id => cache.find(x => x.id === id) || null;
  window.__whActs = (r, msg, after) => whActs(r, msg, after);

  function setBadge(rows) {
    window.__inboxNew = rows.filter(r => r.status === 'new').length;
    try { if (typeof renderNav === 'function') renderNav(); } catch (e) {}
  }
  async function load() {
    const c = cloud();
    if (!c || !S.me.isOwner) return [];
    cache = await c.inboxList();
    await syncToRequests();
    setBadge(cache);
    if (redrawOpen) { try { redrawOpen(); } catch (e) {} }
    try { contractsBanner(); } catch (e) {}
    return cache;
  }
  const fmt = iso => {
    if (!iso) return '';
    try { return new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' }).format(new Date(iso)); } catch (e) { return String(iso).slice(0, 10); }
  };

  function convertPrefill(r) {
    if (r.kind === 'execution' && r.source === 'link' && (r.meta || {}).exec) {
      const x = r.meta.exec;
      return {
        mod: 'executions', inboxId: r.id,
        data: {
          respondent: (r.party || '').trim(), applicant: 'شركة تمكين', branch: x.branch ? 'جملة ' + x.branch : 'مبيعات الجملة',
          claimAmount: x.unpaid || '', remaining: x.unpaid || '', currency: 'ريال سعودي', startDate: x.start || '', rep: x.rep || '',
          notes: ['طلب تنفيذ من رابط قسم الجملة — ' + String(r.sender || '').split(' — ')[0] + ' — ' + fmt(r.received_at), 'كود العميل: ' + (r.ref_no || ''),
            x.reason ? 'سبب رفع الطلب: ' + x.reason : '', x.last ? 'تاريخ آخر حركة: ' + x.last : '', x.bond_value ? 'قيمة السند التنفيذي: ' + money(x.bond_value) : '',
            x.rep_mobile ? 'جوال المندوب: ' + x.rep_mobile : '', 'الأوراق المرفوعة تنحفظ مع السجل تلقائيًا بعد الحفظ.'].filter(Boolean).join('\n'),
        },
      };
    }
    if (r.kind === 'execution') {
      const branch = r.branch ? `جملة ${r.branch} - ${r.branch}` : '';
      return {
        mod: 'executions', inboxId: r.id,
        data: {
          respondent: (r.party || '').trim(), applicant: 'شركة تمكين', branch,
          notes: [r.summary, 'المصدر: بريد ' + (r.sender || '') + ' — ' + fmt(r.received_at), 'ملف الدعوى مرفق في الإيميل: يُرفع مع السجل بعد الحفظ.'].filter(Boolean).join('\n'),
        },
      };
    }
    if (r.kind === 'investigation') {
      return { mod: 'investigations', inboxId: r.id, data: { title: r.subject, ref: r.ref_no || '', opened: todayISO() } };
    }
    return null;
  }

  // أزرار طلبات قسم الجملة: تستخدمها بطاقة «مهامي» وصفحة الطلب في «الطلبات القانونية»
  function whActs(r, msg, after) {
    const out = [];
    const canAct = r.status !== 'done' && !String(r.converted_to || '').startsWith('contracts/');
    if (r.kind === 'wholesale' && canAct) {
      out.push(h('button', { class: 'btn primary sm', onclick: async ev => {
        if (!window.WholesaleReception) { msg.textContent = 'استقبال طلب الجملة غير متاح'; return; }
        ev.target.disabled = true; msg.textContent = 'جارٍ تجهيز الأوراق…';
        try {
          const fs = filesCache[r.id] || (filesCache[r.id] = await cloud().inboxFiles(r.id) || []);
          const files = toFiles(fs);
          const note = [r.summary, ...metaLines(r), 'المرسل: ' + (r.sender || '') + ' — ' + fmt(r.received_at), r.ref_no ? 'السجل التجاري: ' + r.ref_no : '', 'اسم المنشأة: ' + (r.party || '')].filter(Boolean).join('\n');
          msg.textContent = ''; ev.target.disabled = false;
          window.WholesaleReception.open({ message: note, files, inboxId: r.id, exception: !!(r.meta || {}).exception, missing: (r.meta || {}).missing || [] });
        } catch (e) { msg.textContent = 'تعذر تحميل الأوراق، أعد المحاولة'; ev.target.disabled = false; }
      } }, '📦 افتح ملف جملة'));
    }
    if (r.kind === 'bond_update' && canAct) {
      out.push(h('button', { class: 'btn primary sm', onclick: async ev => {
        ev.target.disabled = true; msg.textContent = 'جارٍ رفع الأوراق للملف…';
        try { const cid = await attachToContract(r, bondCat, null, msg); if (cid) { await markException(r, cid); toast('اتحفظت الأوراق في الملف. أضف السند من «تحديث سند فقط»'); location.hash = '#contracts-' + cid; } else ev.target.disabled = false; }
        catch (e) { msg.textContent = 'تعذر الرفع، أعد المحاولة'; ev.target.disabled = false; }
      } }, '📎 أضف الأوراق للملف وافتحه'));
    }
    if (r.kind === 'file_update' && canAct) {
      out.push(h('button', { class: 'btn primary sm', onclick: async ev => {
        ev.target.disabled = true; msg.textContent = 'جارٍ رفع الأوراق للملف…';
        try { const cid = await attachToContract(r, bondCat, null, msg); if (cid) { toast('اتحفظت الأوراق الجديدة في ملف العميل'); location.hash = '#contracts-' + cid; } else ev.target.disabled = false; }
        catch (e) { msg.textContent = 'تعذر الرفع، أعد المحاولة'; ev.target.disabled = false; }
      } }, '📎 أضف الأوراق الجديدة للملف'));
    }
    if (r.kind === 'attest_doc' && canAct) {
      out.push(h('button', { class: 'btn primary sm', onclick: async ev => {
        ev.target.disabled = true; msg.textContent = 'جارٍ رفع ورقة التصديق…';
        try {
          const cid = await attachToContract(r, 'تصديق الغرفة', async id => {
            const f = rec('contracts', id); const st = { ...(f.stages || {}) }; if (st.chamberAt) return true;
            st.chamberAt = todayISO(); st.chamberBy = S.me.id;
            const w = await writeDoc('contracts', id, { stages: st }, f.rev, { force: true });
            if (w && w.ok) { try { audit('تأكيد مرحلة: تصديق الغرفة التجارية (من رابط الجملة)', 'contracts', id, st.chamberAt); } catch (x) {} return true; } return false;
          }, msg);
          if (cid) { toast('اتحفظت ورقة التصديق في الملف وانقفلت خطوة التصديق'); await after(); } else ev.target.disabled = false;
        } catch (e) { msg.textContent = 'تعذر الرفع، أعد المحاولة'; ev.target.disabled = false; }
      } }, '🏛️ أضف للملف واقفل التصديق'));
    }
    if (['bond_update', 'file_update', 'attest_doc'].includes(r.kind) && r.status === 'new' && (r.meta || {}).contract_id && /^[\w-]+$/.test(r.meta.contract_id)) {
      out.push(h('a', { class: 'btn sm', href: '#contracts-' + r.meta.contract_id }, 'فتح الملف'));
    }
    // كشوفات حساب في إيميل: توزّع على ملفات العملاء حسب الكود، بدون تحميل على الجهاز
    if (canAct && r.source !== 'link' && /كشف|كشوف|[إا]لغاء\s*سند/.test((r.subject || '') + ' ' + (r.summary || '')) && typeof window.uxStmtOpen === 'function' && window.__CLOUD && window.__CLOUD.inboxFiles) {
      out.push(h('button', { class: 'btn sm', onclick: async ev => {
        ev.target.disabled = true; msg.textContent = 'جارٍ تجهيز المرفقات…';
        try {
          const fs = filesCache[r.id] || (filesCache[r.id] = await cloud().inboxFiles(r.id) || []);
          const pdfs = toFiles(fs).filter(f => /\.pdf$/i.test(f.name));
          if (!pdfs.length) { msg.textContent = 'ما فيه ملفات PDF في الإيميل'; ev.target.disabled = false; return; }
          msg.textContent = ''; window.uxStmtOpen(pdfs);
        } catch (e) { msg.textContent = 'تعذر فتح المرفقات'; }
        ev.target.disabled = false;
      } }, '📑 وزّع الكشوفات على ملفاتها'));
    }
    return out;
  }

  function card(r, redraw) {
    const k = KIND[r.kind] || KIND.hr;
    const msg = h('span', { class: 'small', role: 'status' });
    const act = [];
    const unl = r.status === 'new' ? getUnlinked()[r.id] : null;
    const pre = r.status === 'new' && !unl ? convertPrefill(r) : null;
    if (unl) {
      act.push(h('button', { class: 'btn primary sm', onclick: async ev => { ev.target.disabled = true; const ok = await window.__inboxLink(r.id, unl); if (ok) { await load(); redraw(); } else { msg.textContent = 'تعذر الربط، أعد المحاولة'; ev.target.disabled = false; } } }, '🔗 أعد ربط السجل'));
    }
    if (!unl) act.push(...whActs(r, msg, async () => { await load(); redraw(); }));
    if (pre) {
      act.push(h('button', { class: 'btn primary sm', onclick: () => { S.prefill = pre; location.hash = 'new-' + pre.mod; } },
        r.kind === 'execution' ? '⚖️ حوّل لطلب تنفيذ' : '🔍 حوّل لمنظومة التحقيقات'));
    }
    if (r.status === 'converted' && r.converted_to) {
      const [m, id] = String(r.converted_to).split('/');
      if (m && id && /^[\w-]+$/.test(m) && /^[\w-]+$/.test(id)) act.push(h('a', { class: 'btn sm', href: '#' + m + '-' + id }, 'فتح السجل'));
    }
    if (r.status !== 'done') {
      act.push(h('button', { class: 'btn sm', onclick: async ev => { ev.target.disabled = true; try { await cloud().inboxSet(r.id, 'done'); await load(); redraw(); } catch (e) { msg.textContent = 'تعذر الحفظ'; ev.target.disabled = false; } } }, '✓ تم'));
    } else {
      act.push(h('button', { class: 'btn sm ghost', onclick: async ev => { ev.target.disabled = true; try { await cloud().inboxSet(r.id, 'new'); await load(); redraw(); } catch (e) { msg.textContent = 'تعذر الحفظ'; ev.target.disabled = false; } } }, 'إعادة فتح'));
    }
    if (r.folder_id && /^\d+$/.test(String(r.folder_id)) && /^\d+$/.test(String(r.id))) {
      act.unshift(h('a', { class: 'btn sm', target: '_blank', rel: 'noopener noreferrer', href: 'https://mail.zoho.com/zm/#mail/folder/' + r.folder_id + '/' + r.id }, '📧 فتح الإيميل (تحميل الملفات)'));
    }
    if (r.kind === 'execution' && (r.meta || {}).exec && window.__execForm) {
      act.push(h('button', { class: 'btn sm', onclick: () => {
        const conv = String(r.converted_to || ''); const e = /^executions\//.test(conv) && typeof rec === 'function' ? rec('executions', conv.split('/')[1]) : null;
        window.__execForm.open({ ...r.meta.exec, signers: (typeof S !== 'undefined' && S.settings && S.settings.execSigners) || [], trade: r.party, code: r.ref_no, requester: r.meta.exec.applicant || String(r.sender || '').split(' — ')[0], created: r.received_at, ref: String(r.id).slice(-6),
          req_no: e && e.reqNo || '', filed: e && e.filed || '' });
      } }, '🖨️ نموذج الطلب'));
      // النموذج بعد التوقيع يرفعه القانوني هنا، وينحفظ في سجل طلب التنفيذ
      const conv = String(r.converted_to || '');
      if (/^executions\/[\w-]+$/.test(conv) && typeof uploadFiles === 'function' && !(typeof S !== 'undefined' && S.readOnly)) {
        const key = conv.replace('/', ':');
        const has = () => typeof recs === 'function' && recs('docs').some(d => !d.deleted && d.category === SIGNED_CAT && (d.links || []).includes(key));
        const inp = h('input', { type: 'file', accept: 'application/pdf,image/*', multiple: true, hidden: true });
        const up = h('button', { class: 'btn sm' + (has() ? ' ghost' : ' primary'), onclick: () => inp.click() }, has() ? '✓ النموذج الموقّع مرفوع (أضف نسخة)' : '✍️ ارفع النموذج الموقّع');
        inp.addEventListener('change', async () => {
          const fs = [...inp.files]; inp.value = ''; if (!fs.length) return;
          up.disabled = true; msg.textContent = 'أرفع النموذج الموقّع…';
          try { await uploadFiles(fs, [key], () => {}, SIGNED_CAT); msg.textContent = '✓ اتحفظ النموذج الموقّع في سجل طلب التنفيذ'; up.textContent = '✓ النموذج الموقّع مرفوع (أضف نسخة)'; up.className = 'btn sm ghost'; }
          catch (e) { msg.textContent = 'تعذر رفع النموذج، جرّب مرة ثانية'; }
          up.disabled = false;
        });
        act.push(up, inp);
        const m = r.meta || {};
        if (m.bond_doc && typeof rec === 'function') {
          const d = rec('docs', m.bond_doc);
          if (d && !d.deleted && !(d.links || []).includes(key)) act.push(h('button', { class: 'btn sm', onclick: async ev => { ev.target.disabled = true; const ok = await linkBond(r, conv); msg.textContent = ok ? '✓ اتربط السند بطلب التنفيذ' : 'تعذر ربط السند'; if (!ok) ev.target.disabled = false; else ev.target.remove(); } }, '🧾 اربط السند'));
        }
      }
    }
    if (r.source !== 'link') act.push(h('button', { class: 'btn sm ghost', title: 'ينسخ عنوان الرسالة لتبحث عنه في بريدك', onclick: async () => { try { await navigator.clipboard.writeText(r.subject); msg.textContent = 'نُسخ عنوان الإيميل، الصقه في بحث بريدك'; } catch (e) { msg.textContent = r.subject; } } }, 'نسخ عنوان الإيميل'));
    const filesBox = h('div', { class: 'small' });
    if ((r.kind === 'execution' || WH_KINDS.includes(r.kind)) && window.__CLOUD && window.__CLOUD.inboxFiles) {
      const paint = fs => {
        if (!fs || !fs.length) return;
        const wh = WH_KINDS.includes(r.kind);
        filesBox.replaceChildren(h('b', null, wh || r.source === 'link' ? 'الأوراق المرفوعة: ' : 'المرفقات في الإيميل: '),
          ...fs.map(f => h('div', { class: 'muted' }, '📎 ' + f.name + (f.size_bytes ? ' — ' + kb(f.size_bytes) : ''))),
          h('div', { class: 'muted' }, r.kind === 'execution' && r.source === 'link' ? 'اضغط «حوّل لطلب تنفيذ»، وبعد الحفظ تنحفظ الأوراق في السجل تلقائيًا.' : wh ? (r.kind === 'wholesale' ? 'اضغط «افتح ملف جملة» والبرنامج يقرأها ويعبي البيانات.' : r.kind === 'attest_doc' ? 'اضغط «أضف للملف واقفل التصديق» وتنحفظ في ملف العميل.' : r.kind === 'file_update' ? 'اضغط «أضف الأوراق الجديدة للملف» ورتّبها، وتنحفظ في ملف العميل.' : 'اضغط «أضف الأوراق للملف وافتحه»، وبعدها أضف السند من «تحديث سند فقط».') : 'اضغط «فتح الإيميل» لتحميلها، وارفعها مع السجل بعد الحفظ.'));
      };
      if (filesCache[r.id]) paint(filesCache[r.id]);
      else window.__CLOUD.inboxFiles(r.id).then(fs => { filesCache[r.id] = fs || []; paint(filesCache[r.id]); }).catch(() => {});
    }
    return h('div', { class: 'panel', style: `border-inline-start:4px solid ${k[1]}` },
      h('div', { class: 'row', style: 'justify-content:space-between;gap:8px;flex-wrap:wrap' },
        h('b', null, r.subject),
        h('span', { class: 'small muted' }, k[0] + ' • ' + (STATUS[r.status] || r.status))),
      r.party ? h('div', { class: 'small' }, 'الطرف: ' + r.party + (r.branch ? ' — فرع ' + r.branch : '')) : null,
      ...metaLines(r).map(t => h('div', { class: 'small' }, t)),
      r.summary ? h('div', { class: 'small muted' }, r.summary) : null,
      filesBox,
      h('div', { class: 'small muted' }, (r.source === 'link' ? 'من رابط الجملة — ' + (r.sender || '') : r.source === 'alaa' ? 'من الإدارة' : 'من سمارت اتش ار') + ' • ' + fmt(r.received_at)),
      h('div', { class: 'row', style: 'gap:8px;margin-top:8px;flex-wrap:wrap' }, ...act, msg));
  }

  /* رابط طلبات الجملة: المالك ينشئ رابطًا خاصًا لقسم الجملة، والرمز يُحفظ على هذا الجهاز فقط للنسخ لاحقًا */
  const LKEY = 'tl_wh_link_tokens';
  const getToks = () => { try { return JSON.parse(localStorage.getItem(LKEY) || '{}') || {}; } catch (e) { return {}; } };
  const setToks = o => { try { localStorage.setItem(LKEY, JSON.stringify(o)); } catch (e) {} };
  const linkUrl = t => new URL('wholesale-request.html', location.href.split('#')[0]).href + '#t=' + t;
  function linkPanel() {
    const box = h('div', { class: 'panel', style: 'border-inline-start:4px solid #30d158' });
    const c = cloud();
    if (!c || !c.whLinkList || !S.me.isOwner) return h('div');
    const msg = h('span', { class: 'small', role: 'status' });
    const copy = async t => { try { await navigator.clipboard.writeText(linkUrl(t)); msg.textContent = 'نُسخ الرابط، أرسله لقسم الجملة'; } catch (e) { msg.textContent = linkUrl(t); } };
    async function paint() {
      let links = [];
      try { links = await c.whLinkList(); } catch (e) { box.replaceChildren(h('b', null, '📦 رابط طلبات الجملة'), h('div', { class: 'small muted' }, 'الرابط غير مفعّل بعد في قاعدة البيانات.')); return; }
      const toks = getToks(); const act = links.filter(l => l.active);
      const rows = act.map(l => h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px' },
        h('span', { class: 'small' }, '🔗 ' + (l.label || 'رابط الجملة') + ' — ' + (l.last_used_at ? 'آخر طلب ' + fmt(l.last_used_at) : 'ما وصل منه طلب للحين')),
        toks[l.id] ? h('button', { class: 'btn sm primary', onclick: () => copy(toks[l.id]) }, 'نسخ الرابط') : h('span', { class: 'small muted' }, '(انشئ من جهاز ثاني، انسخه من هناك)'),
        h('button', { class: 'btn sm ghost', onclick: async ev => { if (!confirm('توقف هذا الرابط؟ ما يقدر أحد يرسل منه بعدها.')) return; ev.target.disabled = true; try { await c.whLinkRevoke(l.id); const o = getToks(); delete o[l.id]; setToks(o); msg.textContent = 'توقف الرابط'; paint(); } catch (e) { msg.textContent = 'تعذر الإيقاف'; ev.target.disabled = false; } } }, 'إيقاف')));
      const mk = h('button', { class: 'btn sm' + (act.length ? ' ghost' : ' primary'), onclick: async ev => {
        ev.target.disabled = true;
        try { const r = await c.whLinkCreate('قسم الجملة'); const o = getToks(); o[r.id] = r.token; setToks(o); await copy(r.token); paint(); } catch (e) { msg.textContent = 'تعذر إنشاء الرابط'; ev.target.disabled = false; }
      } }, act.length ? 'رابط جديد' : 'إنشاء الرابط');
      box.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between;gap:8px;flex-wrap:wrap' },
        h('b', null, '📦 رابط طلبات الجملة'), mk),
        h('div', { class: 'small muted' }, 'قسم الجملة يفتحه من الجوال، يكتب بيانات المنشأة ويرفع الأوراق، والطلب يوصل هنا. الرابط يستقبل فقط وما يعرض أي بيانات.'),
        ...rows, msg);
    }
    paint();
    return box;
  }

  // إشعار الجوال لطلبات قسم الجملة
  const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, ch => ch.charCodeAt(0)); };
  const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  async function pushReg() { return navigator.serviceWorker.register('sw.js', { scope: './' }); }
  function pushPanel() {
    const c = cloud();
    const box = h('div', { class: 'panel', style: 'border-inline-start:4px solid #0a84ff' });
    if (!c || !c.pushSave || !S.me.isOwner) return h('div');
    const msg = h('span', { class: 'small', role: 'status' });
    const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    async function paint() {
      let sub = null, saved = false;
      if (ok) { try { const r = await navigator.serviceWorker.getRegistration('./'); sub = r ? await r.pushManager.getSubscription() : null; } catch (e) {} }
      if (sub) { try { await c.pushSave(sub.toJSON(), (navigator.userAgent || '').slice(0, 200)); saved = true; } catch (e) { saved = false; } }
      const head = h('b', null, '🔔 إشعار الجوال لطلبات قسم الجملة');
      let body, btns = [];
      if (!ok && isIOS() && !standalone()) {
        body = h('div', { class: 'small muted' }, 'في الآيفون: افتح البرنامج من Safari، اضغط زر المشاركة ثم «إضافة إلى الشاشة الرئيسية»، وافتحه من الأيقونة وارجع هنا.');
      } else if (!ok) {
        body = h('div', { class: 'small muted' }, 'هذا المتصفح ما يدعم الإشعارات. جرّب Safari في الآيفون أو Chrome.');
      } else if (Notification.permission === 'denied') {
        body = h('div', { class: 'small muted' }, 'الإشعارات مقفلة لهذا البرنامج. افتح إعدادات الجوال ← الإشعارات ← القانونية، وفعّلها.');
      } else if (sub && saved) {
        body = h('div', { class: 'small' }, '✅ مفعّل على هذا الجهاز. أي طلب جديد من الرابط يوصلك فورًا.');
        btns = [
          h('button', { class: 'btn sm', onclick: async ev => { ev.target.disabled = true; try { await c.pushTest(); msg.textContent = 'أرسلت إشعار تجربة، يوصلك خلال ثواني'; } catch (e) { msg.textContent = 'تعذر إرسال التجربة'; } ev.target.disabled = false; } }, 'جرّب إشعار'),
          h('button', { class: 'btn sm ghost', onclick: async ev => { ev.target.disabled = true; try { await c.pushDelete(sub.endpoint); await sub.unsubscribe(); } catch (e) {} paint(); } }, 'إيقاف')
        ];
      } else {
        body = h('div', { class: 'small muted' }, sub ? 'ما اتحفظ التفعيل على هذا الجهاز، اضغط «فعّل الإشعار» مرة ثانية.' : 'فعّلها مرة وحدة على جوالك، وكل طلب يرسله قسم الجملة يوصلك إشعار.');
        btns = [h('button', { class: 'btn sm primary', onclick: async ev => {
          ev.target.disabled = true; msg.textContent = '';
          try {
            const perm = await Notification.requestPermission();
            if (perm !== 'granted') { msg.textContent = 'ما تم السماح بالإشعارات'; ev.target.disabled = false; return; }
            const key = await c.pushKey(); if (!key) throw new Error('nokey');
            const reg = await pushReg(); await navigator.serviceWorker.ready;
            const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(key) });
            await c.pushSave(s.toJSON(), (navigator.userAgent || '').slice(0, 200));
            try { audit('تفعيل إشعار الجوال لطلبات قسم الجملة', 'inbox', 'push', ''); } catch (e) {}
            msg.textContent = 'تم التفعيل ✓'; paint();
          } catch (e) { msg.textContent = 'تعذر التفعيل، جرّب مرة ثانية'; ev.target.disabled = false; }
        } }, 'فعّل الإشعار')];
      }
      box.replaceChildren(h('div', { class: 'row', style: 'justify-content:space-between;gap:8px;flex-wrap:wrap;align-items:center' }, head, h('div', { class: 'row', style: 'gap:6px' }, ...btns)), body, msg);
    }
    paint();
    return box;
  }
  window.__pushPanel = pushPanel;

  // شريط في صفحة العقود إذا فيه طلبات جملة جديدة
  function contractsBanner() {
    if (!/^#contracts(~\w+)?$/.test(location.hash) || !S.me.isOwner) return;
    const n = (typeof recs === 'function' ? recs('requests') : []).filter(q => q.whInbox && !q.whInbox.linked && !['مغلق', 'مرفوض', 'ملغى'].includes(q.status)).length;
    const v = document.getElementById('view'); if (!v) return;
    const old = v.querySelector('.wh-inbound'); if (old) old.remove();
    if (!n) return;
    const head = v.querySelector('.page-head');
    const b = h('a', { class: 'panel wh-inbound', href: '#requests', style: 'display:flex;gap:10px;align-items:center;border-inline-start:4px solid #30d158;text-decoration:none;color:inherit;margin:8px 0' },
      h('b', null, '📥 طلبات واردة من قسم الجملة: ' + n), h('span', { class: 'small muted' }, 'طلبات جديدة وتحديث سندات وأوراق تصديق ←'));
    if (head && head.parentNode) head.after(b); else v.prepend(b);
  }
  window.addEventListener('hashchange', () => setTimeout(contractsBanner, 300));

  window.viewInbox = function () {
    const list = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
    const info = h('p', { class: 'small muted' });
    let filter = 'open';
    const filters = [['open', 'المفتوحة'], ['wholesale', 'قسم الجملة'], ['execution', 'طلبات التنفيذ'], ['investigation', 'التحقيقات'], ['all', 'الكل']];
    if (/~wholesale$/.test(location.hash)) filter = 'wholesale';
    const bar = h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' });
    function draw() {
      bar.replaceChildren(...filters.map(([k, l]) => h('button', { class: 'btn sm' + (k === filter ? ' primary' : ' ghost'), onclick: () => { filter = k; draw(); } }, l)));
      const rows = cache.filter(r => filter === 'all' ? true : filter === 'open' ? r.status === 'new' : filter === 'wholesale' ? WH_KINDS.includes(r.kind) : r.kind === filter);
      info.textContent = rows.length ? rows.length + ' طلب' : 'لا توجد طلبات هنا.';
      list.replaceChildren(...rows.map(r => card(r, draw)));
    }
    redrawOpen = () => { if (list.isConnected) draw(); else redrawOpen = null; };
    (async () => {
      try {
        if (!cloud() || !S.me.isOwner) { info.textContent = 'هذه الصفحة تعمل في النسخة السحابية بحساب مالك النظام فقط.'; return; }
        info.textContent = 'جارٍ التحميل…';
        await load();
        draw();
      } catch (e) { info.textContent = 'تعذر تحميل المهام. أعد المحاولة.'; }
    })();
    return {
      key: 'inbox',
      el: h('div', { style: 'display:flex;flex-direction:column;gap:14px' },
        pageHead('مهامي', 'طلبات تصلك بالبريد من سمارت اتش ار ومن الإدارة، وطلبات قسم الجملة من رابطهم. تتحدث تلقائيًا ولا يراها غيرك.'),
        linkPanel(), pushPanel(), bar, info, list),
    };
  };

  // عدّاد الشارة في القائمة الجانبية
  async function tick() { try { await load(); } catch (e) {} }
  setTimeout(tick, 4000);
  setInterval(tick, 5 * 60 * 1000);
})();
