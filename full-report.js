/* التقرير المتكامل — المخالفات والقضايا والتنفيذ في ملف PDF واحد (A4 بالعرض)
   صفحة 1: نظرة واحدة تجمع الأهم من الأقسام الثلاثة
   صفحة 2: المخالفات · صفحة 3: القضايا والجلسات · صفحة 4: التنفيذ (نفس ملخص التحصيل)
   يقرأ السجلات اللي تُمرَّر له فقط، وما يكتب أي شي في البيانات. */
(function(root){
  'use strict';
  const num=v=>{const n=Number(String(v??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.-]/g,''));return Number.isFinite(n)?n:0};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // اسم الجهة في جدول المهل نربط كلماته بمسافة ما تنكسر عشان مكتبة الصور ترسمه كتلة وحدة وما تركب الكلمتين على بعض
// نقص النص الطويل بالحروف (مو بـ CSS): مكتبة الصور تفكك الحروف العربية لو انقص النص بـ ellipsis فيطلع الكلام فوق بعض
  const cut=(s,n)=>{s=String(s??'').replace(/\s+/g,' ').trim();if(s.length<=n)return s;const t=s.slice(0,n-1);return(t.includes(' ')?t.replace(/\s+\S*$/,''):t).replace(/[\s\-—–،,:·(]+$/,'')+'…'};
  const soonFirst=(dl,n)=>{const up=dl.filter(d=>d.days>=0).sort((a,b)=>a.g.localeCompare(b.g));const past=dl.filter(d=>d.days<0).sort((a,b)=>b.g.localeCompare(a.g));return up.concat(past).slice(0,n)};
  const fmt=v=>Math.round(v).toLocaleString('en-US');
  const short=v=>{const a=Math.abs(v);if(a>=1e6)return{n:(v/1e6).toLocaleString('en-US',{maximumFractionDigits:2}),u:'مليون'};if(a>=1e3)return{n:(v/1e3).toLocaleString('en-US',{maximumFractionDigits:1}),u:'ألف'};return{n:fmt(v),u:''}};
  const shortTxt=v=>{const s=short(v);return s.n+(s.u?' '+s.u:'')};
  const word=(n,one,two,few,many)=>n===1?one:n===2?two:n>=3&&n<=10?few:many;
  const vW=n=>word(n,'مخالفة','مخالفتين','مخالفات','مخالفة');
  const cW=n=>word(n,'قضية','قضيتين','قضايا','قضية');
  const hW=n=>word(n,'جلسة','جلستين','جلسات','جلسة');
  const dG=v=>v&&typeof v==='object'?v.g||null:(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):null);
  const DAY=864e5;
  const sar=r=>!r.currency||/ريال|SAR|ر\.?س/.test(r.currency);
  function topN(map,n){let a=[...map.values()].sort((x,y)=>y.v-x.v||y.n-x.n);if(a.length>n+1){const rest=a.slice(n);a=a.slice(0,n).concat([{k:'الباقي ('+rest.length+')',v:rest.reduce((s,x)=>s+x.v,0),n:rest.reduce((s,x)=>s+x.n,0),rest:true}])}return a}
  function bump(m,k,v){k=String(k||'').trim()||'غير محدد';const o=m.get(k)||{k,v:0,n:0};o.v+=v;o.n++;m.set(k,o)}

  /* ---------- المخالفات: نفس قواعد البرنامج (violationGroup / violDeadlines) ---------- */
  function vGroup(r){if(r.sourceSheet==='Sheet1'||r.recordKind==='تفاصيل إضافية')return'review';if(r.recordKind==='إنذار'||r.sourceSheet==='الانذارات')return'warning';if(r.status==='ملغاة')return'cancelled';if(r.status==='مسددة')return'paid';return'unpaid'}
  const vAuth=r=>r.authority==='غير مذكورة في المصدر'?(r.sourceSheet==='الانذارات'?'الموارد البشرية':''):(r.authority||'');
  const isHR=a=>/الموارد البشرية|مكتب العمل|وزارة العمل/.test(String(a||''));
  const vCity=r=>r.city||(/^المدينة: (.*)$/m.exec(r.description||'')?.[1]||'').trim();
  function vDeadlines(r){const o=[];const sub=!!(r.objRef||dG(r.objDate));
    if(dG(r.objDeadline))o.push({k:'اعتراض',g:dG(r.objDeadline),done:sub||r.status==='قيد الاعتراض'});
    if(dG(r.payDeadline))o.push({k:'سداد',g:dG(r.payDeadline),done:r.status==='مسددة'});
    if(dG(r.deadline))o.push({k:'مهلة',g:dG(r.deadline),done:false});return o}
  const V_CLOSED=['مسددة','ملغاة','نهائية'];

  function violations(rows,T){
    const all=(rows||[]).filter(Boolean);const G={unpaid:[],objection:[],paid:[],warning:[],cancelled:[],review:[]};
    for(const r of all){const g=vGroup(r);G[g].push(r);if(g==='unpaid'&&r.status==='قيد الاعتراض')G.objection.push(r)}
    const amt=a=>a.reduce((s,r)=>s+Math.max(0,num(r.amount)),0);
    const groups=[['unpaid','غير مسدد','#f43f5e'],['objection','قيد الاعتراض','#f59e0b'],['paid','مسدد','#10b981'],['warning','إنذارات','#818cf8'],['cancelled','ملغى','#94a3b8']].map(([k,t,c])=>({k,t,c,n:G[k].length,v:amt(G[k])}));
    const am=new Map(),cm=new Map();for(const r of G.unpaid){bump(am,vAuth(r)||'جهة غير مذكورة',num(r.amount));bump(cm,vCity(r)||'مدينة غير مذكورة',num(r.amount))}
    const dl=[];for(const r of all){const g=vGroup(r);if(g==='review'||V_CLOSED.includes(r.status))continue;for(const d of vDeadlines(r)){if(d.done)continue;const days=Math.round((Date.parse(d.g+'T00:00:00Z')-T)/DAY);dl.push({k:d.k,g:d.g,days,auth:vAuth(r)||'—',hr:isHR(vAuth(r)),no:r.number||'—',v:sar(r)?Math.max(0,num(r.amount)):0})}}
    dl.sort((a,b)=>a.g.localeCompare(b.g));
    // أقرب المهل = الجاية من اليوم (الأقرب أول)، ولو ما كفت نكمل بأحدث اللي فاتت (مو أقدمها)
    const late=dl.filter(d=>d.days<0),soon=dl.filter(d=>d.days>=0&&d.days<=7);
    const unpaid=groups[0];
    const notes=[];
    if(unpaid.n)notes.push(`غير المسدد ${fmt(unpaid.n)} ${vW(unpaid.n)} بقيمة ${shortTxt(unpaid.v)} ريال.`);
    if(late.length)notes.push(`${fmt(late.length)} ${word(late.length,'مهلة','مهلتين','مهل','مهلة')} فاتت وما انقفلت.`);
    if(soon.length)notes.push(`${fmt(soon.length)} ${word(soon.length,'مهلة','مهلتين','مهل','مهلة')} تنتهي خلال 7 أيام.`);
    const ta=topN(am,5);if(ta[0]&&unpaid.v>0)notes.push(`أكبر جهة: ${cut(ta[0].k,30)} بـ ${Math.round(ta[0].v/unpaid.v*100)}% من غير المسدد.`);
    if(groups[1].n)notes.push(`${fmt(groups[1].n)} ${vW(groups[1].n)} قيد الاعتراض بانتظار القرار.`);
    // القائمة للي فيها مبالغ بس، ومخالفات الموارد البشرية أول (طلب أحمد)
    const withAmt=dl.filter(d=>d.v>0),hrDl=soonFirst(withAmt.filter(d=>d.hr),6);
    const shownDl=hrDl.concat(soonFirst(withAmt.filter(d=>!d.hr),6-hrDl.length));
    return{total:all.length,groups,unpaid,auth:ta,city:topN(cm,5),deadlines:shownDl,late:late.length,soon:soon.length,review:G.review.length,notes:notes.slice(0,3)};
  }

  /* ---------- القضايا والجلسات ---------- */
  const C_ST=['قيد الإعداد','قيد النظر','محجوزة للحكم','صدر حكم','في الاستئناف','في التنفيذ','منتهية'];
  const C_COL=['#94a3b8','#38bdf8','#818cf8','#a78bfa','#f59e0b','#fb7185','#10b981'];
  const party=(r,role)=>{const l=String(r.parties||'').split('\n').find(x=>x.includes('— '+role));return l?l.split(' — ')[0].trim():''};
  const caseTitle=r=>{const p=r.plaintiff||party(r,'مدعٍ')||'—',d=r.defendant||party(r,'مدعى عليه')||'—';return p+' ضد '+d};
  function cases(rows,hearings,T,NOW){
    const all=(rows||[]).filter(Boolean).map(r=>r.status==='منظورة'?Object.assign({},r,{status:'قيد النظر'}):r);
    const open=all.filter(r=>r.status!=='منتهية');
    const pipe=C_ST.map((t,i)=>({t,c:C_COL[i],n:all.filter(r=>(r.status||'قيد الإعداد')===t).length}));
    const sideAmt=s=>open.filter(r=>r.side===s&&sar(r)).reduce((a,r)=>a+Math.max(0,num(r.claimAmount)),0);
    const side={us:{n:open.filter(r=>r.side==='مدعية').length,v:sideAmt('مدعية')},them:{n:open.filter(r=>r.side==='مدعى عليها').length,v:sideAmt('مدعى عليها')},other:open.filter(r=>r.side!=='مدعية'&&r.side!=='مدعى عليها').length};
    const byId=new Map(all.map(r=>[r.id,r]));
    const ts=h=>{const g=dG(h.date);if(!g)return null;return Date.parse(`${g}T${/^\d{2}:\d{2}$/.test(h.time||'')?h.time:'09:00'}:00+03:00`)};
    const N=NOW||T;const live=h=>{const c=byId.get(h.caseId);return!c||c.status!=='منتهية'};
    const up=(hearings||[]).filter(h=>h&&h.status==='مجدولة'&&live(h)&&ts(h)!=null&&ts(h)>=N).sort((a,b)=>ts(a)-ts(b));
    const in30=up.filter(h=>ts(h)<T+30*DAY);const in7=up.filter(h=>ts(h)<T+7*DAY);
    const next=up.slice(0,6).map(h=>{const c=byId.get(h.caseId);const g=dG(h.date);return{g,time:h.time||'',days:Math.max(0,Math.round((Date.parse(g+'T00:00:00Z')-T)/DAY)),title:c?caseTitle(c):'قضية غير مربوطة',court:c?(c.court||c.circuit||'—'):'—',who:h.attendee||'—'}});
    const big=open.filter(r=>sar(r)&&num(r.claimAmount)>0).sort((a,b)=>num(b.claimAmount)-num(a.claimAmount)).slice(0,5).map(r=>({title:caseTitle(r),side:r.side||'—',status:r.status||'—',v:num(r.claimAmount)}));
    const judged=all.filter(r=>r.status==='صدر حكم'||r.status==='في التنفيذ');const awarded=judged.reduce((s,r)=>s+(sar(r)?Math.max(0,num(r.awarded)):0),0);
    const lateDl=all.reduce((n,r)=>n+(r.deadlines||[]).filter(d=>!d.done&&dG(d.date)&&Date.parse(dG(d.date)+'T00:00:00Z')<T).length,0);
    const notes=[];
    notes.push(`${fmt(open.length)} ${cW(open.length)} مفتوحة، منها ${fmt(pipe[1].n)} قيد النظر.`);
    if(side.them.v)notes.push(`مطالبات علينا في القضايا المفتوحة ${shortTxt(side.them.v)} ريال.`);
    if(side.us.v)notes.push(`مطالباتنا على الغير ${shortTxt(side.us.v)} ريال.`);
    if(in7.length)notes.push(`${fmt(in7.length)} ${hW(in7.length)} خلال 7 أيام.`);
    if(lateDl)notes.push(`${fmt(lateDl)} ${word(lateDl,'موعد نظامي','موعدين نظاميين','مواعيد نظامية','موعد نظامي')} فات وما انقفل.`);
    return{total:all.length,open:open.length,pipe,side,next,in30:in30.length,in7:in7.length,big,awarded,judged:judged.length,lateDl,notes:notes.slice(0,3)};
  }

  function compute(data,today,now){
    data=data||{};const T=Date.parse((today||new Date().toISOString().slice(0,10))+'T00:00:00Z');
    const EB=root.uxExecBrief;
    return{v:violations(data.violations,T),c:cases(data.cases,data.hearings,T,now!=null?now:today?T:Date.now()),x:EB?EB.compute(data.executions||[],today):null,today};
  }

  const CSS=`
.fr{--ink:#0e1726;--ink2:#41506a;--mut:#7a879c;--line:#e3e8f0;--ice:#38bdf8;--ice2:#0ea5e9;--paid:#10b981;--part:#f59e0b;--none:#f43f5e;--vio:#818cf8;--g1:#0b1220;--g2:#172338;
  position:relative;width:1123px;height:794px;box-sizing:border-box;padding:22px 34px 20px;background:#fff;color:var(--ink);overflow:hidden;
  font-family:'IBM Plex Sans Arabic','Readex Pro',Tahoma,sans-serif;font-size:13px;line-height:1.5;direction:rtl}
.fr *{box-sizing:border-box}
.fr .wm{position:absolute;left:50%;top:54%;width:560px;transform:translate(-50%,-50%);opacity:.045;pointer-events:none}
.fr .wmt{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-24deg);font:700 120px 'Readex Pro',sans-serif;color:#0e1726;opacity:.025;white-space:nowrap;pointer-events:none}
.fr .hd{display:flex;align-items:center;justify-content:space-between;gap:20px;position:relative}
.fr .hd .tt small{display:block;color:var(--ice2);font:600 12px 'Readex Pro',sans-serif}
.fr .hd h1{margin:2px 0 0;font:700 26px/1.25 'Readex Pro',sans-serif}
.fr .hd .dt{color:var(--mut);font-size:12px;margin-top:2px}
.fr .hd .lg{display:flex;align-items:center;gap:14px;direction:ltr}
.fr .hd .lg img{height:54px;width:auto}
.fr .hd .lg .org{direction:rtl;text-align:right;border-right:2px solid var(--line);padding-right:12px;color:var(--ink2);font-size:11.5px;line-height:1.6}
.fr .rule{height:3px;margin:10px 0 12px;border-radius:3px;background:linear-gradient(90deg,var(--ice),#a5b4fc 45%,var(--paid))}
.fr .hero{position:relative;display:grid;grid-template-columns:repeat(var(--n,3),1fr);border-radius:20px;overflow:hidden;background:linear-gradient(135deg,var(--g1),var(--g2) 60%,#1c2d47);color:#e8eef8;padding:13px 8px}
.fr .glow{position:absolute;width:420px;height:420px;border-radius:50%;left:-120px;top:-260px;background:radial-gradient(circle,rgba(56,189,248,.28),rgba(56,189,248,0) 65%)}
.fr .glow.b{left:auto;right:-140px;top:-200px;background:radial-gradient(circle,rgba(129,140,248,.25),rgba(129,140,248,0) 65%)}
.fr .kp{position:relative;padding:4px 22px;display:flex;flex-direction:column;justify-content:center}
.fr .kp+.kp{border-right:1px solid rgba(255,255,255,.1)}
.fr .kp .l{font:600 13px 'Readex Pro',sans-serif;color:#9fb0c8;display:flex;align-items:center;gap:7px}
.fr .kp .l i{width:9px;height:9px;border-radius:50%;display:inline-block;background:var(--c)}
.fr .kp .v{font:700 34px/1.1 'Readex Pro',sans-serif;color:#fff;margin-top:6px;direction:ltr;text-align:right}
.fr .kp .v small{font:600 14px 'Readex Pro',sans-serif;color:#9fb0c8;margin-left:6px}
.fr .kp .x{font-size:11.5px;color:#8a9bb5;margin-top:4px}
.fr .grid{display:grid;grid-template-columns:var(--cols,1.12fr 1fr);gap:12px;margin-top:12px}
.fr .card{position:relative;background:rgba(255,255,255,.92);border:1px solid var(--line);border-radius:16px;padding:10px 16px}
.fr .card h2{margin:0 0 7px;font:700 14.5px 'Readex Pro',sans-serif;display:flex;align-items:center;justify-content:space-between;gap:8px}
.fr .card h2 span{font:500 11px 'IBM Plex Sans Arabic',sans-serif;color:var(--mut)}
.fr .xbar{display:flex;height:14px;border-radius:8px;overflow:hidden;background:#eef2f7;direction:rtl}
.fr .xbar div{height:100%}
.fr .sp{display:grid;grid-template-columns:repeat(var(--n,3),1fr);gap:8px;margin-top:9px}
.fr .sp>div{border-radius:12px;padding:7px 10px;background:#f6f8fb;border-top:3px solid var(--c)}
.fr .sp b{display:block;font:700 18px/1.2 'Readex Pro',sans-serif;direction:ltr;text-align:right}
.fr .sp em{font-style:normal;font-size:11.5px;color:var(--ink2);display:block}
.fr .sp small{font-size:10.5px;color:var(--mut)}
.fr .br{display:flex;flex-direction:column;gap:5px}
.fr .br .r{display:grid;grid-template-columns:128px 1fr 86px;align-items:center;gap:10px;font-size:12px}
.fr .br .r .n{color:var(--ink2);line-height:1.25}
.fr .br .r .t{height:10px;border-radius:6px;background:#eef2f7;overflow:hidden;direction:rtl}
.fr .br .r .t i{display:block;height:100%;border-radius:6px;background:linear-gradient(270deg,var(--c1,#f43f5e),var(--c2,#f59e0b))}
.fr .br .r .t i.o{background:#c3ccd9}
.fr .br .r .v{font:600 12.5px 'Readex Pro',sans-serif;direction:ltr;text-align:left}
.fr table{width:100%;border-collapse:collapse;font-size:12px}
.fr th{font:600 11px 'Readex Pro',sans-serif;color:var(--mut);text-align:right;padding:0 6px 5px;border-bottom:1px solid var(--line)}
.fr td{padding:4px 6px;border-bottom:1px solid #f0f3f7;color:var(--ink2);white-space:nowrap}
.fr td.k{font:700 12px 'Readex Pro',sans-serif;color:var(--ice2);width:20px}
.fr td.nm{color:var(--ink);font-weight:600;white-space:normal;line-height:1.3}.fr td.nm .wd{display:inline-block}
.fr tr.hr td{background:rgba(99,102,241,.07)}.fr tr.hr td.k{color:#4f46e5;font-weight:800;border-right:3px solid #6366f1}
.fr td.w{white-space:normal;line-height:1.3}
.fr td.m{font:700 12.5px 'Readex Pro',sans-serif;color:var(--ink);direction:ltr;text-align:left}
.fr .pill{display:inline-block;font-size:10.5px;padding:1px 8px;border-radius:9px;background:#eef2f7;color:var(--ink2)}
.fr .pill.bad{background:#fff1f2;color:#be123c}.fr .pill.warn{background:#fffbeb;color:#b45309}.fr .pill.ok{background:#ecfdf5;color:#047857}.fr .pill.in{background:#eef2ff;color:#4338ca}
.fr .pipe{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.fr .pipe div{border-radius:12px;padding:8px 6px 7px;background:#f6f8fb;text-align:center;position:relative;overflow:hidden}
.fr .pipe div::before{content:'';position:absolute;inset:auto 0 0 0;height:4px;background:var(--c)}
.fr .pipe b{display:block;font:700 22px/1.15 'Readex Pro',sans-serif}
.fr .pipe span{font-size:10.5px;color:var(--ink2)}
.fr .duo{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.fr .duo>div{border-radius:14px;padding:9px 13px;border:1px solid var(--line);background:linear-gradient(135deg,#fff,#f6f8fb)}
.fr .duo em{font-style:normal;font-size:11.5px;color:var(--ink2);display:flex;align-items:center;gap:6px}
.fr .duo em i{width:8px;height:8px;border-radius:50%;background:var(--c)}
.fr .duo b{display:block;font:700 24px/1.2 'Readex Pro',sans-serif;direction:ltr;text-align:right;margin-top:2px}
.fr .duo b small{font:600 12px 'Readex Pro',sans-serif;color:var(--mut);margin-left:5px}
.fr .duo span{font-size:10.5px;color:var(--mut)}
.fr .ins{margin-top:10px;display:grid;grid-template-columns:repeat(var(--n),1fr);gap:10px}
.fr .ins div{border-radius:14px;padding:8px 13px;background:linear-gradient(135deg,#f0f9ff,#f5f3ff);border:1px solid #e0e7ff;font-size:12px;line-height:1.5}
.fr .ins div b{display:block;font:700 10.5px 'Readex Pro',sans-serif;color:var(--ice2);margin-bottom:2px}
.fr .ft{position:absolute;left:34px;right:34px;bottom:14px;display:flex;justify-content:space-between;font-size:10.5px;color:var(--mut);border-top:1px solid var(--line);padding-top:6px}
.fr .sec{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:12px}
.fr .sc{position:relative;border-radius:18px;border:1px solid var(--line);padding:12px 16px 10px;background:#fff;overflow:hidden}
.fr .sc::before{content:'';position:absolute;top:0;right:0;left:0;height:4px;background:linear-gradient(90deg,var(--c1),var(--c2))}
.fr .sc h3{margin:0;font:700 15px 'Readex Pro',sans-serif;display:flex;justify-content:space-between;align-items:center}
.fr .sc h3 span{font:600 10.5px 'Readex Pro',sans-serif;color:var(--mut);background:#f1f5f9;border-radius:8px;padding:1px 8px}
.fr .sc ul{list-style:none;margin:8px 0 0;padding:0;display:flex;flex-direction:column;gap:5px}
.fr .sc li{display:flex;justify-content:space-between;gap:10px;font-size:12px;color:var(--ink2);border-bottom:1px dashed #eef2f7;padding-bottom:4px}
.fr .sc li b{font:700 13px 'Readex Pro',sans-serif;color:var(--ink);direction:rtl;unicode-bidi:isolate;white-space:nowrap}
.fr .sc .ring{display:flex;align-items:center;gap:10px;margin-top:6px}
.fr .att{display:flex;flex-direction:column;gap:6px}
.fr .att div{display:grid;grid-template-columns:54px 1fr auto;gap:10px;align-items:center;padding:6px 10px;border-radius:12px;background:#f8fafc;border-inline-start:4px solid var(--c);font-size:12px}
.fr .att div b{font:700 20px/1 'Readex Pro',sans-serif;text-align:center;color:var(--c)}
.fr .att div span{color:var(--ink)}
.fr .att div small{color:var(--mut);font-size:10.5px}
.fr .toc{display:flex;gap:8px;margin-top:9px}
.fr .toc div{flex:1;border-radius:12px;padding:6px 10px;background:#0b1220;color:#cbd5e1;font-size:11px;display:flex;align-items:center;gap:8px}
.fr .toc div b{width:22px;height:22px;border-radius:7px;display:grid;place-items:center;background:linear-gradient(135deg,var(--ice),var(--vio));color:#0b1220;font:700 12px 'Readex Pro',sans-serif}
`;

  function hijri(d){try{return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'long',year:'numeric'}).format(d)}catch(e){return''}}
  function greg(d){return d.toISOString().slice(0,10).split('-').reverse().join('/')}
  const fmtD=g=>g?g.split('-').reverse().join('/'):'—';
  const when=d=>d<0?`فاتت بـ ${-d} يوم`:d===0?'اليوم':d===1?'بكرة':`بعد ${d} يوم`;

  function frame(o,kicker,title,body,page){
    const logo=o.logo||'';const now=o.now||new Date();
    return`<div class="fr">${logo?`<img class="wm" src="${logo}" alt="">`:''}<div class="wmt">تمكين الدولية</div>
<div class="hd"><div class="tt"><small>${esc(kicker)}</small><h1>${esc(title)}</h1><div class="dt">${esc(hijri(now))} · ${greg(now)}م${o.filters?' · '+esc(o.filters):''}</div></div>
<div class="lg">${logo?`<img src="${logo}" alt="تمكين">`:''}<div class="org">إدارة الشؤون القانونية<br>شركة تمكين الدولية للأجهزة المنزلية</div></div></div>
<div class="rule"></div>${body}
<div class="ft"><span>مستند داخلي — إدارة الشؤون القانونية · المساعد القانوني</span><span>${esc(page)} · أعدّه: ${esc(o.by||'')}</span></div></div>`}
  const big=(l,c,v,x,unit)=>{const s=short(v);return`<div class="kp"><div class="l"><i style="--c:${c}"></i>${l}</div><div class="v">${s.n}<small>${s.u?s.u+' ':''}${unit||'ريال'}</small></div><div class="x">${x}</div></div>`};
  const cnt=(l,c,n,unit,x)=>`<div class="kp"><div class="l"><i style="--c:${c}"></i>${l}</div><div class="v">${fmt(n)}<small>${unit}</small></div><div class="x">${x}</div></div>`;
  const bars=(list,c1,c2,unit)=>{const m=Math.max(1,...list.map(b=>b.v));return`<div class="br" style="--c1:${c1};--c2:${c2}">${list.map(b=>`<div class="r"><span class="n">${esc(cut(b.k,22))}</span><div class="t"><i class="${b.rest?'o':''}" style="width:${(b.v/m*100).toFixed(1)}%"></i></div><span class="v">${shortTxt(b.v)}${unit||''}</span></div>`).join('')||'<div class="r"><span class="n">ما فيه شي</span></div>'}</div>`};
  const notesHtml=(n,labels)=>`<div class="ins" style="--n:${n.length||1}">${n.map((t,i)=>`<div><b>${labels[i]||''}</b>${esc(t)}</div>`).join('')}</div>`;

  function pageOverview(D,o,P){
    const v=D.v,c=D.c,x=D.x;
    const att=[];
    if(v.late)att.push({c:'#f43f5e',n:v.late,t:'مهل مخالفات فاتت',s:'لازم تنقفل أو يتسجل إنها انقدمت'});
    if(v.soon)att.push({c:'#f59e0b',n:v.soon,t:'مهل مخالفات خلال 7 أيام',s:'اعتراض أو سداد'});
    if(c.in7)att.push({c:'#38bdf8',n:c.in7,t:'جلسات خلال 7 أيام',s:c.next[0]?`أقربها ${fmtD(c.next[0].g)} — ${cut(c.next[0].title,40)}`:''});
    if(c.lateDl)att.push({c:'#f43f5e',n:c.lateDl,t:'مواعيد نظامية فاتت في القضايا',s:'اعتراض أو استئناف'});
    if(x&&x.split[2].n)att.push({c:'#fb7185',n:x.split[2].n,t:'طلبات تنفيذ ما اندفع منها شي',s:`عليها ${shortTxt(x.split[2].v)} ريال`});
    const body=`
<div class="hero" style="--n:3"><div class="glow"></div><div class="glow b"></div>
${big('المخالفات غير المسددة','#f43f5e',v.unpaid.v,`${fmt(v.unpaid.n)} ${vW(v.unpaid.n)} · ${fmt(v.unpaid.v)} ريال`)}
${cnt('القضايا المفتوحة','#38bdf8',c.open,cW(c.open),`${fmt(c.pipe[1].n)} قيد النظر · ${fmt(c.in30)} ${hW(c.in30)} خلال 30 يوم`)}
${x?big('المتبقي في التنفيذ','#f59e0b',x.remain,`اندفع ${x.pct}% من ${shortTxt(x.debt)} ريال`):'<div class="kp"></div>'}
</div>
<div class="sec">
<div class="sc" style="--c1:#f43f5e;--c2:#f59e0b"><h3>المخالفات<span>صفحة 2</span></h3><ul>
<li>غير مسدد<b>${fmt(v.unpaid.n)} · ${shortTxt(v.unpaid.v)}</b></li><li>قيد الاعتراض<b>${fmt(v.groups[1].n)}</b></li><li>مسدد<b>${fmt(v.groups[2].n)} · ${shortTxt(v.groups[2].v)}</b></li><li>أكبر جهة<b>${esc(v.auth[0]?cut(v.auth[0].k,20):'—')}</b></li></ul></div>
<div class="sc" style="--c1:#38bdf8;--c2:#818cf8"><h3>القضايا<span>صفحة 3</span></h3><ul>
<li>مطالبات علينا<b>${shortTxt(c.side.them.v)} · ${fmt(c.side.them.n)}</b></li><li>مطالباتنا على الغير<b>${shortTxt(c.side.us.v)} · ${fmt(c.side.us.n)}</b></li><li>صدر فيها حكم / في التنفيذ<b>${fmt(c.judged)}</b></li><li>الجلسة الجاية<b>${c.next[0]?fmtD(c.next[0].g):'—'}</b></li></ul></div>
<div class="sc" style="--c1:#10b981;--c2:#38bdf8"><h3>التنفيذ<span>صفحة 4</span></h3><ul>
${x?`<li>المديونية<b>${shortTxt(x.debt)}</b></li><li>المدفوع<b>${shortTxt(x.paid)} · ${x.pct}%</b></li><li>المتبقي<b>${shortTxt(x.remain)}</b></li><li>طلبات مفتوحة<b>${fmt(x.open)}</b></li>`:'<li>ما فيه بيانات</li>'}</ul></div>
</div>
<div class="grid" style="--cols:1fr 1.15fr">
<div class="card"><h2>يحتاج انتباهك<span>من الأقسام الثلاثة</span></h2><div class="att">${att.slice(0,5).map(a=>`<div style="--c:${a.c}"><b>${fmt(a.n)}</b><span>${esc(a.t)}<br><small>${esc(a.s)}</small></span><span></span></div>`).join('')||'<div style="--c:#10b981"><b>✓</b><span>ما فيه شي متأخر</span><span></span></div>'}</div></div>
<div class="card"><h2>الخلاصة<span>جملة من كل قسم</span></h2><div class="att">${[[v.notes[0],'#f43f5e','المخالفات'],[c.notes[0],'#38bdf8','القضايا'],[x&&x.notes[0],'#10b981','التنفيذ'],[v.notes[1]||c.notes[1],'#818cf8','وبعد']].filter(a=>a[0]).map(([t,col,l])=>`<div style="--c:${col};grid-template-columns:70px 1fr"><b style="font-size:12px">${l}</b><span>${esc(t)}</span></div>`).join('')}</div></div>
</div>`;
    return frame(o,'للمدير التنفيذي · نظرة وحدة','التقرير المتكامل — المخالفات والقضايا والتنفيذ',body,P);
  }

  function pageViolations(D,o,P){
    const v=D.v;const tot=v.groups.reduce((s,g)=>s+g.n,0)||1;
    const body=`
<div class="hero" style="--n:4"><div class="glow"></div><div class="glow b"></div>
${big('غير مسدد','#f43f5e',v.unpaid.v,`${fmt(v.unpaid.n)} ${vW(v.unpaid.n)}`)}
${cnt('قيد الاعتراض','#f59e0b',v.groups[1].n,vW(v.groups[1].n),`بقيمة ${shortTxt(v.groups[1].v)} ريال`)}
${big('مسدد','#10b981',v.groups[2].v,`${fmt(v.groups[2].n)} ${vW(v.groups[2].n)}`)}
${cnt('مهل جاية خلال 7 أيام','#fb7185',v.soon,v.soon===1?'مهلة':'مهل',v.late?`و${fmt(v.late)} فاتت وما انقفلت`:'ما فيه مهل فاتت')}
</div>
<div class="grid">
<div class="card"><h2>توزيع السجلات<span>${fmt(v.total)} سجل${v.review?' · '+fmt(v.review)+' تحتاج مطابقة (خارج الأرقام)':''}</span></h2>
<div class="xbar">${v.groups.filter(g=>g.k!=='objection').map(g=>`<div style="width:${(g.n/tot*100).toFixed(2)}%;background:${g.c}"></div>`).join('')}</div>
<div class="sp" style="--n:5">${v.groups.map(g=>`<div style="--c:${g.c}"><em>${g.t}</em><b>${fmt(g.n)}</b><small>${shortTxt(g.v)} ريال</small></div>`).join('')}</div>
<h2 style="margin-top:10px">أقرب المهل الجاية<span>اللي فيها مبالغ · الموارد البشرية أول</span></h2>
<table><thead><tr><th></th><th>الجهة</th><th>رقم المخالفة</th><th>المهلة</th><th>التاريخ</th><th>كم باقي</th><th style="text-align:left">القيمة</th></tr></thead><tbody>
${v.deadlines.map((d,i)=>`<tr${d.hr?' class="hr"':''}><td class="k">${i+1}</td><td class="nm" style="white-space:nowrap">${esc(cut(d.auth,20)).split(' ').map(w=>`<span class="wd">${w}</span>`).join(' ')}</td><td>${esc(cut(d.no,16))}</td><td>${d.k}</td><td>${fmtD(d.g)}</td><td><span class="pill ${d.days<0?'bad':d.days<=7?'warn':'in'}">${when(d.days)}</span></td><td class="m">${fmt(d.v)}</td></tr>`).join('')||'<tr><td colspan="7">ما فيه مهل مفتوحة فيها مبالغ</td></tr>'}
</tbody></table></div>
<div class="card"><h2>غير المسدد حسب الجهة<span>ريال</span></h2>${bars(v.auth,'#f43f5e','#f59e0b')}
<h2 style="margin-top:12px">غير المسدد حسب المدينة<span>ريال</span></h2>${bars(v.city,'#818cf8','#38bdf8')}</div>
</div>${notesHtml(v.notes,['الخلاصة','انتبه','تركيز'])}`;
    return frame(o,'التقرير المتكامل · القسم الأول','المخالفات',body,P);
  }

  function pageCases(D,o,P){
    const c=D.c;
    const body=`
<div class="hero" style="--n:4"><div class="glow"></div><div class="glow b"></div>
${cnt('القضايا المفتوحة','#38bdf8',c.open,cW(c.open),`من ${fmt(c.total)} ${cW(c.total)} مسجلة`)}
${big('مطالبات علينا','#f43f5e',c.side.them.v,`${fmt(c.side.them.n)} ${cW(c.side.them.n)} الشركة مدعى عليها`)}
${big('مطالباتنا على الغير','#10b981',c.side.us.v,`${fmt(c.side.us.n)} ${cW(c.side.us.n)} الشركة مدعية`)}
${cnt('جلسات خلال 30 يوم','#818cf8',c.in30,hW(c.in30),`${fmt(c.in7)} منها خلال 7 أيام`)}
</div>
<div class="card" style="margin-top:12px"><h2>وين واقفة القضايا<span>عدد القضايا في كل مرحلة</span></h2>
<div class="pipe">${c.pipe.map(p=>`<div style="--c:${p.c}"><b>${fmt(p.n)}</b><span>${p.t}</span></div>`).join('')}</div></div>
<div class="grid" style="--cols:1.15fr 1fr">
<div class="card"><h2>الجلسات الجاية<span>أقرب ${c.next.length||''}</span></h2>
<table><thead><tr><th>التاريخ</th><th>القضية</th><th>المحكمة</th><th>الحضور</th></tr></thead><tbody>
${c.next.map(h=>`<tr><td><span class="pill ${h.days<=7?'warn':'in'}">${fmtD(h.g)}${h.time?' · '+esc(h.time):''}</span></td><td class="nm">${esc(cut(h.title,40))}</td><td class="w">${esc(cut(h.court,24))}</td><td class="w">${esc(cut(h.who,16))}</td></tr>`).join('')||'<tr><td colspan="4">ما فيه جلسات مجدولة</td></tr>'}
</tbody></table></div>
<div class="card"><h2>أكبر المطالبات المفتوحة<span>ريال</span></h2>
<table><thead><tr><th></th><th>القضية</th><th>صفتنا</th><th style="text-align:left">المطالبة</th></tr></thead><tbody>
${c.big.map((b,i)=>`<tr><td class="k">${i+1}</td><td class="nm">${esc(cut(b.title,40))}</td><td><span class="pill ${b.side==='مدعى عليها'?'bad':b.side==='مدعية'?'ok':''}">${esc(b.side)}</span></td><td class="m">${fmt(b.v)}</td></tr>`).join('')||'<tr><td colspan="4">ما فيه مطالبات بمبالغ</td></tr>'}
</tbody></table></div>
</div>${notesHtml(c.notes,['الخلاصة','المبالغ','للمتابعة'])}`;
    return frame(o,'التقرير المتكامل · القسم الثاني','القضايا والجلسات',body,P);
  }

  function pages(D,o){
    o=o||{};const out=[pageOverview(D,o,'صفحة 1 من 4'),pageViolations(D,o,'صفحة 2 من 4'),pageCases(D,o,'صفحة 3 من 4')];
    const EB=root.uxExecBrief;
    if(EB&&D.x)out.push(EB.html(D.x,Object.assign({},o,{kicker:'التقرير المتكامل · القسم الثالث',title:'طلبات التنفيذ — التحصيل',page:'صفحة 4 من 4'})));
    return out;
  }
  const allCss=()=>CSS+((root.uxExecBrief&&root.uxExecBrief.css)||'');
  function node(data,o){const w=document.createElement('div');w.style.cssText='display:flex;flex-direction:column;gap:24px;align-items:center';w.innerHTML='<style>'+allCss()+'</style>'+pages(compute(data,o&&o.today),o).map(p=>`<div class="pg" style="box-shadow:0 10px 40px rgba(15,23,42,.18)">${p}</div>`).join('');return w}

  const DEF_LIB={h2c:'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',jspdf:'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'};
  function ownLoad(src){return new Promise((res,rej)=>{if(!src)return rej(new Error('رابط المكتبة ناقص'));const ex=document.querySelector(`script[src="${src}"]`);if(ex&&ex.dataset.ok)return res();const x=document.createElement('script');x.src=src;x.onload=()=>{x.dataset.ok=1;res()};x.onerror=()=>rej(new Error('تعذر تحميل المكتبة'));document.head.append(x)})}
  const withTimeout=(p,ms,msg)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error(msg)),ms))]);
  /* PDF من 4 صفحات — نفس أسلوب تقارير البرنامج (html2canvas + jsPDF) */
  async function pdf(data,o){
    o=o||{};
    // روابط المكتبات تجي من البرنامج (o.lib/o.load)، ولو ما جات نستخدم نفس الروابط هنا، ومع حد زمني عشان ما يعلق
    const L=Object.assign({},DEF_LIB,o.lib||{});const load=o.load||ownLoad;
    await withTimeout(load(L.h2c),30000,'تعذر تحميل مكتبة الصور');await withTimeout(load(L.jspdf),30000,'تعذر تحميل مكتبة PDF');
    const fr=document.createElement('iframe');fr.setAttribute('aria-hidden','true');fr.style.cssText='position:fixed;left:-30000px;top:0;width:1163px;height:834px;border:0';document.body.append(fr);
    try{
      const Dc=fr.contentDocument;Dc.open();Dc.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Readex+Pro:wght@500;600;700&display=swap"><style>${allCss()}</style></head><body style="margin:0;background:#fff">${pages(compute(data,o.today),o).join('')}</body></html>`);Dc.close();
      await new Promise(r=>{if(Dc.readyState==='complete')r();else fr.onload=r;setTimeout(r,2500)});
      try{await withTimeout(Dc.fonts.ready,4000,'fonts')}catch(e){}
      await Promise.all([...Dc.images].map(i=>withTimeout(i.decode(),4000,'img').catch(()=>{})));
      const{jsPDF}=root.jspdf;const doc=new jsPDF({orientation:'l',unit:'pt',format:'a4',compress:true});
      const list=[...Dc.querySelectorAll('.fr,.xb')];
      for(let i=0;i<list.length;i++){
        const cv=await withTimeout(root.html2canvas(list[i],{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false,windowWidth:1163}),60000,'تأخر تجهيز الصفحة '+(i+1));
        if(i)doc.addPage('a4','l');doc.addImage(cv.toDataURL('image/jpeg',.92),'JPEG',0,0,doc.internal.pageSize.getWidth(),doc.internal.pageSize.getHeight());
      }
      return doc.output('blob');
    }finally{fr.remove()}
  }

  const api={compute,pages,node,pdf,css:CSS,_violations:violations,_cases:cases};
  root.uxFullReport=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
