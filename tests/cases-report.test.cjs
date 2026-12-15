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
test('تصدير PDF ما يطيح إذا صارت لوحة الخلفية بمقاس صفر',()=>{
  const {safeCanvasPattern}=require('../cases-report.js');
  const seen=[];const P={createPattern(img){if(!img.width||!img.height)throw Error('canvas element with a width or height of 0');seen.push([img.width,img.height]);return 'pat'}};
  const doc={createElement:()=>({width:0,height:0})};
  assert.strictEqual(safeCanvasPattern(P,doc),true);
  assert.strictEqual(safeCanvasPattern(P,doc),false);
  assert.strictEqual(P.createPattern({width:0,height:12},'repeat'),'pat');
  assert.strictEqual(P.createPattern({width:40,height:2},'repeat'),'pat');
  assert.deepStrictEqual(seen,[[1,1],[40,2]]);
});
