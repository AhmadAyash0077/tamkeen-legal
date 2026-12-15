'use strict';
// قاعدة الكفيل الضامن: السند من 150,000 ر.س فأكثر يلزمه كفيل باسمه ورقم هويته، إلا بتعميد الرئيس التنفيذي.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = src.indexOf('const UXSG_NUM=');
const b = src.indexOf('function uxStages(');
assert.ok(a > 0 && b > a, 'تعذر العثور على قاعدة الكفيل');
const { needs, ok, limit } = new Function(src.slice(a, b) + '\nreturn {needs:uxNeedsGuarantor,ok:uxGuarantorOk,limit:UXSG_G_LIMIT};')();

test('الحد 150,000 والمبلغ المساوي له يحتاج كفيلًا، وما دونه لا', () => {
  assert.equal(limit, 150000);
  assert.equal(needs({ bond_amount: '150000' }), true);
  assert.equal(needs({ bond_amount: '149999' }), false);
  assert.equal(needs({ bond_amount: '100000' }), false);
});
test('تعميد الرئيس التنفيذي يعفي من الكفيل', () => {
  assert.equal(needs({ bond_amount: '200000', bondGuarantorWaiver: { on: true } }), false);
  assert.equal(needs({ bond_amount: '200000', bondGuarantorWaiver: { on: false } }), true);
});
test('المبلغ الأكبر بدون كفيل يحتاج كفيلًا', () => {
  assert.equal(needs({ bond_amount: '150001' }), true);
  assert.equal(needs({ bond_amount: '200000' }), true);
  assert.equal(needs({ bond_amount: '2,000,000' }), true);
  assert.equal(needs({ bond_amount: 200000, bondGuarantor: { name: 'س' } }), true, 'الاسم وحده لا يكفي');
  assert.equal(needs({ bond_amount: 200000, bondGuarantor: { id: '1' } }), true, 'الهوية وحدها لا تكفي');
  assert.equal(needs({ bond_amount: 200000, bondGuarantor: { name: ' ', id: ' ' } }), true, 'المسافات لا تُحسب');
});
test('وجود الاسم والهوية يستوفي القاعدة', () => {
  assert.equal(needs({ bond_amount: '200000', bondGuarantor: { name: 'اسم', id: '1234567890' } }), false);
  assert.equal(ok({ name: 'اسم', id: '1' }), true);
  assert.equal(ok(null), false);
});
test('بلا مبلغ لا حاجة لكفيل', () => {
  assert.equal(needs({}), false);
  assert.equal(needs({ bond_amount: null }), false);
});
