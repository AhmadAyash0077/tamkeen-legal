const test=require('node:test');const assert=require('node:assert');
const B=require('../exec-brief.js');
const rows=[
 {respondent:'أ',branch:'جدة',claimAmount:100,paid:100,remaining:0,filed:'2026-10-01',status:'منتهي'},
 {respondent:'ب',branch:'جدة',claimAmount:200,paid:50,remaining:150,filed:'2025-06-01',status:'قيد التنفيذ'},
 {respondent:'ج',branch:'الرياض',claimAmount:300,paid:0,remaining:300,filed:'2023-01-01',status:'قيد التنفيذ'},
 {respondent:'د',branch:'',claimAmount:50,paid:0,remaining:50,status:'تم الإمهال'},
 {respondent:'ملغى',claimAmount:999,paid:0,remaining:999,status:'ملغى'}];
test('totals in his words and cancelled excluded',()=>{const D=B.compute(rows,'2026-12-16');
 assert.equal(D.count,4);assert.equal(D.debt,650);assert.equal(D.paid,150);assert.equal(D.remain,500);assert.equal(D.pct,23);});
test('three-way split',()=>{const D=B.compute(rows,'2026-12-16');
 assert.deepEqual(D.split.map(x=>x.n),[1,1,2]);assert.equal(D.split[1].v,150);assert.equal(D.split[2].v,350);});
test('branches, top and ages',()=>{const D=B.compute(rows,'2026-12-16');
 assert.equal(D.branches[0].b,'الرياض');assert.ok(D.branches.some(b=>b.b==='بدون فرع'));
 assert.equal(D.top[0].v,300);assert.equal(D.topShare,100);
 const t=Object.fromEntries(D.ages.map(a=>[a.t,a.n]));assert.equal(t['من سنة لسنتين'],1);assert.equal(t['أكثر من سنتين'],1);assert.equal(t['بدون تاريخ تقديم'],1);});
test('html renders without throwing and escapes names',()=>{const h=B.html(B.compute([{respondent:'<x>',claimAmount:10,paid:0,remaining:10,status:'قيد التنفيذ'}],'2026-12-16'),{by:'t'});
 assert.ok(h.includes('&lt;x&gt;'));assert.ok(!h.includes('<x>'));assert.ok(h.includes('المديونية')&&h.includes('المدفوع')&&h.includes('المتبقي'));});

test('فترة التعامل تنكتب بالسنين والشهور', () => {
  const B = require('../exec-brief.js');
  assert.equal(B.period('2025-01-10', '2026-04-10').s, 'سنة و3 شهور');
  assert.equal(B.period('2024-12-16', '2026-12-16').s, 'سنتين');
  assert.equal(B.period('2026-10-01', '2026-12-16').s, 'شهرين');
  assert.equal(B.period('2026-12-10', '2026-12-16').s, '6 أيام');
  assert.equal(B.period('', '2026-12-16').s, '—');
  assert.equal(B.period('2026-12-20', '2026-12-16').s, '—');
});
