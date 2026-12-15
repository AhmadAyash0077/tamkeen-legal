// تقرير القضايا: ملخص المطالبة وترتيب «قيد النظر» أولًا (بيانات وهمية فقط)
const test=require('node:test');const assert=require('node:assert');
const {caseClaimBrief:b,caseGroupOf:g}=require('../cases-report.js');
test('ملخص قصير من الموضوع والمطالبة',()=>{
  assert.strictEqual(b({subject:'تركيب مكيف (الطلب X1) وتلف الجدار',claims:'المسؤولية الناشئة عن الفعل الضار',claimAmount:5000}),'تركيب مكيف وتلف الجدار — المسؤولية الناشئة عن الفعل الضار');
  assert.strictEqual(b({subject:'لا يوجد',claims:'لم يستلم الأجهزة'}),'لم يستلم الأجهزة');
  assert.strictEqual(b({subject:'موضوع',claims:'100,000.00'}),'موضوع، مطالبة 100,000 ر.س');
  assert.strictEqual(b({subject:'موضوع',claims:'طلب المدعي: إبطال السند.\nتفاصيل طويلة'}),'موضوع — إبطال السند');
  assert.strictEqual(b({}),'—');
});
test('البنود المرقمة تختصر وتنجمع مبالغها',()=>{
  const s=b({subject:'أجر — عمالي',claims:'إلزام المدعى عليها بـ:\n١- تسليم الأجور المتأخرة وقدرها (١٠,٠٠٠.٠٠) عشرة آلاف.\n٢- تسليم بدل السكن وقدره (٢,٥٠٠.٠٠) ألفان.'});
  assert.strictEqual(s,'أجر · عمالي — الأجور المتأخرة، بدل السكن، بمجموع 12,500 ر.س حسب الصحيفة');
});
test('الملخص ما يطول',()=>{assert.ok(b({subject:'س '.repeat(200),claims:'ط '.repeat(200)}).length<=161)});
test('قيد النظر أول ثم المفتوحة ثم المنتهية',()=>{
  const rs=[{status:'منتهية'},{status:'صدر حكم'},{status:'قيد النظر'},{najizStatus:'قيد النظر'}];
  assert.deepStrictEqual(rs.map(g),[2,1,0,0]);
});
