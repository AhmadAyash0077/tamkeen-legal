const {test}=require('node:test');const assert=require('node:assert/strict');
const D=require('../departments.js');
const T='2026-12-01';
test('every department module appears once and has an Arabic name',()=>{
  const mods=D.DEPARTMENTS.flatMap(d=>d.mods);assert.equal(new Set(mods).size,mods.length);
  for(const d of D.DEPARTMENTS)assert.ok(d.name&&d.desc);assert.ok(D.GAPS.length>0);
});
test('closed and deleted records are not open',()=>{
  const rows=[{status:'مغلق'},{status:'قيد التنفيذ'},{status:''},{deleted:true,status:'قيد التنفيذ'}];
  const s=D.moduleStats(rows,'requests',['مغلق','مرفوض','ملغى'],T);
  assert.deepEqual(s,{total:3,open:2,late:0,soon:0});
});
test('late and soon follow the module deadline fields, including hijri objects',()=>{
  const rows=[{due:'2026-11-20'},{due:{g:'2026-12-05',h:'1448'}},{due:'2027-02-01'},{due:'2026-11-01',status:'مغلق'},{due:'bad'}];
  assert.deepEqual(D.moduleStats(rows,'requests',['مغلق'],T),{total:5,open:4,late:1,soon:1});
  assert.equal(D.deadlineState({objDeadline:'2026-12-30',payDeadline:'2026-11-30'},D.DEADLINES.violations,T),'late');
  assert.equal(D.deadlineState({filed:'2020-01-01'},D.DEADLINES.cases,T),null);
});
test('department totals skip modules the user cannot see',()=>{
  const dep=D.DEPARTMENTS.find(d=>d.id==='litigation');
  const data={cases:[{status:'قيد النظر'}],hearings:[{date:'2026-12-03',status:'مجدولة'}],taradi:[{date:'2026-10-01'}]};
  const st=D.departmentStats(dep,m=>data[m],m=>({hearings:['منعقدة','ملغاة']})[m]||[],T,m=>m!=='taradi');
  assert.deepEqual(st.mods,['cases','hearings']);assert.deepEqual(st.sum,{total:2,open:2,late:0,soon:1});
});
