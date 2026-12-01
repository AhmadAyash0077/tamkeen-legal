const {test}=require('node:test');const assert=require('node:assert/strict');
const E=require('../easy-mode.js');const C=require('../command-center.js');
test('groups cover each picked section once',()=>{
  const mods=E.GROUPS.flatMap(g=>g.mods);assert.equal(new Set(mods).size,mods.length);
  for(const m of ['cases','hearings','taradi','executions','violations','contracts','attest','investigations','requests','consults'])assert.ok(mods.includes(m),m);
  for(const [m] of E.ADD)assert.ok(mods.includes(m),m);
});
test('search ignores hamza/taa marbuta differences, finds numbers, skips deleted',()=>{
  const rows={cases:[{id:'1',plaintiff:'مؤسسة الأمل',caseNo:'4471'},{id:'2',plaintiff:'شركة الامل',deleted:true}],contracts:[{id:'3',trade_name:'مكتبة النورة',ref_no:'CW-2026-9'}]};
  const nameOf=(m,r)=>r.plaintiff||r.trade_name;const f=(t)=>E.search(t,['cases','contracts'],m=>rows[m],nameOf).map(x=>x.r.id);
  assert.deepEqual(f('الامل'),['1']);assert.deepEqual(f('4471'),['1']);assert.deepEqual(f('النوره'),['3']);assert.deepEqual(f('cw-2026'),['3']);assert.deepEqual(f('ا'),[]);
});
test('request and consult steps are wired',()=>{
  assert.deepEqual(C.nextSteps('requests','مقدم'),['مسند']);assert.deepEqual(C.nextSteps('consults','قيد المراجعة'),['معتمد']);assert.deepEqual(C.nextSteps('requests','مغلق'),[]);
});
test('executive KPIs, upcoming timeline and load are computed from the open queue',()=>{
  const q=[{mod:'cases',urgency:'late',r:{}},{mod:'hearings',urgency:'soon',r:{date:'2026-12-03'}},{mod:'hearings',r:{date:'2026-12-03'}},
    {mod:'requests',r:{due:'2026-12-20'}},{mod:'violations',r:{payDeadline:'2026-12-10',objDeadline:'2026-12-02'}}];
  assert.deepEqual(E.kpis(q),{open:5,late:1,soon:1,onTrack:80});assert.equal(E.kpis([]).onTrack,100);
  const up=E.upcoming(q,'2026-12-01',14);
  assert.deepEqual(up.map(d=>[d.date,d.items.length]),[['2026-12-02',1],['2026-12-03',2]]);
  const ld=E.load(E.GROUPS,q);assert.deepEqual(ld.find(x=>x.id==='courts'),{id:'courts',name:'القضايا والجلسات',color:'#e5484d',open:3,late:1,soon:1});
});
