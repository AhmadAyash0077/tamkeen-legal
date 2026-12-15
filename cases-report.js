/* تقرير القضايا: «قيد النظر» أول شي، ومع كل قضية سطر قصير يلخص المطالبة.
   - caseClaimBrief(r): ملخص قصير بقواعد ثابتة (بدون ذكاء اصطناعي، ولا يطلع شي من الجهاز) من «موضوع النزاع» و«المطالبات».
   - uxCasesReport(rs,filters): يبني بيانات التقرير لصفحة التقارير (PDF والطباعة وExcel) مرتبة: قيد النظر، ثم المفتوحة الأخرى، ثم المنتهية.
   - caseGroupOf(r): مجموعة القضية في الترتيب.
   ما يعدّل أي سجل؛ يقرأ فقط. */
(function(root){
  'use strict';
  const AR='٠١٢٣٤٥٦٧٨٩',FA='۰۱۲۳۴۵۶۷۸۹';
  const west=s=>String(s==null?'':s).replace(/[٠-٩]/g,d=>AR.indexOf(d)).replace(/[۰-۹]/g,d=>FA.indexOf(d)).replace(/٬/g,',').replace(/٫/g,'.');
  const clean=s=>String(s==null?'':s).replace(/\s+/g,' ').trim();
  const fmt=n=>Number(n).toLocaleString('en-US',{maximumFractionDigits:2});
  const EMPTY=/^(لا يوجد|لايوجد|لا شيء|لا شي|غير محدد|-+|—+|\.+)$/;
  function cut(s,n){s=clean(s);if(s.length<=n)return s;const c=s.slice(0,n);const sp=c.lastIndexOf(' ');return(sp>n*.6?c.slice(0,sp):c).replace(/[\s،,.:؛\-—]+$/,'')+'…'}
  const num=s=>{const v=Number(west(s).replace(/,/g,''));return Number.isFinite(v)?v:null};

  /* البنود المرقمة في المطالبات: «١- تسليم الأجور المتأخرة وقدرها (٢٥,٠٠٠.٠٠) ...» */
  function claimItems(text){
    const t=west(text);const out=[];
    const parts=t.split(/\n|(?=(?:^|\s)\d{1,2}\s*[-–)]\s)/);
    for(const p of parts){const m=p.match(/^\s*(\d{1,2})\s*[-–).]\s*(.+)$/s);if(!m)continue;
      let body=clean(m[2]);const am=body.match(/\(\s*([\d,]+(?:\.\d+)?)\s*\)/);const amount=am?num(am[1]):null;
      let head=body.replace(/^(?:ب?إلزام(?:ها|ه)?\s+(?:المدعى\s+عليها?\s+)?(?:ب)?|تسليم|استرداد|منح(?:ي)?|صرف|دفع|سداد|إعادة|رد)\s+/,'');
      head=head.split(/\s(?:وقدر(?:ها|ه)|بمبلغ|قدر(?:ها|ه)|بقيمة|عن عدد|للمدة|من تاريخ|بواقع|مبلغ)(?:\s|$)|\s*\(/)[0];
      head=cut(head.replace(/[\s،,.:؛]+$/,''),34);if(head)out.push({head,amount})}
    return out}

  function caseClaimBrief(r){
    r=r||{};
    let subj=clean(String(r.subject||'').replace(/\([^)]*\)/g,' ')).replace(/\s+[—–-]\s+/g,' · ');if(EMPTY.test(subj))subj='';
    const raw=String(r.claims||'');const cl=clean(raw);let gist='',textTotal=null;
    const items=claimItems(raw);
    if(items.length>=2||(items.length===1&&/^\s*(?:\d|[٠-٩])/.test(raw.split(/\n/).find(l=>l.trim())||''))){
      const heads=items.map(x=>x.head);gist=heads.slice(0,3).join('، ')+(heads.length===4?' وطلب آخر':heads.length===5?' وطلبان آخران':heads.length>5?` و${heads.length-3} طلبات أخرى`:'');
      const am=items.map(x=>x.amount).filter(v=>v!=null);if(am.length)textTotal=am.reduce((a,b)=>a+b,0);
    }else if(cl){
      const m=cl.match(/طلب(?:ات)?\s+المدعي(?:ة)?\s*:\s*([^.\n؛]+)/);
      if(m)gist=cut(m[1],70);
      else if(/^[\d٠-٩][\d٠-٩,٬.٫\s]*(?:ريال|ر\.?س)?$/.test(cl)){const v=num(cl.replace(/ريال|ر\.?س/g,''));if(v!=null)textTotal=v}
      else if(!EMPTY.test(cl))gist=cut(cl.split(/[.\n؛]/)[0],70);
    }
    const parts=[];
    if(subj)parts.push(cut(subj,64));
    if(gist&&!(subj&&(subj.includes(gist.replace(/…$/,''))||gist.includes(subj))))parts.push(gist);
    let s=parts.join(' — ');
    const amt=Number(r.claimAmount);const hasAmt=r.claimAmount!=null&&r.claimAmount!==''&&Number.isFinite(amt)&&amt>0;
    if(!hasAmt&&textTotal)s+=(s?'، ':'')+(items.length?'بمجموع ':'مطالبة ')+fmt(textTotal)+' ر.س'+(items.length?' حسب الصحيفة':'');
    return cut(s,160)||'—'}

  const OPEN_FIRST='قيد النظر';
  function caseGroupOf(r){const M=(typeof MODS!=='undefined'&&MODS.cases)||{closed:['منتهية']};
    if(r.status===OPEN_FIRST||(!r.status&&r.najizStatus===OPEN_FIRST))return 0;
    if((M.closed||[]).includes(r.status))return 2;return 1}
  const GROUPS=[['قيد النظر','hot'],['قضايا مفتوحة أخرى','mid'],['قضايا منتهية','done']];

  function uxCasesReport(rs,filters){
    const g=r=>{try{return dateG(r.filed)||''}catch(e){return ''}};const F=v=>{try{return nf.format(v)}catch(e){return fmt(v)}};
    const st=(typeof MODS!=='undefined'&&MODS.cases.st)||[];
    const sorted=rs.slice().sort((a,b)=>caseGroupOf(a)-caseGroupOf(b)||(st.indexOf(a.status)-st.indexOf(b.status))||String(g(b)).localeCompare(String(g(a))));
    const N=v=>v==null||!Number.isFinite(v)||v===0?{v:null,t:'s',s:'—'}:{v,t:'n',s:F(v)};
    const T=s=>({v:s??'',t:'s',s:s==null||s===''?'—':String(s)});
    const court=r=>[r.court,r.circuit].map(clean).filter(Boolean).join(' · ');
    const head=['رقم القضية','المحكمة / الدائرة','المدعي','المدعى عليه','صفة الشركة','ملخص المطالبة','قيمة المطالبة','الحالة'];
    const rows=sorted.map(r=>[T(clean(r.caseNo)),T(court(r)),T(cut(r.plaintiff,40)),T(cut(r.defendant,40)),T(r.side),T(caseClaimBrief(r)),N(r.claimAmount==null||r.claimAmount===''?null:Number(r.claimAmount)),T(r.status||'')]);
    const groups=sorted.map(caseGroupOf);const cnt=[0,1,2].map(k=>groups.filter(x=>x===k).length);
    const sarHot=sorted.filter(r=>caseGroupOf(r)===0&&(!r.currency||/ريال|SAR|ر\.?س/.test(r.currency))).reduce((s,r)=>s+(Number(r.claimAmount)||0),0);
    return{title:'تقرير القضايا',kind:'cases',fx:true,head,rows,filters,
      groups,groupLabels:GROUPS.map(([l,c],i)=>({l,c,n:cnt[i]})),
      rowCls:groups.map(k=>GROUPS[k][1]),
      kpis:[['عدد القضايا',String(sorted.length)],['قيد النظر',String(cnt[0])],['مطالبات قيد النظر (ر.س)',sarHot?fmt(sarHot):'—'],['مفتوحة أخرى / منتهية',cnt[1]+' / '+cnt[2]]],
      note:'الترتيب: القضايا قيد النظر أول، ثم المفتوحة الأخرى، ثم المنتهية. «ملخص المطالبة» مختصر آليًا من «موضوع النزاع» و«المطالبات» في سجل القضية، والنص الكامل باقٍ في السجل.'}}

  /* شكل «من المستقبل» الفضي لتقرير القضايا: الشعار يسار، علامة مائية، وفواصل المجموعات */
  const UXR_FX_CSS=`
.uxr.fx{--nv:#1f2a44;--gd:#8d97ad;--ag1:#f4f6fa;--ag2:#e3e8f0;--ag3:#c6cedb;--acc:#3d5a80}
.uxr.fx .uxr-h{flex-direction:row-reverse;border-bottom:0;padding:16px 20px;margin:0 0 14px;border-radius:16px;background:linear-gradient(120deg,#ffffff 0%,var(--ag1) 38%,var(--ag2) 72%,#d5dce7 100%);box-shadow:inset 0 0 0 1px #d9dfe9}
.uxr.fx .uxr-h::after{left:20px;right:20px;bottom:-1px;width:auto;height:2px;background:linear-gradient(90deg,transparent,#9aa6bb 20%,#4e6488 50%,#9aa6bb 80%,transparent)}
.uxr.fx .uxr-brand{flex-direction:row-reverse}.uxr.fx .uxr-brand div{border-inline-start:0;border-inline-end:1px solid #cfd6e2;padding-inline-start:0;padding-inline-end:12px;text-align:left}
.uxr.fx .uxr-title{text-align:right}.uxr.fx .uxr-title span{background:linear-gradient(90deg,#4e6488,#8d97ad);letter-spacing:.06em}
.uxr.fx .uxr-title h1{color:#1f2a44}
.uxr.fx .uxr-h.mini{padding:8px 14px;margin-bottom:10px}
.uxr.fx .fxwm{position:absolute;left:50%;top:54%;width:62%;transform:translate(-50%,-50%) rotate(-24deg);opacity:.055;pointer-events:none;z-index:0}
.uxr.fx .fxwm-t{position:absolute;left:0;right:0;bottom:46px;text-align:center;font:700 54px/1 "Noto Kufi Arabic",sans-serif;color:#1f2a44;opacity:.035;letter-spacing:.3em;pointer-events:none;z-index:0}
.uxr.fx>*:not(.fxwm):not(.fxwm-t){position:relative;z-index:1}
.uxr.fx .uxr-meta{border-color:#dde2eb}.uxr.fx .uxr-meta div{background:linear-gradient(180deg,#fbfcfe,#f1f4f8)}
.uxr.fx .uxr-kpis div{border:1px solid #dde2eb;border-top:0;border-radius:12px;background:linear-gradient(160deg,#ffffff,#eef1f6);position:relative;overflow:hidden}
.uxr.fx .uxr-kpis div::before{content:"";position:absolute;top:0;right:0;left:0;height:3px;background:linear-gradient(90deg,#c6cedb,#4e6488)}
.uxr.fx .uxr-kpis div:nth-child(2)::before{background:linear-gradient(90deg,#f0c27a,#d9822b)}
.uxr.fx .uxr-kpis div:nth-child(2) b{color:#b4621b}
.uxr.fx .uxr-kpis b{color:#1f2a44}
.uxr.fx .uxr-note{background:linear-gradient(90deg,#f4f6fa,#fbfcfe);border-inline-start-color:#8d97ad;color:#3a4458}
.uxr.fx .uxr-t thead th,.uxr.fx .uxr-t th{background:linear-gradient(180deg,#34425f,#1f2a44)!important;color:#fff!important;font-weight:600!important;letter-spacing:0}
.uxr.fx .uxr-t td{color:#1b2033}
.uxr.fx .uxr-t td.n{color:#1b2033;font-weight:600}
.uxr.fx .uxr-t tr.fxg td{padding:9px 10px 7px;background:none!important;border-bottom:0}
.uxr.fx .fxg-b{display:flex;align-items:center;gap:10px;font:700 12px/1.4 "Noto Kufi Arabic",sans-serif;color:#1f2a44}
.uxr.fx .fxg-b i{display:inline-block;width:10px;height:10px;border-radius:50%;background:#8d97ad;box-shadow:0 0 0 3px #e3e8f0}
.uxr.fx .fxg-b em{font-style:normal;font-size:10.5px;font-weight:600;color:#5a6178;background:#eef1f6;border:1px solid #dde2eb;border-radius:99px;padding:0 9px}
.uxr.fx .fxg-b::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,transparent,#c6cedb)}
.uxr.fx tr.fxg.hot .fxg-b i{background:#d9822b;box-shadow:0 0 0 3px #fbe6cc}
.uxr.fx tr.fxg.hot .fxg-b{color:#9a4f12}
.uxr.fx tr.fxg.done .fxg-b{color:#5a6178}
.uxr.fx .uxr-t tbody tr.hot td{background:#fffaf3}
.uxr.fx .uxr-t tbody tr.hot:nth-child(even) td{background:#fdf3e6}
.uxr.fx .uxr-t tbody tr.hot td:first-child{box-shadow:inset -3px 0 0 #d9822b}
.uxr.fx .uxr-t tbody tr.done td{color:#4a5166}
.uxr.fx .fxs{display:inline-block;white-space:nowrap;font-size:10px;font-weight:700;padding:1px 9px;border-radius:99px;background:#eef1f6;border:1px solid #dde2eb;color:#3a4458}
.uxr.fx tr.hot .fxs{background:#fde9d2;border-color:#f2c48c;color:#9a4f12}
.uxr.fx .fxc{display:block;min-width:180px;font-weight:500;color:#1f2a44;line-height:1.55}
.uxr.fx .uxr-t tfoot td{background:linear-gradient(90deg,#eef1f6,#e3e8f0);border-top:2px solid #4e6488}
.uxr.fx .uxr-f{border-top:0;background:none;position:relative}
.uxr.fx .uxr-f::before{content:"";position:absolute;top:0;left:0;right:0;height:1px;background:linear-gradient(90deg,transparent,#9aa6bb,transparent)}
.uxr.fx .uxr-pg{color:#4e6488}
@media print{.print-sheet.uxr.fx .fxwm{position:fixed}}
`;
  /* حماية تصدير PDF: html2canvas يرسم كل خلفية متدرجة على لوحة بمقاس العنصر، وإذا كان المقاس كسرًا أقل من بكسل
     (خط رفيع، أو تكبير الشاشة في المتصفح) تصير اللوحة 0 ويطيح التصدير كله بخطأ createPattern.
     هنا نرسم بدلها نقش شفاف بحجم بكسل؛ الفرق ما يُرى والتقرير يكمل. */
  function safeCanvasPattern(P,doc){
    if(!P||typeof P.createPattern!=='function'||P.createPattern.uxSafe)return false;
    const orig=P.createPattern;
    const f=function(img,rep){
      if(img&&typeof img.width==='number'&&(img.width<1||img.height<1)){
        const c=(doc||(typeof document!=='undefined'?document:null))?.createElement('canvas');
        if(!c)return null;c.width=1;c.height=1;return orig.call(this,c,rep)}
      return orig.call(this,img,rep)};
    f.uxSafe=true;P.createPattern=f;return true}
  try{if(root.CanvasRenderingContext2D)safeCanvasPattern(root.CanvasRenderingContext2D.prototype)}catch(e){}
  root.caseClaimBrief=caseClaimBrief;root.caseGroupOf=caseGroupOf;root.uxCasesReport=uxCasesReport;root.UXR_FX_CSS=UXR_FX_CSS;
  if(typeof module!=='undefined'&&module.exports)module.exports={caseClaimBrief,caseGroupOf,claimItems,safeCanvasPattern};
})(typeof window!=='undefined'?window:globalThis);
