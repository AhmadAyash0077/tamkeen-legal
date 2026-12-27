const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
function fn(name){const i=html.indexOf('function '+name+'(');let d=0;for(let j=html.indexOf('{',i);j<html.length;j++){if(html[j]==='{')d++;else if(html[j]==='}'&&--d===0)return html.slice(i,j+1)}}
function setup(rows,contracts=[]){const ctx={MODS:{executions:{closed:['منتهي','ملغى']}},recs:c=>c==='executions'?rows:contracts};vm.createContext(ctx);
 vm.runInContext(['uxNormAr','uxExecCode','uxExecNameKey','uxExecSameName','uxExecSiblingsOf'].map(fn).join('\n'),ctx);return ctx}
test('other open requests with the same name are found, closed ones are not',()=>{
 const rows=[{id:'a',respondent:'مؤسسة النور للتجارة',status:'قيد التنفيذ'},{id:'b',respondent:'مؤسسه النور  للتجاره',status:'تم الإمهال'},
  {id:'c',respondent:'مؤسسة النور للتجارة',status:'منتهي'},{id:'d',respondent:'شركة النور للتجارة',status:'قيد التنفيذ'}];
 const c=setup(rows);assert.deepEqual(c.uxExecSiblingsOf('a',rows[0]).map(r=>r.id),['b'])});
test('same name with a different customer code is left out',()=>{
 const rows=[{id:'a',respondent:'مؤسسة تجربة',customer_code:'CW-100001'},{id:'b',respondent:'مؤسسة تجربة',customer_code:'CW-100002'},{id:'e',respondent:'مؤسسة تجربة'}];
 const c=setup(rows);assert.deepEqual(c.uxExecSiblingsOf('a',rows[0]).map(r=>r.id),['e'])});
test('an empty name matches nothing',()=>{const rows=[{id:'a',respondent:''},{id:'b',respondent:''}];assert.equal(setup(rows).uxExecSiblingsOf('a',rows[0]).length,0)});
