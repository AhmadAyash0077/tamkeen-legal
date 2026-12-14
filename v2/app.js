/* تمكين القانوني — الإصدار الجديد (واجهة). يقرأ نفس قاعدة بيانات البرنامج الحالي بعد تسجيل الدخول،
   ولا يغيّر أي سجل قانوني في هذه المرحلة. حالة «تم/تأجيل» تُحفظ على هذا الجهاز فقط. */
(() => {
  'use strict';
  const E = window.TLE;
  const SB_URL = 'https://qimtlfvgpvpualtqimam.supabase.co', SB_KEY = 'sb_publishable_exNMjk-PTDWceks2AlGhfg_gM0WrsED';
  const WS = '00000000-0000-0000-0000-000000000001';
  const DEMO = /[?&]demo\b/.test(location.search);
  const KP = DEMO ? 'tl2demo.' : 'tl2.';
  const LS = { get(k, d) { try { const v = localStorage.getItem(KP + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(KP + k, JSON.stringify(v)); } catch (e) { } } };
  const ST = { data: {}, me: null, role: null, admin: false, loaded: false, sync: { ok: false, at: null, err: null }, state: LS.get('state', { done: {}, snooze: {} }), area: 'all', cursor: '', more: LS.get('more', false), showAll: false };
  let sb = null;

  /* ---------- أدوات ---------- */
  const $ = (s, el) => (el || document).querySelector(s);
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v; else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  }
  const rc = (el, ...k) => el.replaceChildren(...k.flat(Infinity).filter(x => x != null && x !== false));
  const today = () => E.riyadhToday();
  const fmtN = n => new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Math.round(n || 0));
  const money = n => fmtN(n) + ' ر.س';
  const short = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' مليون' : n >= 1e3 ? fmtN(n / 1e3) + ' ألف' : fmtN(n);
  const fD = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fDs = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const fH = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const fW = new Intl.DateTimeFormat('ar', { weekday: 'long', timeZone: 'UTC' });
  const dt = (iso, s) => iso ? (s ? fDs : fD).format(new Date(iso + 'T00:00:00Z')) : '';
  const days = n => n === 0 ? 'اليوم' : n === 1 ? 'بكرة' : n === -1 ? 'أمس' : n < 0 ? 'متأخر ' + (-n) + ' يوم' : 'بعد ' + n + ' يوم';
  const ago = t => { if (!t) return ''; const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'الآن' : s < 3600 ? 'قبل ' + Math.round(s / 60) + ' د' : 'قبل ' + Math.round(s / 3600) + ' س'; };
  const M = E.MODS;
  const visMods = () => Object.keys(M).filter(m => !M[m].admin || ST.admin);
  const rows = m => (ST.data[m] || []).filter(r => r && !r.deleted);
  function toast(t) { const el = h('div', { class: 'toast', role: 'status' }, t); document.body.append(el); setTimeout(() => el.classList.add('out'), 2600); setTimeout(() => el.remove(), 3100); }

  /* ---------- الحقول المعروضة في الملف الموحد ---------- */
  const FIELDS = {
    cases: [['caseNo', 'رقم القضية'], ['court', 'المحكمة'], ['circuit', 'الدائرة'], ['subject', 'موضوع النزاع'], ['side', 'صفة الشركة'], ['claimAmount', 'قيمة المطالبة', '$'], ['filed', 'تاريخ القيد', 'd'], ['judgmentNo', 'رقم الحكم'], ['judgmentDate', 'تاريخ الحكم', 'd'], ['awarded', 'المحكوم به', '$'], ['owner', 'المسؤول'], ['lawyer', 'المحامي'], ['claims', 'المطالبات', 'a'], ['judgment', 'منطوق الحكم', 'a']],
    hearings: [['date', 'التاريخ', 'd'], ['time', 'الوقت'], ['place', 'المكان'], ['attendee', 'من يحضر'], ['result', 'النتيجة', 'a'], ['nextTasks', 'المهام التالية', 'a'], ['tasksDue', 'موعد المهام', 'd']],
    taradi: [['reqNo', 'رقم طلب الصلح'], ['subject', 'الموضوع'], ['date', 'التاريخ', 'd'], ['time', 'الوقت'], ['attendee', 'من يحضر'], ['claimAmount', 'قيمة المطالبة', '$'], ['result', 'النتيجة', 'a']],
    executions: [['reqNo', 'رقم الطلب التنفيذي'], ['applicant', 'طالب التنفيذ'], ['claimAmount', 'المطالبة', '$'], ['paid', 'المسدد', '$'], ['remaining', 'المتبقي', '$'], ['branch', 'الفرع'], ['rep', 'المندوب'], ['decision', 'القرار الحالي'], ['filed', 'تاريخ التقديم', 'd'], ['notes', 'ملاحظات', 'a']],
    violations: [['authority', 'الجهة'], ['number', 'رقم المخالفة'], ['city', 'المدينة'], ['branch', 'الفرع أو الموقع'], ['reason', 'السبب'], ['amount', 'القيمة', '$'], ['date', 'تاريخ المخالفة', 'd'], ['objDeadline', 'آخر موعد للاعتراض', 'd'], ['payDeadline', 'آخر موعد للسداد', 'd'], ['objRef', 'إثبات الاعتراض'], ['objection', 'أسباب الاعتراض', 'a'], ['decision', 'القرار النهائي', 'a']],
    contracts: [['fileKind', 'نوع الملف'], ['customer_code', 'كود العميل'], ['cr_no', 'السجل التجاري'], ['branch', 'الفرع'], ['value', 'القيمة', '$'], ['start', 'البداية', 'd'], ['end', 'الانتهاء', 'd'], ['noticeDays', 'مدة الإشعار (أيام)'], ['manager_name', 'الشخص المسؤول'], ['bond_type', 'نوع السند']],
    bonds: [['bondNo', 'رقم السند'], ['kind', 'النوع'], ['debtor', 'المدين'], ['creditor', 'الدائن'], ['amount', 'المبلغ', '$'], ['issueDate', 'تاريخ السند', 'd'], ['dueDate', 'الاستحقاق', 'd']],
    attest: [['docType', 'نوع المستند'], ['requester', 'الإدارة الطالبة'], ['chamber', 'الغرفة'], ['reqNo', 'رقم الطلب'], ['submitted', 'التقديم', 'd'], ['attested', 'التصديق', 'd'], ['fees', 'الرسوم', '$'], ['notes', 'ملاحظات', 'a']],
    requests: [['dept', 'الإدارة الطالبة'], ['requester', 'مقدم الطلب'], ['kind', 'النوع'], ['priority', 'الأولوية'], ['due', 'الموعد', 'd'], ['assignee', 'المسؤول'], ['details', 'التفاصيل', 'a']],
    consults: [['requester', 'الجهة الطالبة'], ['date', 'التاريخ', 'd'], ['author', 'المعد'], ['question', 'السؤال', 'a'], ['opinion', 'الرأي', 'a']],
    investigations: [['ref', 'المرجع'], ['opened', 'تاريخ الفتح', 'd'], ['outcome', 'النتيجة', 'a']],
    poa: [['kind', 'النوع'], ['number', 'الرقم'], ['holder', 'الوكيل'], ['issuer', 'جهة الإصدار'], ['issue', 'الإصدار', 'd'], ['expiry', 'الانتهاء', 'd'], ['renewal', 'حالة التجديد']],
    lawyers: [['firm', 'المكتب'], ['license', 'الترخيص']],
    bankrupt: [['cr_no', 'السجل'], ['procedure', 'الإجراء']],
  };
  function val(r, f) {
    const v = r[f[0]]; if (v == null || v === '' || (typeof v === 'object' && !E.g(v))) return null;
    if (f[2] === 'd') { const g = E.g(v); return g ? dt(g) : null; }
    if (f[2] === '$') { const n = E.num(v); return n ? money(n) : null; }
    return String(v);
  }
  function subOf(mod, r) {
    const p = [];
    const D = k => { const g = E.g(r[k]); return g ? dt(g, true) : null; };
    switch (mod) {
      case 'cases': p.push(r.caseNo, r.court); break;
      case 'hearings': p.push(D('date'), r.time, r.attendee && 'يحضرها ' + r.attendee); break;
      case 'taradi': p.push(D('date'), r.time); break;
      case 'executions': p.push(r.reqNo, E.num(r.remaining) ? 'المتبقي ' + money(E.num(r.remaining)) : null); break;
      case 'violations': p.push(r.reason, E.num(r.amount) ? money(E.num(r.amount)) : null); break;
      case 'contracts': p.push(r.fileKind, r.customer_code, E.g(r.end) && 'ينتهي ' + D('end')); break;
      case 'bonds': p.push(r.kind, E.num(r.amount) ? money(E.num(r.amount)) : null, E.g(r.dueDate) && 'يستحق ' + D('dueDate')); break;
      case 'requests': p.push(r.dept, r.priority, E.g(r.due) && 'الموعد ' + D('due')); break;
      case 'poa': p.push(E.g(r.expiry) && 'ينتهي ' + D('expiry')); break;
      case 'attest': p.push(r.chamber, r.docType); break;
      default: p.push(r.ref, D('date') || D('opened'));
    }
    return p.filter(Boolean).join(' · ');
  }
  const pill = (mod, st) => st ? h('span', { class: 'st ' + (E.isOpen(mod, { status: st }) ? 'open' : 'closed') }, st) : null;
  const emo = (mod, cls) => h('span', { class: 'emo ' + (cls || ''), style: '--c:' + ((M[mod] || {}).c || '#8b5cf6') }, (M[mod] || {}).e || '✨');

  document.documentElement.dataset.theme = (location.search.match(/theme=(\w+)/) || [])[1] || 'graphite';
  /* ---------- الهيكل ---------- */
  const sky = () => h('div', { class: 'sky', 'aria-hidden': 'true' }, h('i', { class: 'b1' }), h('i', { class: 'b2' }), h('i', { class: 'b3' }), h('div', { class: 'wm-text' }), h('div', { class: 'wm-mark' }), h('div', { class: 'wm-scales', html: '<svg viewBox="0 0 400 400" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="200" cy="200" r="190" stroke-dasharray="2 10"/><circle cx="200" cy="200" r="172" stroke-width="1.5"/><path d="M200 70v250M120 110h160M200 70l-10 -18 10 -18 10 18z"/><path d="M120 110l-40 90M120 110l40 90M70 200h100a50 34 0 0 1-100 0zM280 110l-40 90M280 110l40 90M230 200h100a50 34 0 0 1-100 0z"/><path d="M150 330h100l-12 -18h-76z"/></svg>' }), h('div', { class: 'floor' }));
  function shell() {
    rc(document.body, sky(),
      DEMO ? h('div', { class: 'demo-bar' }, '🧪 عرض تجريبي ببيانات وهمية — لا يتصل بقاعدة البيانات ولا يحفظ شيئًا') : null,
      h('header', { class: 'top' },
        h('a', { class: 'brand', href: '#/today' }, h('span', { class: 'mark' }), h('span', null, h('b', null, 'تمكين القانوني'), h('small', null, 'LEGAL · OS'))),
        h('div', { class: 'top-l' }, h('div', { class: 'sync', id: 'sync' }), h('div', { class: 'me', id: 'me' }), h('img', { class: 'co-logo', src: 'tamkeen-logo.png', alt: 'شركة تمكين الدولية للأجهزة المنزلية' }))),
      h('main', { id: 'view', class: 'view' }),
      h('nav', { class: 'dock', id: 'nav', 'aria-label': 'التنقل' }));
    renderNav(); renderSync();
  }
  function renderNav() {
    const nav = $('#nav'); if (!nav) return;
    const cur = (location.hash || '#/today').split('/')[1] || 'today';
    const curMod = (location.hash.split('/')[2] || '');
    const cnt = ST.loaded ? E.visible(E.priorities(ST.data, { today: today(), admin: ST.admin }), ST.state, today()).length : 0;
    const D = [
      ['today', '✨', 'اليوم', '#/today', cur === 'today'],
      ['cases', '⚖️', 'القضايا', '#/m/cases', curMod === 'cases'],
      ['ask', '⌘', 'اسأل', null, false],
      ['money', '💹', 'المال', '#/money', cur === 'money'],
      ['all', '▦', 'الكل', null, (cur === 'm' || cur === 'r') && curMod !== 'cases']];
    rc(nav, D.map(([k, e, l, href, on]) => h(href ? 'a' : 'button', { href, type: href ? null : 'button', class: 'dk' + (on ? ' on' : '') + (k === 'ask' ? ' ask' : ''), 'aria-label': l, onclick: k === 'ask' ? () => palette('') : k === 'all' ? allSections : null },
      h('span', { class: 'dk-i' }, e), h('small', null, l), k === 'today' && cnt ? h('em', null, String(cnt)) : null)));
    const me = $('#me'); if (me && ST.me) rc(me, h('button', { class: 'av', type: 'button', title: ST.me.name, onclick: () => drawer('👤 ' + ST.me.name, ({ owner: 'مسؤول البرنامج', editor: 'محرر', viewer: 'اطلاع فقط' })[ST.role] || '', DEMO ? [] : [h('button', { class: 'chip-btn', type: 'button', onclick: async () => { await sb.auth.signOut(); location.reload(); } }, '⎋ تسجيل الخروج')]) }, (ST.me.name || '?').slice(0, 1)));
  }
  function allSections() {
    document.querySelector('.grid-w')?.remove();
    const open = m => rows(m).filter(r => E.isOpen(m, r)).length;
    const close = () => w.remove();
    const tile = (href, e, c, t, n) => h('a', { class: 'gt', href, style: '--c:' + c, onclick: close }, h('span', { class: 'gt-e' }, e), h('b', null, t), n != null ? h('small', null, n + ' مفتوح') : null);
    const w = h('div', { class: 'grid-w' }, h('div', { class: 'scrim', onclick: close }),
      h('div', { class: 'grid-p', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'كل الأقسام' },
        h('header', null, h('h2', null, 'كل الأقسام'), h('button', { class: 'ghost-btn', type: 'button', 'aria-label': 'إغلاق', onclick: close }, '✕')),
        h('div', { class: 'gt-grid' }, tile('#/today', '✨', '', 'اليوم'), tile('#/money', '💹', '', 'الموقف المالي'), tile('#/report', '📄', '', 'تقرير الموقف (PDF / Excel)'),
          visMods().filter(m => m !== 'bankrupt' || rows(m).length).map(m => tile('#/m/' + m, M[m].e, M[m].c, M[m].t, ST.loaded ? open(m) : null)))));
    document.body.append(w);
  }
  function renderSync() {
    const el = $('#sync'); if (!el) return;
    const s = ST.sync;
    el.className = 'sync ' + (s.err ? 'bad' : s.ok ? 'ok' : 'wait');
    rc(el, h('i'), s.err ? 'تعذر التحديث' : s.ok ? (DEMO ? 'بيانات تجريبية' : 'محدّث ' + ago(s.at)) : 'جارٍ التحميل…');
    el.title = s.err ? String(s.err) : s.ok ? 'آخر تحميل ناجح من قاعدة البيانات: ' + new Date(s.at).toLocaleString('ar-u-nu-latn') : '';
  }
  setInterval(renderSync, 30000);

  /* ---------- الموجّه ---------- */
  function route() {
    const [, a, b, c] = (location.hash || '#/today').split('/');
    const v = $('#view'); if (!v) return;
    document.querySelectorAll('.pal-w,.grid-w').forEach(x => x.remove()); closeDrawer();
    let el;
    if (!ST.loaded) el = loading();
    else if (a === 'money') el = viewMoney();
    else if (a === 'report') el = viewReport();
    else if (a === 'm' && M[b]) el = viewList(b);
    else if (a === 'r' && M[b]) el = viewRecord(b, decodeURIComponent(c || ''));
    else el = viewToday();
    rc(v, el); v.classList.remove('in'); void v.offsetWidth; v.classList.add('in');
    window.scrollTo(0, 0); renderNav();
  }
  window.addEventListener('hashchange', route);
  const loading = () => h('div', { class: 'loading' }, h('div', { class: 'orb' }), h('p', null, 'جارٍ تحميل سجلاتك…'));

  /* ---------- اليوم ---------- */
  const AREAS = [['all', 'الكل', null], ['lit', '⚖️ التقاضي', ['cases', 'hearings', 'taradi']], ['money', '💰 التنفيذ والسندات', ['executions', 'bonds']], ['viol', '🚨 المخالفات', ['violations']], ['ct', '📑 العقود والوكالات', ['contracts', 'poa', 'attest']], ['work', '📥 الطلبات والتحقيقات', ['requests', 'consults', 'investigations']]];
  function saveState() {
    const t = today(), keep = Date.now() - 120 * 864e5;
    for (const [k, v] of Object.entries(ST.state.snooze)) if (!v || v <= t) delete ST.state.snooze[k];
    for (const [k, v] of Object.entries(ST.state.done)) if (!v || Date.parse(v.at || 0) < keep) delete ST.state.done[k];
    LS.set('state', ST.state);
  }
  function brief(list) {
    if (!list.length) return 'ما فيه شي يحتاجك الآن. كل المهل والجلسات تحت السيطرة.';
    const late = list.filter(x => x.days != null && x.days < 0).length;
    const tod = list.filter(x => x.days === 0).length;
    const P = [];
    if (late) P.push(late === 1 ? 'شي واحد متأخر' : late + ' أشياء متأخرة');
    if (tod) P.push(tod === 1 ? 'شي واحد اليوم' : tod + ' أشياء اليوم');
    return (P.length ? 'عندك ' + P.join(' و') + '. ' : '') + 'رتبتها لك من الأهم، وخلّصها وحدة وحدة.';
  }
  function viewToday() {
    const el = h('div', { class: 'today' });
    const paint = () => {
      const t = today();
      const all = E.priorities(ST.data, { today: t, admin: ST.admin });
      const vis = E.visible(all, ST.state, t);
      const hidden = all.filter(x => !vis.includes(x));
      const F = E.finance(ST.data);
      const late = vis.filter(x => x.days != null && x.days < 0).length;
      const tod = vis.filter(x => x.days === 0).length;
      const top = vis.slice(0, 5), rest = vis.slice(5);
      const hr = +new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Riyadh' }).format(new Date());
      const first = String((ST.me && ST.me.name) || '').replace(/\(.*?\)/g, '').trim().split(/\s+/)[0];
      const mood = late ? 'hot' : tod ? 'warm' : vis.length ? 'cool' : 'calm';
      const d0 = new Date(t + 'T00:00:00Z');
      rc(el,
        h('section', { class: 'hero' },
          h('div', { class: 'core ' + mood, role: 'img', 'aria-label': vis.length + ' بند يحتاجك' }, h('i', { class: 'r3' }), h('i', { class: 'r1' }), h('i', { class: 'r2' }), h('i', { class: 'o' }), h('i', { class: 'o o2' }), h('i', { class: 'o o3' }),
            h('div', { class: 'nucleus' }, h('b', null, String(vis.length)), h('small', null, vis.length ? 'بند يحتاجك' : 'كل شي تمام'))),
          h('div', { class: 'kick' }, h('span', { class: 'live' }), fW.format(d0), h('span', { class: 'dot' }), fH.format(d0), h('span', { class: 'dot' }), dt(t)),
          h('h1', null, (hr < 12 ? 'صباح الخير' : 'مساء الخير') + (first ? '، ' + first : '')),
          h('p', { class: 'brief' }, brief(vis)),
          h('button', { type: 'button', class: 'ask', onclick: () => palette('') }, h('span', { class: 'ask-i' }, '⌘'), h('span', { class: 'ask-t' }, 'اسألني أي شي…  «جلسات هذا الأسبوع» · «كم المتبقي للتحصيل؟»'), h('kbd', null, 'Ctrl K'))),
        h('section', { class: 'reads' },
          kpi('⏰', 'متأخر', late, 'bad', () => { ST.showAll = true; paint(); }),
          kpi('📅', 'موعده اليوم', tod, 'warn', () => palette('جلسات اليوم')),
          kpi('💰', 'المتبقي للتحصيل', short(F.execRemain.v), 'cyan', () => sources('المتبقي للتحصيل', F.execRemain))),
        vis.length ? [h('div', { class: 'sec-h' }, h('span', null, 'أهم ' + Math.min(5, vis.length) + ' الآن'), h('i')), h('div', { class: 'items top5' }, top.map((it, i) => item(it, i, paint)))]
          : h('div', { class: 'empty' }, h('div', { class: 'big' }, '🌿'), h('b', null, 'ما فيه شي يحتاجك الآن'), h('small', null, 'أول ما يقرب موعد أو يتأخر شي بيظهر هنا تلقائيًا.')),
        rest.length ? h('button', { type: 'button', class: 'more-btn', onclick: () => { ST.showAll = !ST.showAll; paint(); } }, ST.showAll ? 'إخفاء الباقي ▲' : 'عرض الباقي (' + rest.length + ') ▼') : null,
        ST.showAll && rest.length ? [
          sec('now', '🔴 الآن', 'متأخر أو موعده اليوم', rest.filter(x => x.bucket === 'now'), paint),
          sec('week', '🟠 قريبًا', 'مواعيد الأسابيع القادمة', rest.filter(x => x.bucket === 'week'), paint),
          sec('follow', '🔵 للمتابعة', 'أمور راكدة', rest.filter(x => x.bucket === 'follow'), paint)] : null,
        h('footer', { class: 'foot' },
          hidden.length ? h('button', { class: 'chip-btn', type: 'button', onclick: () => showHidden(hidden, paint) }, '🙈 اللي أخفيتها (' + hidden.length + ')') : h('span'),
          h('span', null, '✓ يخفي البند · ⏳ يأجله · اضغط البند لفتحه')));
    };
    paint(); el._paint = paint; return el;
  }
  function ring(n, p, cls) {
    const R = 44, C = 2 * Math.PI * R;
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 110 110'); s.setAttribute('class', 'ring ' + cls);
    s.innerHTML = `<circle cx="55" cy="55" r="${R}" class="bg"/><circle cx="55" cy="55" r="${R}" class="v" stroke-dasharray="${C * Math.max(.04, p)} ${C}"/>`;
    return h('div', { class: 'ring-w' }, s, h('div', { class: 'ring-t' }, h('b', null, String(n)), h('small', null, 'بند مفتوح')));
  }
  const kpi = (e, l, v, c, on) => h('button', { type: 'button', class: 'read ' + c, onclick: on }, h('b', null, String(v)), h('small', null, h('span', { class: 'k-e' }, e), ' ', l));
  function sec(cls, t, sub, list, paint) {
    if (!list.length) return null;
    return h('section', { class: 'sec ' + cls }, h('header', null, h('h2', null, t, h('span', { class: 'n' }, String(list.length))), h('small', null, sub)), h('div', { class: 'items' }, list.map((it, i) => item(it, i, paint))));
  }
  function item(it, i, paint) {
    const sn = h('div', { class: 'snz', hidden: true }, [['بكرة', 1], ['3 أيام', 3], ['أسبوع', 7], ['شهر', 30]].map(([l, n]) => h('button', { type: 'button', onclick: e => { e.stopPropagation(); ST.state.snooze[it.key] = E.addDays(today(), n); saveState(); toast('⏳ تأجل إلى ' + dt(E.addDays(today(), n))); paint(); renderNav(); } }, l)));
    const when = it.days == null ? null : h('span', { class: 'when ' + (it.days < 0 ? 'bad' : it.days <= 2 ? 'warn' : 'info') }, days(it.days));
    return h('article', { class: 'item ' + it.sev, style: '--c:' + M[it.mod].c + ';--i:' + Math.min(i, 12) },
      h('a', { class: 'it-main', href: '#/r/' + it.mod + '/' + encodeURIComponent(it.id) },
        h('span', { class: 'idx' }, String(i + 1).padStart(2, '0')),
        emo(it.mod),
        h('div', { class: 'it-tx' },
          h('small', null, M[it.mod].one, it.due ? ' · ' + dt(it.due, true) : ''),
          h('b', null, it.title),
          it.sub ? h('span', null, it.sub) : null,
          it.also.length ? h('em', null, '➕ وأيضًا: ' + [...new Set(it.also)].join(' · ')) : null)),
      h('div', { class: 'it-side' }, when, it.amount ? h('span', { class: 'amt' }, money(it.amount)) : null,
        h('div', { class: 'acts' },
          h('button', { class: 'act ok', type: 'button', title: 'تم — يختفي إلى أن يتغير السجل', 'aria-label': 'تم', onclick: () => { ST.state.done[it.key] = { sig: it.sig, at: new Date().toISOString() }; saveState(); toast('✅ تم. يرجع لو تغيّر السجل أو موعده'); paint(); renderNav(); } }, '✓'),
          h('button', { class: 'act', type: 'button', title: 'تأجيل', 'aria-label': 'تأجيل', onclick: e => { e.stopPropagation(); document.querySelectorAll('.snz').forEach(x => { if (x !== sn) x.hidden = true; }); sn.hidden = !sn.hidden; } }, '⏳'),
          sn)));
  }
  function showHidden(list, paint) {
    drawer('🙈 المخفية والمؤجلة', null, list.map(it => h('div', { class: 'row' }, emo(it.mod, 'sm'), h('div', { class: 'row-tx' }, h('b', null, it.title), h('small', null, ST.state.snooze[it.key] ? 'مؤجل إلى ' + dt(ST.state.snooze[it.key]) : 'أُشّر عليه «تم»')), h('button', { class: 'chip-btn', type: 'button', onclick: e => { delete ST.state.done[it.key]; delete ST.state.snooze[it.key]; saveState(); e.target.closest('.row').remove(); paint(); renderNav(); } }, 'إرجاع'))));
  }

  /* ---------- القوائم ---------- */
  function viewList(mod, preset) {
    const all = rows(mod);
    const sts = [...new Set(all.map(r => r.status).filter(Boolean))];
    let st = preset && preset.st || 'open', q = '';
    const box = h('div', { class: 'cards' });
    const qi = h('input', { type: 'search', class: 'q', placeholder: 'ابحث في ' + M[mod].t + '…', oninput: e => { q = E.norm(e.target.value); paint(); } });
    const chips = h('div', { class: 'areas' });
    const dateKey = { hearings: 'date', taradi: 'date', violations: 'date', contracts: 'end', poa: 'expiry', bonds: 'dueDate', requests: 'due', cases: 'filed', executions: 'filed', attest: 'submitted', consults: 'date', investigations: 'opened' }[mod];
    function paint() {
      const L = all.filter(r => st === 'all' ? true : st === 'open' ? E.isOpen(mod, r) : r.status === st)
        .filter(r => !q || E.norm(E.title(mod, r, ST.data) + ' ' + subOf(mod, r) + ' ' + Object.values(r).filter(v => typeof v === 'string' && v.length < 200).join(' ')).includes(q))
        .sort((a, b) => String(E.g(b[dateKey]) || b.updatedAt || '').localeCompare(String(E.g(a[dateKey]) || a.updatedAt || '')));
      rc(chips, ...[['open', 'المفتوحة'], ['all', 'الكل'], ...sts.map(s => [s, s])].map(([k, l]) => h('button', { type: 'button', class: st === k ? 'on' : '', onclick: () => { st = k; paint(); } }, l, h('span', null, String(k === 'all' ? all.length : k === 'open' ? all.filter(r => E.isOpen(mod, r)).length : all.filter(r => r.status === k).length)))));
      rc(box, ...(L.length ? L.slice(0, 300).map((r, i) => h('a', { class: 'card', href: '#/r/' + mod + '/' + encodeURIComponent(r.id), style: '--c:' + M[mod].c + ';--i:' + Math.min(i, 12) }, h('div', { class: 'card-tx' }, h('b', null, E.title(mod, r, ST.data)), h('small', null, subOf(mod, r) || '—')), pill(mod, r.status))) : [h('div', { class: 'empty' }, h('div', { class: 'big' }, '🔍'), h('b', null, 'ما فيه سجلات بهذا الشرط'))]),
        L.length > 300 ? h('p', { class: 'muted' }, 'يظهر أول 300 من ' + fmtN(L.length) + '. استخدم البحث لتضييق النتائج.') : null);
    }
    paint();
    const F = mod === 'executions' ? E.finance(ST.data) : null;
    return h('div', { class: 'list' },
      h('header', { class: 'ph' }, emo(mod, 'lg'), h('div', null, h('h1', null, M[mod].t), h('p', null, fmtN(all.length) + ' سجل · ' + fmtN(all.filter(r => E.isOpen(mod, r)).length) + ' مفتوح')),
        DEMO ? null : h('a', { class: 'chip-btn', href: '../', target: '_blank', rel: 'noopener', title: 'الإضافة والتعديل حاليًا من البرنامج الحالي' }, '✏️ الإضافة والتعديل من البرنامج الحالي')),
      F ? h('div', { class: 'kpis' }, kpi('📄', 'المطالبات', short(F.execClaim.v), 'cyan', () => sources('مطالبات التنفيذ', F.execClaim)), kpi('✅', 'المحصّل', short(F.execPaid.v), 'ok', () => sources('المحصّل', F.execPaid)), kpi('⏳', 'المتبقي', short(F.execRemain.v), 'red', () => sources('المتبقي', F.execRemain))) : null,
      h('div', { class: 'tools' }, qi), chips, box);
  }

  /* ---------- الملف الموحد ---------- */
  function viewRecord(mod, id) {
    const r = E.byId(ST.data, mod, id);
    if (!r) return h('div', { class: 'empty' }, h('div', { class: 'big' }, '🤷'), h('b', null, 'ما لقيت هذا السجل'), h('a', { class: 'chip-btn', href: '#/m/' + mod }, 'رجوع للقائمة'));
    const fs = (FIELDS[mod] || []).map(f => [f, val(r, f)]).filter(x => x[1]);
    const rel = E.related(ST.data, mod, r);
    const its = E.priorities(ST.data, { today: today(), admin: ST.admin }).filter(x => x.mod === mod && x.id === r.id);
    const amt = mod === 'executions' ? E.num(r.remaining) : E.num(r.claimAmount || r.amount || r.value);
    const ex = mod === 'executions' && E.num(r.claimAmount) ? Math.min(1, E.num(r.paid) / E.num(r.claimAmount)) : null;
    return h('div', { class: 'rec', style: '--c:' + M[mod].c },
      h('a', { class: 'back', href: '#/m/' + mod }, '→ ', M[mod].t),
      h('header', { class: 'rec-h' }, emo(mod, 'xl'), h('div', null, h('small', null, M[mod].one), h('h1', null, E.title(mod, r, ST.data)), h('div', { class: 'rec-meta' }, pill(mod, r.status), r.updatedAt ? h('span', null, '🕒 آخر تحديث ' + dt(E.g(r.updatedAt))) : null))),
      its.length ? h('div', { class: 'rec-alert' }, its.map(x => h('div', null, '⚠️ ', h('b', null, x.title), x.due ? ' — ' + dt(x.due) + ' (' + days(x.days) + ')' : '', x.also.length ? ' · ' + x.also.join(' · ') : ''))) : null,
      amt ? h('div', { class: 'rec-money' }, h('small', null, mod === 'executions' ? 'المتبقي' : mod === 'violations' ? 'قيمة المخالفة' : mod === 'contracts' ? 'قيمة العقد' : 'قيمة المطالبة'), h('b', null, money(amt)), ex != null ? h('div', { class: 'bar' }, h('i', { style: 'width:' + Math.round(ex * 100) + '%' }), h('span', null, 'تم تحصيل ' + Math.round(ex * 100) + '%')) : null) : null,
      h('section', { class: 'panel' }, h('h2', null, '🗂️ البيانات'),
        h('dl', { class: 'dl' }, fs.filter(([f]) => f[2] !== 'a').map(([f, v]) => h('div', null, h('dt', null, f[1]), h('dd', null, v)))),
        fs.filter(([f]) => f[2] === 'a').map(([f, v]) => h('div', { class: 'area-f' }, h('b', null, f[1]), h('p', null, v.length > 900 ? v.slice(0, 900) + '…' : v)))),
      h('section', { class: 'panel' }, h('h2', null, '🔗 الملف الموحد', h('span', { class: 'n' }, String(rel.length))),
        rel.length ? h('div', { class: 'rel' }, rel.map(x => h('a', { class: 'row', href: '#/r/' + x.mod + '/' + encodeURIComponent(x.r.id) }, emo(x.mod, 'sm'), h('div', { class: 'row-tx' }, h('b', null, E.title(x.mod, x.r, ST.data)), h('small', null, M[x.mod].one + ' · ' + x.why + (subOf(x.mod, x.r) ? ' · ' + subOf(x.mod, x.r) : ''))), pill(x.mod, x.r.status)))) : h('p', { class: 'muted' }, 'ما لقيت معاملات مرتبطة بنفس القضية أو نفس الأطراف.')),
      h('div', { class: 'rec-foot' }, DEMO ? null : h('a', { class: 'chip-btn', href: '../', target: '_blank', rel: 'noopener' }, '✏️ التعديل حاليًا من البرنامج الحالي')));
  }

  /* ---------- الموقف المالي ---------- */

  /* ---------- التقرير (PDF / Excel) ---------- */
  function reportData() {
    const D = ST.data, t = today(), F = E.finance(D);
    const rws = m => (D[m] || []).filter(r => r && !r.deleted);
    const openCases = rws('cases').filter(r => E.isOpen('cases', r));
    const in30 = rws('hearings').filter(r => { const g = E.g(r.date); return g && g >= t && E.diff(g, t) <= 30 && E.isOpen('hearings', r); });
    const pr = E.visible(E.priorities(D, { today: t, admin: ST.admin }), ST.state, t).slice(0, 8);
    return { D, t, F, openCases, in30, pr };
  }
  const dueTxt = x => x.days == null ? '—' : x.days < 0 ? 'متأخر ' + (-x.days) + ' يوم' : x.days === 0 ? 'اليوم' : 'بعد ' + x.days + ' يوم';
  function viewReport() {
    const { D, t, F, openCases, in30, pr } = reportData();
    const nf = fmtN;
    const fD = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const fM = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const d = iso => fD.format(new Date(iso + 'T00:00:00Z'));
    const max = Math.max(F.execClaim.v, 1), pct = v => Math.max(2, Math.round(v / max * 100));
    const esc = x => String(x == null ? '' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const scales = '<svg viewBox="0 0 400 400" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="200" cy="200" r="190" stroke-dasharray="2 10"/><circle cx="200" cy="200" r="172" stroke-width="1.5"/><path d="M200 70v250M120 110h160M200 70l-10 -18 10 -18 10 18z"/><path d="M120 110l-40 90M120 110l40 90M70 200h100a50 34 0 0 1-100 0zM280 110l-40 90M280 110l40 90M230 200h100a50 34 0 0 1-100 0z"/><path d="M150 330h100l-12 -18h-76z"/></svg>';
    const by = ST.me && ST.me.name ? ' · بواسطة ' + esc(ST.me.name) : '';
    const paper = h('article', { class: 'paper', html: `
  <div class="wm2"></div><div class="wm1"></div><div class="wm3">${scales}</div>
  <header class="rh"><div><div class="dept">الإدارة القانونية · شركة تمكين الدولية</div><h1>تقرير الموقف القانوني</h1><div class="per">الفترة: ${fM.format(new Date(t + 'T00:00:00Z'))} · أُعدّ تلقائيًا في ${d(t)}${by}</div></div><div class="logo" role="img" aria-label="شعار تمكين"></div></header>
  <div class="rule"></div>
  <div class="sum">عندك <b>${openCases.length}</b> قضايا مفتوحة، و<b>${in30.length}</b> جلسات خلال 30 يوم. المتبقي للتحصيل <b>${nf(F.execRemain.v)} ر.س</b> من مطالبات تنفيذ قيمتها ${nf(F.execClaim.v)} ر.س، والمخالفات غير المسددة ${nf(F.violUnpaid.v)} ر.س.</div>
  <div class="kp">
    <div style="--k:var(--a2)"><small>القضايا المفتوحة</small><b>${openCases.length}</b></div>
    <div style="--k:#e7a417"><small>جلسات خلال 30 يوم</small><b>${in30.length}</b></div>
    <div style="--k:#e0566f"><small>المتبقي للتحصيل (ر.س)</small><b>${nf(F.execRemain.v)}</b></div>
    <div style="--k:var(--a1)"><small>مخالفات غير مسددة (ر.س)</small><b>${nf(F.violUnpaid.v)}</b></div>
  </div>
  <h2>التنفيذ والتحصيل (كل رقم منفصل، ما يُجمع مع غيره)</h2>
  <div class="bars">
    <div class="br"><span>مطالبات التنفيذ</span><span class="t"><i style="width:${pct(F.execClaim.v)}%"></i></span><b>${nf(F.execClaim.v)} SAR</b></div>
    <div class="br pd"><span>المحصّل</span><span class="t"><i style="width:${pct(F.execPaid.v)}%"></i></span><b>${nf(F.execPaid.v)} SAR</b></div>
    <div class="br rm"><span>المتبقي</span><span class="t"><i style="width:${pct(F.execRemain.v)}%"></i></span><b>${nf(F.execRemain.v)} SAR</b></div>
  </div>
  <h2>أهم المواعيد القادمة</h2>
  ${pr.length ? `<table><thead><tr><th>البند</th><th>النوع</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>
  ${pr.map(x => `<tr><td>${esc(x.title)}<br><span style="color:#56607e;font-size:10.5px">${esc(x.sub)}</span></td><td>${esc(E.MODS[x.mod].one)}</td><td class="nm">${x.due ? d(x.due) : '—'}</td><td><span class="tag ${x.days < 0 ? 'bad' : x.days <= 2 ? 'warn' : 'info'}">${dueTxt(x)}</span></td></tr>`).join('')}
  </tbody></table>` : '<div class="sum">ما فيه مواعيد تحتاجك الآن.</div>'}
  <h2>القضايا المفتوحة (${openCases.length})</h2>
  ${openCases.length ? `<table><thead><tr><th>القضية</th><th>المحكمة</th><th>الحالة</th><th>قيمة المطالبة</th></tr></thead><tbody>
  ${openCases.map(r => `<tr><td>${esc(E.title('cases', r, D))}</td><td>${esc(r.court || '—')}</td><td>${esc(r.status || '—')}</td><td class="nm">${E.num(r.claimAmount) ? nf(E.num(r.claimAmount)) + ' ر.س' : '—'}</td></tr>`).join('')}
  </tbody></table>` : '<div class="sum">ما فيه قضايا مفتوحة.</div>'}
  <footer class="rf"><span>كل رقم في هذا التقرير محسوب من سجلات البرنامج وقت إعداده، ويمكن الرجوع لمصدره داخل البرنامج. سري · للاستخدام الداخلي.</span><span class="stamp">أُعدّ آليًا<br>من سجلات<br>البرنامج</span></footer>` });
    return h('div', { class: 'desk' },
      h('div', { class: 'tools-r' }, h('span', { class: 'lbl' }, '📄 تقرير الموقف القانوني'),
        h('button', { class: 'chip-btn', type: 'button', onclick: () => { const o = document.title; document.title = 'تقرير الموقف القانوني ' + t; print(); setTimeout(() => { document.title = o; }, 500); } }, '⬇️ PDF'),
        h('button', { class: 'chip-btn', type: 'button', onclick: reportExcel }, '📊 Excel')),
      paper);
  }
  function reportExcel() {
    const { D, t, F, openCases, pr } = reportData();
    const q = v => { const x = String(v == null ? '' : v); return /[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x; };
    const L = [];
    const row = (...a) => L.push(a.map(q).join(','));
    row('تقرير الموقف القانوني — شركة تمكين الدولية'); row('تاريخ الإعداد', t); row('');
    row('البند', 'القيمة (ر.س)', 'عدد السجلات');
    [['مطالبات التنفيذ', F.execClaim], ['المحصّل', F.execPaid], ['المتبقي للتحصيل', F.execRemain], ['مطالبات لصالح الشركة', F.claimsFor], ['مطالبات ضد الشركة', F.claimsAgainst], ['أحكام لصالح الشركة', F.awardedFor], ['أحكام ضد الشركة', F.awardedAgainst], ['إجمالي المخالفات', F.violTotal], ['مخالفات غير مسددة', F.violUnpaid], ['مخالفات مسددة', F.violPaid]]
      .forEach(([l, b]) => b && row(l, Math.round(b.v || 0), b.n || 0));
    row(''); row('أهم المواعيد'); row('البند', 'التفاصيل', 'النوع', 'التاريخ', 'الحالة');
    pr.forEach(x => row(x.title, x.sub, E.MODS[x.mod].one, x.due || '', dueTxt(x)));
    row(''); row('القضايا المفتوحة'); row('القضية', 'المحكمة', 'الحالة', 'قيمة المطالبة (ر.س)');
    openCases.forEach(r => row(E.title('cases', r, D), r.court || '', r.status || '', E.num(r.claimAmount) || ''));
    const blob = new Blob(['﻿' + L.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = h('a', { href: URL.createObjectURL(blob), download: 'تقرير-الموقف-القانوني-' + t + '.csv' });
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    toast('📊 نزل ملف Excel');
  }
  function viewMoney() {
    const F = E.finance(ST.data);
    const card = (e, l, b, c, note) => h('button', { type: 'button', class: 'mcard ' + c, onclick: () => sources(l, b) }, h('div', { class: 'mc-h' }, h('span', { class: 'k-e' }, e), h('small', null, l)), h('b', null, money(b.v)), h('em', null, fmtN(b.n) + ' سجل' + (note ? ' · ' + note : '') + ' · اضغط لمعرفة المصدر'));
    const pct = Math.round(F.collectRate * 100);
    return h('div', { class: 'money' },
      h('header', { class: 'ph' }, h('span', { class: 'emo lg', style: '--c:#22d3ee' }, '💹'), h('div', null, h('h1', null, 'الموقف المالي'), h('p', null, 'محسوب من السجلات مباشرة. كل رقم يوضح مصدره عند الضغط عليه. المطالبة والحكم والتنفيذ والتحصيل منفصلة ولا تُجمع مع بعض.')), h('a', { class: 'chip-btn', href: '#/report', style: 'margin-inline-start:auto' }, '📄 التقرير PDF / Excel')),
      h('section', { class: 'mgrp' }, h('h2', null, '💰 التنفيذ والتحصيل'), h('div', { class: 'mgrid' }, card('📄', 'مطالبات التنفيذ', F.execClaim, 'cyan', 'بدون الملغى'), card('✅', 'المحصّل', F.execPaid, 'ok'), card('⏳', 'المتبقي للتحصيل', F.execRemain, 'red', 'الطلبات المفتوحة')),
        h('div', { class: 'bar big' }, h('i', { style: 'width:' + pct + '%' }), h('span', null, 'نسبة التحصيل ' + pct + '%'))),
      h('section', { class: 'mgrp' }, h('h2', null, '⚖️ القضايا'), h('div', { class: 'mgrid' }, card('📈', 'مطالبات لصالح الشركة', F.claimsFor, 'cyan'), card('📉', 'مطالبات ضد الشركة', F.claimsAgainst, 'red'), card('🏆', 'أحكام لصالح الشركة', F.awardedFor, 'ok'), card('⚠️', 'أحكام ضد الشركة', F.awardedAgainst, 'warn'))),
      h('section', { class: 'mgrp' }, h('h2', null, '🚨 المخالفات'), h('div', { class: 'mgrid' }, card('🧮', 'إجمالي المخالفات', F.violTotal, 'cyan'), card('⏳', 'غير مسددة', F.violUnpaid, 'red'), card('💳', 'مسددة', F.violPaid, 'warn'), card('🛡️', 'ملغاة (وفّرت على الشركة)', F.violSaved, 'ok'))),
      h('section', { class: 'mgrp' }, h('h2', null, '📑 أخرى'), h('div', { class: 'mgrid' }, card('📑', 'قيمة العقود السارية', F.contractValue, 'cyan'), card('🏛️', 'رسوم التصديقات', F.attestFees, 'warn'))),
      h('p', { class: 'muted' }, 'أتعاب المحامين والمصاريف القانونية غير مسجلة في البيانات الحالية، فما تظهر هنا. ما أختلق أي رقم.'));
  }
  function sources(title, b) {
    const L = b.src.slice().sort((x, y) => y.v - x.v);
    drawer('🔎 مصدر الرقم: ' + title, money(b.v) + ' من ' + fmtN(L.length) + ' سجل', L.slice(0, 300).map(s => { const r = E.byId(ST.data, s.mod, s.id); return h('a', { class: 'row', href: '#/r/' + s.mod + '/' + encodeURIComponent(s.id), onclick: closeDrawer }, emo(s.mod, 'sm'), h('div', { class: 'row-tx' }, h('b', null, E.title(s.mod, r, ST.data)), h('small', null, subOf(s.mod, r))), h('strong', { class: 'amt' }, money(s.v))); }));
  }

  /* ---------- الدرج ---------- */
  function drawer(title, sub, kids) {
    closeDrawer();
    const w = h('div', { class: 'drawer-w' }, h('div', { class: 'scrim', onclick: closeDrawer }),
      h('aside', { class: 'drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
        h('header', null, h('div', null, h('h2', null, title), sub ? h('p', null, sub) : null), h('button', { class: 'ghost-btn', type: 'button', 'aria-label': 'إغلاق', onclick: closeDrawer }, '✕')),
        h('div', { class: 'drawer-b' }, kids.length ? kids : h('p', { class: 'muted' }, 'لا يوجد شيء.'))));
    document.body.append(w); w.querySelector('button')?.focus();
  }
  function closeDrawer() { document.querySelector('.drawer-w')?.remove(); }

  /* ---------- مركز الأوامر ---------- */
  const SUG = ['جلسات هذا الأسبوع', 'كم المتبقي للتحصيل؟', 'المخالفات التي تحتاج اعتراض', 'العقود التي ستنتهي الشهر القادم', 'أهم ما يحتاجني اليوم', 'جهز تقرير شهر 11'];
  function results(text) {
    const t = today(); const c = E.parse(text, t); const out = [];
    const listGo = (mod, L, title) => () => drawer(M[mod].e + ' ' + title, fmtN(L.length) + ' سجل', L.map(r => h('a', { class: 'row', href: '#/r/' + mod + '/' + encodeURIComponent(r.id), onclick: closeDrawer }, emo(mod, 'sm'), h('div', { class: 'row-tx' }, h('b', null, E.title(mod, r, ST.data)), h('small', null, subOf(mod, r))), pill(mod, r.status))));
    if (c.type === 'empty') return out;
    if (c.type === 'today') out.push({ e: '✨', t: 'أهم ما يحتاجك اليوم', s: 'شاشة اليوم مرتبة بالأولوية', go: () => { location.hash = '#/today'; } });
    if (c.type === 'money') { const F = E.finance(ST.data); const b = c.mod === 'violations' ? F.violUnpaid : F.execRemain; out.push({ e: '💰', t: c.mod === 'violations' ? 'المخالفات غير المسددة' : 'المتبقي للتحصيل', v: money(b.v), s: c.mod === 'violations' ? fmtN(b.n) + ' مخالفة' : 'من ' + fmtN(b.n) + ' طلب · المحصّل ' + money(F.execPaid.v), go: () => sources(c.mod === 'violations' ? 'المخالفات غير المسددة' : 'المتبقي للتحصيل', b) }, { e: '💹', t: 'الموقف المالي الكامل', go: () => { location.hash = '#/money'; } }); }
    if (c.type === 'list') { const L = E.runList(ST.data, c, t); out.push({ e: M[c.mod].e, t: c.label, v: fmtN(L.length), s: L[0] ? 'أولها: ' + E.title(c.mod, L[0], ST.data) : 'لا يوجد', go: listGo(c.mod, L, c.label) }); }
    if (c.type === 'report') out.push({ e: '📄', t: 'تقرير الموقف القانوني', s: 'محسوب من سجلاتك · PDF و Excel', go: () => { location.hash = '#/report'; } });
    if (c.type === 'add') out.push({ e: c.mod ? M[c.mod].e : '➕', t: 'إضافة ' + (c.mod ? M[c.mod].one : 'سجل'), s: 'الإضافة حاليًا من البرنامج الحالي، والإضافة الذكية جاية هنا', go: () => { if (!DEMO) window.open('../', '_blank', 'noopener'); else toast('➕ الإضافة الذكية جاية في المرحلة القادمة'); } });
    const hits = E.search(ST.data, text, { admin: ST.admin });
    for (const x of hits.slice(0, 8)) out.push({ e: M[x.mod].e, t: E.title(x.mod, x.r, ST.data), s: M[x.mod].one + (subOf(x.mod, x.r) ? ' · ' + subOf(x.mod, x.r) : ''), go: () => { location.hash = '#/r/' + x.mod + '/' + encodeURIComponent(x.r.id); } });
    return out;
  }
  function palette(seed) {
    document.querySelector('.pal-w')?.remove();
    const inp = h('input', { class: 'pal-in', type: 'text', value: seed || '', placeholder: 'اكتب أمرك بالعربي…', autocomplete: 'off', 'aria-label': 'مربع الأوامر' });
    const res = h('div', { class: 'pal-res', role: 'listbox' });
    let L = [], sel = 0;
    const close = () => w.remove();
    const draw = () => {
      if (!inp.value.trim()) { rc(res, h('div', { class: 'pal-hint' }, 'جرّب:'), h('div', { class: 'sugs' }, SUG.map(s => h('button', { type: 'button', onclick: () => { inp.value = s; sel = 0; draw(); inp.focus(); } }, s)))); L = []; return; }
      L = results(inp.value); sel = Math.min(sel, Math.max(0, L.length - 1));
      rc(res, ...(L.length ? L.map((x, i) => h('button', { type: 'button', class: 'pal-it' + (i === sel ? ' on' : ''), role: 'option', onmouseenter: () => { sel = i; mark(); }, onclick: () => { close(); x.go(); } }, h('span', { class: 'emo sm' }, x.e), h('span', { class: 'pal-tx' }, h('b', null, x.t), x.s ? h('small', null, x.s) : null), x.v ? h('strong', null, x.v) : null)) : [h('div', { class: 'pal-hint' }, 'ما فهمت الأمر. جرّب: جلسات، متبقي، مخالفات، عقود، أو اكتب اسم طرف.')]));
    };
    const mark = () => res.querySelectorAll('.pal-it').forEach((b, i) => b.classList.toggle('on', i === sel));
    inp.addEventListener('input', () => { sel = 0; draw(); });
    inp.addEventListener('keydown', e => {
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(L.length - 1, sel + 1); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); mark(); }
      else if (e.key === 'Enter' && L[sel]) { e.preventDefault(); const x = L[sel]; close(); x.go(); }
    });
    const w = h('div', { class: 'pal-w' }, h('div', { class: 'scrim', onclick: close }), h('div', { class: 'pal', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'مركز الأوامر' },
      h('div', { class: 'pal-top' }, h('span', { class: 'cmd-ic' }, '⌘'), inp, h('kbd', null, 'Esc')), res,
      h('div', { class: 'pal-foot' }, h('span', null, '↑↓ للتنقل · Enter للتنفيذ'), h('span', null, '🔒 يُنفَّذ داخل البرنامج ولا يُرسل شيئًا للخارج'))));
    document.body.append(w); draw(); setTimeout(() => inp.focus(), 10);
  }
  document.addEventListener('keydown', e => {
    const k = (e.key || '').toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'k' || k === 'ن')) { e.preventDefault(); palette(''); }
    else if (e.key === 'Escape') closeDrawer();
    else if (k === '/' && !/INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName || '')) { e.preventDefault(); palette(''); }
  });

  /* ---------- البيانات ---------- */
  function ingest(list) {
    for (const { path, data } of list) {
      const i = path.indexOf('/'); if (i < 0) continue;
      const col = path.slice(0, i), id = path.slice(i + 1);
      if (!M[col] || id.includes('/')) continue;
      const arr = ST.data[col] || (ST.data[col] = []);
      const j = arr.findIndex(x => x.id === id);
      const row = data ? Object.assign({ id }, data) : null;
      if (j >= 0) { if (row) arr[j] = row; else arr.splice(j, 1); } else if (row) arr.push(row);
    }
    for (const k of Object.keys(ST.data)) ST.data[k] = ST.data[k].slice(); // يُبطل الفهارس المؤقتة
  }
  const synthetic = r => !!(r && (r.synthetic || /^(demo|syn)-/.test(String(r.id || ''))));
  async function loadAll(since) {
    const size = 1000; let from = 0; const got = []; let cur = ST.cursor;
    for (;;) {
      let q = sb.from('records').select('path,data,updated_at').eq('owner', WS);
      if (since) q = q.gte('updated_at', new Date(Date.parse(since) - 60000).toISOString()).order('updated_at');
      const { data, error } = await q.order('path').range(from, from + size - 1);
      if (error) throw error;
      for (const r of data) { if (!synthetic(Object.assign({ id: r.path.split('/').pop() }, r.data))) got.push({ path: r.path, data: r.data }); if (r.updated_at > cur) cur = r.updated_at; }
      if (data.length < size) break; from += size;
    }
    if (!since) ST.data = {};
    ingest(got); ST.cursor = cur;
  }
  async function refresh(full) {
    try { await loadAll(full ? null : ST.cursor); ST.sync = { ok: true, at: Date.now(), err: null }; ST.loaded = true; }
    catch (e) { ST.sync = Object.assign({}, ST.sync, { err: e.message || 'خطأ' }); }
    renderSync(); const v = $('#view')?.firstElementChild; if (v && v._paint) { v._paint(); renderNav(); } else if (full) route(); else renderNav();
  }

  /* ---------- الدخول ---------- */
  const toEmail = u => { u = String(u || '').trim().toLowerCase().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)); return u.includes('@') ? u : u + '@users.tamkeen.local'; };
  function loginView(msg) {
    return new Promise(resolve => {
      const u = h('input', { type: 'text', autocomplete: 'username', placeholder: 'اسم المستخدم', required: true, dir: 'auto' });
      const p = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'كلمة المرور', required: true });
      const rem = h('input', { type: 'checkbox', checked: localStorage.getItem('tl_remember') !== '0' });
      const m = h('p', { class: 'login-msg', role: 'alert' }, msg || '');
      const btn = h('button', { class: 'btn-main', type: 'submit' }, 'دخول');
      const f = h('form', { class: 'login-card', onsubmit: async e => {
        e.preventDefault(); btn.disabled = true; m.textContent = 'جارٍ الدخول…';
        try { localStorage.setItem('tl_remember', rem.checked ? '1' : '0'); } catch (x) { }
        const { data, error } = await sb.auth.signInWithPassword({ email: toEmail(u.value), password: p.value });
        p.value = ''; btn.disabled = false;
        if (error || !data || !data.session) { m.textContent = 'اسم المستخدم أو كلمة المرور غير صحيحة.'; return; }
        resolve(data.session);
      } }, h('img', { src: 'tamkeen-logo.png', alt: 'تمكين', class: 'login-logo' }), h('h1', null, 'تمكين القانوني'), h('p', { class: 'login-sub' }, 'الإصدار الجديد · نفس حسابك في البرنامج الحالي'), u, p, h('label', { class: 'rem' }, rem, ' تذكرني على هذا الجهاز'), btn, m);
      rc(document.body, sky(), h('div', { class: 'login-w' }, f));
      u.focus();
    });
  }
  async function boot() {
    if (DEMO) {
      ST.me = { name: 'أحمد (عرض تجريبي)' }; ST.role = 'owner'; ST.admin = true;
      shell(); route();
      setTimeout(() => { ST.data = window.TL_DEMO(today()); ST.loaded = true; ST.sync = { ok: true, at: Date.now() }; renderSync(); route(); }, 350);
      return;
    }
    if (!window.supabase || !window.supabase.createClient) { rc(document.body, h('div', { class: 'login-w' }, h('div', { class: 'login-card' }, h('h1', null, 'تعذر الاتصال'), h('p', null, 'ما قدرت أحمّل خدمة الدخول. تأكد من الإنترنت وحدّث الصفحة.')))); return; }
    const store = { getItem: k => { try { return (localStorage.getItem('tl_remember') === '0' ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } }, setItem: (k, v) => { try { const r = localStorage.getItem('tl_remember') !== '0'; (r ? localStorage : sessionStorage).setItem(k, v); (r ? sessionStorage : localStorage).removeItem(k); } catch (e) { } }, removeItem: k => { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { } } };
    sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: store } });
    let { data: { session } } = await sb.auth.getSession();
    if (!session) session = await loginView();
    const { data: role, error } = await sb.rpc('my_role');
    if (error || !role) { await sb.auth.signOut(); await loginView('هذا الحساب غير مضاف لمستخدمي البرنامج. اطلب إضافته من المسؤول.'); location.reload(); return; }
    ST.role = role; ST.admin = role === 'owner';
    const email = session.user.email || '';
    let name = email.split('@')[0];
    try { const { data: mm } = await sb.from('members').select('name').eq('email', email).maybeSingle(); if (mm && mm.name) name = mm.name; } catch (e) { }
    ST.me = { name };
    shell(); route();
    await refresh(true);
    setInterval(() => refresh(false), 2 * 60 * 1000);
    setInterval(() => refresh(true), 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - (ST.sync.at || 0) > 60000) refresh(false); });
  }
  boot();
})();
