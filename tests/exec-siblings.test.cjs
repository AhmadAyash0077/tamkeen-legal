const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync('index.html','utf8');
function fn(name){let i=html.indexOf('function '+name+'(');if(html.slice(i-6,i)==='async ')i-=6;let d=0;for(let j=html.indexOf('{',i);j<html.length;j++){if(html[j]==='{')d++;else if(html[j]==='}'&&--d===0)return html.slice(i,j+1)}}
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
test('a payment entered in one request goes into its twin with the same claim',async()=>{
 const rows=[{id:'a',respondent:'مؤسسة تجربة',claimAmount:1000,payments:[{id:'p1',amount:400,date:'2026-12-01'}],discounts:[{id:'d1',amount:100}]},
  {id:'b',respondent:'مؤسسة تجربة',claimAmount:1000,payments:[]},{id:'c',respondent:'مؤسسة تجربة',claimAmount:5000,payments:[]}];
 const ctx={MODS:{executions:{closed:['منتهي','ملغى']}},S:{readOnly:false},recs:c=>c==='executions'?rows:[],rec:(c,id)=>rows.find(r=>r.id===id),audit:()=>{},titleOf:()=>'',g2h:()=>'',
  dateG:v=>v&&typeof v==='object'?v.g:v,writeDoc:async(c,id,patch)=>{Object.assign(rows.find(r=>r.id===id),patch);return{ok:true}}};
 vm.createContext(ctx);vm.runInContext(['uxNormAr','uxExecCode','uxExecNameKey','uxExecSameName','uxPayTotals','uxDebtGroup','uxDebtSig','uxExecSyncDebt'].map(fn).join('\n'),ctx);
 const n=await ctx.uxExecSyncDebt('a');assert.equal(n,1);
 assert.equal(JSON.stringify(rows[1].payments.map(p=>p.id)),'["p1"]');assert.equal(rows[1].paid,400);assert.equal(rows[1].remaining,500);assert.equal(rows[2].payments.length,0);
 assert.equal(await ctx.uxExecSyncDebt('a'),0)});
