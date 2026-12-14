/* تمكين القانوني — المحرك (منطق صافٍ بلا واجهة، يعمل في المتصفح وفي اختبارات node)
   - priorities(): ما يحتاج اهتمامك اليوم، بند واحد لكل معاملة، مرتب بالموعد والخطورة والمبلغ.
   - finance(): الموقف المالي الموحد بدون ازدواج (مطالبة ≠ حكم ≠ تنفيذ ≠ تحصيل) مع مصدر كل رقم.
   - parse(): فهم الأوامر العربية بقواعد ثابتة محلية بلا أي خدمة ذكاء خارجية. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TLE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const DAY = 864e5;

  /* ---------- أدوات التاريخ ---------- */
  function riyadhToday(now) {
    const d = now ? new Date(now) : new Date();
    return new Date(d.getTime() + 3 * 3600e3).toISOString().slice(0, 10);
  }
  function g(v) {
    if (!v) return null;
    if (typeof v === 'object') v = v.g || v.date || null;
    if (typeof v !== 'string') return null;
    const m = v.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[0] : null;
  }
  const ms = iso => Date.parse(iso + 'T00:00:00Z');
  const iso = t => new Date(t).toISOString().slice(0, 10);
  function addDays(d, n) { return iso(ms(d) + n * DAY); }
  function diff(a, today) { return a ? Math.round((ms(a) - ms(today)) / DAY) : null; }
  function monthRange(y, m) { const s = new Date(Date.UTC(y, m - 1, 1)); const e = new Date(Date.UTC(y, m, 0)); return [iso(s.getTime()), iso(e.getTime())]; }
  const num = v => { const n = typeof v === 'string' ? Number(v.replace(/[,،\s]/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))) : Number(v); return Number.isFinite(n) ? n : 0; };

  /* ---------- الأقسام ---------- */
  const MODS = {
    cases: { t: 'القضايا', one: 'قضية', e: '⚖️', c: '#ff5c8a', closed: ['منتهية'] },
    hearings: { t: 'الجلسات', one: 'جلسة', e: '📅', c: '#ffb020', closed: ['منعقدة', 'ملغاة'] },
    taradi: { t: 'جلسات التراضي', one: 'جلسة تراضي', e: '🤝', c: '#2dd4bf', closed: ['تم الصلح', 'تعذر الصلح', 'ملغاة', 'محولة إلى قضية'] },
    executions: { t: 'التنفيذ والتحصيل', one: 'طلب تنفيذ', e: '💰', c: '#ff7a45', closed: ['منتهي', 'ملغى'] },
    violations: { t: 'المخالفات', one: 'مخالفة', e: '🚨', c: '#ff4d4f', closed: ['مسددة', 'ملغاة', 'نهائية'] },
    contracts: { t: 'العقود وعملاء الجملة', one: 'عقد', e: '📑', c: '#34d399', closed: ['منتهٍ', 'مؤرشف'] },
    bonds: { t: 'السندات', one: 'سند', e: '🧾', c: '#eab308', closed: ['ملغى'] },
    attest: { t: 'التصديقات', one: 'تصديق', e: '🏛️', c: '#38bdf8', closed: ['مُسلَّم', 'ملغى'] },
    requests: { t: 'الطلبات القانونية', one: 'طلب', e: '📥', c: '#60a5fa', closed: ['مغلق', 'مرفوض', 'ملغى'] },
    consults: { t: 'الاستشارات', one: 'استشارة', e: '💬', c: '#a78bfa', closed: ['معتمد'] },
    investigations: { t: 'التحقيقات', one: 'تحقيق', e: '🕵️', c: '#c084fc', closed: ['مغلق'], admin: true },
    poa: { t: 'الوكالات والتراخيص', one: 'وكالة', e: '📜', c: '#22d3ee', closed: ['ملغاة'] },
    lawyers: { t: 'المحامون', one: 'محامٍ', e: '👨‍⚖️', c: '#94a3b8', closed: ['غير نشط'] },
    bankrupt: { t: 'قائمة الإفلاس', one: 'منشأة', e: '📉', c: '#f87171', closed: [] },
  };
  const isOpen = (mod, r) => !(MODS[mod] && MODS[mod].closed.includes(r.status));

  function title(mod, r, data) {
    if (!r) return '';
    const j = (a, b) => [a, b].filter(Boolean).join(' ضد ');
    switch (mod) {
      case 'cases': return j(r.plaintiff, r.defendant) || r.subject || r.caseNo || 'قضية';
      case 'hearings': { const c = data && byId(data, 'cases', r.caseId); return c ? 'جلسة: ' + title('cases', c) : 'جلسة'; }
      case 'taradi': return j(r.plaintiff, r.defendant) || r.subject || 'جلسة تراضي';
      case 'executions': return r.respondent || r.reqNo || 'طلب تنفيذ';
      case 'violations': return [r.authority, r.number].filter(Boolean).join(' · ') || r.reason || 'مخالفة';
      case 'contracts': return r.trade_name || r.title || r.customer_code || 'عقد';
      case 'bonds': return [r.debtor, r.bondNo].filter(Boolean).join(' · ') || 'سند';
      case 'poa': return [r.kind, r.holder || r.number].filter(Boolean).join(' · ') || 'وكالة';
      case 'lawyers': case 'bankrupt': return r.name || '—';
      default: return r.title || r.subject || r.name || '—';
    }
  }
  const idx = new WeakMap();
  function byId(data, mod, id) {
    if (!id || !data[mod]) return null;
    let m = idx.get(data[mod]);
    if (!m) { m = new Map(data[mod].map(x => [x.id, x])); idx.set(data[mod], m); }
    return m.get(id) || null;
  }

  /* ---------- الأولويات ---------- */
  function priorities(data, opt) {
    opt = opt || {};
    const today = opt.today || riyadhToday();
    const out = [];
    const add = (mod, r, kind, t, sub, due, sev, amount) => {
      const days = due ? diff(due, today) : null;
      out.push({ mod, id: r.id, r, kind, title: t, sub: sub || '', due: due || null, days, sev, amount: amount || 0 });
    };
    const rows = m => (data[m] || []).filter(r => r && !r.deleted);
    const lbl = (m, r) => title(m, r, data);

    for (const r of rows('hearings')) {
      const d = g(r.date); if (!d) continue;
      const dd = diff(d, today);
      if (r.status === 'مجدولة' || r.status === 'مؤجلة' || !r.status) {
        if (dd < 0 && !r.result) add('hearings', r, 'h_noresult', 'جلسة مضى موعدها بدون نتيجة', lbl('hearings', r), d, 'bad');
        else if (dd >= 0 && dd <= 14) add('hearings', r, 'h_soon', dd === 0 ? 'جلسة اليوم' + (r.time ? ' الساعة ' + r.time : '') : 'جلسة قادمة', lbl('hearings', r) + (r.attendee ? ' · يحضرها ' + r.attendee : ''), d, dd <= 2 ? 'bad' : 'warn');
      }
      const td = g(r.tasksDue);
      if (r.nextTasks && td && !r.tasksDone) add('hearings', r, 'h_tasks', 'مهام بعد الجلسة', String(r.nextTasks).slice(0, 90), td, diff(td, today) <= 1 ? 'bad' : 'warn');
    }
    for (const r of rows('taradi')) {
      if (!isOpen('taradi', r)) continue; const d = g(r.date); if (!d) continue; const dd = diff(d, today);
      if (dd < 0 && !r.result) add('taradi', r, 't_noresult', 'جلسة تراضي بدون نتيجة', lbl('taradi', r), d, 'warn');
      else if (dd >= 0 && dd <= 14) add('taradi', r, 't_soon', dd === 0 ? 'جلسة تراضي اليوم' : 'جلسة تراضي قادمة', lbl('taradi', r), d, dd <= 2 ? 'bad' : 'warn');
    }
    for (const r of rows('cases')) {
      if (!isOpen('cases', r)) continue;
      for (const x of (Array.isArray(r.deadlines) ? r.deadlines : [])) {
        const d = g(x.date); if (!d || x.done) continue; const dd = diff(d, today);
        if (dd <= 30) add('cases', r, 'c_dl', x.label || x.kind || 'مهلة نظامية', lbl('cases', r), d, dd <= 3 ? 'bad' : 'warn', num(r.claimAmount));
      }
    }
    for (const r of rows('violations')) {
      if (!isOpen('violations', r) || r.recordKind === 'تفاصيل إضافية') continue;
      const amt = num(r.amount), objDone = !!(r.objRef || g(r.objDate));
      const od = g(r.objDeadline), pd = g(r.payDeadline), ld = g(r.deadline);
      if (od && !objDone && r.status !== 'قيد الاعتراض') { const dd = diff(od, today); if (dd <= 21) add('violations', r, 'v_obj', dd < 0 ? 'فاتت مهلة الاعتراض' : 'آخر موعد للاعتراض', lbl('violations', r) + (r.reason ? ' · ' + r.reason : ''), od, dd <= 3 ? 'bad' : 'warn', amt); }
      if (pd) { const dd = diff(pd, today); if (dd <= 14) add('violations', r, 'v_pay', dd < 0 ? 'فات موعد السداد' : 'آخر موعد للسداد', lbl('violations', r), pd, dd <= 3 ? 'bad' : 'warn', amt); }
      if (ld && !od && !pd) { const dd = diff(ld, today); if (dd <= 21) add('violations', r, 'v_legacy', 'مهلة غير مصنفة', lbl('violations', r), ld, 'warn', amt); }
      if (!od && !pd && !ld && r.status === 'غير مسدد') add('violations', r, 'v_nodl', 'مخالفة بدون مهلة مسجلة', lbl('violations', r), null, 'info', amt);
    }
    for (const r of rows('executions')) {
      if (!isOpen('executions', r)) continue; const rem = num(r.remaining); if (!(rem > 0)) continue;
      const last = g(r.updatedAt) || g(r.createdAt) || g(r.filed); const age = last ? -diff(last, today) : null;
      if (age != null && age >= 30) add('executions', r, 'e_follow', 'طلب تنفيذ يحتاج متابعة', lbl('executions', r) + ' · بدون تحديث من ' + age + ' يوم', null, age >= 90 ? 'warn' : 'info', rem);
    }
    for (const r of rows('contracts')) {
      if (!isOpen('contracts', r)) continue;
      const end = g(r.end); const n = parseInt(r.noticeDays, 10);
      if (end && n > 0) { const nd = addDays(end, -n); const dd = diff(nd, today); if (dd >= -3 && dd <= 30) add('contracts', r, 'ct_notice', 'آخر موعد لإشعار عدم التجديد', lbl('contracts', r), nd, dd <= 5 ? 'bad' : 'warn', num(r.value)); }
      if (end) { const dd = diff(end, today); if (dd <= 60) add('contracts', r, 'ct_end', dd < 0 ? 'عقد منتهي ولم يُغلق' : 'عقد قريب الانتهاء', lbl('contracts', r), end, dd <= 7 ? 'bad' : 'warn', num(r.value)); }
    }
    for (const r of rows('poa')) {
      if (!isOpen('poa', r)) continue; const e = g(r.expiry); if (!e) continue; const dd = diff(e, today);
      if (dd <= 30) add('poa', r, 'p_exp', dd < 0 ? 'وكالة منتهية' : 'وكالة قريبة الانتهاء', lbl('poa', r), e, dd <= 7 ? 'bad' : 'warn');
    }
    for (const r of rows('bonds')) {
      if (!isOpen('bonds', r)) continue; const d = g(r.dueDate); if (!d) continue; const dd = diff(d, today);
      if (dd <= 30) add('bonds', r, 'b_due', dd < 0 ? 'سند مستحق' : 'سند يستحق قريبًا', lbl('bonds', r), d, dd <= 3 ? 'bad' : 'warn', num(r.amount));
    }
    for (const r of rows('requests')) {
      if (!isOpen('requests', r)) continue;
      const due = g(r.due); if (!due) { if (r.status === 'بانتظار الاعتماد') add('requests', r, 'r_appr', 'طلب بانتظار اعتمادك', lbl('requests', r), null, 'warn'); continue; }
      const dd = diff(due, today); if (dd <= 3) add('requests', r, 'r_due', dd < 0 ? 'طلب متأخر' : 'طلب موعده قريب', lbl('requests', r) + (r.dept ? ' · ' + r.dept : ''), due, dd <= 0 ? 'bad' : 'warn');
    }
    for (const r of rows('attest')) {
      if (!isOpen('attest', r)) continue;
      if (r.status === 'عليه ملاحظات') add('attest', r, 'a_notes', 'تصديق عليه ملاحظات من الغرفة', lbl('attest', r), null, 'warn');
      else { const s = g(r.submitted); const age = s ? -diff(s, today) : null; if (age != null && age >= 7 && r.status !== 'مُصدَّق') add('attest', r, 'a_wait', 'تصديق متأخر عند الغرفة', lbl('attest', r) + ' · من ' + age + ' يوم', null, 'info'); }
    }
    if (opt.admin) for (const r of rows('investigations')) {
      if (!isOpen('investigations', r)) continue; const o = g(r.opened); const age = o ? -diff(o, today) : null;
      add('investigations', r, 'i_open', 'تحقيق مفتوح', lbl('investigations', r) + (age != null ? ' · من ' + age + ' يوم' : ''), null, age != null && age > 30 ? 'warn' : 'info');
    }
    for (const r of rows('consults')) {
      if (!isOpen('consults', r)) continue; const d = g(r.date); const age = d ? -diff(d, today) : null;
      if (age != null && age >= 7) add('consults', r, 'co_open', 'استشارة لم تُعتمد', lbl('consults', r) + ' · من ' + age + ' يوم', null, 'info');
    }

    // دمج: بند واحد لكل معاملة، وبقية الأسباب تظهر تحته
    const by = new Map();
    for (const it of out) {
      it.score = score(it);
      const k = it.mod + ':' + it.id;
      const cur = by.get(k);
      if (!cur) by.set(k, Object.assign(it, { key: k, also: [] }));
      else if (it.score > cur.score) { by.set(k, Object.assign(it, { key: k, also: [cur.title].concat(cur.also) })); }
      else cur.also.push(it.title);
    }
    const list = [...by.values()];
    for (const it of list) { it.sig = [it.kind, it.due || '', it.r.updatedAt || it.r.rev || ''].join('|'); it.bucket = bucket(it); }
    list.sort((a, b) => b.score - a.score || String(a.due || '9').localeCompare(String(b.due || '9')));
    return list;
  }
  function score(it) {
    let s = it.sev === 'bad' ? 100 : it.sev === 'warn' ? 60 : 25;
    if (it.days != null) s += it.days < 0 ? Math.min(40, 10 - it.days) : Math.max(0, 35 - it.days * 4);
    if (it.kind === 'h_soon' && it.days === 0) s += 30;
    if (it.kind === 'c_dl' || it.kind === 'v_obj') s += 15;
    if (it.amount > 0) s += Math.min(20, Math.log10(it.amount) * 3);
    return Math.round(s);
  }
  function bucket(it) {
    if ((it.days != null && it.days <= 0) || it.sev === 'bad') return 'now';
    if ((it.days != null && it.days <= 7) || it.sev === 'warn') return 'week';
    return 'follow';
  }
  function visible(list, state, today) {
    state = state || {}; today = today || riyadhToday();
    return list.filter(it => {
      const z = state.snooze && state.snooze[it.key]; if (z && z > today) return false;
      const d = state.done && state.done[it.key]; if (d && d.sig === it.sig) return false;
      return true;
    });
  }

  /* ---------- المحرك المالي ---------- */
  function finance(data) {
    const rows = m => (data[m] || []).filter(r => r && !r.deleted);
    const S = () => ({ v: 0, n: 0, src: [] });
    const put = (b, mod, r, v) => { if (!v) return; b.v += v; b.n++; b.src.push({ mod, id: r.id, v }); };
    const F = {
      execClaim: S(), execPaid: S(), execRemain: S(),
      claimsFor: S(), claimsAgainst: S(), awardedFor: S(), awardedAgainst: S(),
      violTotal: S(), violUnpaid: S(), violPaid: S(), violSaved: S(),
      attestFees: S(), contractValue: S(),
    };
    for (const r of rows('executions')) {
      if (r.status === 'ملغى') continue;
      put(F.execClaim, 'executions', r, num(r.claimAmount));
      put(F.execPaid, 'executions', r, num(r.paid));
      if (isOpen('executions', r)) put(F.execRemain, 'executions', r, num(r.remaining));
    }
    for (const r of rows('cases')) {
      const against = r.side === 'مدعى عليها';
      put(against ? F.claimsAgainst : F.claimsFor, 'cases', r, num(r.claimAmount));
      put(against ? F.awardedAgainst : F.awardedFor, 'cases', r, num(r.awarded));
    }
    for (const r of rows('violations')) {
      if (r.recordKind === 'تفاصيل إضافية' || r.recordKind === 'إنذار') continue;
      const a = num(r.amount); put(F.violTotal, 'violations', r, a);
      if (r.status === 'مسددة') put(F.violPaid, 'violations', r, a);
      else if (r.status === 'ملغاة') put(F.violSaved, 'violations', r, a);
      else put(F.violUnpaid, 'violations', r, a);
    }
    for (const r of rows('attest')) put(F.attestFees, 'attest', r, num(r.fees));
    for (const r of rows('contracts')) if (isOpen('contracts', r)) put(F.contractValue, 'contracts', r, num(r.value));
    F.collectRate = F.execClaim.v ? F.execPaid.v / F.execClaim.v : 0;
    return F;
  }

  /* ---------- الأوامر العربية ---------- */
  function norm(s) {
    return String(s || '').replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[؟?!.,،]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  const WORDS = [
    ['taradi', /تراضي|صلح/], ['hearings', /جلس/], ['cases', /قضي|قضايا|دعو|دعاو/], ['executions', /تنفيذ|تحصيل/],
    ['violations', /مخالف/], ['contracts', /عقد|عقود|جمله|عميل|عملاء/], ['bonds', /سند|سندات|كمبيال|شيك/], ['attest', /تصديق|غرفه/],
    ['requests', /طلب|طلبات/], ['consults', /استشار/], ['investigations', /تحقيق/], ['poa', /وكال|ترخيص|تفويض/], ['lawyers', /محامي|محامين/],
  ];
  const MONTHS = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر'];
  function modOf(q) { for (const [m, re] of WORDS) if (re.test(q)) return m; return null; }
  function rangeOf(q, today) {
    const [Y, M] = today.split('-').map(Number);
    if (/اليوم/.test(q)) return { from: today, to: today, label: 'اليوم' };
    if (/بكره|بكرا|غدا/.test(q)) { const t = addDays(today, 1); return { from: t, to: t, label: 'بكرة' }; }
    if (/(الاسبوع|اسبوع) (القادم|الجاي|المقبل)/.test(q)) return { from: addDays(today, 7), to: addDays(today, 13), label: 'الأسبوع القادم' };
    if (/اسبوع/.test(q)) return { from: today, to: addDays(today, 6), label: 'هذا الأسبوع' };
    if (/(الشهر|شهر) (القادم|الجاي|المقبل)/.test(q)) { const ny = M === 12 ? Y + 1 : Y, nm = M === 12 ? 1 : M + 1; const [a, b] = monthRange(ny, nm); return { from: a, to: b, label: 'الشهر القادم' }; }
    let mo = null; const mm = q.match(/شهر (\d{1,2})\b/); if (mm) mo = +mm[1];
    if (!mo) MONTHS.forEach((n, i) => { if (q.includes(n)) mo = i + 1; });
    if (mo >= 1 && mo <= 12) { const y = mo > M ? Y - 1 : Y; const [a, b] = monthRange(y, mo); return { from: a, to: b, label: 'شهر ' + mo + ' ' + y, month: mo, year: y }; }
    if (/الشهر|شهر/.test(q)) { const [a, b] = monthRange(Y, M); return { from: today, to: b, label: 'باقي هذا الشهر' }; }
    return null;
  }
  function parse(text, today) {
    today = today || riyadhToday();
    const q = norm(text);
    if (!q) return { type: 'empty' };
    const mod = modOf(q), range = rangeOf(q, today);
    if (/^(اضف|اضافه|جديد|سجل|انشئ|ادخل)(\s|$)/.test(q)) return { type: 'add', mod };
    if (/تقرير|انجاز/.test(q)) return { type: 'report', range: range || rangeOf('هذا الشهر', today) };
    if (/متبقي|المتبقي|كم (المبلغ|باقي)|محصل|حصلنا|سدد|المسدد|موقف مالي|المال|فلوس|مبالغ/.test(q)) return { type: 'money', mod: mod === 'violations' ? 'violations' : 'executions' };
    if (mod === 'violations' && /اعتراض/.test(q)) return { type: 'list', mod, filter: 'needs_objection', label: 'مخالفات تحتاج اعتراضًا' };
    if (mod === 'contracts' && /تنتهي|انتهاء|ينتهي|منتهيه/.test(q)) { const r = range || rangeOf('الشهر القادم', today); return { type: 'list', mod, filter: 'ending', range: r, label: 'عقود تنتهي ' + r.label }; }
    if (mod === 'contracts' && /ناقص|غير مكتمل|نواقص/.test(q)) return { type: 'list', mod, filter: 'incomplete', label: 'ملفات عملاء ناقصة' };
    if ((mod === 'hearings' || mod === 'taradi') && range) return { type: 'list', mod, filter: 'in_range', range, label: MODS[mod].t + ' — ' + range.label };
    if (mod === 'hearings') { const r = rangeOf('هذا الاسبوع', today); return { type: 'list', mod, filter: 'in_range', range: r, label: 'الجلسات — ' + r.label }; }
    if (/اهم|اولوي|وش علي|ايش علي|يحتاج|متاخر|عاجل/.test(q)) return { type: 'today' };
    if (mod) return { type: 'list', mod, filter: 'open', label: MODS[mod].t + ' المفتوحة' };
    return { type: 'search', q: text.trim() };
  }
  function runList(data, cmd, today) {
    today = today || riyadhToday();
    const rows = (data[cmd.mod] || []).filter(r => r && !r.deleted);
    const inR = d => d && d >= cmd.range.from && d <= cmd.range.to;
    switch (cmd.filter) {
      case 'in_range': return rows.filter(r => isOpen(cmd.mod, r) && inR(g(r.date))).sort((a, b) => (g(a.date) + (a.time || '')).localeCompare(g(b.date) + (b.time || '')));
      case 'needs_objection': return rows.filter(r => isOpen('violations', r) && r.status !== 'قيد الاعتراض' && !(r.objRef || g(r.objDate)) && g(r.objDeadline) && diff(g(r.objDeadline), today) >= 0).sort((a, b) => g(a.objDeadline).localeCompare(g(b.objDeadline)));
      case 'ending': return rows.filter(r => isOpen('contracts', r) && inR(g(r.end))).sort((a, b) => g(a.end).localeCompare(g(b.end)));
      case 'incomplete': return rows.filter(r => isOpen('contracts', r) && Array.isArray(r.missing) && r.missing.length);
      default: return rows.filter(r => isOpen(cmd.mod, r));
    }
  }
  function search(data, text, opt) {
    const words = norm(text).split(' ').filter(w => w.length > 1); if (!words.length) return [];
    const hits = [];
    for (const mod of Object.keys(MODS)) {
      if (MODS[mod].admin && !(opt && opt.admin)) continue;
      for (const r of (data[mod] || [])) {
        if (!r || r.deleted) continue;
        const hay = norm(title(mod, r, data) + ' ' + Object.values(r).filter(v => typeof v === 'string' && v.length < 300).join(' '));
        if (words.every(w => hay.includes(w))) { hits.push({ mod, r }); if (hits.length >= 60) return hits; }
      }
    }
    return hits;
  }
  /* الملف الموحد: كل ما يرتبط بالسجل (بالرابط المباشر أو بنفس الأطراف) */
  function related(data, mod, r) {
    const out = [];
    const push = (m, x, why) => { if (x && !(m === mod && x.id === r.id) && !out.some(o => o.mod === m && o.r.id === x.id)) out.push({ mod: m, r: x, why }); };
    const rows = m => (data[m] || []).filter(x => x && !x.deleted);
    if (mod === 'hearings') push('cases', byId(data, 'cases', r.caseId), 'القضية');
    const caseId = mod === 'cases' ? r.id : r.caseId;
    if (caseId) for (const m of ['hearings', 'executions', 'taradi', 'bonds']) for (const x of rows(m)) if (x.caseId === caseId) push(m, x, 'مرتبط بالقضية');
    if (mod === 'cases' && r.taradiId) push('taradi', byId(data, 'taradi', r.taradiId), 'أصلها جلسة تراضي');
    const names = [r.plaintiff, r.defendant, r.respondent, r.debtor, r.trade_name].map(norm).filter(n => n && n.length > 3 && !/تمكين/.test(n));
    if (names.length) for (const m of ['cases', 'executions', 'taradi', 'contracts', 'bonds']) for (const x of rows(m)) {
      const xn = [x.plaintiff, x.defendant, x.respondent, x.debtor, x.trade_name].map(norm).filter(Boolean);
      if (xn.some(n => names.includes(n))) push(m, x, 'نفس الطرف');
    }
    return out.slice(0, 40);
  }

  return { MODS, isOpen, title, byId, g, diff, addDays, riyadhToday, priorities, visible, score, finance, norm, parse, runList, search, related, num };
});
