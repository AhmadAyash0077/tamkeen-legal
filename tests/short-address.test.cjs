'use strict';
// العنوان الوطني المختصر: يُختار المرشح المطابق لرقم المبنى، ولا تُلتقط حروف من داخل كلمة، وعند الشك يُترك فاضيًا.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'contract-reader.js'), 'utf8');
const a = src.indexOf('  function shortAddr(text){');
const b = src.indexOf('  // يشيل البادئات مثل');
assert.ok(a > 0 && b > a);
const shortAddr = new Function(src.slice(a, b) + '\nreturn shortAddr;')();

test('إثبات العنوان (ترتيب يسار-يمين): AKPB3219 وليس الرقم الفرعي', () => {
  assert.equal(shortAddr('Short Address A K P B 3 2 1 9 Building No. Street 3 2 1 9 Khalil Ibn Al Jabrati Secondary No. District 8 5 4 9 Al Darb Postal Code 6 2 4 6 1'), 'AKPB3219');
});
test('ترتيب معكوس من PDF عربي', () => {
  assert.equal(shortAddr('العنوان المختصر 9 1 2 3 B P K A رقم المبنى 9 1 2 3 الرقم الفرعي 9 4 5 8'), 'AKPB3219');
});
test('ضجيج قبل العنوان الصحيح لا يغلبه', () => {
  assert.equal(shortAddr('W A L L 8 5 4 9 Short Address A K P B 3 2 1 9 Building No. 3 2 1 9'), 'AKPB3219');
});
test('مرشح لا يطابق رقم المبنى يُرفض (يُترك فاضيًا)', () => {
  assert.equal(shortAddr('Short Address W A L L 8 5 4 9 Building No. 3 2 1 9'), '');
});
test('كلمة من 4 حروف بجانب الأرقام مقبولة، ولا تُلتقط حروف من داخل كلمة أطول', () => {
  assert.equal(shortAddr('العنوان الوطني: RRAA1234'), 'RRAA1234');
  assert.equal(shortAddr('Street KHALIL 3219'), '');
  assert.equal(shortAddr(''), '');
});
