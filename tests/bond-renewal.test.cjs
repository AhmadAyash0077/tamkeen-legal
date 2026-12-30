const test=require('node:test'),assert=require('node:assert'),fs=require('fs'),vm=require('vm');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
const grab=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function load(){const ctx={SIGNED_CAT:'العقد الموقّع',contractDocs:()=>[],UXSG_NUM:v=>Number(v)||0,UXSG_G_LIMIT:150000,uxWaived:()=>true,uxGuarantorOk:()=>true};vm.createContext(ctx);
  vm.runInContext(grab('const uxIsBondUpdate=','function uxSgCss(')+';this.uxStages=uxStages;this.uxBondSigned=uxBondSigned;',ctx);return ctx}
const base={id:'c1',bond_type:'إلكتروني (نافذ)',bond_amount:'50000',bondLog:[{at:'2026-12-01'}],customer_code:'CW-1',status:'طلب'};
test('a signature counts for the current bond only',()=>{const c=load();
  assert.equal(c.uxBondSigned({...base,bond_date:{g:'2026-12-15'},stages:{bondSignedAt:'2026-12-16'}}),true);
  assert.equal(c.uxBondSigned({...base,bond_date:{g:'2026-12-29'},stages:{bondSignedAt:'2026-12-16'}}),false);
  assert.equal(c.uxBondSigned({...base,bond_date:'2026-12-29',stages:{bondSignedAt:'2026-12-29'}}),true);
  assert.equal(c.uxBondSigned({...base,bond_date:{g:'2026-12-29'},stages:{}}),false)});
test('a renewed bond waits for a new signature in the stages',()=>{const c=load();
  const s=c.uxStages({...base,bond_date:{g:'2026-12-29'},stages:{bondSignedAt:'2026-12-16'}});assert.equal(s.list[1].ok,false);
  const s2=c.uxStages({...base,bond_date:{g:'2026-12-29'},stages:{bondSignedAt:'2026-12-30'}});assert.equal(s2.list[1].ok,true)});
