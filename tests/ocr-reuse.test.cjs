const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8');
const m=src.match(/function uxOcrTextOk\(d\)\{[^\n]*\}/);
const uxOcrTextOk=new Function(m[0]+';return uxOcrTextOk')();
test('reuses text already read inside the program',()=>{
  assert.equal(uxOcrTextOk({text:'— صفحة 1 —\nسجل\n— صفحة 2 —\nسند',textMethod:'قراءة آلية (OCR) داخل البرنامج'}),true);
});
test('does not reuse cut, empty or PDF-layer text',()=>{
  assert.equal(uxOcrTextOk({text:'— صفحة 1 —\nا',textMethod:'قراءة آلية (OCR) داخل البرنامج',truncated:true}),false);
  assert.equal(uxOcrTextOk({text:'',textMethod:'لم يُستخرج (صورة ممسوحة)'}),false);
  assert.equal(uxOcrTextOk({text:'— صفحة 1 —\nا',textMethod:'نص مستخرج من ملف PDF'}),false);
});
test('page split keeps page numbers',()=>{
  const parts='— صفحة 1 —\nأ\n— صفحة 2 —\nب\n'.split(/— صفحة (\d+) —\n?/);
  const info={};for(let i=1;i<parts.length;i+=2)info[+parts[i]]=parts[i+1].trim();
  assert.deepEqual(info,{1:'أ',2:'ب'});
});
