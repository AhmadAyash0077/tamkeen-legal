{
const $ = (s, r = document) => r.querySelector(s), M = window.CR_MODEL, CR = window.CR, app = $('#app'), over = $('#over');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const pgs = n => n === 1 ? 'صفحة واحدة' : n === 2 ? 'صفحتين' : n <= 10 ? n + ' صفحات' : n + ' صفحة';
const K = { c: 'var(--c)', h: 'var(--h)', m: 'var(--m)', l: 'var(--l)' }, SV = CR.SEV, POS = { no: 'no', fix: 'fix', note: 'note', ok: 'okk' };
const dmy = CR.dmy, days = d => Math.round((new Date(d + 'T12:00') - new Date(today() + 'T12:00')) / 864e5);
const H = window.CR_HOST || null; /* داخل المساعد القانوني */
const S = { view: 'home', id: '', tab: 'risks', q: '', st: '', sev: '', list: new Map(), ready: false, mode: '', std: {} };
const texts = new Map(); let DB = null, SAMPLE = null, DL = null, pendingPrev = '';

/* ===== الحفظ ===== */
const LS = 'cr-reg-v1';
const store = {
  async init() {
    try { const l = JSON.parse(localStorage.getItem(LS) || '{}'); for (const k in l.rev || {}) S.list.set(k, l.rev[k]); for (const k in l.txt || {}) texts.set(k, l.txt[k]); S.std = l.std || {}; } catch (e) {}
    if (!window.claude || !claude.use) { S.mode = 'local'; S.ready = true; return render(); }
    const timer = setTimeout(() => { S.slow = true; render(); }, 10000);
    claude.use('sample').then(x => { SAMPLE = x; if (S.view === 'c') render(); }); claude.use('downloads').then(x => { DL = x; });
    DB = await claude.use('db'); clearTimeout(timer); S.slow = false;
    if (!DB) { S.mode = 'local'; S.ready = true; return render(); }
    S.mode = 'db'; S.list.clear(); texts.clear();
    DB.doc('settings/std').get().then(s => { if (s.exists) S.std = Object.assign({}, s.data()); }).catch(() => {});
    DB.doc('settings/bench').get().then(s => { if (s.exists) { S.bench = s.data().rows; if (S.view === 'checks') render(); } }).catch(() => {});
    DB.collection('reviews').onSnapshot(sn => { const seen = new Set(); sn.docs.forEach(d => { seen.add(d.id); if (!busy.has(d.id)) S.list.set(d.id, JSON.parse(JSON.stringify(d.data()))); }); if (!sn.metadata || !sn.metadata.fromCache) for (const k of [...S.list.keys()]) if (!seen.has(k) && !busy.has(k)) S.list.delete(k); const first = !S.ready; S.ready = true; if (first || !document.activeElement || !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) render(); }, () => { S.ready = true; S.err = 'ما قدرت أفتح السجل المحفوظ. حدّث الصفحة.'; render(); });
  },
  local() { try { localStorage.setItem(LS, JSON.stringify({ rev: Object.fromEntries(S.list), txt: Object.fromEntries(texts), std: S.std })); } catch (e) { toast('مساحة المتصفح امتلت، التغيير الأخير ما اتحفظ'); } },
  async put(c, text) { S.list.set(c.id, c); if (text != null) texts.set(c.id, text); if (S.mode !== 'db') return this.local(); if (text != null) await DB.doc('texts/' + c.id).set({ text }); await queue(c.id); },
  async text(id) { if (texts.has(id)) return texts.get(id); if (S.mode !== 'db') return ''; const s = await DB.doc('texts/' + id).get(); const t = s.exists ? s.data().text : ''; texts.set(id, t); return t; },
  async del(id) { S.list.delete(id); texts.delete(id); if (S.mode !== 'db') return this.local(); await DB.doc('reviews/' + id).delete(); await DB.doc('texts/' + id).delete(); },
  async std() { if (S.mode !== 'db') return this.local(); await DB.doc('settings/std').set(S.std); }
};
const busy = new Map();
async function queue(id) { // كتابة وحدة في كل مرة لكل عقد
  if (busy.has(id)) { busy.set(id, 2); return; } busy.set(id, 1);
  try { do { busy.set(id, 1); await DB.doc('reviews/' + id).set(JSON.parse(JSON.stringify(S.list.get(id)))); } while (busy.get(id) === 2); } catch (e) { toast('ما اتحفظ التغيير، جرّب مرة ثانية'); } finally { busy.delete(id); }
}
const save = c => store.put(c); let tm; const saveSoon = c => { clearTimeout(tm); tm = setTimeout(() => save(c), 700); };
function toast(t) { const e = $('#toast'); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 3600); }

/* ===== رسومات ===== */
const dots = n => `<span class="dots">${['c', 'h', 'm', 'l'].filter(k => n[k]).map(k => `<i style="--k:${K[k]}">${n[k]} ${SV[k]}</i>`).join('') || '<i style="--k:var(--mint)">ما بقى شي مفتوح</i>'}</span>`;
function gauge(v, big) { const s = v.unk ? 0 : v.score, a = Math.PI * (1 - s / 100), R = 80, x = 100 + R * Math.cos(a), y = 96 - R * Math.sin(a), col = v.pos === 'no' ? '#ff7a66' : v.pos === 'fix' ? '#f3ac5e' : v.pos === 'note' ? '#e2d487' : '#6fe3b8';
  return `<svg viewBox="0 0 200 ${big ? 128 : 112}" role="img" aria-label="درجة الخطر ${s} من 100"><path d="M20 96A80 80 0 0 1 180 96" fill="none" stroke="#303836" stroke-width="15" stroke-linecap="round"/>${s ? `<path d="M20 96A80 80 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)}" fill="none" stroke="${col}" stroke-width="15" stroke-linecap="round"/>` : ''}<text x="100" y="90" text-anchor="middle" font-size="${big ? 42 : 50}" font-weight="800" fill="#eef2ef" font-family="Tajawal">${v.unk ? '؟' : s}</text>${big ? `<text x="100" y="121" text-anchor="middle" font-size="15" fill="#a3aea9" font-family="Tajawal">${v.unk ? 'ما تنحسب لهذا النوع' : 'درجة الخطر من 100'}</text>` : ''}</svg>`; }
function radar(cs) {
  const cx = 260, cy = 190, A = cs.slice(0, 10).map(c => ({ c, v: M.live(c) })), lo = Math.min(...A.map(x => x.v.score), 100), hi = Math.max(...A.map(x => x.v.score), 0);
  const pts = A.map((p, i) => { const f = hi > lo ? (p.v.score - lo) / (hi - lo) : p.v.score / 100, r = 138 - f * 84, a = -Math.PI / 2 + (i + .5) * 2 * Math.PI / A.length, X = Math.cos(a), Y = Math.sin(a); return { ...p, x: cx + r * X, y: cy + r * Y, lx: cx + 166 * X, ly: cy + 166 * Y, an: Math.abs(X) < .35 ? 'middle' : X > 0 ? 'end' : 'start' }; });
  return `<svg viewBox="-40 0 600 380" role="img" aria-label="رادار العقود، الأقرب للمركز أخطر"><defs><linearGradient id="g" x1="0" x2="1"><stop stop-color="#6fe3b8" stop-opacity="0"/><stop offset="1" stop-color="#6fe3b8" stop-opacity=".32"/></linearGradient></defs>
  ${[158, 118, 78, 36].map((r, i) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${i === 3 ? '#ff7a6626' : 'none'}" stroke="${i === 3 ? '#ff7a66' : '#2f3a36'}" stroke-width="1.2"/>`).join('')}<path d="M102 190H418M260 32V348" stroke="#26302c"/>
  <g class="sweep"><path d="M260 190L260 32A158 158 0 0 1 372 78Z" fill="url(#g)"/></g><text x="${cx}" y="${cy + 5}" text-anchor="middle" font-size="14" fill="#ffb3a6" font-family="Tajawal" font-weight="700">الأخطر</text>
  ${pts.map(p => { const k = p.v.pos === 'no' ? '#ff7a66' : p.v.pos === 'fix' ? '#f3ac5e' : '#6fe3b8', f = n => n.toFixed(1); return `<g class="blip" data-act="open" data-id="${esc(p.c.id)}" tabindex="0" role="button" aria-label="${esc(p.c.name)}"><path d="M${f(p.x)} ${f(p.y)}L${f(cx + (p.lx - cx) * .96)} ${f(cy + (p.ly - cy) * .96)}" stroke="#46534d"/><circle cx="${f(p.x)}" cy="${f(p.y)}" r="15" fill="${k}" opacity=".17"/><circle cx="${f(p.x)}" cy="${f(p.y)}" r="6.5" fill="${k}"/><text x="${f(p.lx)}" y="${f(p.ly + (p.ly < cy ? 1 : 9))}" text-anchor="${p.an}">${esc(short(p.c.name))}</text></g>`; }).join('')}
  ${pts.length ? '' : `<text x="${cx}" y="275" text-anchor="middle" font-size="16" fill="#a3aea9" font-family="Tajawal">ارفع أول عقد ويطلع هنا</text>`}</svg>`;
}
const short = s => String(s || 'مورد بدون اسم').replace(/^(?:ال)?(?:شركة|شركه|مؤسسة|مجموعة)\s+/, '').split(' ').slice(0, 2).join(' ');
/* المواعيد: إشعار عدم التجديد ثم النهاية */
function dates(c) { const m = c.r.meta, o = []; if (c.status === 'no') return o; let e = m.end || ''; if (e && m.renew === 'auto') while (e < today()) { const d = new Date(e + 'T12:00'); d.setFullYear(d.getFullYear() + 1); e = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  if (e && m.renew === 'auto' && m.noticeDays) { let nb = CR.noticeBy(e, m.noticeDays); if (nb < today() && days(e) > 0) o.push({ d: e, t: 'يتجدد تلقائيًا بعد هذا اليوم', past: nb }); else o.push({ d: nb, t: 'آخر يوم لإشعار عدم التجديد', hot: 1 }); } else if (e) o.push({ d: e, t: e < today() ? 'انتهى' : 'نهاية العقد' }); return o; }
const next = c => dates(c)[0];

/* ===== الشاشات ===== */
function home() {
  const all = [...S.list.values()].sort((a, b) => (b.created || '').localeCompare(a.created || '')), L = all.map(c => ({ c, v: M.live(c) })), sup = new Set(all.map(c => c.prev).filter(Boolean)), open = L.filter(x => x.c.status !== 'no' && !sup.has(x.c.id));
  const f = L.filter(({ c }) => (!S.q || CR.norm([c.name, c.title, c.file, c.note].join(' ')).includes(CR.norm(S.q))) && (!S.st || c.status === S.st));
  const nx = open.map(x => x.c).map(c => ({ c, n: next(c) })).filter(x => x.n && x.n.d >= today()).sort((a, b) => a.n.d.localeCompare(b.n.d))[0], ask = open.reduce((a, x) => a + Object.values(x.c.dec || {}).filter(d => d.d === 'ask').length, 0);
  app.innerHTML = `<section class="hero"><div class="drop" id="drop"><h1>ارفع العقد واعرف المخاطر ضد تمكين</h1><p>PDF أو صورة أو وورد. اسحب الملف هنا، أو الصق صورة أو نص العقد مباشرة.</p><div class="row"><button class="btn go" data-act="pick">اختر الملف</button>${H && H.mail ? '<button class="btn gold" data-act="mail">من الإيميل</button>' : ''}<button class="btn" data-act="paste">الصق نص العقد</button></div><p class="mut">القراءة والفحص داخل متصفحك وبدون أي تكلفة، ${H ? 'والنتيجة تتحفظ في قاعدة بيانات البرنامج، وما يشوفها إلا حساب مدير النظام.' : 'والنتيجة تتحفظ في صفحتك الخاصة. النص يروح لـ Claude بس لو ضغطت «قراءة أعمق».'}</p></div><div class="radar">${radar(open.map(x => x.c))}</div></section>
  <section class="kpis"><div class="kpi"><b>${all.length}</b><span>عقد في السجل</span></div><div class="kpi"><b style="color:var(--c)">${open.filter(x => x.v.pos === 'no' && x.c.status !== 'signed').length}</b><span>لا يتوقّع بصيغته</span></div><div class="kpi"><b style="color:var(--gold)">${ask}</b><span>بند طلبت تعديله</span></div><div class="kpi"><b style="color:var(--mint)">${nx ? dmy(nx.n.d) : 'لا يوجد'}</b><span>${nx ? esc(nx.n.t + '، ' + short(nx.c.name)) : 'مواعيد قريبة'}</span></div></section>
  ${S.err ? `<p class="warn">${esc(S.err)}</p>` : ''}${S.mode === 'local' && S.ready ? '<p class="warn">السجل محفوظ في هذا المتصفح فقط. افتح الصفحة بحسابك عشان يتزامن.</p>' : ''}
  <div class="tools"><h2>سجل العقود</h2><input type="search" id="q" placeholder="ابحث باسم المورد" value="${esc(S.q)}" aria-label="بحث"><select id="fst" aria-label="الحالة"><option value="">كل الحالات</option>${Object.entries(M.STATUS).map(([k, t]) => `<option value="${k}" ${S.st === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
  <div class="list">${!S.ready ? `<p class="wait">${S.slow ? 'السجل يتأخر، أحاول أفتحه' : 'أفتح السجل'}</p>` : f.map(({ c, v }) => { const n = next(c); return `<button class="con" data-act="open" data-id="${esc(c.id)}"><span>${gauge(v)}</span><span class="t"><b>${esc(c.name || 'مورد بدون اسم')}</b><small>${esc(c.title)}</small></span><span><span class="tag ${POS[v.pos]}">${sup.has(c.id) ? 'نسخة أقدم' : v.posT}</span></span><span>${dots(v.n)}</span><span class="mut">${esc(M.STATUS[c.status] || '')}${n ? `<br>${n.t === 'انتهى' ? 'انتهى' : n.hot ? 'الإشعار قبل' : 'ينتهي'} ${dmy(n.d)}` : ''}</span></button>`; }).join('') || `<p class="wait">${all.length ? 'ما فيه عقد بهذا البحث' : 'السجل فاضي. ارفع أول عقد وتشوف نتيجته هنا.'}</p>${H && S.ready && !all.length ? moveBox() : ''}`}</div>`;
}
function datesView() {
  const sup = new Set([...S.list.values()].map(c => c.prev).filter(Boolean)), r = [...S.list.values()].filter(c => !sup.has(c.id)).flatMap(c => dates(c).map(d => ({ c, ...d }))).sort((a, b) => a.d.localeCompare(b.d)), up = r.filter(x => x.d >= today()), old = r.filter(x => x.d < today());
  const row = x => { const n = days(x.d); return `<button data-act="open" data-id="${esc(x.c.id)}"><b style="color:${n < 0 ? 'var(--mut)' : n <= 30 ? 'var(--c)' : n <= 90 ? 'var(--gold)' : 'var(--mint)'}">${dmy(x.d)}</b><span>${esc(x.c.name)}<br><small class="mut">${esc(x.t)}${x.past ? `، وآخر يوم للإشعار كان ${dmy(x.past)}` : ''}</small></span><span class="mut">${n < 0 ? 'مضى' : n === 0 ? 'اليوم' : 'باقي ' + n + ' يوم'}</span></button>`; };
  app.innerHTML = `<h1>مواعيد ما تفوتك</h1><p class="mut" style="margin:6px 0 20px">نهاية كل عقد، وآخر يوم ترسل فيه إشعار عدم التجديد.</p><div class="tl">${up.map(row).join('') || '<p class="wait">ما فيه مواعيد جاية</p>'}</div>${old.length ? `<h2 style="margin:28px 0 12px">مواعيد فاتت</h2><p class="mut" style="margin:-6px 0 12px">العقد اللي تجديده تلقائي وفات موعد إشعاره يعتبر اتجدد، إلا لو كان الإشعار اترسل.</p><div class="tl">${old.map(row).join('')}</div>` : ''}`;
}
const moveBox = () => H ? `<section class="panel" style="margin-top:14px"><h3>انقل عقودك من الصفحة التجريبية</h3><p class="mut">افتح «وش يكشف» في الصفحة التجريبية واضغط «انسخ السجل»، وارجع هنا واضغط الزر. ما يتنزّل شي على جهازك.</p><div class="row"><button class="btn go" data-act="reg-in">الصق السجل</button></div></section>`
  : `<section class="panel" style="margin-top:14px"><h3>انقل السجل للمساعد القانوني</h3><p class="mut">ينسخ عقودك وملاحظاتك هنا، وتلصقها في قسم «عقود الموردين» داخل البرنامج. ما يتنزّل شي على جهازك.</p><div class="row"><button class="btn go" data-act="reg-out">انسخ السجل</button></div></section>`;
function checksView() {
  const R = window.CR_RULES, by = {}; R.risks.forEach(r => { if (!r.dup) (by[r.cat] = by[r.cat] || []).push(r); }); const B = S.bench || [], std = Object.assign({}, CR.STD, S.std);
  const lab = s => s.replace(/\{[^}]+\}/g, '').replace(/\s+/g, ' ').trim();
  app.innerHTML = `<h1>وش يكشف، ووش ما يكشف</h1><p class="mut" style="margin:6px 0 20px">${R.risks.length + R.checks.length} فحص على نص العقد، و${R.missing.length} بند يتأكد إنه موجود.</p>
  <div class="grid2"><section class="panel"><h3>ما يقدر يكشفه</h3><ul style="margin:0;padding-inline-start:20px"><li>هل العقد موقّع ومختوم، وهل الموقّع مفوّض.</li><li>الكتابة بخط اليد والإضافات الجانبية.</li><li>اللي داخل المرفقات إذا ما رفعتها معه.</li><li>هل السعر والخصم مناسبين تجاريًا.</li><li>عقود الإيجار والترويج والخدمات: يعرف إنها مو عقد توريد ويقولك، بس ما يفحصها كاملة.</li><li>صياغة جديدة ما مرت على قائمة الفحص. ${H ? '' : 'هنا تفيد «القراءة الأعمق».'}</li></ul><p class="mut" style="margin-top:10px">العقد الممسوح ممكن ينقرا فيه حرف أو رقم غلط، فراجع نص البند على الأصل قبل ما ترسله للمورد.</p></section>
  <section class="panel"><h3>معيار تمكين</h3><p class="mut" style="margin-bottom:10px">يقارن العقد الجديد بهذه الأرقام.</p><div class="grid2">${[['payDays', 'أقل مدة سداد (يوم)', 'number'], ['objection', 'أقل مهلة اعتراض (يوم)', 'number'], ['city', 'المحكمة المفضلة', 'text'], ['cr', 'السجل التجاري', 'text'], ['unified', 'الرقم الموحد', 'text']].map(([k, t, y]) => `<label class="f">${t}<input type="${y}" id="std-${k}" data-std="${k}" value="${esc(std[k])}"></label>`).join('')}</div></section></div>
  ${B.length ? `<section class="panel" style="margin-top:14px"><h3>تجربته على عقودك السابقة</h3><p class="mut" style="margin-bottom:14px">كم ملاحظة من التحليل السابق لقاها. الغامق: أول قراءة لعقد ما شافه قبل. الفاتح: بعد ما وسّعت قائمة الفحص.</p><div class="bars">${B.map(b => `<div><span>${esc(b.n)}</span><u><i style="width:${b.now / b.of * 100}%"></i>${b.first == null ? '' : `<i class="a" style="width:${b.first / b.of * 100}%"></i>`}</u><b>${b.now} من ${b.of}</b></div>`).join('')}</div></section>` : ''}
  ${Object.entries(CR.CATS).map(([k, t]) => by[k] ? `<section class="panel" style="margin-top:14px"><h3>${t}</h3><ul class="cols">${by[k].map(r => `<li>${esc(lab(r.t))}</li>`).join('')}</ul></section>` : '').join('')}
  <section class="panel" style="margin-top:14px"><h3>بنود يتأكد إنها موجودة</h3><ul class="cols">${R.missing.map(r => `<li>${esc(lab(r.t).replace(/^ما فيه /, ''))}</li>`).join('')}</ul></section>${moveBox()}`;
}
const lawHtml = x => (x.law || []).length ? `<details><summary>النظام المرتبط</summary>${x.law.map(([k, n, s]) => { const L = window.CR_LAWS[k]; return L ? `<p><b>${esc(L.t)}، المادة ${n}</b>${s ? `\n${esc(s)}` : ''}</p><details><summary>نص المادة</summary><p>${esc(L.a[n] || '')}</p></details><a href="${esc(L.u)}" target="_blank" rel="noopener">المصدر: هيئة الخبراء</a>` : ''; }).join('')}</details>` : '';
function riskCard(c, x, miss) {
  const d = (c.dec || {})[x.id] || {}, cl = M.closed(c, x.id);
  return `<article class="risk ${cl ? 'off' : ''}" id="r-${esc(x.id)}"><div class="rh"><span class="sev s-${x.sev}">${SV[x.sev]}</span><h3>${esc(x.title)}</h3>${x.src === 'ai' ? '<span class="tag gr">من القراءة الأعمق</span>' : ''}${miss ? '' : `<span class="tag gr">${esc(x.clause)}</span>`}</div>
  <div class="rb"><div>${miss || !x.quote ? '' : `<div class="q"><small>نص البند${c.conf ? '، من قراءة صورة. صحّحه هنا لو فيه حرف غلط' : ''}</small>${c.conf ? `<textarea id="q-${esc(x.id)}" data-quote="${esc(x.id)}" aria-label="نص البند">${esc(x.quote)}</textarea>` : esc(x.quote)}</div>`}<p class="why" style="margin-top:${miss || !x.quote ? 0 : 10}px">${esc(x.why)}</p>${(x.also || []).length ? `<p class="mut">وتكرر في: ${esc([...new Set(x.also.map(a => a.clause))].join('، '))}</p>` : ''}${lawHtml(x)}</div>
  <div class="fixb"><small>${miss ? 'البند المقترح إضافته' : 'الصياغة البديلة'}</small><textarea id="ask-${esc(x.id)}" data-ask="${esc(x.id)}" aria-label="الصياغة البديلة">${esc(d.ask || x.ask)}</textarea>${x.en ? `<p dir="ltr" class="mut" style="margin-top:8px">${esc(x.en)}</p>` : ''}</div></div>
  <div class="dec">${Object.entries(M.DEC).map(([k, t]) => `<button class="btn sm ${d.d === k ? 'on' : ''}" aria-pressed="${d.d === k}" data-act="dec" data-k="${k}" data-r="${esc(x.id)}">${t}</button>`).join('')}${miss || x.at == null || !x.quote ? '' : `<button class="btn sm ghost" data-act="find" data-r="${esc(x.id)}">شوفه في العقد</button>`}<button class="btn sm ghost" data-act="copy" data-r="${esc(x.id)}">انسخ الصياغة</button><input type="text" id="n-${esc(x.id)}" data-note="${esc(x.id)}" placeholder="ملاحظتك" value="${esc(d.n || '')}" aria-label="ملاحظتك"></div></article>`;
}
function conView() {
  const c = S.list.get(S.id); if (!c) { app.innerHTML = `<p class="wait">${S.ready ? 'العقد مو موجود في السجل' : 'أفتح العقد'}</p>`; return; }
  const v = M.live(c), m = c.r.meta, R = M.risksOf(c), X = M.missOf(c), order = { c: 0, h: 1, m: 2, l: 3 }, n = next(c);
  R.sort((a, b) => order[a.sev] - order[b.sev] || (a.at || 0) - (b.at || 0));
  const worst = {}; R.forEach(x => { const put = i => { if (i != null && (worst[i] == null || order[x.sev] < order[worst[i].sev])) worst[i] = x; }; put(x.seg); });
  const tabs = [['risks', 'المخاطر', R.length], ['miss', 'الناقص', X.length], ['good', 'لصالحنا', c.r.good.length], ['meta', 'البيانات والمواعيد', ''], ['text', 'نص العقد', '']]; if (c.cmp) tabs.unshift(['cmp', 'وش تغيّر', '']);
  let body = '';
  if (S.tab === 'risks') { const L = R.filter(x => !S.sev || x.sev === S.sev); body = `<div class="row" style="margin-bottom:14px"><button class="btn sm ${S.sev ? '' : 'on'}" data-act="sev" data-k="">الكل</button>${['c', 'h', 'm', 'l'].filter(k => R.some(x => x.sev === k)).map(k => `<button class="btn sm" data-act="sev" data-k="${k}" ${S.sev === k ? 'style="border-color:var(--gold)"' : ''}>${SV[k]} ${R.filter(x => x.sev === k).length}</button>`).join('')}</div>` + (L.map(x => riskCard(c, x)).join('') || '<p class="wait">ما ظهر خطر من قائمة الفحص. راجع العقد بنفسك قبل التوقيع.</p>'); }
  if (S.tab === 'miss') body = X.map(x => riskCard(c, x, 1)).join('') || `<p class="wait">${c.r.annex ? 'هذا ملحق، والبنود العامة مكانها العقد الأساسي.' : 'كل البنود الأساسية موجودة.'}</p>`;
  if (S.tab === 'good') body = c.r.good.map(x => `<article class="risk"><div class="rh"><span class="tag okk">لصالح تمكين</span><h3>${esc(x.title)}</h3><span class="tag gr">${esc(x.clause)}</span></div><div class="q" style="margin-top:12px">${esc(x.quote)}</div><p style="margin-top:8px">${esc(x.why)}</p></article>`).join('') || '<p class="wait">ما لقيت بند واضح لصالح تمكين.</p>';
  if (S.tab === 'meta') body = metaView(c); if (S.tab === 'cmp') body = cmpView(c); if (S.tab === 'text') body = '<div class="text" id="ctext">أفتح النص</div>';
  app.innerHTML = `<a class="crumb" href="#home">رجوع للسجل</a><section class="top"><div><h1>${esc(c.name || 'مورد بدون اسم')}</h1><p class="mut" style="margin:6px 0 12px">${esc(c.title)}، ${esc(c.r.kindT)}${/^الطرف/.test(c.r.meta.tLabel) ? '، تمكين ' + esc(c.r.meta.tLabel) : ''}، ${esc(c.src)}${c.pages ? '، ' + pgs(c.pages) : ''}${c.conf ? `، وضوح القراءة ${c.conf}%` : ''}</p><div class="row" style="margin:0"><span class="tag ${POS[v.pos]}" style="font-size:17px;padding:6px 15px">${v.posT}</span>${dots(v.n)}</div>${n ? `<p style="margin-top:10px">${esc(n.t)}: <b>${dmy(n.d)}</b>${n.past ? `، ومهلة الإشعار فاتت في ${dmy(n.past)}` : ''}</p>` : ''}${c.note ? `<p class="mut">${esc(c.note)}</p>` : ''}
  <div class="row"><button class="btn go" data-act="report">تقرير PDF</button><button class="btn gold" data-act="letter">خطاب التعديلات</button><button class="btn" data-act="newver">ارفع نسخة جديدة</button>${SAMPLE ? `<button class="btn" data-act="deep">${c.aiAt ? 'أعد القراءة الأعمق' : 'قراءة أعمق'}</button>` : ''}<select id="status" aria-label="حالة العقد" style="width:auto">${Object.entries(M.STATUS).map(([k, t]) => `<option value="${k}" ${c.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>${gauge(v, 1)}</section>
  <section class="xray"><b>أشعة العقد</b> <span class="mut">كل عمود بند، واضغط الملوّن يوديك للخطر</span><div class="strip">${c.r.clauses.map(s => { const w = worst[s.i]; return `<button style="--w:${Math.max(1, Math.min(9, Math.round(s.len / 90)))};${w ? '--k:' + K[w.sev] : ''}" ${w ? `data-s="1" data-act="goto" data-r="${esc(w.id)}"` : `data-act="seg" data-at="${s.at}"`} title="${esc(s.label + (w ? ': ' + w.title : ''))}" aria-label="${esc(s.label + (w ? ': ' + w.title : ''))}"></button>`; }).join('')}</div></section>
  ${c.conf && c.conf < 60 ? '<p class="warn">القراءة ضعيفة في هذا الملف. راجع نص كل بند على الأصل، أو ارفع نسخة أوضح.</p>' : ''}
  ${c.r.kind === 'other' ? '<p class="warn">هذا مو عقد توريد. قائمة الفحص مبنية على عقود التوريد، فاللي تحت فحص عام بس وما يكفي. اقرأ العقد كامل' + (SAMPLE ? ' أو اضغط «قراءة أعمق».' : '.') + '</p>' : ''}
  <div class="tabs" role="tablist">${tabs.map(([k, t, q]) => `<button role="tab" aria-selected="${S.tab === k}" data-act="tab" data-k="${k}">${t}${q === '' ? '' : ` <em>${q}</em>`}</button>`).join('')}</div>${body}`;
  if (S.tab === 'text') textView(c);
}
function metaView(c) {
  const m = c.r.meta, f = (k, t, y, v) => `<label class="f">${t}<input type="${y}" id="m-${k}" data-meta="${k}" value="${esc(v ?? '')}"></label>`;
  return `<div class="grid2"><section class="panel"><h3>بيانات العقد</h3><p class="mut" style="margin-bottom:10px">انقرت من العقد. صحّح أي شي وتتحدث المواعيد.</p><div class="grid2">${f('name', 'المورد', 'text', c.name)}${f('title', 'نوع العقد', 'text', c.title)}${f('start', 'البداية', 'date', m.start)}${f('end', 'النهاية', 'date', m.end)}${/^الطرف/.test(m.tLabel) ? `<label class="f">تمكين هي<select id="m-side" data-side="1">${[['2', 'الطرف الثاني'], ['1', 'الطرف الأول']].map(([k, t]) => `<option value="${k}" ${m.tLabel === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>` : ''}<label class="f">التجديد<select id="m-renew" data-meta="renew">${[['', 'غير مذكور'], ['auto', 'تلقائي'], ['manual', 'باتفاق']].map(([k, t]) => `<option value="${k}" ${m.renew === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>${f('noticeDays', 'مهلة إشعار عدم التجديد (يوم)', 'number', m.noticeDays || '')}${f('payDays', 'مدة السداد (يوم)', 'number', m.payDays || '')}${f('court', 'المحكمة', 'text', m.court || (m.arbitration ? 'تحكيم' : ''))}</div><label class="f" style="margin-top:12px">ملاحظة على العقد<textarea id="m-note" data-meta="note">${esc(c.note)}</textarea></label></section>
  <section class="panel"><h3>أرقام طلعت من النص</h3><p>${[m.discounts && m.discounts.length ? 'خصومات وهوامش: ' + m.discounts.join('، ') : '', m.target ? 'مستهدف: ' + Number(m.target).toLocaleString('en-US') + ' ريال' : '', m.credit ? 'حد الائتمان: ' + Number(m.credit).toLocaleString('en-US') + ' ريال' : '', m.crs && m.crs.length ? 'سجلات مذكورة: ' + m.crs.join('، ') : '', m.reps && m.reps.length ? 'الممثلون: ' + m.reps.join('، ') : ''].filter(Boolean).map(esc).join('<br>') || 'ما لقيت أرقام واضحة.'}</p><h3 style="margin-top:20px">الملف</h3><p class="mut">${esc(c.file || 'نص ملصوق')}، اتسجل ${dmy((c.created || '').slice(0, 10))}</p><div id="delbox" style="margin-top:14px"><button class="btn sm" data-act="ask-del">احذف العقد من السجل</button></div></section></div>`;
}
function cmpView(c) {
  const k = c.cmp, o = S.list.get(c.prev), g = (t, L, cls) => L.length ? `<section class="panel" style="margin-bottom:12px"><h3>${t} <span class="tag ${cls}">${L.length}</span></h3>${L.map(x => `<p style="padding:7px 0"><span class="sev s-${x.sev}">${SV[x.sev]}</span> ${esc(x.title)} <span class="mut">${esc(x.clause || '')}</span></p>${x.st === 'changed' ? `<div class="diff"><div><small class="mut">قبل</small><br>${esc(x.was)}</div><div class="n"><small class="mut">بعد</small><br>${esc(x.now)}</div></div>` : ''}`).join('')}</section>` : '';
  return `<p class="mut" style="margin-bottom:14px">مقارنة مع نسخة ${esc(o ? dmy(o.created.slice(0, 10)) + (o.file ? '، ' + o.file : '') : 'سابقة')}</p>${g('مخاطر راحت', k.rows.filter(x => x.st === 'fixed'), 'okk')}${g('خطر جديد في هذه النسخة', k.added, 'no')}${g('نصه تغيّر ولسه موجود', k.rows.filter(x => x.st === 'changed'), 'fix')}${g('باقي مثل ما هو', k.rows.filter(x => x.st === 'same'), 'gr')}${k.diffs.length ? `<section class="panel"><h3>فروق في النص</h3><p class="mut">بعض الفروق سببها القراءة لو الملف ممسوح.</p>${k.diffs.map(d => `<p style="margin-top:14px"><b>${esc(d.label)}</b> ${d.t === 'add' ? 'اتضاف' : d.t === 'del' ? 'اتشال' : d.num ? 'تغيّر رقم' : 'تغيّرت صياغته'}</p><div class="diff">${d.was ? `<div>${esc(d.was)}</div>` : ''}${d.now ? `<div class="n">${esc(d.now)}</div>` : ''}</div>`).join('')}</section>` : ''}`;
}
async function textView(c) {
  const t = await store.text(c.id), box = $('#ctext'); if (!box) return; if (!t) { box.textContent = 'نص العقد مو محفوظ.'; return; }
  const hs = M.risksOf(c).filter(x => x.quote).map(x => { const a = CR.findQuote(t, x.quote.replace(/^…|…$/g, '')); return a < 0 ? null : { a, b: Math.min(t.length, a + x.quote.length), x }; }).filter(Boolean).sort((p, q) => p.a - q.a);
  let h = '', at = 0; for (const z of hs) { if (z.a < at) continue; h += esc(t.slice(at, z.a)) + `<mark style="--k:${K[z.x.sev]}" data-act="goto" data-r="${esc(z.x.id)}" id="t-${esc(z.x.id)}" title="${esc(z.x.title)}">${esc(t.slice(z.a, z.b))}</mark>`; at = z.b; }
  box.innerHTML = h + esc(t.slice(at)); if (S.jump) { const e = $('#t-' + CSS.escape(S.jump)); S.jump = ''; if (e) e.scrollIntoView({ block: 'center' }); }
}
function render() { document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === S.view || (S.view === 'c' && a.dataset.nav === 'home'))); ({ home, dates: datesView, checks: checksView, c: conView }[S.view] || home)(); }
function route() { const h = location.hash.slice(1); if (h.startsWith('k-')) { const id = h.slice(2); if (id !== S.id) { S.sev = ''; S.tab = (S.list.get(id) || {}).cmp ? 'cmp' : 'risks'; } S.view = 'c'; S.id = id; } else { S.view = ['dates', 'checks'].includes(h) ? h : 'home'; S.id = ''; } render(); scrollTo(0, 0); }

/* ===== إدخال عقد ===== */
function openPick(prev) { pendingPrev = prev || ''; $('#file').click(); }
async function intake(files, prev) {
  if (!files || !files.length) return; const name = files[0].name || 'صورة ملصوقة', groups = files.length > 1 && [...files].every(f => !/^image\//.test(f.type)) && !prev ? [...files].map(f => [f]) : [files]; let last = '';
  for (const g of groups) { over.hidden = false; over.innerHTML = `<div class="scan"><div class="sheet" id="sheet"></div><h2 id="sstep">أفتح الملف</h2><div class="prog"><i id="sbar" style="width:4%"></i></div><p class="mut" id="sinfo">${esc(g[0].name || name)}</p></div>`;
    try { const r = await window.CR_READ.read(g, p => { $('#sstep').textContent = p.step; $('#sbar').style.width = Math.max(4, p.done / p.total * 100) + '%'; $('#sinfo').textContent = p.total > 1 ? `خلصت ${p.done} من ${pgs(p.total)}` : esc(g[0].name || name); if (p.canvas && p.canvas.width > 10) { const z = document.createElement('canvas'); z.width = 420; z.height = 567; const q = z.getContext('2d'), k = 420 / p.canvas.width; q.fillStyle = '#fff'; q.fillRect(0, 0, 420, 567); q.drawImage(p.canvas, 0, 0, 420, p.canvas.height * k); $('#sheet').replaceChildren(z); } });
      if ((r.text.match(/[\u0621-\u064AA-Za-z]/g) || []).length < 80) throw new Error('ما قدرت أقرأ نص من الملف. جرّب نسخة أوضح.'); last = await add(r.text, { file: g[0].name || name, src: r.src, conf: r.conf, pages: r.pages, prev });
    } catch (e) { over.innerHTML = `<div class="box"><h2>ما اتقرا الملف</h2><p>${esc(e.message || 'صار خطأ في القراءة')}</p><button class="btn go" data-act="close">تمام</button></div>`; return; } }
  over.hidden = true; if (last) location.hash = 'k-' + last;
}
async function reside(c, side) { const t = await store.text(c.id), n = M.make(t, { id: c.id, std: Object.assign({ today: today() }, S.std, { side }) }); c.r = n.review.r; await store.put(c, n.text); toast('اتغيّر، واتعاد الفحص'); render(); }
async function add(text, info) {
  const { review: c, text: t } = M.make(text, Object.assign({ std: Object.assign({ today: today() }, S.std) }, info));
  if (info.prev) { const o = S.list.get(info.prev); if (o) { const ot = await store.text(o.id); c.cmp = CR.compare(Object.assign({}, o.r, { text: ot }), Object.assign({}, c.r, { text: t })); if (o.name) c.name = o.name; for (const k in o.dec || {}) if ([...c.r.risks, ...c.r.missing].some(x => x.id === k) && o.dec[k].d !== 'done') c.dec[k] = o.dec[k]; } }
  await store.put(c, t); return c.id;
}
function pasteBox() { over.hidden = false; over.innerHTML = '<div class="box"><h2>الصق نص العقد</h2><label class="f">النص<textarea id="ptext" rows="11"></textarea></label><div class="row"><button class="btn go" data-act="paste-go">افحصه</button><button class="btn" data-act="close">إلغاء</button></div></div>'; $('#ptext').focus(); }

/* ===== قراءة أعمق (اختيارية) ===== */
const PROMPT = window.CR_PROMPT;
async function deep(c) {
  const t = await store.text(c.id); if (!SAMPLE || !t) return; const ctl = new AbortController(); over.hidden = false;
  over.innerHTML = '<div class="box"><h2>أقرأ العقد بعمق</h2><p id="dmsg">Claude يقرأ كل بند، وأي ملاحظة ما ألقى نصها في العقد ما أعرضها. ياخذ شوي.</p><div class="prog"><i style="width:35%"></i></div><button class="btn" data-act="stop">إيقاف</button></div>'; deep.stop = () => ctl.abort();
  try { const known = [...c.r.risks, ...c.r.missing].map(x => x.title), a = await SAMPLE.json(PROMPT.build(t, known, c), { signal: ctl.signal, modelTier: 'complex' }), r = PROMPT.accept(a, t, c); c.ai = r.risks; c.aiMissing = r.missing; c.aiAt = new Date().toISOString(); await save(c); S.tab = 'risks'; S.sev = ''; over.hidden = true; render(); toast(r.risks.length + r.missing.length ? `زاد ${r.risks.length + r.missing.length} ملاحظة${r.dropped ? `، واستبعدت ${r.dropped} ما لقيت نصها` : ''}` : 'ما زاد شي على الفحص'); }
  catch (e) { over.hidden = true; if (e && e.code === 'not_granted') SAMPLE = null; toast(ctl.signal.aborted ? 'وقفت القراءة' : e && e.code === 'rate_limited' ? 'وصلت حد الاستخدام الحين، جرّب بعد شوي' : 'ما كملت القراءة الأعمق، والفحص الأساسي موجود'); render(); }
}

/* ===== تقارير ===== */
async function paper(kind) {
  const c = S.list.get(S.id); over.hidden = false; over.innerHTML = '<div class="box"><h2>أجهّز الملف</h2><div class="prog"><i style="width:55%"></i></div></div>';
  try { const o = await window.CR_REPORT[kind](c), fn = (kind === 'report' ? 'تقرير مخاطر عقد ' : 'خطاب تعديلات عقد ') + (short(c.name) || 'مورد') + ' ' + dmy(today()) + '.pdf'; paper.cur = { blob: o.blob, fn };
    over.innerHTML = `<div class="box wide"><div class="rh"><h2 style="flex:1">${kind === 'report' ? 'تقرير المخاطر' : 'خطاب التعديلات'}</h2><button class="btn go" data-act="dl">تنزيل PDF</button><button class="btn" data-act="close">إغلاق</button></div>${kind === 'letter' ? '<p class="mut">فيه البنود اللي اخترت «نطلب تعديله». لو ما اخترت شي، ياخذ الحرج والعالي. ما اتأرسل لأحد.' + (c.conf ? ' العقد ممسوح، فراجع «النص الحالي» على الأصل قبل الإرسال.' : '') + '</p>' : ''}<div class="pv">${o.imgs.map((s, i) => `<img src="${s}" alt="صفحة ${i + 1}">`).join('')}</div></div>`;
  } catch (e) { console.error(e); over.innerHTML = `<div class="box"><h2>ما اتجهز الملف</h2><p>حدّث الصفحة وجرّب مرة ثانية.</p><p class="mut" dir="ltr">${esc(String(e && e.message || e && e.type || e).slice(0, 160))}</p><button class="btn go" data-act="close">تمام</button></div>`; }
}

/* ===== من الإيميل (داخل البرنامج) ===== */
const EXT = /\.(pdf|docx|png|jpe?g|webp)$/i;
async function mailBox() {
  over.hidden = false; over.innerHTML = '<div class="box"><h2>أجيب العقود من بريدك</h2><div class="prog"><i style="width:45%"></i></div><button class="btn" data-act="close">إلغاء</button></div>';
  let r; try { r = await H.mail.list(); } catch (e) { if (!over.hidden) over.innerHTML = `<div class="box"><h2>ما قدرت أفتح البريد</h2><p>${esc(e.message || 'جرّب بعد شوي')}</p><div class="row"><a class="btn go" target="_top" href="${esc(H.mail.link)}">ربط البريد</a><button class="btn" data-act="close">إغلاق</button></div></div>`; return; }
  if (over.hidden) return; mailBox.items = r.items;
  const L = r.items.map((m, i) => ({ m, i, f: m.files.map((f, j) => ({ f, j })).filter(x => EXT.test(x.f.name)) })).filter(x => x.f.length);
  over.innerHTML = `<div class="box wide"><div class="rh"><h2 style="flex:1">عقود وصلت بالإيميل</h2><button class="btn" data-act="close">إغلاق</button></div><p class="mut">الرسايل اللي فيها كلمة عقد أو تجديد ومعها ملف. اختر الملف ويتفحص بدون ما يتحفظ على جهازك.${r.note ? ' ' + esc(r.note) : ''}</p><div class="mails">${L.map(x => `<div><b>${esc(x.m.subject || 'بدون عنوان')}</b><small class="mut">${esc(x.m.sender)}${x.m.date ? '، ' + dmy(x.m.date) : ''}</small><div class="row">${x.f.map(y => `<button class="btn sm" data-act="mail-file" data-i="${x.i}" data-j="${y.j}">${esc(y.f.name)}</button>`).join('')}</div></div>`).join('') || '<p class="wait">ما فيه رسالة جديدة معها عقد</p>'}</div></div>`;
}
/* ===== نقل السجل بين الصفحة التجريبية والبرنامج ===== */
const zip = async (b, S0) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new S0('gzip'))).arrayBuffer());
async function regOut() {
  const L = [...S.list.values()]; if (!L.length) throw new Error('السجل فاضي'); const o = { v: 1, rev: L, txt: {}, std: S.std, bench: S.bench || null }; for (const c of L) o.txt[c.id] = await store.text(c.id);
  const z = await zip(new TextEncoder().encode(JSON.stringify(o)), CompressionStream); let s = ''; for (let i = 0; i < z.length; i += 8192) s += String.fromCharCode(...z.subarray(i, i + 8192)); return 'CRX1:' + btoa(s);
}
async function regIn(t) {
  t = String(t || '').replace(/\s+/g, ''); if (!t.startsWith('CRX1:')) throw new Error('المنسوخ مو سجل العقود. ارجع للصفحة التجريبية واضغط «انسخ السجل».');
  let o; try { o = JSON.parse(new TextDecoder().decode(await zip(Uint8Array.from(atob(t.slice(5)), c => c.charCodeAt(0)), DecompressionStream))); } catch (e) { throw new Error('السجل المنسوخ ناقص. انسخه مرة ثانية.'); }
  let n = 0, had = 0; for (const c of o.rev || []) { if (!c || !/^[\w-]{1,80}$/.test(c.id) || !c.r) continue; if (S.list.has(c.id)) { had++; continue; } for (const x of [...(c.r.risks || []), ...(c.r.missing || [])]) if (x.ask) x.ask = x.ask.replace(/لـال/g, 'لل');
    /* قائمة الفحص توسعت بعد التجربة: يضيف الجديد بس، وما يلمس قراراتك */
    try { const l = c.r.meta.tLabel, q = CR.analyze(String((o.txt || {})[c.id] || ''), Object.assign({}, S.std, l === 'الطرف الأول' ? { side: '1' } : l === 'الطرف الثاني' ? { side: '2' } : {})), ord = { c: 0, h: 1, m: 2, l: 3 }, add = q.kind === c.r.kind ? q.risks.filter(x => !c.r.risks.some(y => y.id === x.id)) : []; if (add.length) c.r.risks = [...c.r.risks, ...add].sort((a, b) => ord[a.sev] - ord[b.sev]); } catch (e) {}
    await store.put(c, String((o.txt || {})[c.id] || '')); n++; }
  if (o.std && Object.keys(o.std).length && !Object.keys(S.std).length) { S.std = o.std; await store.std(); } if (o.bench && !S.bench) { S.bench = o.bench; if (S.mode === 'db') await DB.doc('settings/bench').set({ rows: o.bench }); }
  return { n, had };
}
const regBox = m => { over.hidden = false; over.innerHTML = `<div class="box"><h2>الصق السجل</h2><p class="mut">${esc(m || 'الصق اللي نسخته من الصفحة التجريبية.')}</p><label class="f">السجل<textarea id="rtext" rows="6" dir="ltr"></textarea></label><div class="row"><button class="btn go" data-act="reg-go">انقله</button><button class="btn" data-act="close">إلغاء</button></div></div>`; $('#rtext').focus(); };
async function regRun(t) { over.hidden = false; over.innerHTML = '<div class="box"><h2>أنقل العقود</h2><div class="prog"><i style="width:55%"></i></div></div>'; try { const r = await regIn(t); A.close(); render(); toast(r.n ? `اتنقل ${r.n} عقد${r.had ? `، و${r.had} موجودة من قبل` : ''}` : 'كل العقود موجودة من قبل'); } catch (e) { regBox(e.message); } }

/* ===== أحداث ===== */
const A = {
  pick: () => openPick(), newver: () => openPick(S.id), paste: pasteBox, close: () => { over.hidden = true; over.innerHTML = ''; }, stop: () => deep.stop && deep.stop(),
  mail: mailBox, 'mail-file': async e => { const m = mailBox.items[+e.dataset.i], f = m.files[+e.dataset.j]; over.innerHTML = `<div class="box"><h2>أجيب الملف</h2><p>${esc(f.name)}</p><div class="prog"><i style="width:40%"></i></div></div>`; try { const file = await H.mail.file(m.id, f.id); await intake([file]); } catch (x) { over.innerHTML = `<div class="box"><h2>ما وصل الملف</h2><p>${esc(x.message || 'جرّب مرة ثانية')}</p><button class="btn go" data-act="close">تمام</button></div>`; } },
  'reg-out': async () => { try { const t = await regOut(); try { await navigator.clipboard.writeText(t); toast('انتسخ السجل، افتح البرنامج والصقه في «عقود الموردين»'); } catch (x) { over.hidden = false; over.innerHTML = '<div class="box"><h2>انسخ السجل</h2><p class="mut">المتصفح منع النسخ التلقائي. حدد النص كله وانسخه.</p><textarea id="rout" rows="6" dir="ltr" readonly></textarea><button class="btn go" data-act="close">تمام</button></div>'; $('#rout').value = t; $('#rout').focus(); $('#rout').select(); } } catch (x) { toast(x.message); } },
  'reg-in': async () => { let t = ''; try { t = await navigator.clipboard.readText(); } catch (x) {} if (/^\s*CRX1:/.test(t)) return regRun(t); regBox(); }, 'reg-go': () => regRun($('#rtext').value),
  'paste-go': async () => { const v = $('#ptext').value; if (v.trim().length < 80) return toast('النص قصير، الصق العقد كامل'); const id = await add(v, { src: 'نص ملصوق' }); over.hidden = true; location.hash = 'k-' + id; },
  open: e => { location.hash = 'k-' + e.dataset.id; }, tab: e => { S.tab = e.dataset.k; render(); }, sev: e => { S.sev = e.dataset.k; render(); },
  dec: e => { const c = S.list.get(S.id), r = e.dataset.r, d = c.dec[r] || {}; d.d = d.d === e.dataset.k ? '' : e.dataset.k; c.dec[r] = d; save(c); const y = scrollY; render(); scrollTo(0, y); },
  goto: e => { const c = S.list.get(S.id); S.tab = 'risks'; S.sev = ''; render(); const x = $('#r-' + CSS.escape(e.dataset.r)); if (x) { x.scrollIntoView({ block: 'start', behavior: 'smooth' }); x.classList.add('flash'); setTimeout(() => x.classList.remove('flash'), 1800); } },
  seg: () => { S.tab = 'text'; render(); }, find: e => { S.jump = e.dataset.r; S.tab = 'text'; render(); $('#ctext').scrollIntoView({ block: 'center' }); },
  copy: async e => { try { await navigator.clipboard.writeText($('#ask-' + CSS.escape(e.dataset.r)).value); toast('انتسخت الصياغة'); } catch (x) { toast('المتصفح منع النسخ، حدد النص وانسخه'); } },
  report: () => paper('report'), letter: () => paper('letter'), deep: () => deep(S.list.get(S.id)),
  dl: async () => { const p = paper.cur; if (!DL) return toast('التنزيل مو متاح في هذا العرض'); try { await DL.save({ filename: p.fn, data: p.blob }); } catch (e) { toast('ما اتنزّل الملف'); } },
  'ask-del': () => { $('#delbox').innerHTML = '<p>ينحذف العقد وملاحظاته من السجل نهائيًا.</p><div class="row"><button class="btn sm" style="border-color:var(--c)" data-act="del">احذفه</button><button class="btn sm" data-act="tab" data-k="meta">تراجع</button></div>'; },
  del: async () => { const id = S.id; await store.del(id); location.hash = 'home'; toast('اتحذف العقد'); }
};
addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && A[b.dataset.act]) A[b.dataset.act](b); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !over.hidden && $('[data-act=close]', over)) A.close(); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.blip')) A.open(e.target); });
addEventListener('input', e => { const t = e.target, c = S.list.get(S.id); if (t.id === 'q') { S.q = t.value; const p = t.selectionStart; home(); const q = $('#q'); q.focus(); try { q.setSelectionRange(p, p); } catch (x) {} } if (!c) return; if (t.dataset.note) { (c.dec[t.dataset.note] = c.dec[t.dataset.note] || {}).n = t.value; saveSoon(c); } if (t.dataset.quote) { const x = M.risksOf(c).find(z => z.id === t.dataset.quote); if (x) { x.quote = t.value; saveSoon(c); } } if (t.dataset.ask) { (c.dec[t.dataset.ask] = c.dec[t.dataset.ask] || {}).ask = t.value; saveSoon(c); } });
addEventListener('change', e => { const t = e.target, c = S.list.get(S.id); if (t.id === 'file') { const f = [...t.files], p = pendingPrev; pendingPrev = ''; t.value = ''; intake(f, p); } if (t.id === 'fst') { S.st = t.value; home(); } if (t.id === 'status' && c) { c.status = t.value; save(c); toast('الحالة: ' + M.STATUS[t.value]); }
  if (t.dataset.std) { S.std = Object.assign({}, S.std, { [t.dataset.std]: t.type === 'number' ? +t.value || CR.STD[t.dataset.std] : t.value.trim() || CR.STD[t.dataset.std] }); store.std(); toast('اتحفظ المعيار، ويسري على العقد الجاي'); }
  if (t.dataset.side && c) { reside(c, t.value); return; }
  if (t.dataset.meta && c) { const k = t.dataset.meta, v = t.type === 'number' ? +t.value || 0 : t.value; if (['name', 'title', 'note'].includes(k)) c[k] = v; else c.r.meta[k] = v; save(c); toast('اتحفظ'); } });
addEventListener('paste', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName) || !over.hidden) return; const f = [...(e.clipboardData.files || [])]; if (f.length) { e.preventDefault(); return intake(f); } const t = e.clipboardData.getData('text'); if (t && t.trim().length > 200) { e.preventDefault(); add(t, { src: 'نص ملصوق' }).then(id => location.hash = 'k-' + id); } });
addEventListener('dragover', e => { e.preventDefault(); const d = $('#drop'); if (d) d.classList.add('hot'); });
addEventListener('dragleave', () => { const d = $('#drop'); if (d) d.classList.remove('hot'); });
addEventListener('drop', e => { e.preventDefault(); const d = $('#drop'); if (d) d.classList.remove('hot'); intake([...e.dataTransfer.files]); });
addEventListener('hashchange', route);
const hot = window.claude && claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ q: S.q, tab: S.tab, sev: S.sev })); if (hot && hot.ready) hot.ready(d => { if (d) { S.q = d.q || ''; S.tab = d.tab || S.tab; S.sev = d.sev || ''; render(); } });
route(); store.init();
}
