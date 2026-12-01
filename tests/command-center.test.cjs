const {test}=require('node:test');const assert=require('node:assert/strict');
const C=require('../command-center.js');
const T='2026-12-01';
const META={cases:{st:['قيد الإعداد','قيد النظر','محجوزة للحكم','صدر حكم','في الاستئناف','في التنفيذ','منتهية'],closed:['منتهية']},
  violations:{st:['غير مسدد','قيد الاعتراض','مسددة','ملغاة','نهائية'],closed:['مسددة','ملغاة','نهائية']},
  attest:{st:['جديد','مُقدَّم للغرفة','عليه ملاحظات','مُصدَّق','مُسلَّم','ملغى'],closed:['مُسلَّم','ملغى']}};
test('one-click steps never leave a known status list and never start from a closed status',()=>{
  for(const [mod,m] of Object.entries(META))for(const [from,tos] of Object.entries(C.NEXT[mod])){
    assert.ok(m.st.includes(from),mod+' '+from);assert.ok(!m.closed.includes(from));for(const to of tos)assert.ok(m.st.includes(to),mod+' '+to)}
});
test('empty status starts at the first workflow step',()=>{
  assert.equal(C.statusOf({},META.cases.st),'قيد الإعداد');assert.deepEqual(C.nextSteps('cases','قيد الإعداد'),['قيد النظر']);
  assert.deepEqual(C.nextSteps('contracts','ساري'),[]);
});
test('queue keeps open records only and puts late before soon before stale',()=>{
  const rows={violations:[{id:'v1',status:'غير مسدد',payDeadline:'2026-11-01',updatedAt:'2026-11-30'},{id:'v2',status:'مسددة'}],
    cases:[{id:'c1',status:'قيد النظر',updatedAt:'2026-01-01'},{id:'c2',status:'منتهية'}],
    attest:[{id:'a1',status:'جديد',updatedAt:'2026-11-29'}]};
  const sec=[{mod:'cases',label:'القضايا'},{mod:'violations',label:'المخالفات'},{mod:'attest',label:'التصديقات'},{mod:'missing',label:'x'}];
  const q=C.buildQueue(sec,m=>rows[m],m=>META[m],T);
  assert.deepEqual(q.map(x=>x.r.id),['v1','c1','a1']);
  assert.deepEqual(q[0].next,['مسددة','قيد الاعتراض']);
  assert.deepEqual(C.summarize(q),{all:3,late:1,soon:0,ready:3,by:{violations:1,cases:1,attest:1}});
});
