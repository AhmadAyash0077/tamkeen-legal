/* 🏢 تقويم قاعة الاجتماعات (الدور الأول): يعرض طلبات حجز القاعة الواصلة من سمارت اتش ار في تقويم شهري،
   وعند الضغط على يوم يظهر محتوى الإيميل كاملًا. تنبيه واحد فقط إذا تعارض حجزان في نفس اليوم ونفس الوقت (اليوم أو بعده).
   يقرأ نفس بيانات «مهامي» (inbox_tasks) ولا يرسل شيئًا لأحد. في المعاينة بيانات وهمية. */
(() => {
  const isRoom = r => /قاعة الاجتماعات|Meeting Room/i.test(r.subject || '');
  const reqNo = r => ((r.subject || '').match(/(\d{4,})\s*$/) || [])[1] || r.ref_no || '';
  const pad = n => String(n).padStart(2, '0');
  const riyadh = d => {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(d);
    const g = t => (p.find(x => x.type === t) || {}).value || '';
    return g('day') + '-' + g('month') + '-' + g('year');
  };
  const key = dmy => { const m = String(dmy).match(/^(\d{2})-(\d{2})-(\d{4})$/); return m ? m[3] + m[2] + m[1] : ''; }; // yyyymmdd للترتيب
  const fromKey = k => k.slice(6, 8) + '-' + k.slice(4, 6) + '-' + k.slice(0, 4);
  const todayKey = () => key(riyadh(new Date()));
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  const WD = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

  // يقرأ سطور الإيميل المحفوظة: «الاسم: …» «الأيام: …» «الوقت: 10:00-14:00»
  function parse(r) {
    const f = {};
    String(r.summary || '').split('\n').forEach(l => { const m = l.match(/^\s*([^:]{2,12}):\s*(.*)$/); if (m) f[m[1].trim()] = m[2].trim(); });
    let days = (f['الأيام'] || '').split(/[,،]\s*/).map(key).filter(Boolean);
    if (!days.length && r.received_at) days = [key(riyadh(new Date(r.received_at)))];
    const t = (f['الوقت'] || '').match(/(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})/);
    const span = t ? [(+t[1]) * 60 + (+t[2]), (+t[3]) * 60 + (+t[4])] : null;
    return { r, f, days, span, no: reqNo(r) };
  }
  const tm = m => { const h = Math.floor(m / 60), mm = m % 60, s = h < 12 ? 'ص' : 'م', h12 = ((h + 11) % 12) + 1; return h12 + (mm ? ':' + pad(mm) : '') + ' ' + s; };
  const spanTxt = b => b.span ? 'من ' + tm(b.span[0]) + ' إلى ' + tm(b.span[1]) : 'الوقت غير مكتوب في الطلب';

  // التعارض: حجزان في نفس اليوم (اليوم أو بعده) وأوقاتهما متداخلة
  function clashes(list) {
    const out = {}, t0 = todayKey();
    const byDay = {};
    list.forEach(b => b.days.forEach(d => { if (d >= t0) (byDay[d] = byDay[d] || []).push(b); }));
    Object.entries(byDay).forEach(([d, bs]) => {
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i].span, b = bs[j].span;
        if (a && b && a[0] < b[1] && b[0] < a[1]) (out[d] = out[d] || []).push([bs[i], bs[j]]);
      }
    });
    return out;
  }

  const demoRows = () => {
    const t = Date.now(), d = n => riyadh(new Date(t + n * 864e5)), iso = n => new Date(t + n * 864e5).toISOString();
    const s = (n, dep, job, sub, det, days, time) => ['الاسم: ' + n, 'الإدارة: ' + dep, 'الوظيفة: ' + job, 'تاريخ الطلب: ' + days.split(',')[0], 'الموضوع: ' + sub, 'التفاصيل: ' + det, 'الملاحظات: لا يوجد', 'الأيام: ' + days, 'الوقت: ' + time].join('\n');
    return [
      { id: 'd1', subject: 'حجز قاعة الاجتماعات – الدور 1 - 90031', party: 'موظف تجريبي أ', status: 'new', received_at: iso(0), summary: s('موظف تجريبي أ', 'إدارة تجريبية', 'مدرب', 'مقابلات شخصية', 'مقابلات لمرشحين جدد من الساعة 10 صباحًا إلى 1 ظهرًا', d(2), '10:00-13:00') },
      { id: 'd2', subject: 'حجز قاعة الاجتماعات – الدور 1 - 90030', party: 'موظفة تجريبية ب', status: 'new', received_at: iso(0), summary: s('موظفة تجريبية ب', 'قسم تجريبي', 'أخصائية', 'اجتماع فريق', 'اجتماع الفريق الشهري من 12 إلى 2 ظهرًا', d(2), '12:00-14:00') },
      { id: 'd3', subject: 'حجز قاعة الاجتماعات – الدور 1 - 90022', party: 'موظف تجريبي ج', status: 'new', received_at: iso(-1), summary: s('موظف تجريبي ج', 'إدارة تجريبية', 'مدير منتجات', 'عرض تقديمي', 'عرض للمنتجات الجديدة', d(0), 'غير مكتوب') },
      { id: 'd4', subject: 'حجز قاعة الاجتماعات – الدور 1 - 89990', party: 'موظف تجريبي أ', status: 'done', received_at: iso(-6), summary: s('موظف تجريبي أ', 'إدارة تجريبية', 'مدرب', 'تدريب موظفين جدد', 'تدريب لمدة ثلاثة أيام', [d(-4), d(-3), d(-2)].join(', '), '10:00-16:00') },
      { id: 'd5', subject: 'حجز قاعة الاجتماعات – الدور 1 - 89951', party: 'موظفة تجريبية ب', status: 'done', received_at: iso(-5), summary: s('موظفة تجريبية ب', 'قسم تجريبي', 'أخصائية', 'مقابلات', 'مقابلات شخصية', d(-3), '11:00-13:00') },
    ];
  };
  const cloudOn = () => !!(window.__CLOUD && window.__CLOUD.inboxList && window.__CLOUD.active && window.__CLOUD.active());
  const isDemo = () => !!window.TL_DEMO && !cloudOn();
  async function rows() {
    if (isDemo()) return demoRows();
    if (!cloudOn() || typeof S === 'undefined' || !S.me || !S.me.isOwner) return null;
    return (await window.__CLOUD.inboxList()).filter(isRoom);
  }

  function panel() {
    const body = h('div', null, h('div', { class: 'small muted' }, 'جارٍ التحميل…'));
    const box = h('section', { class: 'rc fx-panel' },
      h('div', { class: 'rc-h' }, h('h2', null, '🏢 تقويم قاعة الاجتماعات – الدور الأول'),
        h('span', { class: 'small muted' }, 'الموافقة من سمارت اتش ار، وهنا تشوف الحجوزات على التقويم')),
      body);
    let list = [], clash = {}, ym = null, sel = null;

    function card(b) {
      const r = b.r, msg = h('span', { class: 'small', role: 'status' }), act = [];
      if (r.folder_id && /^\d+$/.test(String(r.folder_id)) && /^\d+$/.test(String(r.id)))
        act.push(h('a', { class: 'btn sm', target: '_blank', rel: 'noopener noreferrer', href: 'https://mail.zoho.com/zm/#mail/folder/' + r.folder_id + '/' + r.id }, '📧 فتح الإيميل'));
      if (r.status === 'new' && !isDemo())
        act.push(h('button', { class: 'btn sm', onclick: async ev => { ev.target.disabled = true; try { await window.__CLOUD.inboxSet(r.id, 'done'); r.status = 'done'; draw(); } catch (e) { msg.textContent = 'تعذر الحفظ'; ev.target.disabled = false; } } }, '✓ تم'));
      const row = (k, ic) => b.f[k] && b.f[k] !== 'لا يوجد' && !(k === 'الملاحظات' && b.f[k] === b.f['التفاصيل']) ? h('div', { class: 'rc-f' }, h('span', null, ic + ' ' + k), h('b', null, b.f[k])) : null;
      return h('div', { class: 'rc-card' + (r.status === 'new' ? ' new' : '') },
        h('div', { class: 'rc-ct' }, h('b', null, 'طلب ' + b.no), h('span', { class: 'rc-st ' + (r.status === 'new' ? 'wait' : 'ok') }, r.status === 'new' ? 'بانتظارك' : 'تم')),
        h('div', { class: 'rc-time' + (b.span ? '' : ' warn') }, '🕙 ' + spanTxt(b)),
        row('الاسم', '👤') || (r.party ? h('div', { class: 'rc-f' }, h('span', null, '👤 الاسم'), h('b', null, r.party)) : null),
        row('الإدارة', '🏛️'), row('الوظيفة', '💼'), row('الموضوع', '📌'), row('التفاصيل', '📝'), row('الملاحظات', '💬'), row('تاريخ الطلب', '📨'),
        b.f['الأيام'] && b.days.length > 1 ? h('div', { class: 'rc-f' }, h('span', null, '📅 الأيام'), h('b', null, b.days.map(fromKey).join('، '))) : null,
        act.length ? h('div', { class: 'rc-act' }, ...act, msg) : null);
    }

    function draw() {
      const t0 = todayKey(), byDay = {};
      list.forEach(b => b.days.forEach(d => (byDay[d] = byDay[d] || []).push(b)));
      const [yy, mm] = ym;
      const first = new Date(Date.UTC(yy, mm - 1, 1)), dim = new Date(Date.UTC(yy, mm, 0)).getUTCDate(), lead = first.getUTCDay();
      const cells = WD.map(w => h('div', { class: 'rc-wd' }, w));
      for (let i = 0; i < lead; i++) cells.push(h('div', { class: 'rc-d empty' }));
      for (let d = 1; d <= dim; d++) {
        const k = '' + yy + pad(mm) + pad(d), bs = byDay[k] || [];
        const cls = 'rc-d' + (bs.length ? ' has' : '') + (k === t0 ? ' today' : '') + (k < t0 ? ' past' : '') + (clash[k] ? ' clash' : '') + (k === sel ? ' sel' : '') + (bs.some(b => b.r.status === 'new') ? ' pend' : '');
        cells.push(h('button', { class: cls, type: 'button', onclick: () => { sel = k; draw(); } },
          h('span', { class: 'rc-n' }, String(d)),
          bs.length ? h('span', { class: 'rc-c' }, bs.length === 1 ? '1 حجز' : bs.length + ' حجوزات') : null));
      }
      const nav = dir => () => { let y = ym[0], m = ym[1] + dir; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } ym = [y, m]; draw(); };
      const wait = list.filter(b => b.r.status === 'new').length;
      const alerts = Object.keys(clash).sort().map(k => {
        const [a, b] = clash[k][0];
        return h('button', { class: 'rc-alert', type: 'button', onclick: () => { sel = k; ym = [+k.slice(0, 4), +k.slice(4, 6)]; draw(); } },
          '⚠️ تعارض يوم ' + fromKey(k) + ': طلب ' + a.no + ' وطلب ' + b.no + ' في نفس الوقت');
      });
      const dayList = sel ? (byDay[sel] || []) : [];
      const det = sel ? h('div', { class: 'rc-det' },
        h('div', { class: 'rc-dh' }, '📅 ' + WD[new Date(Date.UTC(+sel.slice(0, 4), +sel.slice(4, 6) - 1, +sel.slice(6))).getUTCDay()] + ' ' + fromKey(sel)),
        dayList.length ? h('div', { class: 'rc-cards' }, ...dayList.sort((a, b) => (a.span ? a.span[0] : 9999) - (b.span ? b.span[0] : 9999)).map(card)) : h('div', { class: 'small muted' }, 'القاعة فاضية هذا اليوم.')) : null;
      body.replaceChildren(
        wait ? h('div', { class: 'rc-chip hot' }, '⏳ بانتظار موافقتك في سمارت اتش ار: ' + wait) : null,
        ...alerts,
        h('div', { class: 'rc-grid-wrap' },
          h('div', { class: 'rc-mh' }, h('button', { class: 'btn sm', type: 'button', onclick: nav(-1), 'aria-label': 'الشهر السابق' }, '›'), h('b', null, MONTHS[mm - 1] + ' ' + yy), h('button', { class: 'btn sm', type: 'button', onclick: nav(1), 'aria-label': 'الشهر التالي' }, '‹')),
          h('div', { class: 'rc-grid' }, ...cells)),
        det);
    }

    (async () => {
      let all;
      try { all = await rows(); } catch (e) { body.replaceChildren(h('div', { class: 'small muted' }, 'تعذر تحميل حجوزات القاعة.')); return; }
      if (!all) { box.remove(); return; }
      list = all.map(parse);
      clash = clashes(list);
      const t0 = todayKey(), keys = [...new Set(list.flatMap(b => b.days))].sort();
      sel = keys.includes(t0) ? t0 : (keys.find(k => k > t0) || keys[keys.length - 1] || t0);
      ym = [+sel.slice(0, 4), +sel.slice(4, 6)];
      draw();
    })();
    return box;
  }

  const css = document.createElement('style');
  css.textContent = `.rc{padding:16px 18px;border-radius:20px;background:linear-gradient(135deg,rgba(100,210,255,.10),rgba(191,90,242,.06));border:1px solid rgba(100,210,255,.30)}
.rc-h{display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap;margin-bottom:10px}.rc-h h2{margin:0;font-size:17px}
.rc-chip{display:inline-block;padding:5px 12px;border-radius:999px;font-size:13px;margin:0 0 8px}.rc-chip.hot{background:rgba(255,159,10,.16);border:1px solid rgba(255,159,10,.5);font-weight:700}
.rc-alert{display:block;width:100%;text-align:start;margin:0 0 8px;padding:9px 12px;border-radius:12px;border:1px solid rgba(255,69,58,.6);background:rgba(255,69,58,.12);color:inherit;font:inherit;font-weight:700;cursor:pointer}
.rc-grid-wrap{padding:10px;border-radius:16px;background:rgba(127,127,127,.06);border:1px solid rgba(127,127,127,.14)}
.rc-mh{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}.rc-mh b{font-size:15px}
.rc-grid{display:grid;grid-template-columns:repeat(7,1fr);gap:5px}.rc-wd{text-align:center;font-size:11px;opacity:.6;padding:2px 0}
.rc-d{min-height:52px;border-radius:10px;border:1px solid rgba(127,127,127,.14);background:transparent;color:inherit;font:inherit;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:2px;padding:5px 2px;cursor:pointer}
.rc-d.empty{border:0;cursor:default}.rc-d.past{opacity:.55}.rc-n{font-size:13px;font-weight:600}
.rc-d.has{background:rgba(100,210,255,.14);border-color:rgba(100,210,255,.45)}.rc-d.pend{background:rgba(255,159,10,.14);border-color:rgba(255,159,10,.55)}
.rc-d.clash{background:rgba(255,69,58,.16);border-color:rgba(255,69,58,.7)}.rc-d.today .rc-n{background:#0a84ff;color:#fff;border-radius:999px;padding:0 7px}
.rc-d.sel{outline:2px solid #64d2ff;outline-offset:1px}.rc-c{font-size:10px;line-height:1.2;opacity:.9}
.rc-det{margin-top:12px}.rc-dh{font-weight:700;margin-bottom:8px}.rc-cards{display:flex;flex-direction:column;gap:8px}
.rc-card{padding:12px 14px;border-radius:14px;background:rgba(127,127,127,.06);border:1px solid rgba(127,127,127,.16);display:flex;flex-direction:column;gap:5px}
.rc-card.new{border-color:rgba(255,159,10,.55);background:rgba(255,159,10,.06)}
.rc-ct{display:flex;justify-content:space-between;align-items:center}.rc-st{padding:3px 10px;border-radius:999px;font-size:12px;font-weight:700}
.rc-st.wait{background:rgba(255,159,10,.2);color:#ff9f0a}.rc-st.ok{background:rgba(48,209,88,.16);color:#30d158}
.rc-time{font-weight:700}.rc-time.warn{color:#ff9f0a}.rc-f{display:grid;grid-template-columns:110px 1fr;gap:8px;font-size:13px}.rc-f span{opacity:.65}.rc-f b{font-weight:500}
.rc-act{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:4px}
@media(max-width:560px){.rc-d{min-height:44px}.rc-c{font-size:9px}.rc-f{grid-template-columns:90px 1fr}}`;
  document.head.append(css);

  function hook() {
    const orig = window.viewInbox;
    if (!orig || orig.__rc) return !!orig;
    const wrapped = function () {
      const v = orig.apply(this, arguments);
      try { const head = v.el.firstChild; if (head) head.after(panel()); else v.el.prepend(panel()); } catch (e) {}
      return v;
    };
    wrapped.__rc = true;
    window.viewInbox = wrapped;
    return true;
  }
  if (!hook()) { let n = 0; const t = setInterval(() => { if (hook() || ++n > 40) clearInterval(t); }, 250); }
})();
