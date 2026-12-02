/* «مهامي»: طلبات تصل بالبريد (سمارت اتش ار + طلبات التنفيذ من الإدارة) تظهر لمالك النظام فقط.
   البيانات في جدول inbox_tasks على Supabase، والقراءة والتعديل عبر دوال RPC تتحقق من دور المالك في الخادم.
   لا يوجد هنا أي مفتاح أو صلاحية لقراءة البريد؛ مزامنة البريد تتم خارج المتصفح. */
(() => {
  const KIND = {
    execution: ['طلب تنفيذ', '#ff9f0a', 'executions'],
    investigation: ['تحقيق / إفادة', '#0a84ff', 'investigations'],
    attest: ['تصديق غرفة', '#64d2ff', null],
    hr: ['طلب موارد بشرية', '#8e8e93', null],
  };
  const STATUS = { new: 'جديد', done: 'تم', converted: 'تم التحويل' };
  const cloud = () => window.__CLOUD && window.__CLOUD.inboxList ? window.__CLOUD : null;
  let cache = [];
  let redrawOpen = null;
  const filesCache = {};
  const LK = 'tl_inbox_unlinked';
  const getUnlinked = () => { try { return JSON.parse(localStorage.getItem(LK) || '{}') || {}; } catch (e) { return {}; } };
  const setUnlinked = o => { try { localStorage.setItem(LK, JSON.stringify(o)); } catch (e) {} };
  const kb = n => n ? (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB') : '';

  // يربط المهمة بالسجل الذي أُنشئ منها؛ عند الفشل يحتفظ بالمرجع ليعيد المحاولة دون إنشاء سجل مكرر
  window.__inboxLink = async function (id, ref) {
    try {
      await window.__CLOUD.inboxSet(id, 'converted', ref);
      const u = getUnlinked(); delete u[id]; setUnlinked(u);
      return true;
    } catch (e) {
      const u = getUnlinked(); u[id] = ref; setUnlinked(u);
      try { toast('حُفظ السجل لكن تعذر ربطه بالمهمة. افتح «مهامي» واضغط «أعد ربط السجل».'); } catch (x) {}
      return false;
    }
  };
  // إلغاء نية التحويل عند مغادرة صفحة الإنشاء
  window.addEventListener('hashchange', () => { if (!/^#new-/.test(location.hash)) S.inboxPending = null; });

  function setBadge(rows) {
    window.__inboxNew = rows.filter(r => r.status === 'new').length;
    try { if (typeof renderNav === 'function') renderNav(); } catch (e) {}
  }
  async function load() {
    const c = cloud();
    if (!c || !S.me.isOwner) return [];
    cache = await c.inboxList();
    setBadge(cache);
    if (redrawOpen) { try { redrawOpen(); } catch (e) {} }
    return cache;
  }
  const fmt = iso => {
    if (!iso) return '';
    try { return new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Riyadh' }).format(new Date(iso)); } catch (e) { return String(iso).slice(0, 10); }
  };

  function convertPrefill(r) {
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

  function card(r, redraw) {
    const k = KIND[r.kind] || KIND.hr;
    const msg = h('span', { class: 'small', role: 'status' });
    const act = [];
    const unl = r.status === 'new' ? getUnlinked()[r.id] : null;
    const pre = r.status === 'new' && !unl ? convertPrefill(r) : null;
    if (unl) {
      act.push(h('button', { class: 'btn primary sm', onclick: async ev => { ev.target.disabled = true; const ok = await window.__inboxLink(r.id, unl); if (ok) { await load(); redraw(); } else { msg.textContent = 'تعذر الربط، أعد المحاولة'; ev.target.disabled = false; } } }, '🔗 أعد ربط السجل'));
    }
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
    act.push(h('button', { class: 'btn sm ghost', title: 'ينسخ عنوان الرسالة لتبحث عنه في بريدك', onclick: async () => { try { await navigator.clipboard.writeText(r.subject); msg.textContent = 'نُسخ عنوان الإيميل، الصقه في بحث بريدك'; } catch (e) { msg.textContent = r.subject; } } }, 'نسخ عنوان الإيميل'));
    const filesBox = h('div', { class: 'small' });
    if (r.kind === 'execution' && window.__CLOUD && window.__CLOUD.inboxFiles) {
      const paint = fs => {
        if (!fs || !fs.length) return;
        filesBox.replaceChildren(h('b', null, 'المرفقات في الإيميل: '),
          ...fs.map(f => h('div', { class: 'muted' }, '📎 ' + f.name + (f.size_bytes ? ' — ' + kb(f.size_bytes) : ''))),
          h('div', { class: 'muted' }, 'اضغط «فتح الإيميل» لتحميلها، وارفعها مع السجل بعد الحفظ.'));
      };
      if (filesCache[r.id]) paint(filesCache[r.id]);
      else window.__CLOUD.inboxFiles(r.id).then(fs => { filesCache[r.id] = fs || []; paint(filesCache[r.id]); }).catch(() => {});
    }
    return h('div', { class: 'panel', style: `border-inline-start:4px solid ${k[1]}` },
      h('div', { class: 'row', style: 'justify-content:space-between;gap:8px;flex-wrap:wrap' },
        h('b', null, r.subject),
        h('span', { class: 'small muted' }, k[0] + ' • ' + (STATUS[r.status] || r.status))),
      r.party ? h('div', { class: 'small' }, 'الطرف: ' + r.party + (r.branch ? ' — فرع ' + r.branch : '')) : null,
      r.summary ? h('div', { class: 'small muted' }, r.summary) : null,
      filesBox,
      h('div', { class: 'small muted' }, (r.source === 'alaa' ? 'من الإدارة' : 'من سمارت اتش ار') + ' • ' + fmt(r.received_at)),
      h('div', { class: 'row', style: 'gap:8px;margin-top:8px;flex-wrap:wrap' }, ...act, msg));
  }

  window.viewInbox = function () {
    const list = h('div', { style: 'display:flex;flex-direction:column;gap:10px' });
    const info = h('p', { class: 'small muted' });
    let filter = 'open';
    const filters = [['open', 'المفتوحة'], ['execution', 'طلبات التنفيذ'], ['investigation', 'التحقيقات'], ['all', 'الكل']];
    const bar = h('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap' });
    function draw() {
      bar.replaceChildren(...filters.map(([k, l]) => h('button', { class: 'btn sm' + (k === filter ? ' primary' : ' ghost'), onclick: () => { filter = k; draw(); } }, l)));
      const rows = cache.filter(r => filter === 'all' ? true : filter === 'open' ? r.status === 'new' : r.kind === filter);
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
        pageHead('مهامي', 'طلبات تصلك بالبريد من سمارت اتش ار ومن الإدارة. تتحدث تلقائيًا ولا يراها غيرك.'),
        bar, info, list),
    };
  };

  // عدّاد الشارة في القائمة الجانبية
  async function tick() { try { await load(); } catch (e) {} }
  setTimeout(tick, 4000);
  setInterval(tick, 5 * 60 * 1000);
})();
