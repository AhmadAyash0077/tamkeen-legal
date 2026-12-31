/* محرك مراجعة عقود الموردين — يشتغل داخل المتصفح بدون إنترنت وبدون أي خدمة خارجية.
   المدخل: نص العقد. المخرج: بيانات العقد، المخاطر (كل خطر ومعه نص البند)، الناقص، اللي لصالح تمكين.
   قاعدة أساسية: ما يطلع خطر إلا إذا نصه موجود في العقد. */
(function (root) {
'use strict';

/* ============ 1) تنظيف وتطبيع النص ============ */
const MAP = { 'أ':'ا','إ':'ا','آ':'ا','ٱ':'ا','ة':'ه','ى':'ي','ؤ':'و','ئ':'ي','ک':'ك','ی':'ي','ھ':'ه','گ':'ك' };
const isMark = c => /[\u064B-\u065F\u0670\u0640\u0610-\u061A\u06D6-\u06ED]/.test(c);
const latinDigit = c => { let i = '٠١٢٣٤٥٦٧٨٩'.indexOf(c); if (i < 0) i = '۰۱۲۳۴۵۶۷۸۹'.indexOf(c); return i < 0 ? c : String(i); };

/* كلمات فيها «لا» يقلبها بعض ملفات PDF إلى «ال» */
const LAM = (() => { const m = new Map(), W = 'خلال وخلال إخلال اخلال إخلالا الإخلال اختلاف الاختلاف استلام استلامها استلامه الاستلام واستلام لاستلام أعلاه اعلاه أولا أوّلا ثلاث ثلاثة ثلاثين الملاحق ملاحق والملاحق لاحقا وإلا والا إلا لا ولا ولايحق لايحق فلا ألا وألا مسؤولا مسئولا علاقة العلاقة العلامات العلامة علامات والمراسلات المراسلات مراسلات العملاء عملاء عملائه لعملائه لعملاء العملات سلامة السلامة حلول خلاف الخلاف خلافات بلا بطلان باطلا التعديلات تعديلات والتعديلات تعاملات معاملات التعاملات لاغراض لأغراض لأي لاي لآخر لآثاره لآلية لاتفاق لاجل لأجل للأجهزة للاجهزة لأنظمة للأنظمة إبلاغ الإبلاغ بإبلاغ إخلاء إعلان الإعلان إعلانات الإعلانات اللازمة لازمة كاملا مستقبلا تنازلا قبولا مشمولا الهلاك هلاك استغلال احتلال وكلاء الوكلاء وكلائه دلالة حالات والسجلات السجلات سجلات مبلغا كلا وأولاده واولاده لأوامر لأحكام لأنه لإتمام لإنهاء لإجمالي لأمر الاستهلاك صلاحية الصلاحيات صلاحيات الدولارات اطلاع الاطلاع خلافا إحلال حوالات استقلالية واستقلالية'.split(' '); for (const w of W) { const at = [...w.matchAll(/ل[اأإآ]/g)].map(x => x.index); for (let b = 1; b < 1 << at.length; b++) { const c = [...w]; at.forEach((i, k) => { if (b >> k & 1) { const z = c[i]; c[i] = c[i + 1]; c[i + 1] = z; } }); const r = c.join(''); if (r !== w && !W.includes(r) && !/^(?:ال|بال|وال|فال|كال)$/.test(r)) m.set(r, w); } } return m; })();

/* تصحيح أخطاء القراءة الضوئية وقت المطابقة فقط (النص المعروض يبقى كما انقرا) */
const LEX = 'الساريه ساريه السعر الدفعه الاضرار اضرار الخسائر المسووليه مسوولا مسوول المصنع المصنعه المصنعيه المتضرر الائتمان الايتمان الايتماني النقصان الخصومات خصومات الخصم المحكمه المحاكم المختصه مختصه قضاييه القضاييه القضاء النزاع المنازعات الاتفاقيه الاتفاق المنتجات البضاعه البضايع الفاتوره الفواتير فواتير السداد سداد المستحقات مستحقات التجديد تجديد تلقاييا الانهاء انهاء التعويض تعويض بتعويض الضمان ضمان الصيانه صيانه اصلاح الاصلاح استرجاع الاسترجاع استبدال الاستبدال الاستلام استلام التوريد توريد الاسعار اسعار التجزيه بالتجزيه المستهلك المشتريات مشتريات المبيعات مبيعات المقاصه مقاصه السريه سريه القاهره الموزع المورد البايع العميل المشتري الطرف الاول الثاني الطرفين الطرفان اشعار انذار كتابيا التكاليف تكاليف المحاماه المطالبات الالتزامات التزامات التزاماته الحصول الترويج الدعايه التسويق المخزون الراكد المعارض المستودع المستودعات الغرامه غرامه المده الشراء شراء حصريا الكفاله كفاله السند المنفعه العلامه التجاريه الصادره الصريح خصم تعديل التحكيم المملكه السعوديه الرياض'.split(' ');
const LSET = new Set(LEX), LKEY = (() => { const m = new Map(); for (const w of LEX) if (w.length >= 5) for (let i = 0; i <= w.length; i++) { const k = w.slice(0, i) + w.slice(i + 1); if (!m.has(k)) m.set(k, w); else if (m.get(k) !== w) m.set(k, m.get(k)); } return m; })();
function fixToken(w) {
  if (w.length < 6 || LSET.has(w)) return w;
  // حرف زايد
  for (let i = 1; i < w.length; i++) { const k = w.slice(0, i) + w.slice(i + 1); if (LSET.has(k) && k.length >= 5) return k; }
  return w;
}
const OCRFIX = [[/الطرف الغاني|الطرف الثاتي|الطرف الثاتى|الطرف الثانى/g, 'الطرف الثاني'], [/الطرف الاو ل|الطرف الاولي?(?= )/g, 'الطرف الاول'], [/الطرقه الاول/g, 'الطرف الاول'], [/خيمان/g, 'ضمان'], [/الممحق/g, 'الملحق'], [/يعتبرهذا/g, 'يعتبر هذا'], [/لا بتحمل|لا يتجمل|لايتحمل|الايتحمل/g, 'لا يتحمل'], [/مالم /g, 'ما لم ']];

function clean(raw) {
  let t = String(raw || '').normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF\u00AD]/g, '').replace(/\u00A0/g, ' ').replace(/\r\n?/g, '\n');
  t = t.replace(/[٠-٩۰-۹]/g, latinDigit);
  // PDF يعكس «لا» و«الله»
  if ((t.match(/(^|[\s(])ا[لأإآا]ا?ل?/g) || []).length && /األ|اإل|االت|االط|هللا|الا?لتزامات/.test(t) && (t.match(/األ|اإل|اال/g) || []).length > 3)
    t = t.replace(/هللا/g, 'الله').replace(/األ/g, 'الأ').replace(/اإل/g, 'الإ').replace(/اآل/g, 'الآ').replace(/اال/g, 'الا').replace(/(^|[^\u0621-\u064A])ال (?=[\u0621-\u064A])/g, '$1لا ').replace(/([\u0621-\u064A])األ/g, '$1الأ').replace(/[\u0621-\u064A]+/g, w => LAM.get(w) || w);
  // أخطاء القراءة الضوئية لعلامة النسبة: «9625» = 25%  و «(2596)» = 25% و «1625 من القيمة» = 25%
  t = t.replace(/((?:خصم|نسبة|بنسبة|هامش|ربح|دعم|غرامة|ثابت|إضافي|حافز|من|الى|إلى)[^\d\n%]{0,14})96\s?(\d{1,2}(?:\.\d+)?)(?!\d)/g, '$1$2%')
       .replace(/((?:خصم|نسبة|بنسبة)[^\d\n%]{0,14})16(\d\d)(?=\s*من)/g, '$1$2%')
       .replace(/((?:نسبة|بنسبة|مقدارها|هامش)[^\d\n%]{0,18})76(\d\d)(?!\d)/g, '$1$2%').replace(/(\s)(\d{1,2})96(?=\s*(?:خصم|دعم|من صافي|من قيمة|من سعر|حافز))/g, '$1$2%').replace(/(بقيمة\s+)96(\d{2})(?=\s*من)/g, '$1$2%')
       .replace(/(\s)96(\d{1,2})(?=\s*(?:من قيمة|على صافي|على صافى|خصم))/g, '$1$2%').replace(/\((\d{1,2})96\)/g, '($1%)').replace(/%\s?(\d{1,3}(?:\.\d+)?)(?!\d)/g, '$1%').replace(/(\d)\s+%/g, '$1%').replace(/٪/g, '%');
  return t.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
// يرجع النص المطبّع مع خريطة ترجع كل حرف لمكانه الأصلي
function norm(raw) {
  let out = '', map = [], sp = true;
  for (let i = 0; i < raw.length; i++) {
    let c = raw[i];
    if (isMark(c)) continue;
    c = MAP[c] || c;
    if (/[A-Z]/.test(c)) c = c.toLowerCase();
    const keep = /[\u0621-\u064Aa-z0-9%]/.test(c) || (/[.,\/]/.test(c) && /\d/.test(raw[i - 1] || '') && /\d/.test(raw[i + 1] || ''));
    if (keep) { if (c === ',' ) continue; out += c; map.push(i); sp = false; }
    else if (!sp) { out += ' '; map.push(i); sp = true; }
  }
  return { n: out, map };
}
const N = s => norm(clean(s)).n.trim();

/* ============ 2) تقسيم العقد إلى بنود ============ */
const ORD = ['الاولي','الثانيه','الثالثه','الرابعه','الخامسه','السادسه','السابعه','الثامنه','التاسعه','العاشره','الحاديه عشر','الثانيه عشر','الثالثه عشر','الرابعه عشر','الخامسه عشر','السادسه عشر','السابعه عشر','الثامنه عشر','التاسعه عشر','العشرون','الحاديه والعشرون','الثانيه والعشرون','الثالثه والعشرون','الرابعه والعشرون','الخامسه والعشرون'];
function ordNum(s) { const n = N(s).replace(/عشره/g, 'عشر').replace(/الر ابعه/, 'الرابعه'); for (let i = ORD.length - 1; i >= 0; i--) if (n.startsWith(ORD[i])) return i + 1; return 0; }

/* يشيل الترويسة والتذييل المتكرر بين الصفحات */
function joinPages(pages) {
  const key = l => N(l).replace(/\d+/g, '#'), cnt = new Map(), P = pages.map(p => String(p || '').split('\n'));
  P.forEach(ls => new Set(ls.map(key)).forEach(k => k.length > 3 && cnt.set(k, (cnt.get(k) || 0) + 1)));
  const lim = Math.max(2, Math.ceil(pages.length * .5));
  return P.map(ls => ls.filter(l => { const k = key(l); if (/الطرف|يلتزم/.test(k)) return true; if (pages.length > 1 && (cnt.get(k) || 0) >= lim) return false; const f = (l.match(/هاتف|تليفون|فاكس|ص\.? ?ب\b|الرمز البريد|العنوان الوطني|\btel\b|\bfax\b|p\.? ?o\.? ?box|zip code/gi) || []).length; return !(f >= 2 && (l.match(/\d/g) || []).length > 8 && !/تمكين|tamkeen|سجل/i.test(l)); }).join('\n')).join('\n');
}
function dropNoise(text) {
  // ترويسة وتذييل متكررة في كل صفحة، وأسطر ما انقرت صح
  const lines = text.split('\n'), key = l => N(l).replace(/\d+/g, '#').slice(0, 60), cnt = new Map();
  for (const l of lines) { const k = key(l); if (k.length > 5) cnt.set(k, (cnt.get(k) || 0) + 1); }
  const arDoc = (text.match(/[\u0621-\u064A]/g) || []).length > (text.match(/[A-Za-z]/g) || []).length;
  return lines.filter(l => {
    const k = key(l); if ((cnt.get(k) || 0) >= 3 && k.length > 8 && !/الطرف|يلتزم/.test(k)) return false;
    const s = l.replace(/\s/g, ''); if (s.length < 3) return s.length === 0;
    if (arDoc && s.length > 14) { const junk = (s.match(/[<>|{}\[\]\\=+*#©®~^_;؛"”“'«»?!]/g) || []).length; if (junk / s.length > .22 && !/\.{4,}/.test(s)) return false; }
    if (arDoc && s.length > 12 && !/[A-Za-z]{4}/.test(s)) { const w = (l.match(/[\u0621-\u064A]{2,}/g) || []).length, d = (s.match(/[\d.,:\/\-]/g) || []).length; if (!w && d / s.length > .5) return false; }
    return true;
  }).join('\n');
}

function matchLayer(raw) {
  const x = norm(raw); let n = '', map = [];
  for (const m of x.n.matchAll(/\S+|\s/g)) { const w = m[0], f = /^[\u0621-\u064A]+$/.test(w) ? fixToken(w) : w; if (f === w) { n += w; for (let i = 0; i < w.length; i++) map.push(x.map[m.index + i]); } else { n += f; for (let i = 0; i < f.length; i++) map.push(x.map[m.index + Math.min(i, w.length - 1)]); } }
  for (const [re, to] of OCRFIX) { let k; re.lastIndex = 0; while ((k = re.exec(n))) { const a = k.index, L = k[0].length, mp = map.slice(a, a + L); n = n.slice(0, a) + to + n.slice(a + L); map.splice(a, L, ...Array.from(to, (_, i) => mp[Math.min(i, L - 1)])); re.lastIndex = a + to.length; } }
  return { n, map };
}
const number = segs => { segs.forEach((s, i) => { s.i = i; const x = matchLayer(s.raw); s.n = x.n; s.map = x.map; }); return segs; };
/* عقد بدون أرقام بنود: نقسمه بالعناوين والشرطات */
function byBullets(text) {
  const segs = []; let head = '', k = 0, pos = 0, cur = { label: 'المقدمة', title: '', raw: '', at: 0 };
  for (const line of text.split('\n')) {
    const at = pos; pos += line.length + 1; const l = line.replace(/[\u200e\u200f]/g, '').trim();
    const bullet = /^[_\s]*[\-–•·]\s*_?\s*[\u0621-\u064A\d]/.test(l), hd = !bullet && l.length > 3 && l.length < 46 && (/[:：]\s*$/.test(l) || /^[ه•·0٠:]\s+[\u0621-\u064A]/.test(l)) && !/\d{5}|[(\[]/.test(l) && l.split(/\s+/).length < 8;
    if (hd) { if (cur.raw.trim()) segs.push(cur); head = l.replace(/^[ه•·0٠:]\s+/, '').replace(/[:：\s]+$/, ''); k = 0; cur = { label: '«' + head + '»', title: head, raw: line, at }; }
    else if (bullet) { if (cur.raw.trim()) segs.push(cur); k++; cur = { label: (head ? '«' + head + '» ' : '') + 'نقطة ' + k, title: '', raw: line, at }; }
    else cur.raw += (cur.raw ? '\n' : '') + line;
  }
  if (cur.raw.trim()) segs.push(cur); return segs;
}
function segment(text) {
  const segs = []; let top = '', cur = { label: 'المقدمة', title: '', raw: '', at: 0 }, pos = 0, sawTop = false;
  const flush = () => { if (cur.raw.trim()) segs.push(cur); };
  for (const line of text.split('\n')) {
    const at = pos; pos += line.length + 1;
    const l = line.trim(); if (!l) { cur.raw += '\n'; continue; }
    let m, label = '', isTop = false;
    if ((m = /^[*\-–•\s]*(?:المادة|الماده|البند|بند|مادة)\s*[\(:]?\s*(?:رقم\s*)?[\(:]?\s*(\d{1,2})/.exec(l))) { top = m[1]; label = 'بند ' + top; isTop = true; }
    else if ((m = /^[*\-–•\s]*(?:المادة|الماده|البند)\s+(ال[\u0621-\u064A ]{3,22})/.exec(l)) && ordNum(m[1])) { top = String(ordNum(m[1])); label = 'بند ' + top; isTop = true; }
    else if ((m = /^[*\s]*(?:article|clause|section)\s*[\(:]?\s*(\d{1,2}(?:\.\d{1,2})*)/i.exec(l))) { top = m[1]; label = 'بند ' + top; isTop = true; }
    else if ((m = /^[*\s]*(\d{1,2}(?:\.\d{1,2}){1,3})\s*[.\-)–:]?\s*(?=[^\d\s%\/])/.exec(l))) { label = 'بند ' + m[1]; top = m[1].split('.')[0]; }
    else if ((m = /^-\s?(\d{1,2})\s+(?=[\u0621-\u064A])/.exec(l))) { if (sawTop && top) label = 'بند ' + top + ' فقرة ' + m[1]; else { label = 'بند ' + m[1]; top = m[1]; } }
    else if (top && top.length < 3 && (m = /^(\d{2,3})\s*[.\-)]?\s+(?=[\u0621-\u064A])/.exec(l)) && m[1].startsWith(top) && m[1].length === top.length + 1 && +m[1] > +top + 3) label = 'بند ' + top + '.' + m[1].slice(top.length);
    else if ((m = /^[*\s]*[\(]?(\d{1,2})\s*(?:[.\-)–:]|\s\-)\s*[\-–.]?\s*(?=[^\d\s%\/])/.exec(l)) || (m = /^[*\s]*(\d{1,2})\s+(?=[*\u0621-\u064AA-Z"“])/.exec(l))) {
      if (sawTop && top) label = 'بند ' + top + ' فقرة ' + m[1]; else { const ex = +top + 1, k = m[1].length === 1 && ex >= 10 && ex % 10 === +m[1] ? String(ex) : m[1]; label = 'بند ' + k; top = k; }
      if (!sawTop) isTop = false;
    }
    else if ((m = /^(أولا|اولا|ثانيا|ثالثا|رابعا|خامسا|سادسا|سابعا|ثامنا|تاسعا|عاشرا|أولًا|ثانيًا|ثالثًا|رابعًا|خامسًا|سادسًا)[ًا]*\s*[:\-–(]/.exec(l)) && segs.length > 1) label = (sawTop && top ? 'بند ' + top + ' ' : '') + m[1];
    else if ((m = /^\(([ivx]{1,4}|\d{1,2})\)\s/i.exec(l)) && /^بند/.test(cur.label)) { cur.raw += (cur.raw ? '\n' : '') + line; continue; }
    if (/فقرة (?:[3-9]\d|\d{3})$/.test(label)) label = label.replace(/ فقرة \d+$/, '');
    if (label && /^بند 0+$|فقرة 0+$/.test(label)) { label = ''; isTop = false; }
    if (isTop) sawTop = true;
    if (label) { flush(); const rest = l.replace(/[*]/g, ''); cur = { label, title: rest.length < 80 && /[:：]\s*[\-–]*\s*$/.test(rest) ? rest.replace(/[:：\-–\s]+$/, '') : '', raw: line, at }; }
    else cur.raw += (cur.raw ? '\n' : '') + line;
  }
  flush();
  if (segs.length < 7 && text.length > 1800) { const b = byBullets(text); if (b.length > segs.length + 3) return number(b); }
  return number(segs);
}

/* ============ 3) الأطراف ============ */
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function parties(text, side) {
  const head = text.slice(0, 5000), h = norm(head), n = h.n;
  const P = { t2: true, supplier: '', supplierCr: '', tCr: '', tTokens: [], sTokens: [], tLabel: '', sLabel: '' };
  const ti = n.search(/تمكين|tamkeen/);
  if (ti >= 0) {
    const before = n.slice(Math.max(0, ti - 140), ti), after = n.slice(ti, ti + 700);
    const lab = /(?:ال)?طرف (?:ال)?(اول|ثان[يا]?)(?= |$)|(first|second) party/.exec(after.slice(0, 520)), near = before.slice(-34), nl = /(?:ال)?طرف (?:ال)?(اول|ثان[يا]?)(?: (?:شركه|موسسه))? ?$|(?:^| )(?:ال)?(اول|ثان[يا]?) (?:شركه|موسسه) $|(?:^| )(اولا|ثانيا) /.exec(near);
    const f1 = Math.max(before.lastIndexOf('اولا'), before.lastIndexOf('الطرف الاول'), before.lastIndexOf('first party')), f2 = Math.max(before.lastIndexOf('ثانيا'), before.lastIndexOf('الطرف الثاني'), before.lastIndexOf('second party'), before.search(/ 2 شركه $/));
    const via = lab && nl && / (?:من|مع|الي|لصالح) (?:ال)?طرف (?:ال)?\S+$/.test(after.slice(0, lab.index + lab[0].length));
    // «الطرف الثاني: شركة ...» بعد تمكين يعني إن تمكين هي الطرف الأول
    const nx = /(?:ال)?طرف\s+(?:ال)?(أول|اول|ثاني|ثانى)\s*[:：]\s*\/?\s*(?:السادة\s*\/?\s*)?(?:شركة|شركه|مؤسسة|موسسة)\s+(?!تمكين)/.exec(head), tx = /(?:ال)?طرف\s+(?:ال)?(أول|اول|ثاني|ثانى)\s*[:：]\s*\/?\s*(?:السادة\s*\/?\s*)?(?:شركة|شركه)?\s*تمكين/.exec(head);
    if (tx) P.t2 = /ثان/.test(tx[1]); else if (nx) P.t2 = !/ثان/.test(nx[1]); else if (lab && lab.index < 70 && !via) P.t2 = !/اول|first/.test(lab[0]); else if (nl) P.t2 = /ثان/.test(nl[0]); else if (lab && !/ (?:شركه|موسسه) /.test(after.slice(8, lab.index).replace(/شركه تمكين/g, '').replace(/مدير (?:ال)?شركه|بصفته .{0,20}شركه/g, ''))) P.t2 = !/اول|first/.test(lab[0]); else if (f1 >= 0 || f2 >= 0) P.t2 = f2 >= f1;
    else { const a = after.search(/طرف (ال)?اول|first party/), b = after.search(/طرف (ال)?ثاني|second party/); if (a >= 0 || b >= 0) P.t2 = b >= 0 && (a < 0 || b < a); }
  }
  if (side === '1' || side === '2') P.t2 = side === '2';
  const role = (re, dflt) => { const s = new Set(); for (const m of n.matchAll(re)) s.add(m[1]); return [...s]; };
  const buyer = role(/(العميل|المشتري|الموزع|المستورد|وكيل البيع|buyer|customer|purchaser|dealer|reseller|retailer)/g);
  const seller = role(/(المورد|البايع|supplier|seller|vendor|distributor)/g);
  // «الطرف الأول/الموزع»: الصفة تتبع الطرف المكتوبة معه
  const mine = P.t2 ? 'ثان[يا]?' : 'اول', his = P.t2 ? 'اول' : 'ثان[يا]?';
  for (const w of [...buyer]) if (new RegExp('طرف (?:ال)?' + his + ' ' + w).test(n)) { buyer.splice(buyer.indexOf(w), 1); seller.push(w); }
  for (const w of [...seller]) if (new RegExp('طرف (?:ال)?' + mine + ' ' + w).test(n) && !new RegExp('طرف (?:ال)?' + his + ' ' + w).test(n)) { seller.splice(seller.indexOf(w), 1); buyer.push(w); }
  P.tTokens = [P.t2 ? '(?:ال)?طرف (?:ال)?ثان[يا]?' : '(?:ال)?طرف (?:ال)?اول', P.t2 ? 'second party' : 'first party', 'تمكين', 'tamkeen', ...buyer.map(esc)];
  P.sTokens = [P.t2 ? '(?:ال)?طرف (?:ال)?اول' : '(?:ال)?طرف (?:ال)?ثان[يا]?', P.t2 ? 'first party' : 'second party', ...seller.map(esc)];
  // أسماء مختصرة بالإنجليزي: hereinafter designated as “Company”
  for (const m of head.matchAll(/(?:designated|referred to|called|known)[^"“”\n]{0,40}["“]([^"”]{2,30})["”]/gi)) {
    const nm = N(m[1]); if (!nm || /parties|party$/.test(nm)) continue;
    const back = norm(head.slice(Math.max(0, m.index - 420), m.index)).n;
    const isT = back.lastIndexOf('tamkeen') > Math.max(back.lastIndexOf('and between'), back.lastIndexOf(' and '), 0) - 260 && back.includes('tamkeen');
    (isT ? P.tTokens : P.sTokens).push(esc(nm));
  }
  P.T = '(?:' + [...new Set(P.tTokens)].join('|') + ')'; P.S = '(?:' + [...new Set(P.sTokens)].join('|') + ')';
  const roleT = buyer.find(b => /[\u0621-\u064A]/.test(b)), roleS = seller.find(b => /[\u0621-\u064A]/.test(b));
  const ar = /طرف/.test(n);
  P.tLabel = ar ? (P.t2 ? 'الطرف الثاني' : 'الطرف الأول') : roleT ? raw1(head, roleT) : 'تمكين'; P.sLabel = ar ? (P.t2 ? 'الطرف الأول' : 'الطرف الثاني') : roleS ? raw1(head, roleS) : 'المورد';
  // اسم المورد: أول شركة أو مؤسسة غير تمكين
  const names = [...head.matchAll(/(?:^|[\s:"'\-–.(*])((?:ال)?(?:شركة|شركه|مؤسسة|موسسة|مجموعة)\s*:?\s+[\u0621-\u064A][\u0621-\u064A \u064B-\u0652]{3,60})/g)].map(m => m[1].replace(/\s+/g, ' ').replace(/\s:\s/, ' ').trim());
  const cut = s => s.replace(/\s(?:ومقرها|وعنوان|مقرها|وموطنها|بموجب|سجل|السجل|تأسست|والكائن|الكائن|ويمثلها|يمثلها|وعنوانها|المسجلة|مسجلة|بصفتها|وهي|هاتف|ص ب|و شركة|و شركه|متخصصة|حيث|المقيدة|رقم|وشهرتها|ذات|و تاريخ|وتاريخ|تعمل|منشأة|الطرف|بالمملكة|المحترمين).*$/, '').trim();
  const sup = names.map(cut).find(x => !/تمكين/.test(x) && x.split(' ').length > 1 && !/^(?:ال)?(?:شركة|شركه|مؤسسة) (?:متخصصة|ابرام|إبرام|المصنعة|الموردة|الصانعة|الطرف|تعمل|يدخل|أو|او|ما|من|لا|قائمة)/.test(x));
  P.supplier = (sup || '').replace(/^(شركة|مؤسسة)\s*:\s*/, '$1 ').replace(/ و(?:أ?خوانه?)?$/, m => m === ' و' ? '' : m);
  if (!P.supplier) { const m = /\*{0,2}([A-Z][\w&.,'\- ]{3,60}?(?:Co\.?,? ?Ltd\.?|LLC|L\.L\.C|Company|Est\.?|FZCO|Corporation|Inc\.?|Limited))\b/g; for (const x of head.matchAll(m)) if (!/tamkeen/i.test(x[1])) { P.supplier = x[1].trim(); break; } }
  return P;
}
const raw1 = (head, n1) => { const x = norm(head), i = x.n.indexOf(n1); return i < 0 ? n1 : head.slice(x.map[i], x.map[i + n1.length - 1] + 1); };

/* ============ 4) أرقام وتواريخ ============ */
const WN = { 'يومين':2,'ثلاثه':3,'اربعه':4,'خمسه':5,'سته':6,'سبعه':7,'ثمانيه':8,'تسعه':9,'عشره':10,'خمسه عشر':15,'عشرين':20,'ثلاثين':30,'ثلاثون':30,'ستين':60,'ستون':60,'تسعين':90,'تسعون':90,'شهر':30,'شهرين':60,'اسبوع':7,'اسبوعين':14,'thirty':30,'fifteen':15,'ten':10,'seven':7,'five':5,'sixty':60,'ninety':90 };
/* «ثلاثين يوما» مثل «30 يوم» */
const NW = Object.assign({}, WN, { 'خمسه واربعين': 45, 'خمسه واربعون': 45, 'اربعين': 40, 'خمسين': 50, 'سبعين': 70, 'خمسه وسبعين': 75, 'مايه وعشرين': 120, 'مايه وثمانين': 180, 'واحد وعشرين': 21 }), NWK = Object.keys(NW).filter(k => !/يومين|شهر|اسبوع|[a-z]/.test(k)).sort((x, y) => y.length - x.length);
const numWords = t => t.replace(new RegExp('(^|[ (])(' + NWK.join('|') + ')\\)? ?(?=يوم|ايام)', 'g'), (_, b, k) => b + NW[k] + ' ').replace(/خلال شهرين/g, 'خلال 60 يوم').replace(/خلال شهر(?= )/g, 'خلال 30 يوم');
function daysIn(s) {
  let m = /(\d{1,3}) ?(?:ميلادي[ها]? )?(?:يوم|ايام|يوما|day|calendar day|business day|working day)/.exec(s) || /ب ?(\d{1,3}) ?يوم/.exec(s); if (m) return +m[1];
  m = /(\d{1,2}) ?(?:شهر|اشهر|شهور|month)/.exec(s); if (m) return +m[1] * 30;
  if (/يومين/.test(s)) return 2; if (/بشهرين|شهرين/.test(s)) return 60; if (/بشهر|شهر واحد|قبل شهر|one month/.test(s)) return 30;
  if (/اسبوعين/.test(s)) return 14; if (/اسبوع/.test(s)) return 7;
  for (const k of Object.keys(WN).sort((a, b) => b.length - a.length)) if (new RegExp(k + ' (?:يوم|ايام|day)').test(s)) return WN[k];
  return 0;
}
const pad = x => String(x).padStart(2, '0');
function toISO(a, b, c) { a = +a; b = +b; c = +c; let y, m, d; if (a > 1900) { y = a; m = b; d = c; } else if (c > 1900) { y = c; if (b > 12) { m = a; d = b; } else { d = a; m = b; } } else return ''; if (m < 1 || m > 12 || d < 1 || d > 31 || y > 2100) return ''; return `${y}-${pad(m)}-${pad(d)}`; }
const DATE = /(\d{1,4}) ?[\/\-.] ?(\d{1,2}) ?[\/\-.] ?(\d{1,4})/;
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const addMonths = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); d.setUTCDate(Math.min(day, last)); return d.toISOString().slice(0, 10); };
const dmy = iso => iso ? iso.split('-').reverse().join('-') : '';
function hijri(iso) { try { const p = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' }).formatToParts(new Date(iso + 'T12:00:00Z')); const g = t => +p.find(x => x.type === t).value; return { y: g('year'), m: g('month'), d: g('day') }; } catch (e) { return null; } }
const DOW = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];

/* ============ 5) الاقتباس ============ */
function quote(seg, a, b, max) {
  max = max || 420; const raw = seg.raw; let s = seg.map[Math.max(0, a)] || 0, e = (seg.map[Math.min(seg.map.length - 1, b)] || raw.length - 1) + 1;
  const stop = /[.؛;](?!\d)|\n(?=\s*(?:[أ-ي]\s*[-.)]|\d+\s*[-.)]))/;
  let i = s; while (i > 0 && s - i < 200) { if (/[.؛;]/.test(raw[i - 1]) && !/\d/.test(raw[i] || '') && !(/\d/.test(raw[i - 2] || '') && /\d/.test(raw[i] || ''))) break; if (raw[i - 1] === '\n' && /^\s*(?:[أ-ي]\s*[-.)]|\d+\s*[-.)])/.test(raw.slice(i, i + 8))) break; i--; } if (s - i >= 200) { const nl = raw.lastIndexOf('\n', s - 1); if (nl > i) i = nl + 1; } if (s - i >= 200) { const sp = raw.indexOf(' ', i); i = sp > 0 && sp < s ? sp : i; }
  let j = e; while (j < raw.length && j - e < 220) { if (/[.؛;]/.test(raw[j]) && !/\d/.test(raw[j + 1] || '')) { j++; break; } j++; } if (j - e >= 220) { const nl = raw.indexOf('\n', e); if (nl > 0 && nl < j) j = nl; } if (j - e >= 220) { const sp = raw.lastIndexOf(' ', j); j = sp > e ? sp : j; }
  let q = raw.slice(i, j).replace(/\s*\n\s*/g, ' ').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
  if (q.length > max) { const mid = Math.max(0, s - i - 60); q = (mid ? '…' : '') + q.slice(mid, mid + max).trim() + '…'; }
  return q.replace(/^[.،؛\s\-–]+/, '');
}

/* ============ 6) قائمة الفحص ============ */
const CATS = { pay: 'السداد والفلوس', goods: 'البضاعة والاستلام', limit: 'قيود على تمكين', end: 'المدة والإنهاء', liab: 'المسؤولية والضمانات', court: 'النزاع والاختصاص', form: 'الصياغة والبيانات' };
const SEV = { c: 'حرج', h: 'عالي', m: 'متوسط', l: 'منخفض' };
const SW = { c: 20, h: 8, m: 3, l: 1 };

/* رموز داخل الأنماط: {T} = تمكين بأي اسم في العقد، {S} = المورد، ~60 = حتى 60 حرف */
const rx = (src, P) => new RegExp(src.replace(/\{T\}/g, P.T).replace(/\{S\}/g, P.S).replace(/~(\d+)/g, '.{0,$1}?').replace(/مسوول/g, 'مس(?:وو|يو|و)ل'), 'g');

const RULES = root.CR_RULES || (typeof require === 'function' ? require('./rules.js') : null);

/* ============ 7) التحليل ============ */
const STD = { payDays: 60, city: 'جدة', cr: '4030049348', unified: '7011006009', objection: 15, today: '' };
function kindOf(n) {
  const c = re => (n.match(re) || []).length;
  if (/سند لامر|promissory note/.test(n.slice(0, 220)) && n.length < 2500 && !/بند|ماده|عقد توريد|الطرف الثاني/.test(n)) return 'note';
  if (/integrity|bribery|النزاهه|مكافحه الرشوه/.test(n.slice(0, 900))) return 'integrity';
  if (/confidential|non disclosure|عدم افصاح|عدم الافصاح|اتفاقيه السريه|سريه المعلومات/.test(n.slice(0, 900)) && c(/confidential|سري/g) > 8) return 'nda';
  // إيجار، ترويج، خدمات: مو توريد
  const top = n.slice(0, 420), ev = ['توريد', 'شراء|purchase', 'موزع|توزيع|distribut', 'فاتوره|فواتير|invoice', 'بضاعه|بضايع|goods', 'اسعار|price', 'خصم|discount', 'مشتري|بايع|عميل|مورد|supplier|buyer', 'مرتجع|ارجاع'].filter(r => new RegExp(r).test(n)).length;
  if (/تاجير|ايجار|اتفاقيه (?:ال)?ترويج|منصه عرض|عقد (?:تقديم )?(?:ال)?خدمات|اتفاقيه (?:تقديم )?(?:ال)?خدمات|استشار|مقاوله|عقد (?:نقل|عمل|رعايه|تسويق)|co ?promotion|rental|lease|services? agreement|insertion order/.test(top) && !/توريد|عقد توزيع|اتفاقيه توزيع|بيع اجهزه|فتح حساب|supply|distribution/.test(top)) return 'other';
  if (ev < 3 && n.length > 6000) return 'other';
  return 'supply';
}
const KIND = { supply: 'عقد توريد أو توزيع', nda: 'اتفاقية سرية', integrity: 'اتفاقية نزاهة', note: 'سند لأمر', other: 'عقد مو توريد' };
const GEN = new Set(['end', 'liab', 'court', 'form']), GENM = ['m_law', 'm_term', 'm_exit', 'm_notice', 'm_conf', 'm_fm'];

function analyze(raw, opt) {
  const std = Object.assign({}, STD, opt || {}); if (!std.today) std.today = new Date().toISOString().slice(0, 10);
  const text = dropNoise(clean(raw)).replace(/^\s+/, ''), segs = segment(text), P = parties(text, std.side), whole = segs.map(s => s.n).join(' '), kind = kindOf(whole);
  const ctx = { text, segs, P, whole, std, kind, days: daysIn, meta: {} };
  ctx.annex = kind === 'supply' && (/ملحق/.test(whole.slice(0, 700)) || /يعتبر هذا الملحق/.test(whole)) && /(?:هذا الملحق|يعتبر هذا الملحق|وفق شروط اتفاقيه|ملحق (?:عقد|اتفاقيه))/.test(whole) && whole.length < 9000;
  const meta = ctx.meta = readMeta(ctx);
  const risks = [], good = [], missing = [];
  const run = (rule, list, target) => {
    if (kind === 'other' ? !(GEN.has(rule.cat) || !rule.cat || (rule.kinds || []).includes('integrity')) : rule.kinds && !rule.kinds.includes(kind)) return;
    if (rule.dup && target.some(t => t.id === rule.dup)) return;
    const hits = [];
    const pats = ctx.cache[rule.id] || (ctx.cache[rule.id] = (rule.any || []).map(s => rx(s, P)));
    const nots = (rule.not || []).map(s => rx(s, P));
    for (const seg of segs) {
      for (const re of pats) {
        re.lastIndex = 0; let m;
        while ((m = re.exec(seg.n))) {
          const a = m.index, b = a + m[0].length, win = seg.n.slice(Math.max(0, a - (rule.back ?? 60)), b + (rule.fwd ?? 60));
          if (!m[0].length) { re.lastIndex++; continue; }
          if (nots.some(x => { x.lastIndex = 0; return x.test(win); })) continue;
          const x = rule.test ? rule.test({ m, win, seg, ctx, hit: m[0], after: seg.n.slice(b, b + 260), before: seg.n.slice(Math.max(0, a - 260), a) }) : {};
          if (!x) continue;
          hits.push({ seg, a, b, x }); break;
        }
        if (hits.length && hits[hits.length - 1].seg === seg) break;
      }
    }
    if (!hits.length) return;
    const ord = { c: 0, h: 1, m: 2, l: 3 };
    hits.sort((p, q) => (ord[p.x.sev || rule.sev] ?? 9) - (ord[q.x.sev || rule.sev] ?? 9));
    const H = hits[0], v = H.x.v || {}, fill = s => typeof s === 'function' ? s(v, ctx) : String(s || '');
    const lab = s => s.replace(/\{ط1\}/g, P.sLabel).replace(/\{ط2\}/g, P.tLabel).replace(/\{مدينة\}/g, std.city).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '').replace(/لـال/g, 'لل');
    target.push({ id: rule.id, cat: rule.cat, sev: H.x.sev || rule.sev, title: lab(fill(H.x.title || rule.t)), clause: H.seg.label, at: H.seg.at, seg: H.seg.i, quote: quote(H.seg, H.a, H.b),
      also: hits.slice(1).filter(z => z.seg !== H.seg).slice(0, 4).map(z => ({ clause: z.seg.label, at: z.seg.at, quote: quote(z.seg, z.a, z.b, 200) })),
      why: lab(fill(H.x.why || rule.why)), ask: lab(fill(H.x.ask || rule.ask)), en: rule.en ? lab(fill(rule.en)) : '', law: H.x.law || rule.law || [], src: 'rule' });
  };
  ctx.cache = {};
  for (const r of RULES.risks) run(r, null, risks);
  for (const r of RULES.good) run(r, null, good);
  // فحوصات تحتاج العقد كامل
  for (const f of RULES.checks) { const r = f(ctx, { norm: N, dmy, hijri, DOW, toISO, addDays, DATE, quote, rx }); for (const x of [].concat(r || [])) { x.cat = x.cat || 'form'; x.src = 'rule'; x.law = x.law || []; x.also = x.also || []; x.why = String(x.why || ''); x.ask = String(x.ask || '').replace(/\{ط1\}/g, P.sLabel).replace(/\{ط2\}/g, P.tLabel).replace(/لـال/g, 'لل'); risks.push(x); } }
  for (const m of RULES.missing) {
    if (kind === 'other' ? !GENM.includes(m.id) : !(m.kinds || ['supply']).includes(kind)) continue;
    if (ctx.annex && !['m_pay', 'm_term'].includes(m.id)) continue;
    if (m.when && !m.when(ctx, risks)) continue;
    if (m.has.some(s => rx(s, P).test(whole))) continue;
    missing.push({ id: m.id, sev: m.sev, title: m.t, why: m.why, ask: m.ask.replace(/\{ط1\}/g, P.sLabel).replace(/\{ط2\}/g, P.tLabel).replace(/\{مدينة\}/g, std.city).replace(/لـال/g, 'لل'), law: m.law || [], src: 'rule' });
  }
  const rank = { c: 0, h: 1, m: 2, l: 3 };
  risks.sort((a, b) => rank[a.sev] - rank[b.sev] || a.at - b.at); missing.sort((a, b) => rank[a.sev] - rank[b.sev]);
  if (kind === 'other') for (let i = risks.length; i--;) if (!GEN.has(risks[i].cat)) risks.splice(i, 1);
  const res = { v: 1, kind, kindT: KIND[kind], meta, risks, missing, good, clauses: segs.map(s => ({ i: s.i, label: s.label, title: s.title, at: s.at, len: s.raw.length })), text };
  res.annex = !!ctx.annex; if (res.annex) res.kindT = 'ملحق عقد'; return Object.assign(res, verdict(res));
}
function verdict(r) { const v = verdict0(r); if (r.kind === 'other') { v.unk = 1; if (v.pos !== 'no') { v.pos = 'fix'; v.posT = 'يحتاج قراءتك كامل'; } } return v; }
function verdict0(r) {
  const all = [...r.risks.filter(x => x.st !== 'off'), ...r.missing.filter(x => x.st !== 'off')], n = { c: 0, h: 0, m: 0, l: 0 }; all.forEach(x => n[x.sev]++);
  const sum = all.reduce((a, x) => a + SW[x.sev], 0), score = Math.round(100 * (1 - Math.exp(-sum / 75)));
  const pos = n.c || n.h >= 8 ? 'no' : n.h >= 1 ? 'fix' : n.m >= 3 ? 'note' : 'ok';
  return { n, score, pos, posT: { no: 'لا يتوقّع بصيغته الحالية', fix: 'يتعدّل قبل التوقيع', note: 'مقبول مع ملاحظات', ok: 'ما ظهر خطر كبير' }[pos] };
}

/* ============ 8) بيانات العقد ============ */
function readMeta(ctx) {
  const { text, whole, segs, P, std } = ctx, M = { supplier: P.supplier, tLabel: P.tLabel, sLabel: P.sLabel };
  const lines = text.split('\n').map(x => x.replace(/[*#]/g, '').trim()).filter(Boolean);
  M.title = (lines.slice(0, 14).find(l => /(?:عقد|اتفاقي|إتفاقي|ملحق|agreement|contract|طلب فتح)/i.test(l) && l.length < 90) || '').replace(/[:\-]+$/, '').trim();
  const iso = s => { const m = DATE.exec(s); return m ? toISO(m[1], m[2], m[3]) : ''; };
  // المدة
  let m = /(?:تبدا|تبدأ|ابتداء|تسري|اعتبارا|من تاريخ|من)\s[^.\n]{0,40}?(\d{1,4} ?[\/\-] ?\d{1,2} ?[\/\-] ?\d{1,4})[^\d]{0,30}?(?:و ?تنت|وحتى|حتى|إلى|الى|لغاية|ينتهي)[^\d]{0,40}?(\d{1,4} ?[\/\-] ?\d{1,2} ?[\/\-] ?\d{1,4})/.exec(text.replace(/[أإآ]/g, 'ا').replace(/حتي/g, 'حتى'));
  if (m) { M.start = iso(m[1]); M.end = iso(m[2]); }
  const months = /اثن[يا]? ?عشر شهر|12 شهر|سنه (?:ميلاديه )?واحده|سنه ميلاديه|مده هذا العقد سنه|مده العقد سنه|one \(1\) year|period of one|لمده سنه/.test(whole) ? 12 : 0;
  if (!M.start && months) { const sg = segs.find(s => /مده|duration|term/.test(s.n) && /تبدا|اعتبارا|تاريخ/.test(s.n) && DATE.test(s.raw)); if (sg) M.start = iso(sg.raw); }
  if (M.start && !M.end && months) M.end = addDays(addMonths(M.start, months), -1), M.endCalc = true;
  if (!M.end) { const e = /(?:تنتهي|ينتهي|وننتبي|تنتبي)[^\d]{0,30}\(?(\d{1,2}) ?(يناير|فبراير|مارس|ابريل|أبريل|مايو|يونيو|يوليو|اغسطس|أغسطس|سبتمبر|اكتوبر|أكتوبر|نوفمبر|ديسمبر) ?(\d{4})/.exec(text); if (e) M.end = `${e[3]}-${pad(['يناير','فبراير','مارس','ابريل','مايو','يونيو','يوليو','اغسطس','سبتمبر','اكتوبر','نوفمبر','ديسمبر'].indexOf(e[2].replace(/أ/g, 'ا')) + 1)}-${pad(e[1])}`; }
  // تاريخ العقد
  for (const x of text.slice(0, 2500).matchAll(/(\d{1,4}) ?[\/\-.] ?(\d{1,2}) ?[\/\-.] ?(\d{1,4})/g)) { const d = toISO(x[1], x[2], x[3]); if (d && d > '2000') { M.date = d; break; } }
  // التجديد
  const rs = segs.find(s => /(?:ت|ي)?(?:تجدد|جدد|تجديد)[^.]{0,60}تلقا[يء]|تلقا[يء][^.]{0,40}(?:تجد|جدد)|renew\w*[^.]{0,40}automatic|automatic\w*[^.]{0,30}renew/.test(s.n) && !/لا يجدد|لا تتجدد/.test(s.n));
  M.renew = rs ? 'auto' : /تجديد|تمديد|renew|extend/.test(whole) ? 'manual' : '';
  if (rs) { const k = rs.n.search(/تلقا[يء]|automatic/), w = rs.n.slice(k, k + 420); const q = w.search(/اشعار|يخطر|اخطار|خطي|كتاب|notice|inform/); M.noticeDays = daysIn(w.slice(Math.max(0, q))) || daysIn(w) || 0; M.renewClause = rs.label; }
  if (M.end && M.renew === 'auto' && M.noticeDays) { let e = M.end; while (e < std.today) e = addMonths(e, 12); M.cycleEnd = e; M.noticeBy = M.noticeDays % 30 === 0 ? addMonths(e, -M.noticeDays / 30) : addDays(e, -M.noticeDays); }
  // السداد
  const pays = [];
  for (const s0 of segs) { const nx = segs[s0.i + 1], s = s0.n.length < 90 && nx ? Object.assign({}, s0, { n: s0.n + ' ' + nx.n, label: nx.label }) : s0; for (const x of s.n.matchAll(/(?:سداد|دفع|تسديد|تسدد|يسدد|فواتير اجله|payment|pay )/g)) { const w = numWords(s.n.slice(x.index, x.index + 230)); const y = /(?:خلال|بعد|مده|هي|لا تتجاوز|within|net|terms) .{0,45}?(\d{1,3}) ?(?:يوم|ايام|day)/.exec(w); if (y && +y[1] >= 7 && +y[1] <= 365 && !/اعتراض|انذار|تصحيح|اشعار خطي|مهله الاشعار|dispute|breach|arbitrat/.test(w.slice(0, y.index + y[0].length)) && !/خسار|انهاء|دوران|مخزون|عرض|راكد/.test(w.slice(0, y.index + y[0].length))) pays.push({ d: +y[1], clause: s.label, inv: /فاتور|invoice/.test(w), rec: /استلام|receipt|delivery/.test(w), sold: /مباع/.test(s.n) }); } }
  M.pays = pays; if (pays.length) M.payDays = pays[0].d;
  // مبالغ ونسب
  const grab = re => { for (const s of segs) { const y = re.exec(s.n); if (y) return { v: y[1], clause: s.label }; } return null; };
  const tgt = grab(/(?:مستهدف|هدف|مشترياته|حد ادني|لا تقل)[^.]{0,120}?(\d{6,10}) ?(?:ريال)?/); if (tgt) M.target = +tgt.v;
  const lim = grab(/(?:سقف|حد)[^.]{0,30}(?:ائتمان|ايتمان)[^.]{0,60}?(\d{5,9})/); if (lim) M.credit = +lim.v;
  const dis = [...new Set([...whole.matchAll(/(?:خصم|هامش|حافز|ريبيت|discount|margin|rebate)[^.%]{0,60}?(\d{1,2}(?:\.\d+)?)%/g)].map(x => x[1] + '%'))].slice(0, 6); if (dis.length) M.discounts = dis;
  // القانون والمحكمة
  const court = /(?:محكمه|محاكم|المحكمه التجاريه|المختص[^ ]{0,2} ف[ي]?|courts?)[^.]{0,70}?(?:مدينه |بمدينه |في |of |ب)?(جده|الرياض|الدمام|مكه|الخبر|دبي|لندن|jeddah|riyadh|dammam|dubai|london)/.exec(whole);
  const arb = /(?:\barbitration\b|بالتحكيم|هييه تحكيم|عن طريق التحكيم|الي التحكيم)/.test(whole); M.arbitration = arb;
  if (court) M.court = { 'جده': 'جدة', 'jeddah': 'جدة', 'riyadh': 'الرياض', 'dammam': 'الدمام', 'مكه': 'مكة', 'dubai': 'دبي', 'london': 'لندن' }[court[1]] || court[1];
  M.lawKSA = /(?:انظمه|نظام|لانظمه|للانظمه|قوانين|laws?)[^.]{0,60}(?:المملكه|السعودي|saudi)/.test(whole);
  // أرقام السجل
  const crs = [...new Set((whole.match(/(?<!\d)(?:[1-7]\d{9})(?!\d)/g) || []))]; M.crs = crs.filter(x => /^(?:10|11|20|40|46|58|59|70|22|23|25|33|35|45|47|48|55)\d{8}$/.test(x));
  M.reps = [...text.matchAll(/(?:ويمثلها|يمثلها|ويمثلهما)[^\/:\n]{0,60}[\/:]\s*\.?\s*([\u0621-\u064A][\u0621-\u064A ]{5,40})/g)].map(x => x[1].replace(/\s(?:بصفته|هوية|بريد|بضفته|ويشار|بصفة|وذلك).*$/, '').trim()).filter((x, i, a) => x && a.indexOf(x) === i).slice(0, 4);
  return M;
}

/* ============ 9) مقارنة نسختين ============ */
const words = s => N(s).split(' ').filter(w => w.length > 1);
function sim(a, b) { const A = new Set(words(a)), B = new Set(words(b)); if (!A.size || !B.size) return 0; let k = 0; A.forEach(w => { if (B.has(w)) k++; }); return 2 * k / (A.size + B.size); }
const nums = s => (N(s).match(/\d+(?:\.\d+)?%|\d{2,}(?:\.\d+)?/g) || []).sort().join('|');
function compare(oldR, newR) {
  const nid = new Map([...newR.risks, ...newR.missing].map(x => [x.id, x]));
  const oid = new Set([...oldR.risks, ...oldR.missing].map(x => x.id));
  const rows = [...oldR.risks, ...oldR.missing].map(o => { const x = nid.get(o.id); const same = x && (!o.quote || (sim(o.quote, x.quote || '') > .7 && nums(o.quote) === nums(x.quote || ''))); return { id: o.id, title: o.title, sev: o.sev, clause: o.clause || '', was: o.quote || '', now: x ? x.quote || '' : '', st: !x ? 'fixed' : same ? 'same' : 'changed', st0: o.st || '' }; });
  const added = [...newR.risks, ...newR.missing].filter(x => !oid.has(x.id)).map(x => ({ id: x.id, title: x.title, sev: x.sev, clause: x.clause || '', now: x.quote || '' }));
  // فروق النص بند بند
  const A = segment(oldR.text), B = segment(newR.text), diffs = [], used = new Set();
  for (const a of A) { if (a.n.length < 12) continue; let best = null, bs = 0; B.forEach((b, i) => { if (used.has(i)) return; const s = sim(a.raw, b.raw) + (a.label === b.label ? .15 : 0); if (s > bs) { bs = s; best = i; } }); if (best === null || bs < .45) { diffs.push({ t: 'del', label: a.label, was: a.raw.trim() }); continue; } used.add(best); const b = B[best]; const na = nums(a.raw), nb = nums(b.raw); if (na !== nb || sim(a.raw, b.raw) < .74) diffs.push({ t: 'mod', label: a.label, was: a.raw.trim(), now: b.raw.trim(), num: na !== nb }); }
  B.forEach((b, i) => { if (!used.has(i) && b.n.length > 12) diffs.push({ t: 'add', label: b.label, now: b.raw.trim() }); });
  return { rows, added, diffs, fixed: rows.filter(r => r.st === 'fixed').length, same: rows.filter(r => r.st === 'same').length, changed: rows.filter(r => r.st === 'changed').length };
}
/* هل الاقتباس موجود فعلًا في العقد؟ (للتحقق من أي ملاحظة تجي من Claude) */
function findQuote(text, q) {
  const T = norm(text), n = N(q).replace(/ \.\.\. /g, ' '); if (n.length < 8) return -1;
  let i = T.n.indexOf(n); if (i >= 0) return T.map[i];
  const w = n.split(' '); if (w.length < 5) return -1;
  // أفضل نافذة بنفس الطول
  const tw = [], re = /\S+/g; let m; while ((m = re.exec(T.n))) tw.push([m[0], m.index]);
  const need = new Map(); w.forEach(x => need.set(x, (need.get(x) || 0) + 1)); let have = new Map(), ok = 0, best = 0, bi = -1; const L = w.length;
  for (let k = 0; k < tw.length; k++) { const x = tw[k][0]; have.set(x, (have.get(x) || 0) + 1); if (need.has(x) && have.get(x) <= need.get(x)) ok++; if (k >= L) { const y = tw[k - L][0]; if (need.has(y) && have.get(y) <= need.get(y)) ok--; have.set(y, have.get(y) - 1); } if (ok > best) { best = ok; bi = Math.max(0, k - L + 1); } }
  return best / L >= .82 ? T.map[tw[bi][1]] : -1;
}
const noticeBy = (e, n) => n % 30 === 0 ? addMonths(e, -n / 30) : addDays(e, -n);
const api = { noticeBy, joinPages, analyze, verdict, compare, findQuote, clean, norm: N, segment, dmy, addDays, CATS, SEV, STD, KIND, sim };
if (typeof module === 'object' && module.exports) module.exports = api;
root.CR = api;
})(typeof window !== 'undefined' ? window : globalThis);
