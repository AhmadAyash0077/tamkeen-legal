const test=require('node:test');const assert=require('node:assert');
globalThis.uxExecBrief=require('../exec-brief.js');
const F=require('../full-report.js');
const T='2026-12-16';
const data={
 violations:[
  {authority:'البلدية',city:'جدة',amount:1000,status:'غير مسدد',objDeadline:'2026-12-10'},
  {authority:'البلدية',city:'جدة',amount:500,status:'قيد الاعتراض',objRef:'x',payDeadline:'2026-12-20'},
  {authority:'الدفاع المدني',city:'الرياض',amount:300,status:'مسددة',payDeadline:'2026-11-01'},
  {authority:'الموارد',amount:200,status:'غير مسدد',recordKind:'إنذار'},
  {authority:'x',amount:9999,status:'غير مسدد',sourceSheet:'Sheet1'},
  {authority:'y',amount:50,status:'ملغاة'}],
 cases:[
  {id:'c1',plaintiff:'تمكين',defendant:'أ',side:'مدعية',claimAmount:5000,status:'قيد النظر'},
  {id:'c2',plaintiff:'ب',defendant:'تمكين',side:'مدعى عليها',claimAmount:8000,status:'منظورة',deadlines:[{date:'2026-12-01',done:false}]},
  {id:'c3',plaintiff:'ج',defendant:'تمكين',side:'مدعى عليها',claimAmount:100,status:'منتهية'},
  {id:'c4',plaintiff:'د',defendant:'تمكين',side:'مدعى عليها',claimAmount:7,currency:'دولار أمريكي',status:'صدر حكم',awarded:3}],
 hearings:[{caseId:'c1',date:'2026-12-18',time:'10:00',status:'مجدولة'},{caseId:'c2',date:'2027-01-05',time:'09:00',status:'مجدولة'},{caseId:'c2',date:'2026-12-01',time:'09:00',status:'مجدولة'},{caseId:'c1',date:'2026-12-19',status:'ملغاة'}],
 executions:[{respondent:'ع',claimAmount:100,paid:40,remaining:60,status:'قيد التنفيذ'}]};
test('violations: groups, review out, deadlines',()=>{const D=F.compute(data,T).v;
 assert.equal(D.unpaid.n,2);assert.equal(D.unpaid.v,1500);assert.equal(D.groups[1].n,1);assert.equal(D.review,1);
 assert.equal(D.groups.find(g=>g.k==='warning').n,1);assert.equal(D.late,1);assert.equal(D.soon,1);assert.equal(D.auth[0].k,'البلدية');});
test('cases: open, sides in SAR only, hearings, late deadlines',()=>{const D=F.compute(data,T).c;
 assert.equal(D.open,3);assert.equal(D.pipe[1].n,2);assert.equal(D.side.them.v,8000);assert.equal(D.side.us.v,5000);
 assert.equal(D.in7,1);assert.equal(D.in30,2);assert.equal(D.next[0].title,'تمكين ضد أ');assert.equal(D.lateDl,1);});
test('four pages, escaped, logo-left header present',()=>{const D=F.compute({...data,cases:[{...data.cases[0],plaintiff:'<s>'}]},T);const P=F.pages(D,{by:'t'});
 assert.equal(P.length,4);const all=P.join('');assert.ok(all.includes('&lt;s&gt;')&&!all.includes('<s>'));
 assert.ok(all.includes('المخالفات')&&all.includes('القضايا')&&all.includes('المتبقي')&&all.includes('صفحة 4 من 4'));});
test('empty data does not throw',()=>{const P=F.pages(F.compute({},T),{});assert.equal(P.length,4)});
test('nearest deadlines: upcoming first, then the most recent overdue (not the oldest)',()=>{
 const v=[{authority:'أ',amount:1,status:'غير مسدد',objDeadline:'2019-01-01'},{authority:'ب',amount:1,status:'غير مسدد',objDeadline:'2026-12-10'},{authority:'ج',amount:1,status:'غير مسدد',objDeadline:'2026-12-25'},{authority:'د',amount:1,status:'غير مسدد',objDeadline:'2026-12-18'}];
 const D=F.compute({violations:v},T).v;assert.deepEqual(D.deadlines.map(d=>d.g),['2026-12-18','2026-12-25','2026-12-10','2019-01-01']);assert.equal(D.late,2);assert.equal(D.soon,1);});
test('long names are shortened in text, not clipped by CSS',()=>{const long='اسم طويل جدا '.repeat(12);
 const P=F.pages(F.compute({violations:[{authority:long,amount:5,status:'غير مسدد',payDeadline:'2026-12-20'}],cases:[{id:'c',plaintiff:long,defendant:'تمكين',side:'مدعى عليها',claimAmount:9,status:'منظورة',court:long}],hearings:[{caseId:'c',date:'2026-12-20',status:'مجدولة'}],executions:[{respondent:long,branch:long,claimAmount:9,paid:0,remaining:9}]},T),{}).join('');
 assert.ok(!P.includes(long.trim()));assert.ok(P.includes('…'));assert.ok(!/text-overflow:ellipsis/.test(F.css));assert.ok(!/text-overflow:ellipsis/.test(globalThis.uxExecBrief.css));});
test('nearest deadlines: only rows with an amount, Human Resources first',()=>{
 const v=[{authority:'البلدية',amount:0,status:'غير مسدد',payDeadline:'2026-12-17'},{authority:'البلدية',amount:300,status:'غير مسدد',payDeadline:'2026-12-18'},{authority:'وزارة الموارد البشرية والتنمية الاجتماعية',amount:5000,status:'غير مسدد',payDeadline:'2026-12-30'},{authority:'مكتب العمل',amount:1000,status:'غير مسدد',payDeadline:'2026-12-20'}];
 const D=F.compute({violations:v},T).v;assert.deepEqual(D.deadlines.map(d=>d.v),[1000,5000,300]);assert.deepEqual(D.deadlines.map(d=>d.hr),[true,true,false]);
 assert.ok(F.pages(F.compute({violations:v},T),{}).join('').includes('class="hr"'));});
test('hearings of a closed case, or already past today, are not upcoming',()=>{
 const c=[{id:'a',plaintiff:'س',defendant:'تمكين',status:'منتهية'},{id:'b',plaintiff:'ص',defendant:'تمكين',status:'قيد النظر'}];
 const h=[{caseId:'a',date:'2026-12-20',time:'10:00',status:'مجدولة'},{caseId:'b',date:'2026-12-16',time:'11:30',status:'مجدولة'},{caseId:'b',date:'2026-12-22',time:'09:00',status:'مجدولة'}];
 const now=Date.parse('2026-12-16T14:00:00+03:00');const D=F.compute({cases:c,hearings:h},T,now).c;
 assert.deepEqual(D.next.map(x=>x.g),['2026-12-22']);assert.equal(D.in7,1);});
