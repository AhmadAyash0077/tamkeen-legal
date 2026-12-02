'use strict';
// قراءة اسم المنشأة من السجل التجاري: السطر التالي للوسم لا يُؤخذ اسمًا إذا كان عبارة مثل «تجديد الاشتراك لدى الغرفة».
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const grab = (start, end) => { const a = src.indexOf(start); const b = src.indexOf(end, a); assert.ok(a > 0 && b > a, start); return src.slice(a, b); };
// uxCrParse يمتد على عدة أسطر حتى نهايته؛ نأخذ الدالة كاملة بإيجاد بداية الدالة التالية
const a = src.indexOf('function uxCrParse(');
const b = src.indexOf('\nasync function', a) > 0 ? Math.min(...['\nasync function', '\nfunction '].map(s => { const i = src.indexOf(s, a + 10); return i < 0 ? Infinity : i; })) : -1;
const body = src.slice(a, b);
const parse = new Function(grab('function normDigits(', '\n') + '\n' + grab('const uxAr=', '\n') + '\n' + body + '\nreturn uxCrParse;')();

test('وسم فارغ يتبعه سطر «تجديد الاشتراك لدى الغرفة»: يُرفض ويؤخذ سطر المنشأة', () => {
  const o = parse('الاسم التجاري:\nتجديد الاشتراك لدى الغرفة\nمؤسسة نموذج للتجارة\nالرقم الوطني الموحد: 7055310804\nنوع الكيان: شركة ذات مسؤولية محدودة');
  assert.equal(o.name, 'مؤسسة نموذج للتجارة');
  assert.equal(o.unified, '7055310804');
});
test('مسار «البيانات الأساسية للسجل» لا يلتقط العبارة', () => {
  const o = parse('البيانات الأساسية للسجل\nتجديد الاشتراك لدى الغرفة\nشركة اختبار المحدودة\nتاريخ الإصدار: 2020/01/01');
  assert.equal(o.name, 'شركة اختبار المحدودة');
});
test('لا يوجد اسم صالح: لا يُعبَّأ اسم بدل أن يُعبَّأ خطأ', () => {
  const o = parse('الاسم التجاري:\nتجديد الاشتراك لدى الغرفة\nالرقم الوطني الموحد: 7055310804');
  assert.equal(o.name, undefined);
});
test('الاسم الصحيح بجانب الوسم يبقى كما هو', () => {
  const o = parse('الاسم التجاري: مؤسسة الاختبار للتجارة\nالرقم الوطني الموحد: 7055310804');
  assert.equal(o.name, 'مؤسسة الاختبار للتجارة');
});
