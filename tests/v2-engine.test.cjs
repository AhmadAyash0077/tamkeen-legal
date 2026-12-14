const test = require('node:test');
const assert = require('node:assert');
const E = require('../v2/engine.js');
const today = '2026-12-14';
const data = {
  cases: [{ id: 'c1', plaintiff: 'شركة تجريبية', defendant: 'مؤسسة اختبار', status: 'قيد النظر', claimAmount: 50000, side: 'مدعية', awarded: 30000,
    deadlines: [{ date: '2026-12-16', label: 'مهلة الاستئناف' }] }],
  hearings: [{ id: 'h1', caseId: 'c1', date: '2026-12-14', time: '10:00', status: 'مجدولة' },
             { id: 'h2', caseId: 'c1', date: '2026-12-01', status: 'مجدولة' }],
  executions: [{ id: 'e1', respondent: 'مؤسسة اختبار', claimAmount: 100000, paid: 40000, remaining: 60000, status: 'قيد التنفيذ', caseId: 'c1', updatedAt: '2026-10-01T00:00:00Z' },
               { id: 'e2', respondent: 'ملغي', claimAmount: 9999, paid: 0, remaining: 9999, status: 'ملغى' }],
  violations: [{ id: 'v1', authority: 'البلدية', amount: 5000, status: 'غير مسدد', objDeadline: '2026-12-18', payDeadline: '2026-12-24' },
               { id: 'v2', authority: 'البلدية', amount: 2000, status: 'ملغاة' },
               { id: 'v3', authority: 'المرور', amount: 1000, status: 'مسددة' }],
  contracts: [{ id: 'k1', trade_name: 'عميل جملة تجريبي', status: 'ساري', end: '2027-01-20', noticeDays: 30, value: 200000 }],
};

test('one item per record, highest reason wins and others are listed', () => {
  const L = E.priorities(data, { today });
  const v = L.filter(x => x.mod === 'violations' && x.id === 'v1');
  assert.equal(v.length, 1);
  assert.equal(v[0].kind, 'v_obj');
  assert.ok(v[0].also.length >= 1);
});
test('hearing today goes to now bucket, past hearing without result is flagged', () => {
  const L = E.priorities(data, { today });
  assert.equal(L.find(x => x.id === 'h1').bucket, 'now');
  assert.equal(L.find(x => x.id === 'h2').kind, 'h_noresult');
});
test('stale execution follow-up, cancelled ignored', () => {
  const L = E.priorities(data, { today });
  assert.ok(L.find(x => x.id === 'e1' && x.kind === 'e_follow'));
  assert.ok(!L.find(x => x.id === 'e2'));
});
test('contract notice deadline computed from end minus notice days', () => {
  const L = E.priorities(data, { today });
  const k = L.find(x => x.id === 'k1');
  assert.equal(k.kind, 'ct_notice');
  assert.equal(k.due, '2026-12-21');
});
test('done hides until signature changes; snooze hides until date', () => {
  const L = E.priorities(data, { today });
  const it = L[0];
  assert.equal(E.visible(L, { done: { [it.key]: { sig: it.sig } } }, today).length, L.length - 1);
  assert.equal(E.visible(L, { done: { [it.key]: { sig: 'old' } } }, today).length, L.length);
  assert.equal(E.visible(L, { snooze: { [it.key]: '2026-12-20' } }, today).length, L.length - 1);
  assert.equal(E.visible(L, { snooze: { [it.key]: '2026-12-14' } }, today).length, L.length);
});
test('finance keeps claim, judgment, execution and collection separate', () => {
  const F = E.finance(data);
  assert.equal(F.execClaim.v, 100000);
  assert.equal(F.execPaid.v, 40000);
  assert.equal(F.execRemain.v, 60000);
  assert.equal(F.claimsFor.v, 50000);
  assert.equal(F.awardedFor.v, 30000);
  assert.equal(F.violUnpaid.v, 5000);
  assert.equal(F.violSaved.v, 2000);
  assert.equal(F.violPaid.v, 1000);
  assert.deepEqual(F.execRemain.src.map(s => s.id), ['e1']);
});
test('arabic commands', () => {
  assert.deepEqual(E.parse('اعرض القضايا التي لديها جلسات هذا الأسبوع', today).range, { from: '2026-12-14', to: '2026-12-20', label: 'هذا الأسبوع' });
  assert.equal(E.parse('اعرض القضايا التي لديها جلسات هذا الأسبوع', today).mod, 'hearings');
  assert.equal(E.parse('كم المبلغ المتبقي للتحصيل؟', today).type, 'money');
  const v = E.parse('اعرض المخالفات التي تحتاج اعتراضًا', today);
  assert.equal(v.filter, 'needs_objection');
  const r = E.parse('جهز تقرير إنجازات شهر 11', today);
  assert.equal(r.type, 'report'); assert.equal(r.range.from, '2026-11-01'); assert.equal(r.range.to, '2026-11-30');
  const c = E.parse('ما العقود التي ستنتهي الشهر القادم؟', today);
  assert.equal(c.filter, 'ending'); assert.equal(c.range.from, '2027-01-01'); assert.equal(c.range.to, '2027-01-31');
  assert.equal(E.parse('أضف قضية', today).type, 'add');
  assert.equal(E.parse('أضف قضية', today).mod, 'cases');
  assert.equal(E.parse('مؤسسة اختبار', today).type, 'search');
});
test('runList and related', () => {
  const h = E.runList(data, E.parse('جلسات هذا الاسبوع', today), today);
  assert.deepEqual(h.map(x => x.id), ['h1']);
  const v = E.runList(data, E.parse('مخالفات تحتاج اعتراض', today), today);
  assert.deepEqual(v.map(x => x.id), ['v1']);
  const rel = E.related(data, 'cases', data.cases[0]).map(x => x.mod + ':' + x.r.id);
  assert.ok(rel.includes('hearings:h1') && rel.includes('executions:e1'));
  assert.equal(E.search(data, 'مؤسسه اختبار').length >= 2, true);
});
