/* 🏢 حجز قاعة الاجتماعات: لوحة أعلى صفحة «مهامي» تجمع طلبات حجز القاعة الواصلة من سمارت اتش ار.
   تقرأ نفس بيانات «مهامي» (inbox_tasks) عبر دالة المالك الموجودة، ولا ترسل شيئًا لأحد.
   الموافقة نفسها تبقى في سمارت اتش ار؛ هنا عرض وتتبع فقط. في المعاينة تُستخدم بيانات وهمية. */
(() => {
  const isRoom = r => /قاعة الاجتماعات|Meeting Room/i.test(r.subject || '');
  const reqNo = r => ((r.subject || '').match(/(\d{4,})\s*$/) || [])[1] || r.ref_no || '';
  const dmy = iso => {
    if (!iso) return '';
    try {
      const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(new Date(iso));
      const g = t => (p.find(x => x.type === t) || {}).value || '';
      return g('day') + '-' + g('month') + '-' + g('year');
    } catch (e) { return String(iso).slice(0, 10); }
  };
  // يلتقط الموعد إذا كتبه الموظف في التفاصيل، مثل «من الساعه 10 صباحا الى الساعة 2»
  function timeOf(r) {
    const s = String(r.summary || '');
    const a = s.match(/من\s*(?:ال)?ساع[ةه]\s*(\d{1,2}(?:[:.]\d{2})?)\s*(صباح[اً]?|مساء[ًا]?|ظهر[اً]?)?/);
    const b = s.match(/(?:الى|إلى)\s*(?:ال)?ساع[ةه]\s*(\d{1,2}(?:[:.]\d{2})?)\s*(صباح[اً]?|مساء[ًا]?|ظهر[اً]?)?/);
    if (a) return 'من ' + a[1] + (a[2] ? ' ' + a[2] : '') + (b ? ' إلى ' + b[1] + (b[2] ? ' ' + b[2] : '') : '');
    const e = s.match(/(\d{1,2}:\d{2})\s*(AM|PM)/i);
    if (e) return e[1] + ' ' + (e[2].toUpperCase() === 'AM' ? 'صباحًا' : 'مساءً');
    return '';
  }
  const demoRows = () => {
    const t = Date.now(), d = n => new Date(t - n * 864e5).toISOString();
    return [
      { id: 'd1', subject: 'حجز قاعة الاجتماعات – الدور 1 - 90017', party: 'موظف تجريبي أ', status: 'new', received_at: d(0), summary: 'لعمل مقابلات شخصية لمرشحين' },
      { id: 'd2', subject: 'حجز قاعة الاجتماعات – الدور 1 - 89926', party: 'موظف تجريبي أ', status: 'done', received_at: d(2), summary: 'من الساعه 10 صباحا الى الساعة 2 لاجراء المقابلات' },
      { id: 'd3', subject: 'حجز قاعة الاجتماعات – الدور 1 - 89742', party: 'موظفة تجريبية ب', status: 'done', received_at: d(7), summary: '' },
      { id: 'd4', subject: 'حجز قاعة الاجتماعات – الدور 1 - 89567', party: 'موظف تجريبي أ', status: 'done', received_at: d(10), summary: '' },
      { id: 'd5', subject: 'حجز قاعة الاجتماعات – الدور 1 - 89482', party: 'موظف تجريبي ج', status: 'done', received_at: d(11), summary: '' },
    ];
  };
  const cloudOn = () => !!(window.__CLOUD && window.__CLOUD.inboxList && window.__CLOUD.active && window.__CLOUD.active());
  const isDemo = () => !!window.TL_DEMO && !cloudOn();
  async function rows() {
    if (isDemo()) return demoRows();
    const c = window.__CLOUD;
    if (!cloudOn() || typeof S === 'undefined' || !S.me || !S.me.isOwner) return null;
    return (await c.inboxList()).filter(isRoom);
  }

  function panel() {
    const body = h('div', { class: 'rb-body' }, h('div', { class: 'small muted' }, 'جارٍ التحميل…'));
    const box = h('section', { class: 'rb fx-panel' },
      h('div', { class: 'rb-h' },
        h('h2', null, '🏢 حجز قاعة الاجتماعات – الدور الأول'),
        h('span', { class: 'small muted' }, 'الموافقة من سمارت اتش ار، وهنا تشوف الطلبات في مكان واحد')),
      body);
    async function draw() {
      let all;
      try { all = await rows(); } catch (e) { body.replaceChildren(h('div', { class: 'small muted' }, 'تعذر تحميل طلبات القاعة.')); return; }
      if (!all) { box.remove(); return; }
      all.sort((a, b) => String(b.received_at).localeCompare(String(a.received_at)));
      const wait = all.filter(r => r.status === 'new');
      const ym = dmy(new Date().toISOString()).slice(3);
      const month = all.filter(r => dmy(r.received_at).slice(3) === ym).length;
      const cnt = {}; all.forEach(r => { if (r.party) cnt[r.party.trim()] = (cnt[r.party.trim()] || 0) + 1; });
      const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
      const chips = h('div', { class: 'rb-chips' },
        h('span', { class: 'rb-chip' + (wait.length ? ' hot' : '') }, '⏳ بانتظار موافقتك: ' + wait.length),
        h('span', { class: 'rb-chip' }, '📅 هذا الشهر: ' + month),
        top ? h('span', { class: 'rb-chip' }, '👤 أكثر من يطلب: ' + top[0] + ' (' + top[1] + ')') : null);
      const list = all.slice(0, 6).map(r => {
        const tm = timeOf(r);
        const msg = h('span', { class: 'small', role: 'status' });
        const act = [];
        if (r.folder_id && /^\d+$/.test(String(r.folder_id)) && /^\d+$/.test(String(r.id)))
          act.push(h('a', { class: 'btn sm', target: '_blank', rel: 'noopener noreferrer', href: 'https://mail.zoho.com/zm/#mail/folder/' + r.folder_id + '/' + r.id }, '📧 فتح الإيميل'));
        if (r.status === 'new' && !isDemo())
          act.push(h('button', { class: 'btn sm', onclick: async ev => { ev.target.disabled = true; try { await window.__CLOUD.inboxSet(r.id, 'done'); draw(); } catch (e) { msg.textContent = 'تعذر الحفظ'; ev.target.disabled = false; } } }, '✓ تم'));
        return h('div', { class: 'rb-row' + (r.status === 'new' ? ' new' : '') },
          h('div', { class: 'rb-main' },
            h('b', null, 'طلب ' + reqNo(r) + (r.party ? ' — ' + r.party : '')),
            h('div', { class: 'small ' + (tm ? '' : 'rb-warn') }, tm ? '🕙 ' + tm : '⚠️ الموعد غير مكتوب في الطلب، افتح الإيميل أو اسأل صاحبه'),
            h('div', { class: 'small muted' }, 'وصل ' + dmy(r.received_at))),
          h('span', { class: 'rb-st ' + (r.status === 'new' ? 'wait' : 'ok') }, r.status === 'new' ? 'بانتظارك' : 'تم'),
          act.length ? h('div', { class: 'rb-act' }, ...act, msg) : null);
      });
      body.replaceChildren(chips, all.length ? h('div', { class: 'rb-list' }, ...list) : h('div', { class: 'small muted' }, 'لا توجد طلبات حجز حتى الآن.'));
    }
    draw();
    return box;
  }

  const css = document.createElement('style');
  css.textContent = `.rb{padding:16px 18px;border-radius:20px;background:linear-gradient(135deg,rgba(100,210,255,.10),rgba(191,90,242,.06));border:1px solid rgba(100,210,255,.30)}
.rb-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap}.rb-h h2{margin:0;font-size:17px}
.rb-chips{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.rb-chip{padding:5px 11px;border-radius:999px;font-size:13px;background:rgba(127,127,127,.12);border:1px solid rgba(127,127,127,.2)}
.rb-chip.hot{background:rgba(255,159,10,.16);border-color:rgba(255,159,10,.5);font-weight:700}
.rb-list{display:flex;flex-direction:column;gap:8px}.rb-row{display:grid;grid-template-columns:1fr auto;gap:6px 10px;padding:10px 12px;border-radius:14px;background:rgba(127,127,127,.06);border:1px solid rgba(127,127,127,.14)}
.rb-row.new{border-color:rgba(255,159,10,.55);background:rgba(255,159,10,.07)}.rb-main{display:flex;flex-direction:column;gap:3px}
.rb-st{align-self:start;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700}.rb-st.wait{background:rgba(255,159,10,.2);color:#ff9f0a}.rb-st.ok{background:rgba(48,209,88,.16);color:#30d158}
.rb-warn{color:#ff9f0a}.rb-act{grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap;align-items:center}`;
  document.head.append(css);

  function hook() {
    const orig = window.viewInbox;
    if (!orig || orig.__rb) return !!orig;
    const wrapped = function () {
      const v = orig.apply(this, arguments);
      try { const head = v.el.firstChild; if (head) head.after(panel()); else v.el.prepend(panel()); } catch (e) {}
      return v;
    };
    wrapped.__rb = true;
    window.viewInbox = wrapped;
    return true;
  }
  if (!hook()) { let n = 0; const t = setInterval(() => { if (hook() || ++n > 40) clearInterval(t); }, 250); }
})();
