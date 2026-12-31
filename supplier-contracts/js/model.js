/* شكل سجل العقد المحفوظ، والحكم بعد قرارات المستخدم */
(function (root) {
'use strict';
const CR = root.CR || (typeof require === 'function' ? require('./engine.js') : null);
const STATUS = { new: 'جديد', back: 'عند المورد للتعديل', ready: 'جاهز للتوقيع', signed: 'موقّع', no: 'مرفوض' };
const DEC = { ask: 'نطلب تعديله', ok: 'نقبله', done: 'اتعدّل' };
const uid = () => 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
function make(text, info) {
  info = info || {}; const r = CR.analyze(text, info.std), t = r.text; delete r.text;
  return { review: { v: 1, id: info.id || uid(), name: info.name || r.meta.supplier || '', title: info.title || r.meta.title || r.kindT, file: info.file || '', src: info.src || 'نص', conf: info.conf || 0, pages: info.pages || 0, created: info.created || new Date().toISOString(), status: info.status || 'new', note: info.note || '', prev: info.prev || '', dec: info.dec || {}, ai: [], aiMissing: [], aiAt: '', cmp: null, r }, text: t };
}
const risksOf = c => [...c.r.risks, ...(c.ai || [])], missOf = c => [...c.r.missing, ...(c.aiMissing || [])];
const closed = (c, id) => { const d = (c.dec || {})[id]; return !!d && (d.d === 'ok' || d.d === 'done'); };
function live(c) { const v = CR.verdict({ kind: c.r.kind, risks: risksOf(c).map(x => ({ sev: x.sev, st: closed(c, x.id) ? 'off' : '' })), missing: missOf(c).map(x => ({ sev: x.sev, st: closed(c, x.id) ? 'off' : '' })) }); if (c.status === 'signed') v.posT = v.pos === 'no' ? 'موقّع وفيه مخاطر عالية' : v.pos === 'fix' ? 'موقّع وفيه مخاطر' : 'موقّع'; return v; }
/* البنود اللي تروح في خطاب التعديل: اللي اخترتها، وإلا الحرج والعالي */
function asked(c) { const all = [...risksOf(c), ...missOf(c).map(x => Object.assign({ clause: 'بند يُضاف', quote: '' }, x))], pick = all.filter(x => ((c.dec || {})[x.id] || {}).d === 'ask'); return pick.length ? pick : all.filter(x => (x.sev === 'c' || x.sev === 'h') && !closed(c, x.id)); }
const askText = (c, x) => ((c.dec || {})[x.id] || {}).ask || x.ask;
const api = { STATUS, DEC, make, uid, live, risksOf, missOf, closed, asked, askText };
if (typeof module === 'object' && module.exports) module.exports = api; root.CR_MODEL = api;
})(typeof window !== 'undefined' ? window : globalThis);
