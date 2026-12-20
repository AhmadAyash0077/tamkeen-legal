const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','date-dmy.js'),'utf8');
test('date box: clicking the field does not open the calendar (only the icon does)',()=>{
  assert.ok(!/!box\.value\s*\|\|/.test(src),'empty-box click must not open the picker');
  assert.match(src,/if \(onIcon\(e\)\) openPicker\(\)/);
});
test('date box: browser address autofill is turned off with a non-standard token',()=>{
  assert.match(src,/setAttribute\('autocomplete', 'dmy-date-off'\)/);
  assert.ok(!/box\.autocomplete = 'off'/.test(src));
});
test('date helpers still convert day-month-year',()=>{
  const w={};const g={window:w,document:{body:null,head:{appendChild(){}},addEventListener(){},createElement:()=>({})},HTMLInputElement:{prototype:{get value(){return ''},set value(v){}}}};
  Object.defineProperty(g.HTMLInputElement.prototype,'value',{get(){return ''},set(v){},configurable:true});
  new Function('window','document','HTMLInputElement',src)(w,g.document,g.HTMLInputElement);
  assert.equal(w.__dmy.dmy2iso('16-12-2026'),'2026-12-16');
  assert.equal(w.__dmy.autoDash('16122026'),'16-12-2026');
  assert.equal(w.__dmy.dmy2iso('31-02-2026'),null);
});
