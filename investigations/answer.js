/* صفحة إجابة الموظف: تفتح برابط سري لمرة واحدة، بدون حساب، وتعرض أسئلة الموظف فقط */
(function () {
  'use strict';
  var SB_URL = 'https://qimtlfvgpvpualtqimam.supabase.co';
  var SB_KEY = 'sb_publishable_exNMjk-PTDWceks2AlGhfg_gM0WrsED';
  var box = document.getElementById('body');
  var AR_D = /[\u0660-\u0669\u06F0-\u06F9]/g;
  function latn(v) { return String(v == null ? '' : v).replace(AR_D, function (c) { var n = c.charCodeAt(0); return String(n >= 0x06F0 ? n - 0x06F0 : n - 0x0660); }); }
  function esc(v) { return latn(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(ts) { var d = new Date(ts); return d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function msg(icon, title, text, bad) {
    box.innerHTML = '<div class="done"><div class="ic" style="' + (bad ? 'background:var(--badb);color:var(--bad)' : '') + '">' + icon + '</div><h2 style="margin:0 0 6px">' + esc(title) + '</h2><p class="note" style="margin:0">' + esc(text) + '</p></div>';
  }
  var STATES = {
    used: ['✓', 'تم استلام إجاباتك من قبل', 'هذا الرابط استُخدم مرة واحدة ولا يمكن الإجابة منه مرة أخرى. للاستفسار تواصل مع إدارة الشؤون القانونية.'],
    expired: ['⏱', 'انتهت مهلة الرابط', 'تواصل مع إدارة الشؤون القانونية لطلب رابط جديد.'],
    invalid: ['!', 'الرابط غير صالح', 'تأكد أنك فتحت الرابط كاملاً كما وصلك، أو اطلب رابطاً جديداً من إدارة الشؤون القانونية.']
  };
  var token = (location.hash || '').replace(/^#/, '').trim();
  if (!window.supabase || !window.supabase.createClient) { msg('!', 'تعذر التشغيل', 'تحقق من اتصال الإنترنت ثم أعد فتح الصفحة.', true); return; }
  if (!/^[0-9a-f]{48}$/.test(token)) { var s = STATES.invalid; msg(s[0], s[1], s[2], true); return; }
  var sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

  function sigPad(canvas) {
    var cx = canvas.getContext('2d'), drawing = false, empty = true, last = null;
    function size() { var r = canvas.getBoundingClientRect(); canvas.width = Math.max(300, Math.round(r.width * 2)); canvas.height = 300; cx.lineWidth = 4; cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.strokeStyle = '#111'; }
    size();
    function pt(e) { var r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * canvas.width / (r.width || 1), y: (e.clientY - r.top) * canvas.height / (r.height || 1) }; }
    canvas.addEventListener('pointerdown', function (e) { e.preventDefault(); drawing = true; last = pt(e); try { canvas.setPointerCapture(e.pointerId); } catch (er) { } });
    canvas.addEventListener('pointermove', function (e) { if (!drawing) return; var p = pt(e); cx.beginPath(); cx.moveTo(last.x, last.y); cx.lineTo(p.x, p.y); cx.stroke(); last = p; empty = false; });
    canvas.addEventListener('pointerup', function () { drawing = false; });
    canvas.addEventListener('pointercancel', function () { drawing = false; });
    return {
      clear: function () { cx.clearRect(0, 0, canvas.width, canvas.height); empty = true; },
      isEmpty: function () { return empty; },
      data: function () {
        var t = document.createElement('canvas'); t.width = 480; t.height = Math.round(480 * canvas.height / canvas.width);
        var tc = t.getContext('2d'); tc.fillStyle = '#fff'; tc.fillRect(0, 0, t.width, t.height); tc.drawImage(canvas, 0, 0, t.width, t.height);
        return t.toDataURL('image/jpeg', 0.8);
      }
    };
  }
  async function load() {
    var r = await sb.rpc('inv_link_get', { p_token: token });
    if (r.error) { msg('!', 'تعذر فتح الأسئلة', 'أعد المحاولة بعد قليل.', true); return; }
    var d = r.data || {};
    if (d.status !== 'ok') { var s = STATES[d.status] || STATES.invalid; msg(s[0], s[1], s[2], d.status !== 'used'); return; }
    var qs = d.questions || [];
    if (d.notice && typeof d.notice === 'object') return showNotice(d, qs);
    showQuestions(d, qs, '');
  }
  function noticeHtml(n) {
    var when = (n.day ? 'يوم ' + esc(n.day) + ' ' : '') + (n.date ? 'الموافق ' + esc(n.date.replace(/-/g, '/')) + ' م' : '') + (n.hijri ? ' (' + esc(n.hijri) + ')' : '') + (n.time ? ' الساعة ' + esc(n.time) : '');
    var where = n.mode === 'remote' ? 'عن بُعد عبر <b>' + esc(n.platform || 'الاجتماع المرئي') + '</b>' + (n.link ? '، على الرابط أو الرقم: <span dir="ltr">' + esc(n.link) + '</span>' : '') : 'في <b>' + esc(n.place || 'مقر الشركة') + '</b>';
    return '<div class="letter"><div class="lh"><b>' + esc(n.company || '') + '</b><span>' + esc(n.dept || '') + '</span><span>المرجع: ' + esc(n.no || '') + '</span></div>' +
      '<p>المكرم/ ' + esc(n.emp || '') + (n.empNo ? ' — الرقم الوظيفي: ' + esc(n.empNo) : '') + '</p><p>السلام عليكم ورحمة الله وبركاته،</p>' +
      '<p>نأمل التكرم بالحضور ' + where + '، ' + when + '، وذلك بخصوص: <b>' + esc(n.subject || '') + '</b>' + (n.caseNo ? '، المتعلق بالتحقيق رقم ' + esc(n.caseNo) : '') + '.</p>' +
      chargesHtml(n.charges) +
      (n.notes ? '<p>' + esc(n.notes).replace(/\n/g, '<br>') + '</p>' : '') +
      '<p>وفي حال تعذر الحضور، نأمل إبلاغنا قبل الموعد مع بيان العذر.</p><p>' + esc(n.dept || '') + '</p></div>';
  }
  function chargesHtml(ch) {
    if (!ch || typeof ch !== 'object') return '';
    var vio = Array.isArray(ch.vio) ? ch.vio : [], tops = Array.isArray(ch.tops) ? ch.tops : [];
    if (!vio.length && !tops.length) return '';
    var d = function (x) { return String(x || '').replace(/-/g, '/'); };
    return '<div class="charges"><b>ما نُسب إليكم</b>' +
      (vio.length ? '<p>المخالفة المنسوبة:</p><ul>' + vio.map(function (v) { return '<li><b>' + esc(v.type) + '</b>' + (v.date ? '، بتاريخ ' + esc(d(v.date)) + (v.time ? ' الساعة ' + esc(v.time) : '') : '') + (v.place ? '، في ' + esc(v.place) : '') + (v.desc ? ': ' + esc(v.desc) : '') + '</li>'; }).join('') + '</ul>' : '') +
      (tops.length ? '<p>ما ورد في الطلب' + (ch.src ? ' المقدم من ' + esc(ch.src) : '') + ':</p><ul>' + tops.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
      '<p class="note">ولكم الحق في إبداء أقوالكم وتقديم ما لديكم من دفاع ومستندات وشهود، ولا يُتخذ أي إجراء قبل سماع أقوالكم وتحقيق دفاعكم.</p></div>';
  }
  function decisionHtml(n) {
    return '<div class="letter"><div class="lh"><b>' + esc(n.company || '') + '</b><span>' + esc(n.dept || '') + '</span><span>المرجع: ' + esc(n.no || '') + '</span></div>' +
      '<p>المكرم/ ' + esc(n.emp || '') + (n.empNo ? ' — الرقم الوظيفي: ' + esc(n.empNo) : '') + '</p><p>السلام عليكم ورحمة الله وبركاته،</p>' +
      '<p>نحيطكم علماً بأنه صدر قرار' + (n.authority ? ' صاحب الصلاحية ' + esc(n.authority) : '') + (n.decisionDate ? ' بتاريخ ' + esc(String(n.decisionDate).replace(/-/g, '/')) + ' م' : '') + ' في التحقيق رقم ' + esc(n.caseNo || '') + (n.subject ? ' بشأن ' + esc(n.subject) : '') + '، ويتضمن:</p>' +
      '<p class="decact"><b>' + esc(n.action || '—') + '</b></p>' +
      (n.reasons ? '<p>وذلك للأسباب الآتية: ' + esc(n.reasons).replace(/\n/g, '<br>') + '</p>' : '') +
      (n.a72 ? '<div class="charges"><b>حقكم في الاعتراض — المادة الثانية والسبعون من نظام العمل</b><p>«' + esc(n.a72) + '»</p></div>' : '') + '</div>';
  }
  function showNotice(d, qs) {
    var n = d.notice, isDec = n.kind === 'decision';
    var h = document.querySelector('.ans .top h1'); if (h) h.textContent = isDec ? 'تبليغ قرار' : 'خطاب استدعاء';
    var acked = d.acked_at ? '<div class="ackok">✓ استلمت ' + (isDec ? 'هذا القرار' : 'هذا التبليغ') + ' بتاريخ ' + esc(fmt(d.acked_at)) + '</div>' : '';
    var head = '<div class="meta" style="margin-bottom:14px"><span class="chip">' + esc(n.emp || d.emp || '') + '</span><span class="chip">' + esc(n.no || '') + '</span>' + (n.caseNo ? '<span class="chip">التحقيق ' + esc(n.caseNo) + '</span>' : '') + '</div>' + (isDec ? decisionHtml(n) : noticeHtml(n));
    if (!d.acked_at) {
      box.innerHTML = head + '<p class="note" style="margin:14px 0 8px">بالضغط على الزر تؤكد أنك استلمت ' + (isDec ? 'هذا القرار' : 'هذا التبليغ') + ' واطلعت عليه، ويُسجّل وقت الاستلام.' + (qs.length ? ' بعدها تظهر لك أسئلة التحقيق.' : '') + '</p><div class="row"><button type="button" class="btn pri" id="ackBtn">' + (isDec ? 'استلمت القرار' : 'استلمت التبليغ') + '</button></div>';
      document.getElementById('ackBtn').onclick = async function () {
        var b = this; b.disabled = true; b.textContent = 'جاري التسجيل…';
        var r = await sb.rpc('inv_link_ack', { p_token: token });
        var st = r.data && r.data.status;
        if (r.error || st !== 'ok') { if (st && STATES[st]) { var s = STATES[st]; msg(s[0], s[1], s[2], true); return; } b.disabled = false; b.textContent = 'استلمت التبليغ'; alert('تعذر التسجيل الآن. تحقق من الاتصال وأعد المحاولة.'); return; }
        d.acked_at = r.data.acked_at; showNotice(d, qs);
      };
      return;
    }
    if (!qs.length) { box.innerHTML = head + acked + '<p class="note" style="margin:10px 0 0">شكراً لك. تم تسجيل استلامك للتبليغ لدى إدارة الشؤون القانونية، ويمكنك إغلاق هذه الصفحة.</p>'; return; }
    showQuestions(d, qs, head + acked + '<h2 style="margin:18px 0 8px;font-size:18px">أسئلة التحقيق</h2>');
  }
  function showQuestions(d, qs, pre) {
    box.innerHTML = pre +
      '<div class="meta" style="margin-bottom:14px"><span class="chip">' + esc(d.emp || '') + '</span><span class="chip">التحقيق ' + esc(d.case_no || '') + '</span><span class="chip">آخر موعد: ' + esc(fmt(d.expires_at)) + '</span></div>' +
      '<p style="margin:0 0 14px">أجب على كل سؤال بوضوح وبما تراه من مبررات. إجاباتك تصل مباشرة للمحقق، وتُدرج في محضر التحقيق بنصها.</p>' +
      '<form id="f" style="display:flex;flex-direction:column;gap:12px">' +
      qs.map(function (q, i) { return '<label class="q"><b><span class="n">' + (i + 1) + '</span>' + esc(q) + '</b><textarea name="a" maxlength="10000" required aria-label="إجابة السؤال ' + (i + 1) + '"></textarea></label>'; }).join('') +
      '<div class="q"><b>توقيعك</b><p class="note" style="margin:0">وقّع داخل المربع بالفأرة أو بإصبعك. يُنقل توقيعك إلى محضر التحقيق مع إجاباتك.</p><div class="sigbox"><canvas id="sig" aria-label="مربع التوقيع"></canvas></div><div class="row"><button type="button" class="btn sm" id="sigClr">مسح التوقيع</button></div></div>' +
      '<label class="ackrow"><input type="checkbox" id="ack" required style="margin-top:6px"> <span>أقر بأن ما كتبته أعلاه هو إجابتي وأقوالي.</span></label>' +
      '<div class="row"><button type="submit" class="btn pri" id="send">إرسال الإجابات</button></div></form>';
    var f = document.getElementById('f'), pad = sigPad(document.getElementById('sig'));
    document.getElementById('sigClr').onclick = function () { pad.clear(); };
    f.addEventListener('input', function (e) { var t = e.target; if (t.tagName === 'TEXTAREA' && AR_D.test(t.value)) { AR_D.lastIndex = 0; var a = t.selectionStart; t.value = latn(t.value); try { t.setSelectionRange(a, a); } catch (er) { } } AR_D.lastIndex = 0; });
    f.addEventListener('submit', async function (e) {
      e.preventDefault();
      var ans = Array.prototype.map.call(f.querySelectorAll('textarea'), function (t) { return latn(t.value.trim()); });
      if (ans.some(function (a) { return !a; })) { alert('أجب على كل الأسئلة قبل الإرسال.'); return; }
      if (pad.isEmpty()) { alert('وقّع في مربع التوقيع قبل الإرسال.'); return; }
      if (!confirm('إرسال الإجابات؟ لا يمكن تعديلها بعد الإرسال.')) return;
      var b = document.getElementById('send'); b.disabled = true; b.textContent = 'جاري الإرسال…';
      var r2 = await sb.rpc('inv_link_submit', { p_token: token, p_answers: ans, p_sig: pad.data() });
      if (r2.error) { b.disabled = false; b.textContent = 'إرسال الإجابات'; alert('تعذر الإرسال الآن. تحقق من الاتصال وأعد المحاولة.'); return; }
      var st = (r2.data || {}).status;
      if (st === 'ok') { msg('✓', 'وصلت إجاباتك', 'شكراً لك. استلمت إدارة الشؤون القانونية إجاباتك، ويمكنك إغلاق هذه الصفحة.'); history.replaceState(null, '', location.pathname); return; }
      var s = STATES[st] || STATES.invalid; msg(s[0], s[1], s[2], st !== 'used');
    });
  }
  load();
})();
