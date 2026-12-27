/* نظام إدارة التحقيقات الإدارية — طبقة التشغيل خارج Claude
   تسجيل الدخول بيوزر وكلمة مرور، والبيانات في قاعدة Supabase الخاصة بتمكين (جداول inv_* مستقلة عن المساعد القانوني). */
(function () {
  'use strict';
  var SB_URL = 'https://qimtlfvgpvpualtqimam.supabase.co';
  var SB_KEY = 'sb_publishable_exNMjk-PTDWceks2AlGhfg_gM0WrsED';
  var REM = 'inv_remember', BUCKET = 'inv-files';

  function pickStore() { try { return localStorage.getItem(REM) === '0' ? sessionStorage : localStorage; } catch (e) { return null; } }
  var storage = {
    getItem: function (k) { try { var s = pickStore(); return s ? s.getItem(k) : null; } catch (e) { return null; } },
    setItem: function (k, v) { try { var r = localStorage.getItem(REM) !== '0'; (r ? localStorage : sessionStorage).setItem(k, v); (r ? sessionStorage : localStorage).removeItem(k); } catch (e) { } },
    removeItem: function (k) { try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) { } }
  };
  if (!window.supabase || !window.supabase.createClient) { document.getElementById('root').innerHTML = '<div class="lockscreen"><div class="card"><h1 style="margin:0">تعذر التشغيل</h1><p style="margin:0">تحقق من اتصال الإنترنت ثم أعد فتح الصفحة.</p></div></div>'; return; }
  var sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'inv-auth', storage: storage } });

  /* ---------- الأخطاء ---------- */
  function E(e) {
    if (e && e.__inv) return e;
    var c = (e && (e.code || e.status)) || '', m = (e && e.message) || String(e || '');
    var code = 'unknown';
    if (c === '42501' || c === 'P0002' || c === '23514' || c === '22P02' || /row-level security|not_found|violates/i.test(m)) code = 'invalid_argument';
    else if (c === 'PGRST301' || c === 401 || /JWT|jwt expired|not authenticated/i.test(m)) code = 'revoked';
    else if (c === 429 || /rate limit/i.test(m)) code = 'resource_exhausted';
    else if (/Failed to fetch|NetworkError|network|timeout|fetch/i.test(m) || c === 503 || c === 504) code = 'unavailable';
    else if (/quota|storage limit/i.test(m)) code = 'quota_exceeded';
    return { __inv: true, code: code, message: m, raw: c };
  }
  function clean(d) { return JSON.parse(JSON.stringify(d === undefined ? null : d)); }
  function lastSeg(p) { return p.split('/').pop(); }
  function parentOf(p) { var i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i); }

  /* ---------- اللقطات ---------- */
  function docSnap(path, row) {
    var d = row ? row.data : null;
    return { id: lastSeg(path), exists: !!row, data: function () { return d == null ? undefined : clean(d); }, metadata: { fromCache: false } };
  }
  function colSnap(rows) {
    var docs = rows.map(function (r) { var d = r.data; return { id: r.id, exists: true, data: function () { return clean(d); } }; });
    return { docs: docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } };
  }
  async function fetchCol(path) {
    var out = [], from = 0, step = 1000;
    for (;;) {
      var r = await sb.from('inv_docs').select('id,data,version').eq('parent', path).order('id').range(from, from + step - 1);
      if (r.error) throw E(r.error);
      out = out.concat(r.data || []); if (!r.data || r.data.length < step) break; from += step;
    }
    return out;
  }
  async function fetchDoc(path) {
    var r = await sb.from('inv_docs').select('data,version').eq('path', path).maybeSingle();
    if (r.error) throw E(r.error); return r.data;
  }
  function val(o, f) { var v = o && o[f]; return v == null ? '' : v; }

  /* ---------- المراقبة الحية ---------- */
  var watchers = new Set(), channel = null, pollT = 0;
  function runWatcher(w) {
    clearTimeout(w.t);
    w.t = setTimeout(async function () {
      try {
        var snap = w.kind === 'doc' ? docSnap(w.path, await fetchDoc(w.path)) : colSnap(await fetchCol(w.path));
        if (watchers.has(w)) w.cb(snap);
      } catch (e) { if (watchers.has(w) && w.ecb) w.ecb(E(e)); }
    }, w.first ? 0 : 180);
    w.first = false;
  }
  function onChange(path) {
    watchers.forEach(function (w) { if ((w.kind === 'doc' && w.path === path) || (w.kind === 'col' && w.path === parentOf(path))) runWatcher(w); });
  }
  function ensureChannel() {
    if (channel) return;
    channel = sb.channel('inv-docs').on('postgres_changes', { event: '*', schema: 'public', table: 'inv_docs' }, function (p) {
      var row = p.new && p.new.path ? p.new : p.old; if (row && row.path) onChange(row.path);
    }).subscribe();
    pollT = setInterval(function () { if (document.visibilityState === 'visible') watchers.forEach(runWatcher); }, 45000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') watchers.forEach(runWatcher); });
    window.addEventListener('online', function () { watchers.forEach(runWatcher); });
  }
  function watch(kind, path, cb, ecb) {
    ensureChannel();
    var w = { kind: kind, path: path, cb: cb, ecb: ecb, first: true, t: 0 };
    watchers.add(w); runWatcher(w);
    return function () { clearTimeout(w.t); watchers.delete(w); };
  }

  /* ---------- مراجع المستندات والمجموعات ---------- */
  function docRef(path) {
    return {
      path: path, id: lastSeg(path),
      get: async function () { return docSnap(path, await fetchDoc(path)); },
      set: async function (d) {
        var r = await sb.from('inv_docs').upsert({ path: path, parent: parentOf(path), id: lastSeg(path), data: clean(d) }, { onConflict: 'path' });
        if (r.error) throw E(r.error); onChange(path);
      },
      update: async function (patch) {
        var r = await sb.rpc('inv_update', { p_path: path, p_patch: clean(patch) });
        if (r.error) throw E(r.error); onChange(path);
      },
      delete: async function () {
        var r = await sb.from('inv_docs').delete().eq('path', path);
        if (r.error) throw E(r.error); onChange(path);
      },
      acquire: async function (o) {
        var r = await sb.rpc('inv_acquire', { p_path: path, p_holder: String((o && o.holder) || 'x'), p_ttl_ms: (o && o.ttlMs) || 6000 });
        if (r.error) throw E(r.error); return { acquired: !!r.data };
      },
      collection: function (n) { return colRef(path + '/' + n); },
      onSnapshot: function (cb, ecb) { return watch('doc', path, cb, ecb); }
    };
  }
  function colRef(path, o) {
    o = o || {};
    return {
      path: path, id: lastSeg(path),
      doc: function (id) { return docRef(path + '/' + id); },
      orderBy: function (f, dir) { return colRef(path, Object.assign({}, o, { ob: [f, dir || 'asc'] })); },
      limit: function (n) { return colRef(path, Object.assign({}, o, { lim: n })); },
      get: async function () {
        var rows = await fetchCol(path);
        if (o.ob) { var f = o.ob[0], k = o.ob[1] === 'desc' ? -1 : 1; rows.sort(function (a, b) { var x = val(a.data, f), y = val(b.data, f); return (x > y ? 1 : x < y ? -1 : 0) * k; }); }
        if (o.lim) rows = rows.slice(0, o.lim);
        return colSnap(rows);
      },
      onSnapshot: function (cb, ecb) { return watch('col', path, cb, ecb); }
    };
  }
  var db = { doc: function (p) { return docRef(String(p).replace(/^\/+|\/+$/g, '')); }, collection: function (p) { return colRef(String(p).replace(/^\/+|\/+$/g, '')); } };

  /* ---------- المستخدم ---------- */
  var me = null;
  function toEmail(u) { u = String(u || '').trim().toLowerCase(); return u.indexOf('@') > 0 ? u : u + '@users.tamkeen.local'; }
  async function rpc(name, args) { var r = await sb.rpc(name, args || {}); if (r.error) throw E(r.error); return r.data; }
  var user = {
    me: async function () { return me; },
    can: async function () { return true; },
    profiles: async function (ids) { try { return (await rpc('inv_profiles', { p_ids: ids })) || {}; } catch (e) { return {}; } },
    createUser: function (username, password, name) { return rpc('inv_admin_add_user', { p_username: username, p_password: password, p_name: name }); },
    setPassword: function (uid, password) { return rpc('inv_admin_set_password', { p_uid: uid, p_password: password }); },
    deleteUser: function (uid) { return rpc('inv_admin_delete_user', { p_uid: uid }); },
    links: {
      create: function (o) { return rpc('inv_link_create', { p_case: o.caseId, p_minute: o.minuteId, p_emp: o.emp, p_case_no: o.caseNo, p_questions: o.questions, p_days: o.days }); },
      list: function (mid) { return rpc('inv_link_list', { p_minute: mid }); },
      revoke: function (id) { return rpc('inv_link_revoke', { p_id: id }); },
      sumCreate: function (o) { return rpc('inv_sum_link_create', { p_sum: o.sumId, p_case: o.caseId || '', p_minute: o.minuteId || '', p_emp: o.emp || '', p_case_no: o.caseNo || '', p_notice: o.notice, p_questions: o.questions || [], p_days: o.days }); },
      sumStatus: function (ids) { return rpc('inv_sum_link_status', { p_sums: ids }); }
    },
    changeOwnPassword: async function (cur, next) {
      var u = await sb.auth.getUser(); var email = u && u.data && u.data.user && u.data.user.email;
      var chk = await sb.auth.signInWithPassword({ email: email, password: cur }); if (chk.error) throw { code: 'bad_current', message: chk.error.message };
      var r = await sb.auth.updateUser({ password: next }); if (r.error) throw E(r.error);
    },
    signOut: async function () { await sb.auth.signOut(); location.reload(); }
  };

  /* ---------- التنزيل والملفات ---------- */
  var downloads = {
    save: async function (o) {
      var url = URL.createObjectURL(o.data), a = document.createElement('a');
      a.href = url; a.download = o.filename || 'ملف'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
    }
  };
  var assets = {
    upload: async function (file) {
      var ext = (String(file.name || '').match(/\.([A-Za-z0-9]{1,8})$/) || [])[1] || 'bin';
      var id = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)) + '.' + ext.toLowerCase();
      var r = await sb.storage.from(BUCKET).upload(id, file, { contentType: file.type || 'application/octet-stream', upsert: false });
      if (r.error) throw E(r.error);
      return { id: 'sb:' + id, url: '', sizeBytes: file.size, contentType: file.type };
    },
    download: async function (id) {
      var r = await sb.storage.from(BUCKET).download(String(id || '').replace(/^sb:/, ''));
      if (r.error || !r.data) throw E(r.error || { message: 'download' });
      return r.data;
    }
  };
  /* فتح الملفات المحفوظة برابط مؤقت لا يعمل إلا لمن له دور */
  document.addEventListener('click', async function (e) {
    var a = e.target.closest && e.target.closest('a[href*="/_blob/sb:"]'); if (!a) return;
    e.preventDefault(); e.stopPropagation();
    var key = decodeURIComponent(a.getAttribute('href').split('/_blob/sb:')[1] || ''), w = window.open('', '_blank');
    var r = await sb.storage.from(BUCKET).createSignedUrl(key, 300);
    if (r.error || !r.data) { if (w) w.close(); alert('تعذر فتح الملف. تأكد أن لك صلاحية الاطلاع.'); return; }
    if (w) w.location = r.data.signedUrl; else location.href = r.data.signedUrl;
  }, true);

  /* ---------- شاشة الدخول ---------- */
  var readyRes, ready = new Promise(function (r) { readyRes = r; });
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function loginScreen(msg) {
    var root = document.getElementById('root'), rem = true; try { rem = localStorage.getItem(REM) !== '0'; } catch (e) { }
    root.innerHTML = '<div class="lockscreen login"><form class="card" id="invLogin" autocomplete="on" novalidate>' +
      '<img src="logo.png" alt="شعار تمكين">' +
      '<div><h1 style="margin:0">نظام إدارة التحقيقات الإدارية</h1><p style="margin:6px 0 0" class="note">إدارة الشؤون القانونية — دخول خاص بالمصرّح لهم</p></div>' +
      '<label class="f"><span>اسم المستخدم</span><input name="u" autocomplete="username" required dir="ltr" autocapitalize="none" spellcheck="false"></label>' +
      '<label class="f"><span>كلمة المرور</span><div class="pw"><input name="p" type="password" autocomplete="current-password" required dir="ltr"><button type="button" class="iconbtn" data-eye aria-label="إظهار كلمة المرور">👁</button></div></label>' +
      '<label class="sw"><input type="checkbox" name="r"' + (rem ? ' checked' : '') + '> تذكرني على هذا الجهاز</label>' +
      '<p class="login-err" role="alert">' + esc(msg || '') + '</p>' +
      '<button type="submit" class="btn pri">دخول</button>' +
      '<p class="note" style="margin:0">الحسابات يضيفها مدير النظام. لنسيان كلمة المرور راجعه.</p>' +
      '</form></div>';
    var f = document.getElementById('invLogin'), fu = f.querySelector('[name=u]'), fp = f.querySelector('[name=p]'), fr = f.querySelector('[name=r]');
    f.querySelector('[data-eye]').onclick = function () { var p = fp; p.type = p.type === 'password' ? 'text' : 'password'; };
    f.onsubmit = async function (e) {
      e.preventDefault();
      var u = fu.value.trim(), p = fp.value, err = f.querySelector('.login-err'), b = f.querySelector('[type=submit]');
      if (!u || !p) { err.textContent = 'أدخل اسم المستخدم وكلمة المرور.'; return; }
      try { localStorage.setItem(REM, fr.checked ? '1' : '0'); } catch (x) { }
      b.disabled = true; b.textContent = 'جاري الدخول…'; err.textContent = '';
      var r = await sb.auth.signInWithPassword({ email: toEmail(u), password: p });
      if (r.error) {
        b.disabled = false; b.textContent = 'دخول';
        err.textContent = /Invalid login/i.test(r.error.message) ? 'اسم المستخدم أو كلمة المرور غير صحيحة.' : /rate|too many/i.test(r.error.message) ? 'محاولات كثيرة. انتظر دقيقة ثم أعد المحاولة.' : 'تعذر الدخول الآن. تحقق من الاتصال وأعد المحاولة.';
        fp.value = ''; fp.focus(); return;
      }
      root.innerHTML = '<div class="loading"><div><div class="spin"></div><p>جاري تحميل نظام التحقيقات…</p></div></div>';
      await afterLogin();
    };
    setTimeout(function () { fu.focus(); }, 50);
  }
  async function afterLogin() {
    try { me = await rpc('inv_whoami'); } catch (e) { me = null; }
    if (!me || !me.id) { await sb.auth.signOut(); loginScreen('تعذر التعرف على الحساب. أعد الدخول.'); return; }
    me = { id: me.id, name: me.name || me.username || '', isOwner: !!me.isOwner, username: me.username || '' };
    readyRes();
  }
  sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT' && me) location.reload(); });
  (async function () {
    var s = await sb.auth.getSession();
    if (s && s.data && s.data.session) await afterLogin(); else loginScreen();
  })();

  var caps = { db: db, user: user, downloads: downloads, assets: assets };
  window.claude = { use: async function (n) { await ready; return caps[n] || null; } };
  window.INV_HOSTED = true;
})();
