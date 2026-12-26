const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),vm=require('vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const grab=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function load(docs){const ctx={SIGNED_CAT:'العقد الموقّع',contractDocs:()=>docs,UXSG_NUM:v=>Number(v)||0,UXSG_G_LIMIT:150000,uxWaived:()=>true,uxGuarantorOk:()=>true};vm.createContext(ctx);
  vm.runInContext(grab('const uxIsBondUpdate=','function uxSgCss(')+';this.uxStages=uxStages;this.uxIsBondUpdate=uxIsBondUpdate;',ctx);return ctx}
const base={id:'c1',bond_type:'إلكتروني (نافذ)',bond_amount:'500000',bond_date:{g:'2026-12-15'},bondLog:[{at:'2026-12-23'}],customer_code:'CW-1',stages:{bondSignedAt:'2026-12-23'},status:'طلب'};
test('a bond update skips the chamber and accepts the old signed contract',()=>{const c=load([{category:'العقد الموقّع',createdAt:'2025-01-01T00:00:00Z'}]);const s=c.uxStages(base);assert.equal(c.uxIsBondUpdate(base),true);assert.equal(s.list[1].ok,true);assert.equal(s.list[2].ok,true)});
test('a full renewal brings back the chamber step and needs a newly signed contract',()=>{const c=load([{category:'العقد الموقّع',createdAt:'2025-01-01T00:00:00Z'}]);const r={...base,fullRenewal:{at:'2026-12-26T06:40:00Z'}};const s=c.uxStages(r);assert.equal(c.uxIsBondUpdate(r),false);assert.equal(s.list[1].ok,false);assert.equal(s.list[2].ok,false);
  const c2=load([{category:'العقد الموقّع',createdAt:'2026-12-27T08:00:00Z'}]);const s2=c2.uxStages({...r,stages:{bondSignedAt:'2026-12-23',chamberAt:'2026-12-27'}});assert.equal(s2.list[1].ok,true);assert.equal(s2.list[2].ok,true)});
