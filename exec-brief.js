/* ملخص التحصيل للمدير التنفيذي — صفحة وحدة (A4 بالعرض)
   يقرأ طلبات التنفيذ اللي تُمرَّر له فقط، وما يكتب أي شي في البيانات. */
(function(root){
  'use strict';
  const num=v=>{const n=Number(String(v??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.-]/g,''));return Number.isFinite(n)?n:0};
  const sum=(a,k)=>a.reduce((s,r)=>s+Math.max(0,num(r[k])),0);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // نقص النص الطويل بالحروف (مو بـ CSS): مكتبة الصور تفكك الحروف العربية لو انقص النص بـ ellipsis فيطلع الكلام فوق بعض
  const cut=(s,n)=>{s=String(s??'').replace(/\s+/g,' ').trim();if(s.length<=n)return s;const t=s.slice(0,n-1);return(t.includes(' ')?t.replace(/\s+\S*$/,''):t).replace(/[\s\-—–،,:·(]+$/,'')+'…'};
  const fmt=v=>Math.round(v).toLocaleString('en-US');
  const short=v=>{const a=Math.abs(v);if(a>=1e6)return{n:(v/1e6).toLocaleString('en-US',{maximumFractionDigits:2}),u:'مليون'};if(a>=1e3)return{n:(v/1e3).toLocaleString('en-US',{maximumFractionDigits:1}),u:'ألف'};return{n:fmt(v),u:''}};
  const shortTxt=v=>{const s=short(v);return s.n+(s.u?' '+s.u:'')};
  const reqWord=n=>n===1?'طلب':n===2?'طلبين':n<=10?'طلبات':'طلب';
  const DAY=864e5;

  function compute(rows,today){
    const T=Date.parse((today||new Date().toISOString().slice(0,10))+'T00:00:00Z');
    const ex=(rows||[]).filter(r=>r&&r.status!=='ملغى');
    const debtR=ex.filter(r=>num(r.claimAmount)>0),paidR=ex.filter(r=>num(r.paid)>0),remR=ex.filter(r=>num(r.remaining)>0);
    const debt=sum(debtR,'claimAmount'),paid=sum(paidR,'paid'),remain=sum(remR,'remaining');
    const pct=debt>0?Math.min(100,Math.round(paid/debt*100)):0;
    const full=ex.filter(r=>num(r.paid)>0&&num(r.remaining)<=0),part=ex.filter(r=>num(r.paid)>0&&num(r.remaining)>0),none=ex.filter(r=>num(r.paid)<=0&&num(r.remaining)>0);
    const split=[
      {k:'full',t:'مدفوعة كامل',n:full.length,v:sum(full,'paid'),vl:'المدفوع'},
      {k:'part',t:'مدفوع جزء منها',n:part.length,v:sum(part,'remaining'),vl:'المتبقي'},
      {k:'none',t:'ما اندفع منها شي',n:none.length,v:sum(none,'remaining'),vl:'المتبقي'}];
    const bm=new Map();for(const r of remR){const b=String(r.branch||'').trim()||'بدون فرع';const o=bm.get(b)||{b,v:0,n:0};o.v+=num(r.remaining);o.n++;bm.set(b,o)}
    let branches=[...bm.values()].sort((a,b)=>b.v-a.v);
    if(branches.length>6){const rest=branches.slice(5);branches=branches.slice(0,5).concat([{b:'باقي الفروع ('+rest.length+')',v:rest.reduce((s,x)=>s+x.v,0),n:rest.reduce((s,x)=>s+x.n,0),rest:true}])}
    const top=[...remR].sort((a,b)=>num(b.remaining)-num(a.remaining)).slice(0,5).map(r=>({name:r.respondent||'—',branch:r.branch||'—',v:num(r.remaining),paid:num(r.paid)>0,share:remain>0?num(r.remaining)/remain*100:0}));
    const topShare=remain>0?Math.round(top.reduce((s,x)=>s+x.v,0)/remain*100):0;
    const B=[['أقل من 6 شهور',0,182],['من 6 شهور لسنة',182,365],['من سنة لسنتين',365,730],['أكثر من سنتين',730,1e9]].map(([t,a,b])=>({t,a,b,n:0,v:0}));const noDate={t:'بدون تاريخ تقديم',n:0,v:0};
    for(const r of remR){const g=Date.parse(String(r.filed||'').slice(0,10)+'T00:00:00Z');if(!Number.isFinite(g)){noDate.n++;noDate.v+=num(r.remaining);continue}const d=(T-g)/DAY;const x=B.find(x=>d>=x.a&&d<x.b)||B[0];x.n++;x.v+=num(r.remaining)}
    const ages=noDate.n?B.concat([noDate]):B;
    const old=B[2].v+B[3].v,oldN=B[2].n+B[3].n;
    const open=ex.filter(r=>r.status!=='منتهي').length;
    const notes=[];
    notes.push(`اندفع ${pct}% من المديونية، والمتبقي ${shortTxt(remain)} ريال.`);
    if(none.length)notes.push(`${fmt(none.length)} ${reqWord(none.length)} ما اندفع منها شي، عليها ${shortTxt(split[2].v)} ريال.`);
    if(oldN&&remain>0)notes.push(`${shortTxt(old)} ريال من المتبقي عمرها أكثر من سنة (${fmt(oldN)} ${reqWord(oldN)}).`);
    if(top.length&&remain>0)notes.push(`أكبر ${top.length} ${top.length<=10?'مبالغ':'مبلغ'} متبقية لحالها = ${topShare}% من المتبقي.`);
    if(branches[0]&&!branches[0].rest&&remain>0)notes.push(`أكبر متبقي في فرع ${cut(branches[0].b,24)}: ${shortTxt(branches[0].v)} ريال.`);
    return{count:ex.length,open,debt,paid,remain,pct,split,branches,top,topShare,ages,notes:notes.slice(0,3),debtN:debtR.length,paidN:paidR.length,remN:remR.length};
  }

  const CSS=`
.xb{--ink:#0e1726;--ink2:#41506a;--mut:#7a879c;--line:#e3e8f0;--ice:#38bdf8;--ice2:#0ea5e9;--paid:#10b981;--part:#f59e0b;--none:#f43f5e;--g1:#0b1220;--g2:#172338;
  position:relative;width:1123px;height:794px;box-sizing:border-box;padding:22px 34px 20px;background:#fff;color:var(--ink);overflow:hidden;
  font-family:'IBM Plex Sans Arabic','Readex Pro',Tahoma,sans-serif;font-size:13px;line-height:1.5;direction:rtl}
.xb *{box-sizing:border-box}
.xb .wm{position:absolute;left:50%;top:54%;width:560px;transform:translate(-50%,-50%);opacity:.045;pointer-events:none}
.xb .wmt{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) rotate(-24deg);font:700 120px 'Readex Pro',sans-serif;color:#0e1726;opacity:.025;white-space:nowrap;pointer-events:none}
.xb .hd{display:flex;align-items:center;justify-content:space-between;gap:20px;position:relative}
.xb .hd .tt small{display:block;color:var(--ice2);font:600 12px 'Readex Pro',sans-serif}
.xb .hd h1{margin:2px 0 0;font:700 26px/1.25 'Readex Pro',sans-serif;color:var(--ink)}
.xb .hd .dt{color:var(--mut);font-size:12px;margin-top:2px}
.xb .hd .lg{display:flex;align-items:center;gap:14px;direction:ltr}
.xb .hd .lg img{height:54px;width:auto}
.xb .hd .lg .org{direction:rtl;text-align:right;border-right:2px solid var(--line);padding-right:12px;color:var(--ink2);font-size:11.5px;line-height:1.6}
.xb .rule{height:3px;margin:10px 0 12px;border-radius:3px;background:linear-gradient(90deg,var(--ice),#a5b4fc 45%,var(--paid))}
.xb .hero{position:relative;display:grid;grid-template-columns:1.05fr 1.25fr 1.05fr;gap:0;border-radius:20px;overflow:hidden;background:linear-gradient(135deg,var(--g1),var(--g2) 60%,#1c2d47);color:#e8eef8;padding:13px 8px}
.xb .hero .glow{position:absolute;width:420px;height:420px;border-radius:50%;left:-120px;top:-260px;background:radial-gradient(circle,rgba(56,189,248,.28),rgba(56,189,248,0) 65%)}
.xb .hero .glow.b{left:auto;right:-140px;top:-200px;background:radial-gradient(circle,rgba(16,185,129,.22),rgba(16,185,129,0) 65%)}
.xb .kp{position:relative;padding:4px 24px;display:flex;flex-direction:column;justify-content:center}
.xb .kp+.kp{border-right:1px solid rgba(255,255,255,.1)}
.xb .kp .l{font:600 13px 'Readex Pro',sans-serif;color:#9fb0c8;display:flex;align-items:center;gap:7px}
.xb .kp .l i{width:9px;height:9px;border-radius:50%;display:inline-block;background:var(--c)}
.xb .kp .v{font:700 36px/1.1 'Readex Pro',sans-serif;color:#fff;margin-top:6px;direction:ltr;text-align:right}
.xb .kp .v small{font:600 15px 'Readex Pro',sans-serif;color:#9fb0c8;margin-left:6px}
.xb .kp .x{font-size:11.5px;color:#8a9bb5;margin-top:4px}
.xb .kp.mid{flex-direction:row;align-items:center;gap:18px;justify-content:center}
.xb .ring{position:relative;width:108px;height:108px;flex:none}
.xb .ring svg{width:108px;height:108px;display:block}
.xb .ring b{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 28px/1 'Readex Pro',sans-serif;color:#fff}
.xb .ring b small{font:500 10.5px 'Readex Pro',sans-serif;color:#9fb0c8;margin-top:4px}
.xb .grid{display:grid;grid-template-columns:1.12fr 1fr;gap:12px;margin-top:12px}
.xb .card{position:relative;background:rgba(255,255,255,.92);border:1px solid var(--line);border-radius:16px;padding:10px 16px}
.xb .card h2{margin:0 0 7px;font:700 14.5px 'Readex Pro',sans-serif;color:var(--ink);display:flex;align-items:center;justify-content:space-between}
.xb .card h2 span{font:500 11px 'IBM Plex Sans Arabic',sans-serif;color:var(--mut)}
.xb .xbar{display:flex;height:14px;border-radius:8px;overflow:hidden;background:#eef2f7;direction:rtl}
.xb .xbar div{height:100%}
.xb .sp{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:10px}
.xb .sp > div{border-radius:12px;padding:8px 11px;background:#f6f8fb;border-top:3px solid var(--c)}
.xb .sp b{display:block;font:700 19px/1.2 'Readex Pro',sans-serif;color:var(--ink);direction:ltr;text-align:right}
.xb .sp em{font-style:normal;font-size:11.5px;color:var(--ink2);display:block}
.xb .sp small{font-size:10.5px;color:var(--mut)}
.xb .br{display:flex;flex-direction:column;gap:5px}
.xb .br .r{display:grid;grid-template-columns:118px 1fr 92px;align-items:center;gap:10px;font-size:12px}
.xb .br .r .n{color:var(--ink2);line-height:1.25}
.xb .br .r .t{height:10px;border-radius:6px;background:#eef2f7;overflow:hidden;direction:rtl}
.xb .br .r .t i{display:block;height:100%;border-radius:6px;background:linear-gradient(270deg,var(--ice2),#818cf8)}
.xb .br .r .t i.o{background:#c3ccd9}
.xb .br .r .v{font:600 12.5px 'Readex Pro',sans-serif;direction:ltr;text-align:left;color:var(--ink)}
.xb table{width:100%;border-collapse:collapse;font-size:12px}
.xb th{font:600 11px 'Readex Pro',sans-serif;color:var(--mut);text-align:right;padding:0 6px 5px;border-bottom:1px solid var(--line)}
.xb td{padding:4px 6px;border-bottom:1px solid #f0f3f7;color:var(--ink2)}
.xb td.k{font:700 12px 'Readex Pro',sans-serif;color:var(--ice2);width:22px}
.xb td.nm{color:var(--ink);font-weight:600;line-height:1.3}
.xb td.m{font:700 12.5px 'Readex Pro',sans-serif;color:var(--ink);direction:ltr;text-align:left;white-space:nowrap}
.xb td.s{width:110px}
.xb .pill{display:inline-block;font-size:10px;padding:1px 7px;border-radius:9px;background:#fff1f2;color:#be123c;margin-right:6px}
.xb .pill.p{background:#fffbeb;color:#b45309}
.xb .mini{height:6px;border-radius:4px;background:#eef2f7;overflow:hidden;direction:rtl}
.xb .mini i{display:block;height:100%;background:var(--none);border-radius:4px}
.xb .ag{display:grid;grid-template-columns:repeat(var(--n),1fr);gap:8px;align-items:end;height:78px;margin-top:2px}
.xb .ag div{display:flex;flex-direction:column;justify-content:flex-end;align-items:stretch;height:100%;text-align:center}
.xb .ag div i{display:block;border-radius:8px 8px 3px 3px;background:linear-gradient(180deg,#fbbf24,#f97316);min-height:4px}
.xb .ag div:nth-child(1) i{background:linear-gradient(180deg,#7dd3fc,#38bdf8)}
.xb .ag div:nth-child(2) i{background:linear-gradient(180deg,#a5b4fc,#818cf8)}
.xb .ag div:nth-child(4) i{background:linear-gradient(180deg,#fb7185,#e11d48)}
.xb .ag div:nth-child(5) i{background:#c3ccd9}
.xb .ag b{font:700 12px 'Readex Pro',sans-serif;color:var(--ink);margin-bottom:3px;direction:ltr}
.xb .agl{display:grid;grid-template-columns:repeat(var(--n),1fr);gap:8px;margin-top:5px;text-align:center;font-size:10.5px;color:var(--mut);line-height:1.35}
.xb .agl small{display:block;color:var(--ink2)}
.xb .ins{margin-top:10px;display:grid;grid-template-columns:repeat(var(--n),1fr);gap:10px}
.xb .ins div{position:relative;border-radius:14px;padding:8px 13px;background:linear-gradient(135deg,#f0f9ff,#f5f3ff);border:1px solid #e0e7ff;font-size:12px;color:var(--ink);line-height:1.5}
.xb .ins div b{display:block;font:700 10.5px 'Readex Pro',sans-serif;color:var(--ice2);margin-bottom:2px}
.xb .ft{position:absolute;left:34px;right:34px;bottom:14px;display:flex;justify-content:space-between;font-size:10.5px;color:var(--mut);border-top:1px solid var(--line);padding-top:6px}
`;

  function ringSvg(p){const r=50,c=2*Math.PI*r,d=c*Math.max(0,Math.min(100,p))/100;
    return`<svg viewBox="0 0 118 118"><defs><linearGradient id="xbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#34d399"/><stop offset="1" stop-color="#38bdf8"/></linearGradient></defs><circle cx="59" cy="59" r="${r}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="11"/><circle cx="59" cy="59" r="${r}" fill="none" stroke="url(#xbg)" stroke-width="11" stroke-linecap="round" stroke-dasharray="${d.toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 59 59)"/></svg>`}

  function hijri(d){try{return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn',{day:'numeric',month:'long',year:'numeric'}).format(d)}catch(e){return''}}
  function greg(d){return d.toISOString().slice(0,10).split('-').reverse().join('/')}

  function html(D,o){
    o=o||{};const logo=o.logo||'';const now=o.now||new Date();
    const big=(l,c,v,x)=>{const s=short(v);return`<div class="kp"><div class="l"><i style="--c:${c}"></i>${l}</div><div class="v">${s.n}<small>${s.u?s.u+' ':''}ريال</small></div><div class="x">${x}</div></div>`};
    const tot=D.split.reduce((s,x)=>s+x.n,0)||1;
    const C={full:'var(--paid)',part:'var(--part)',none:'var(--none)'};
    const bmax=Math.max(1,...D.branches.map(b=>b.v));
    const amax=Math.max(1,...D.ages.map(a=>a.v));
    return`<div class="xb">${logo?`<img class="wm" src="${logo}" alt="">`:''}<div class="wmt">تمكين الدولية</div>
<div class="hd"><div class="tt"><small>${esc(o.kicker||'للمدير التنفيذي · صفحة وحدة')}</small><h1>${esc(o.title||'ملخص التحصيل — طلبات التنفيذ')}</h1><div class="dt">${esc(hijri(now))} · ${greg(now)}م${o.filters?' · '+esc(o.filters):''}</div></div>
<div class="lg">${logo?`<img src="${logo}" alt="تمكين">`:''}<div class="org">إدارة الشؤون القانونية<br>شركة تمكين الدولية للأجهزة المنزلية</div></div></div>
<div class="rule"></div>
<div class="hero"><div class="glow"></div><div class="glow b"></div>
${big('المديونية','#38bdf8',D.debt,`${fmt(D.debtN)} ${reqWord(D.debtN)} · ${fmt(D.debt)} ريال`)}
<div class="kp mid"><div class="ring">${ringSvg(D.pct)}<b>${D.pct}%<small>من المديونية</small></b></div><div><div class="l"><i style="--c:#34d399"></i>المدفوع</div><div class="v">${short(D.paid).n}<small>${short(D.paid).u?short(D.paid).u+' ':''}ريال</small></div><div class="x">${fmt(D.paid)} ريال</div></div></div>
${big('المتبقي','#f59e0b',D.remain,`${fmt(D.remN)} ${reqWord(D.remN)} · ${fmt(D.remain)} ريال`)}
</div>
<div class="grid">
<div class="card"><h2>وين واقفة الطلبات<span>${fmt(D.count)} ${reqWord(D.count)} · ${fmt(D.open)} مفتوح</span></h2>
<div class="xbar">${D.split.map(x=>`<div style="width:${(x.n/tot*100).toFixed(2)}%;background:${C[x.k]}"></div>`).join('')}</div>
<div class="sp">${D.split.map(x=>`<div style="--c:${C[x.k]}"><em>${x.t}</em><b>${fmt(x.n)} <small>${reqWord(x.n)}</small></b><small>${x.vl} ${shortTxt(x.v)} ريال</small></div>`).join('')}</div>
<h2 style="margin-top:10px">عمر المتبقي<span>من تاريخ تقديم الطلب</span></h2>
<div class="ag" style="--n:${D.ages.length}">${D.ages.map(a=>`<div><b>${shortTxt(a.v)}</b><i style="height:${Math.max(4,a.v/amax*56).toFixed(1)}px"></i></div>`).join('')}</div>
<div class="agl" style="--n:${D.ages.length}">${D.ages.map(a=>`<div>${a.t}<small>${fmt(a.n)} ${reqWord(a.n)}</small></div>`).join('')}</div>
</div>
<div class="card"><h2>المتبقي حسب الفرع<span>ريال</span></h2>
<div class="br">${D.branches.map(b=>`<div class="r"><span class="n">${esc(cut(b.b,20))}</span><div class="t"><i class="${b.rest?'o':''}" style="width:${(b.v/bmax*100).toFixed(1)}%"></i></div><span class="v">${shortTxt(b.v)}</span></div>`).join('')||'<div class="r"><span class="n">ما فيه متبقي</span></div>'}</div>
<h2 style="margin-top:10px">أكبر ${D.top.length||''} مبالغ متبقية<span>${D.topShare}% من المتبقي</span></h2>
<table><thead><tr><th></th><th>المنفذ ضده</th><th>الفرع</th><th>الحجم</th><th style="text-align:left">المتبقي</th></tr></thead><tbody>
${D.top.map((t,i)=>`<tr><td class="k">${i+1}</td><td class="nm">${esc(cut(t.name,30))}${t.paid?'<span class="pill p">مدفوع جزء</span>':'<span class="pill">ما اندفع شي</span>'}</td><td style="line-height:1.3">${esc(cut(t.branch,18))}</td><td class="s"><div class="mini"><i style="width:${(D.top[0]&&D.top[0].v?t.v/D.top[0].v*100:0).toFixed(1)}%"></i></div></td><td class="m">${fmt(t.v)}</td></tr>`).join('')}
</tbody></table></div>
</div>
<div class="ins" style="--n:${D.notes.length}">${D.notes.map((n,i)=>`<div><b>${['الخلاصة','انتبه','تركيز','للمتابعة'][i]||''}</b>${esc(n)}</div>`).join('')}</div>
<div class="ft"><span>مستند داخلي — إدارة الشؤون القانونية · المساعد القانوني</span><span>${o.page?esc(o.page)+' · ':''}أعدّه: ${esc(o.by||'')}</span></div>
</div>`;
  }

  function node(rows,o){const w=document.createElement('div');w.innerHTML='<style>'+CSS+'</style>'+html(compute(rows,o&&o.today),o);return w}

  const DEF_LIB={h2c:'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',jspdf:'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'};
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const limit=(p,ms,msg)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error(msg)),ms))]);
  function ownLoad(src){return new Promise((res,rej)=>{if(!src)return rej(new Error('رابط المكتبة ناقص'));const x=document.createElement('script');x.src=src;x.onload=()=>res();x.onerror=()=>rej(new Error('تعذر تحميل المكتبة'));document.head.append(x)})}

  /* PDF من صفحة وحدة — نفس أسلوب تقارير البرنامج (html2canvas + jsPDF) */
  async function pdf(rows,o){
    o=o||{};
    // روابط المكتبات تجي من البرنامج نفسه (o.lib/o.load)، ولو ما جات نستخدم نفس الروابط هنا، ومع حد زمني عشان ما يعلق
    const L=Object.assign({},DEF_LIB,root.LIB||{},o.lib||{});const load=o.load||root.libLoad||ownLoad;
    if(!root.html2canvas)await limit(load(L.h2c),20000,'تعذر تحميل أداة الصور');
    if(!(root.jspdf&&root.jspdf.jsPDF))await limit(load(L.jspdf),20000,'تعذر تحميل أداة الـ PDF');
    if(!root.html2canvas||!(root.jspdf&&root.jspdf.jsPDF))throw new Error('أدوات الـ PDF ما تحملت، جرّب مرة ثانية');
    const fr=document.createElement('iframe');fr.setAttribute('aria-hidden','true');fr.style.cssText='position:fixed;left:-30000px;top:0;width:1163px;height:834px;border:0';document.body.append(fr);
    try{
      const D=fr.contentDocument;D.open();D.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Readex+Pro:wght@500;600;700&display=swap"><style>${CSS}</style></head><body style="margin:0;background:#fff">${html(compute(rows,o.today),o)}</body></html>`);D.close();
      await new Promise(r=>{if(D.readyState==='complete')r();else fr.onload=r;setTimeout(r,2500)});if(typeof root.uxMainFonts==='function')await root.uxMainFonts();try{await Promise.race([D.fonts.ready,wait(4000)])}catch(e){}
      await Promise.race([Promise.all([...D.images].map(i=>i.decode().catch(()=>{}))),wait(4000)]);
      const pg=D.querySelector('.xb');const cv=await root.html2canvas(pg,{scale:2,backgroundColor:'#ffffff',useCORS:true,logging:false,windowWidth:1163});
      const{jsPDF}=root.jspdf;const doc=new jsPDF({orientation:'l',unit:'pt',format:'a4',compress:true});
      doc.addImage(cv.toDataURL('image/jpeg',.93),'JPEG',0,0,doc.internal.pageSize.getWidth(),doc.internal.pageSize.getHeight());
      return doc.output('blob');
    }finally{fr.remove()}
  }

  /* فترة التعامل: من تاريخ بداية التعامل لين اليوم، أو لين تاريخ السداد لو انسدد كامل */
  function period(start,end){
    const a=Date.parse(String(start||'').slice(0,10)+'T00:00:00Z'),b=Date.parse(String(end||'').slice(0,10)+'T00:00:00Z');
    if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)return{days:null,s:'—'};
    const days=Math.round((b-a)/DAY);const A=new Date(a),B=new Date(b);
    let m=(B.getUTCFullYear()-A.getUTCFullYear())*12+(B.getUTCMonth()-A.getUTCMonth());if(B.getUTCDate()<A.getUTCDate())m--;
    const w=(n,one,two,few,many)=>n===1?one:n===2?two:n<=10?n+' '+few:n+' '+many;
    if(m<1)return{days,s:days===0?'أقل من يوم':w(days,'يوم','يومين','أيام','يوم')};
    const y=Math.floor(m/12),mm=m%12;
    const ys=y?w(y,'سنة','سنتين','سنوات','سنة'):'',ms=mm?w(mm,'شهر','شهرين','شهور','شهر'):'';
    return{days,s:[ys,ms].filter(Boolean).join(' و')};
  }

  const api={compute,html,node,pdf,period,css:CSS};
  root.uxExecBrief=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
