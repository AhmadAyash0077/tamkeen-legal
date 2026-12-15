const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const line=re=>{const m=src.match(re);if(!m)throw new Error('missing '+re);return m[0]};
const a=src.indexOf('const uxLN=');const b=src.indexOf('async function uxReadExecLocal');
const c=src.indexOf('function uxParseBondText');const d=src.indexOf('async function uxReadBondLocal');
const code=[line(/function normDigits\(s\)\{[^\n]*\}/),line(/const uxAr=s=>[^\n]*/),line(/function uxDates\(t\)\{[^\n]*\}/),src.slice(a,b),src.slice(c,d)].join('\n');
const L=new Function(code+';return{uxParseExecText,uxParseBondText,uxTcLines}')();
// نموذج تجريبي (بيانات وهمية)
const exec=`نموذج داخلي (طلب التنفيذ)
اسم العميل: مؤسسة الأفق التجريبية
كود العميل: CW-100999
المندوب المتابع: سالم التجريبي
جوال المندوب: 0500000001
المبلغ المطلوب لم يتم السداد: 48,750.50
قيمة السند التنفيذي: ٥٠٬٠٠٠
رقم طلب التنفيذ: 4612 3456 78
تم رفع الطلب بتاريخ: 2026/12/14`;
test('reads the execution form fields locally',()=>{
  const x=L.uxParseExecText(exec);
  assert.equal(x.customerCode,'CW-100999');
  assert.equal(x.execReqNo,'4612345678');
  assert.equal(x.unpaidAmount,48750.5);
  assert.equal(x.bondValue,50000);
  assert.equal(x.filedDate,'G:2026-12-14');
  assert.equal(x.rep,'سالم التجريبي');
  assert.equal(x.repPhone,'0500000001');
});
test('value on the next line and hamza variants still read',()=>{
  const x=L.uxParseExecText('رقم طلب التنفيذ\n٤٦١٢٣٤٥٦٧٨\nتم رفع الطلب بتاريخ\n15-12-2026');
  assert.equal(x.execReqNo,'4612345678');assert.equal(x.filedDate,'G:2026-12-15');
});
test('nothing invented when the text has no fields',()=>{
  const x=L.uxParseExecText('صفحة فارغة');
  assert.equal(x.execReqNo,null);assert.equal(x.unpaidAmount,null);assert.equal(x.filedDate,null);assert.equal(x.customerCode,null);
});
test('reads a bond locally',()=>{
  const x=L.uxParseBondText('سند لأمر\nرقم السند: 123456789012345678\nقيمة السند: 25,000\nتاريخ الإنشاء: 2026-01-10\nتاريخ الاستحقاق: لدى الاطلاع');
  assert.equal(x.bondNo,'123456789012345678');assert.equal(x.amount,25000);assert.equal(x.issueDate,'G:2026-01-10');assert.equal(x.dueDate,'ON_DEMAND');assert.equal(x.kind,'سند لأمر');
});
test('PDF text items are put back in right-to-left line order',()=>{
  const t=L.uxTcLines([{str:'48750',transform:[1,0,0,1,50,700]},{str:'المبلغ',transform:[1,0,0,1,400,700]},{str:'سطر ثاني',transform:[1,0,0,1,300,650]}]);
  assert.equal(t,'المبلغ 48750\nسطر ثاني');
});
test('a misread label word is not kept in the rep name',()=>{
  const x=L.uxParseExecText('المندوب المتايع: سالم التجريبي');assert.equal(x.rep,'سالم التجريبي');
});
test('request number is not glued to a date or other numbers on the line',()=>{
  const x=L.uxParseExecText('رقم طلب التنفيذ 4100000001 بتاريخ 2026/12/5 00007');
  assert.equal(x.execReqNo,'4100000001');
});
test('a label on the next line is not taken as the requester name',()=>{
  const x=L.uxParseExecText('مقدم الطلب\nالمبلغ المطلوب لم يتم السداد اسم');
  assert.equal(x.requester,null);
});
test('two stacked request numbers are both read, in order',()=>{
  const x=L.uxParseExecText('رقم طلب التنفيذ\n4100000001\n4200000002\nالمبلغ المطلوب لم يتم السداد\n12,345.67\n12,500\nتم رفع الطلب بتاريخ 2026/12/05');
  assert.deepEqual(x.execReqNos,['4100000001','4200000002']);assert.equal(x.execReqNo,'4100000001');
  assert.deepEqual(x.unpaidAmounts,[12345.67,12500]);assert.equal(x.filedDate,'G:2026-12-05');
});
test('two numbers on the same line separated by a space are split, not glued',()=>{
  const x=L.uxParseExecText('رقم طلب التنفيذ: 30000000011 30000000022');
  assert.deepEqual(x.execReqNos,['30000000011','30000000022']);
});
test('stacked PDF lines stay separate lines',()=>{
  const t=L.uxTcLines([{str:'4100000001',transform:[1,0,0,10,100,700],height:10},{str:'4200000002',transform:[1,0,0,10,100,688],height:10}]);
  assert.equal(t,'4100000001\n4200000002');
});
test('stacked numbers with the label between them (table row)',()=>{
  const x=L.uxParseExecText('اسم العميل شركة تجريبية 30000000011\nرقم طلب التنفيذ المندوب محمد\n30000000022 تاريخ آخر حركة 2026/03/07\nالمبلغ المطلوب لم يتم السداد 12,345.67');
  assert.deepEqual(x.execReqNos,['30000000011','30000000022']);
});
test('a date glued in front of a 15-digit request number is dropped',()=>{
  const x=L.uxParseExecText('رقم طلب التنفيذ 2026125409990001112223');
  assert.deepEqual(x.execReqNos,['409990001112223']);
});
test('two glued 15-digit request numbers are split into both',()=>{
  const x=L.uxParseExecText('رقم طلب التنفيذ 409990001112223408880002223334');
  assert.deepEqual(x.execReqNos,['409990001112223','408880002223334']);
});
test('a 15-digit request number is put first even when another number sits above it',()=>{
  const x=L.uxParseExecText('مرجع 77001122\nرقم طلب التنفيذ\n409990001112223');
  assert.equal(x.execReqNo,'409990001112223');
});
test('a long single number up to 14 digits stays whole, phone is ignored',()=>{
  const x=L.uxParseExecText('رقم طلب التنفيذ 4100000001 جوال 0500000001');
  assert.deepEqual(x.execReqNos,['4100000001']);
});
test('a 15-digit request number next to a hyphen date is read whole',()=>{
  const x=L.uxParseExecText('رقم طلب التنفيذ 2026-12-5 409990001112223');
  assert.deepEqual(x.execReqNos,['409990001112223']);
});
