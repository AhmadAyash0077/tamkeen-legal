'use strict';
// تنظيف قراءات OCR: يُستخرج uxOcrClean من index.html ويُجرَّب على أنماط الأخطاء الحقيقية المرصودة في المراجعات السابقة.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const a = src.indexOf('function uxOcrClean(');
const b = src.indexOf('function uxOcrRows(');
assert.ok(a > 0 && b > a, 'تعذر العثور على uxOcrClean');
const clean = new Function(src.slice(a, b) + '\nreturn uxOcrClean;')();
const run = fields => clean({ fields });

test('كود العميل: الضجيج يُسقط والصيغ الصحيحة تُوحَّد', () => {
  for (const bad of ['Cot', 'SON', 'ell', 'eee', 'Fol', '12', '1234567', '']) assert.equal(run({ customer_code: bad }).fields.customer_code, undefined, bad);
  assert.equal(run({ customer_code: 'Cw-300215' }).fields.customer_code, 'CW-300215');
  assert.equal(run({ customer_code: 'CW300215' }).fields.customer_code, 'CW-300215');
  assert.equal(run({ customer_code: '7024' }).fields.customer_code, '7024');
  assert.equal(run({ customer_code: '177' }).fields.customer_code, '177');
});

test('الاسم التجاري: يُقص ذيل «رقم السجل التجاري …» والأرقام الطويلة', () => {
  assert.equal(run({ trade_name: 'مؤسسة عصر التمكين للأجهزة الالكترونية رقم الشجل التجاري 7031' }).fields.trade_name, 'مؤسسة عصر التمكين للأجهزة الالكترونية');
  assert.equal(run({ trade_name: 'محل البدر للتجارة رقم السجل التجادي 2250055509' }).fields.trade_name, 'محل البدر للتجارة');
  assert.equal(run({ trade_name: 'مؤسسة الخيار الأول 2250055509 جدة' }).fields.trade_name, 'مؤسسة الخيار الأول');
  assert.equal(run({ trade_name: 'مؤسسة رواسم الابداع' }).fields.trade_name, 'مؤسسة رواسم الابداع');
  assert.equal(run({ trade_name: 'رقم' }).fields.trade_name, undefined);
});

test('مبلغ السند: الأرقام غير المستديرة (أخطاء قراءة الأرقام) تُسقط', () => {
  for (const bad of ['180010', '100009', '1012', '0', '-5', 'abc']) assert.equal(run({ bond_amount: bad }).fields.bond_amount, undefined, bad);
  for (const ok of ['30000', '50000', '150000', '1000000', '75000']) assert.equal(run({ bond_amount: ok }).fields.bond_amount, ok, ok);
});

test('السجل التجاري: عشر خانات رقمية فقط', () => {
  assert.equal(run({ cr_no: 'abc' }).fields.cr_no, undefined);
  assert.equal(run({ cr_no: '12345' }).fields.cr_no, undefined);
  assert.equal(run({ cr_no: '7011234567' }).fields.cr_no, '7011234567');
});

test('يحفظ ما أُسقط في dropped ولا يمس بقية الحقول ولا يعدّل الأصل', () => {
  const input = { fields: { customer_code: 'Cot', bond_amount: '180010', manager_name: 'اسم ثلاثي كامل' }, at: 'x', doc: 'd' };
  const out = clean(input);
  assert.equal(out.fields.manager_name, 'اسم ثلاثي كامل');
  assert.deepEqual(out.dropped, { customer_code: 'Cot', bond_amount: '180010' });
  assert.equal(out.at, 'x');
  assert.equal(input.fields.customer_code, 'Cot');
  assert.deepEqual(clean(undefined).fields, {});
});
