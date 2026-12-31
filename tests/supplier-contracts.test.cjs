const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');const vm=require('vm');
const R=path.join(__dirname,'..');const read=f=>fs.readFileSync(path.join(R,f),'utf8');
function engine(){const w={};w.window=w;w.self=w;w.console=console;vm.createContext(w);for(const f of ['rules','laws','engine'])vm.runInContext(read('supplier-contracts/js/'+f+'.js'),w);return w;}
test('supplier contracts: section is wired for owners only',()=>{
  const s=read('index.html');
  assert.match(s,/\['supplier','عقود الموردين'\]/);
  assert.match(s,/k==='supplier'&&!\(window\.supplierOk&&window\.supplierOk\(\)\)/);
  assert.match(s,/a==='supplier'&&window\.viewSupplier/);
  assert.match(s,/supTable:\(\)=>sb\.from\('sup_contracts'\)/);
  assert.match(read('supplier-contracts.js'),/S\.me\.isOwner && on\(\)/);
});
test('supplier contracts: table is owner-only on the server',()=>{
  const q=read('supabase/migrations/20261231_sup_contracts.sql');
  assert.match(q,/enable row level security/);assert.equal((q.match(/my_role\(\)\) = 'owner'/g)||[]).length,5);assert.ok(!/to anon/.test(q));
});
test('supplier contracts: page opens only inside the program and sends text nowhere',()=>{
  const h=read('supplier-contracts/index.html');assert.ok(h.indexOf('js/host.js')<h.indexOf('js/rules.js'));assert.ok(!/prompt\.js/.test(h));assert.ok(!/https?:\/\/[^"']+\.js/.test(h));
  const c=read('supplier-contracts/js/host.js');assert.match(c,/location\.replace\('\.\.\/#supplier'\)/);assert.ok(!/fetch\(|supabase/i.test(c));
});
test('supplier contracts: engine finds the one-sided clauses in a made-up contract',()=>{
  const w=engine();const E=w.CR||w.window.CR;assert.ok(E,'engine loaded');
  const t=read('tests/fixtures/supplier-contract-synthetic.txt');const r=E.analyze(t);
  assert.equal(r.kind,'supply');
  assert.equal(r.meta.payDays,30,'«ثلاثين يوما» مثل 30 يوم');
  assert.ok(!JSON.stringify(r).includes('لـال'));
  const ids=JSON.stringify(r.risks.map(x=>x.title+' '+x.quote));
  for(const k of ['تعديل الأسعار','سند لأمر','إيقاف التوريد'])assert.ok(ids.includes(k),k);
  for(const x of r.risks)if(x.quote)assert.ok(E.norm(t).includes(E.norm(x.quote).slice(0,40)),'quote comes from the contract');
});
test('supplier contracts: scanned-page reader gets the language by its code',()=>{
  const w=read('supplier-contracts/lib/tesseract-worker.min.js');assert.ok(w.includes('"string"==typeof t?t:t.code})).join("+")'));assert.ok(!w.includes('"string"==typeof t?t:t.data})).join("+")'));
});
test('supplier contracts: section never touches email',()=>{
  for(const f of ['supplier-contracts.js','supplier-contracts/js/host.js','supplier-contracts/js/app.js'])assert.ok(!/__WHOLESALE_MAIL|mailBox|من الإيميل|\.mail\b/.test(read(f)),f);
});
