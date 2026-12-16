/* إضافات «من المستقبل» — تُحمَّل في البرنامج (index.html) والمعاينة
   1) شاشة «ماذا يحتاج اهتمامي اليوم؟»
   2) الفلوس باختصار: المديونية، المدفوع، المتبقي، المخالفات، المطالبات ضد الشركة
   3) زر تقرير سريع
   4) حالة حقيقية للموظفين الرقميين بدل «يعمل الآن» الثابتة */
(function(){
  'use strict';
  const num=v=>Number(v)||0;
  const sum=(rows,k)=>rows.reduce((s,r)=>s+num(r[k]),0);
  const hhmm=d=>d.toLocaleTimeString('ar-SA-u-nu-latn',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Riyadh'});
  const safe=(f,d)=>{try{return f()}catch(e){console.warn('future-additions',e);return d}};
  const el=(t,p,...k)=>h(t,p,...k);

  /* ---------- 1) ماذا يحتاج اهتمامي اليوم؟ ---------- */
  function todayItems(){
    const m=uxMorning();const all=uxAlerts().list.filter(a=>!UX.dismissed?.has?.(a.id));
    const seen=new Set();const L={late:[],today:[],week:[]};
    const push=(lv,it)=>{if(seen.has(it.id))return;seen.add(it.id);L[lv].push(it)};
    for(const a of all.filter(a=>a.sev==='warn'))push('late',{id:a.id,t:a.title,s:a.sub,d:a.due,mod:a.mod,go:()=>uxDrawer({title:a.title,record:{mod:a.mod,r:a.r}})});
    for(const r of m.hs)push('today',{id:'h:'+r.id,t:'جلسة'+(r.time?' الساعة '+r.time:''),s:safe(()=>titleOf('cases',rec('cases',r.caseId)),'')||r.court||'',mod:'hearings',go:()=>uxDrawer({title:'جلسة اليوم',record:{mod:'hearings',r}})});
    for(const a of all.filter(a=>a.sev==='alert'&&a.days===0&&a.kind!=='h_soon'))push('today',{id:a.id,t:a.title,s:a.sub,d:a.due,mod:a.mod,go:()=>uxDrawer({title:a.title,record:{mod:a.mod,r:a.r}})});
    for(const a of all.filter(a=>a.sev==='alert'&&a.days!=null&&a.days>0&&a.days<=7&&a.kind!=='h_soon').sort((a,b)=>a.days-b.days))push('week',{id:a.id,t:a.title,s:a.sub,d:a.due,days:a.days,mod:a.mod,go:()=>uxDrawer({title:a.title,record:{mod:a.mod,r:a.r}})});
    return L}
  function lane(key,title,emoji,items,empty){
    const shown=items.slice(0,4);
    return el('div',{class:'fx-lane fx-'+key},
      el('div',{class:'fx-lane-h'},el('span',{class:'fx-lane-e'},emoji),el('b',null,title),el('span',{class:'fx-lane-n'},String(items.length))),
      shown.length?el('div',{class:'fx-lane-list'},shown.map((it,i)=>el('button',{type:'button',class:'fx-item',style:'--i:'+i,onclick:it.go},
        el('span',{class:'fx-item-dot'}),
        el('span',{class:'fx-item-t'},el('b',null,it.t),it.s?el('small',null,it.s):null),
        it.days!=null?el('span',{class:'fx-item-d'},(it.days===1?'بعد يوم':it.days===2?'بعد يومين':'بعد '+it.days+' أيام')):it.d?el('span',{class:'fx-item-d'},safe(()=>fmtDate(it.d,false),'')):null))):el('div',{class:'fx-lane-empty'},empty),
      items.length>4?el('a',{href:'#alerts',class:'fx-more'},'عرض الكل ('+items.length+')'):null)}
  function todayPanel(){
    const L=todayItems();const n=L.late.length+L.today.length+L.week.length;
    const line=n?`عندك ${L.late.length} متأخر، و${L.today.length} اليوم، و${L.week.length} خلال الأسبوع.`:'ما عندك شي عاجل اليوم. يومك هادي.';
    return el('section',{class:'fx-today fx-panel','aria-label':'ماذا يحتاج اهتمامي اليوم؟'},
      el('div',{class:'fx-panel-h'},
        el('div',null,el('div',{class:'fx-kick'},el('i',{class:'fx-pulse'}),'شاشة اليوم'),el('h2',null,'ماذا يحتاج اهتمامي اليوم؟'),el('p',{class:'fx-sub'},line+' مرتّبة حسب الأهمية، اضغط أي بند يفتح لك سجلّه.')),
        quickBtn('fx-qr-inline')),
      el('div',{class:'fx-lanes'},
        lane('late','متأخر — تصرّف الآن','🔴',L.late,'✓ ما فيه شي متأخر'),
        lane('today','اليوم','🟠',L.today,'✓ ما فيه شي اليوم'),
        lane('week','خلال 7 أيام','🟡',L.week,'✓ الأسبوع فاضي')))}

  /* ---------- 2) مسار الفلوس ---------- */
  function moneyPanel(){
    const cs=statRecs('cases');const own=cs.filter(r=>r.side!=='مدعى عليها');
    const ex=statRecs('executions').filter(r=>r.status!=='ملغى');
    const S=[
      {k:'claim',e:'📄',t:'المطالبة',sub:'اللي طالبت فيه الشركة في القضايا',rows:own.filter(r=>num(r.claimAmount)>0),f:'claimAmount',mod:'cases',src:'من حقل «قيمة المطالبة» في القضايا اللي الشركة مدعية فيها'},
      {k:'judg',e:'⚖️',t:'الحكم',sub:'اللي حكمت به المحكمة',rows:own.filter(r=>num(r.awarded)>0),f:'awarded',mod:'cases',src:'من حقل «المبلغ المحكوم به» في القضايا'},
      {k:'exec',e:'🏛️',t:'التنفيذ',sub:'المرفوع في طلبات التنفيذ',rows:ex.filter(r=>num(r.claimAmount)>0),f:'claimAmount',mod:'executions',src:'من حقل «مبلغ المطالبة» في طلبات التنفيذ'},
      {k:'coll',e:'💰',t:'التحصيل',sub:'اللي انسدد فعلًا',rows:ex.filter(r=>num(r.paid)>0),f:'paid',mod:'executions',src:'من حقل «المسدد» في طلبات التنفيذ'}];
    const against=cs.filter(r=>r.side==='مدعى عليها'&&num(r.claimAmount)>0);
    const remain=sum(ex,'remaining');
    return el('section',{class:'fx-money fx-panel','aria-label':'مسار الفلوس'},
      el('div',{class:'fx-panel-h'},el('div',null,el('div',{class:'fx-kick'},'مسار الفلوس'),el('h2',null,'كل مرحلة لحالها'),el('p',{class:'fx-sub'},'الأرقام ما تنجمع مع بعض: كل مرحلة محسوبة من مصدرها، واضغط أي بطاقة تشوف السجلات اللي طلع منها الرقم.'))),
      el('div',{class:'fx-flow'},S.map((s,i)=>{const v=sum(s.rows,s.f);
        return el('button',{type:'button',class:'fx-stage fx-'+s.k,style:'--i:'+i,onclick:()=>uxOpenMod(s.mod,s.rows,s.t+' — '+s.sub)},
          el('div',{class:'fx-stage-top'},el('span',{class:'fx-stage-e'},s.e),el('span',{class:'fx-stage-step'},'المرحلة '+(i+1))),
          el('b',{class:'fx-stage-t'},s.t),
          el('div',{class:'fx-stage-v'},s.rows.length?uxMoney(v):'—',s.rows.length?el('small',null,' ر.س'):null),
          el('small',{class:'fx-stage-sub'},s.sub),
          el('div',{class:'fx-src'},el('span',null,'🔎 المصدر: '),s.rows.length?s.src+' ('+s.rows.length+' '+(s.mod==='cases'?'قضية':'طلب')+')':'ما فيه أرقام مسجلة'))})),
      el('div',{class:'fx-money-foot'},
        el('span',null,'⏳ المتبقي للتحصيل: ',el('b',null,uxMoney(remain)+' ر.س'),' — من حقل «المتبقي»'),
        against.length?el('span',null,'🛡️ مطالبات ضد الشركة (منفصلة): ',el('b',null,uxMoney(sum(against,'claimAmount'))+' ر.س'),' في '+against.length+' قضية'):null))}

  /* ---------- 2ب) الفلوس باختصار (معاينة أولًا) ---------- */
  const PV=true; // approved by Ahmad 2026-12-16: 3-card layout is default
  function finPanel(){
    const ex=statRecs('executions').filter(r=>r.status!=='ملغى');
    const exR=ex.filter(r=>num(r.claimAmount)>0),paidR=ex.filter(r=>num(r.paid)>0),remR=ex.filter(r=>num(r.remaining)>0);
    const filed=sum(exR,'claimAmount'),paid=sum(paidR,'paid'),remain=sum(remR,'remaining');
    const pct=filed>0?Math.min(100,Math.round(paid/filed*100)):0;
    const fullR=ex.filter(r=>num(r.paid)>0&&num(r.remaining)<=0),partR=ex.filter(r=>num(r.paid)>0&&num(r.remaining)>0),noneR=ex.filter(r=>num(r.paid)<=0&&num(r.remaining)>0);
    const SP=[
      {k:'full',e:'✅',t:'مدفوعة كامل',rows:fullR,v:sum(fullR,'paid'),vl:'المدفوع'},
      {k:'part',e:'🟡',t:'مدفوع جزء منها',rows:partR,v:sum(partR,'remaining'),vl:'المتبقي',x:'المدفوع '+uxMoney(sum(partR,'paid'))},
      {k:'none',e:'🔴',t:'ما اندفع منها شي',rows:noneR,v:sum(noneR,'remaining'),vl:'المتبقي'}];
    const vu=safe(()=>mrecs('v_unpaid'),[]);
    const vDue=vu.filter(r=>safe(()=>{const n=violNext(r);return!!n&&daysUntil(n.g)<=7},false));
    const ag=statRecs('cases').filter(r=>r.side==='مدعى عليها'&&isOpen('cases',r));
    const agAmt=sum(ag,'claimAmount');
    const T=[
      {k:'exec',e:'🏛️',t:'المديونية',v:filed,n:exR.length+' طلب',go:()=>uxOpenMod('executions',exR,'المديونية')},
      {k:'coll',e:'💰',t:'المدفوع',v:paid,n:PV?uxMoney(sum(fullR,'paid'))+' كامل + '+uxMoney(sum(partR,'paid'))+' جزء · '+pct+'% من المديونية':paidR.length+' طلب ('+fullR.length+' كامل + '+partR.length+' جزء) · '+pct+'% من المديونية',ring:pct,go:()=>uxOpenMod('executions',paidR,'المدفوع')},
      {k:'rem',e:'⏳',t:'المتبقي',v:remain,n:PV?uxMoney(sum(noneR,'remaining'))+' ما اندفع شي + '+uxMoney(sum(partR,'remaining'))+' باقي الجزء':remR.length+' طلب ('+partR.length+' جزء + '+noneR.length+' ما اندفع شي)',go:()=>uxOpenMod('executions',remR,'المتبقي')},
      {k:'viol',e:'🚨',t:'مخالفات غير مسددة',v:sum(vu,'amount'),n:vu.length+' مخالفة'+(vDue.length?' · '+vDue.length+' مهلتها قريبة أو فاتت':''),hot:vDue.length>0,go:()=>uxOpenMod('violations',vu,'مخالفات غير مسددة')},
      {k:'ag',e:'🛡️',t:'مطالبات ضد الشركة',v:agAmt,n:ag.length+' قضية مفتوحة',go:()=>uxOpenMod('cases',ag,'مطالبات ضد الشركة — المفتوحة')}];
    return el('section',{class:'fx-fin fx-panel','aria-label':'الفلوس باختصار'},
      el('div',{class:'fx-panel-h'},el('div',null,el('div',{class:'fx-kick'},'💼 الفلوس باختصار'),el('h2',null,'وين واقفة فلوس الشركة'),el('p',{class:'fx-sub'},'اضغط أي بطاقة تشوف السجلات اللي طلع منها الرقم.'))),
      el('div',{class:'fx-fin-bar',title:'المدفوع '+pct+'%'},
        el('div',{class:'fx-fin-bar-in',style:'--p:'+pct+'%'}),
        el('div',{class:'fx-fin-bar-l'},el('span',null,'💰 المدفوع ',el('b',null,pct+'%')),el('span',null,'⏳ المتبقي ',el('b',null,(100-pct)+'%')))),
      PV?el('div',{class:'fx-fin3'},[
        {k:'exec',e:'🏛️',t:'المديونية',v:filed,rows:exR,sub:[]},
        {k:'coll',e:'💰',t:'المدفوع',v:paid,rows:paidR,ring:pct,sub:[['✅','مدفوعة كامل',sum(fullR,'paid'),fullR],['🟡','مدفوع جزء منها',sum(partR,'paid'),partR]]},
        {k:'rem',e:'⏳',t:'المتبقي',v:remain,rows:remR,sub:[['🔴','ما اندفع منها شي',sum(noneR,'remaining'),noneR],['🟡','باقي المدفوع جزء منها',sum(partR,'remaining'),partR]]}
      ].map((c,i)=>el('div',{class:'fx-big fx-big-'+c.k,style:'--i:'+i},
        el('button',{type:'button',class:'fx-big-head',onclick:()=>uxOpenMod('executions',c.rows,c.t)},
          el('span',{class:'fx-big-e'},c.e),el('b',{class:'fx-big-t'},c.t),c.ring!=null?el('span',{class:'fx-ring',style:'--p:'+c.ring},el('i',null,c.ring+'%')):null,
          el('div',{class:'fx-big-v'},uxMoney(c.v),el('small',null,' ر.س')),
          el('small',{class:'fx-big-n'},uxN(c.rows.length)+' طلب')),
        c.sub.length?el('div',{class:'fx-big-sub'},c.sub.map(([e,t,v,rs])=>el('button',{type:'button',onclick:()=>uxOpenMod('executions',rs,t)},el('span',null,e+' '+t),el('b',null,uxMoney(v)),el('small',null,uxN(rs.length)+' طلب')))):el('div',{class:'fx-big-sub fx-big-note'},'كل المبالغ المطلوبة في طلبات التنفيذ')))):null,
      PV?el('div',{class:'fx-fin-grid fx-fin-grid2'},T.filter(s=>s.k==='viol'||s.k==='ag').map((s,i)=>el('button',{type:'button',class:'fx-fin-t fx-fin-'+s.k+(s.hot?' fx-hot':''),style:'--i:'+i,onclick:s.go},
        el('div',{class:'fx-fin-top'},el('span',{class:'fx-stage-e'},s.e)),
        el('b',{class:'fx-fin-l'},s.t),
        el('div',{class:'fx-fin-v'},uxMoney(s.v),el('small',null,' ر.س')),
        el('small',{class:'fx-fin-n'},s.n)))):null,
      PV?null:el('div',{class:'fx-fin-split'},SP.map((p,i)=>el('button',{type:'button',class:'fx-split fx-split-'+p.k,style:'--i:'+i,onclick:()=>uxOpenMod('executions',p.rows,'طلبات '+p.t)},
        el('span',{class:'fx-split-e'},p.e),
        el('span',{class:'fx-split-t'},el('b',null,uxN(p.rows.length)+' طلب'),el('small',null,p.t)),
        el('span',{class:'fx-split-v'},el('small',null,p.vl),el('b',null,uxMoney(p.v)),p.x?el('small',null,p.x):null)))),
      PV?null:el('div',{class:'fx-fin-grid'},T.map((s,i)=>el('button',{type:'button',class:'fx-fin-t fx-fin-'+s.k+(s.hot?' fx-hot':''),style:'--i:'+i,onclick:s.go},
        el('div',{class:'fx-fin-top'},el('span',{class:'fx-stage-e'},s.e),s.ring!=null?el('span',{class:'fx-ring',style:'--p:'+s.ring},el('i',null,s.ring+'%')):null),
        el('b',{class:'fx-fin-l'},s.t),
        el('div',{class:'fx-fin-v'},uxMoney(s.v),el('small',null,' ر.س')),
        el('small',{class:'fx-fin-n'},s.n)))))}
  function trimKpis(){
    const k=document.querySelector('.ux-home .ux-kpis');if(!k)return;
    k.classList.add('fx-kpi4');
    k.querySelectorAll('.ux-kpi-l').forEach(l=>{if(/المتبقي للتحصيل|مخالفات غير مسددة/.test(l.textContent)){const c=l.closest('.ux-kpis > *');if(c)c.style.display='none'}})}

  /* ---------- 3) زر تقرير سريع ---------- */
  const QR=[['_deadlines','📅','المواعيد والمهل'],['_risk','⚠️','المخاطر'],['executions','💰','طلبات التنفيذ والتحصيل'],['cases','⚖️','القضايا']];
  function openReport(type){location.hash='reports';let n=0;const t=setInterval(()=>{const s=document.querySelector('select[aria-label="نوع التقرير"]');if(s||++n>40){clearInterval(t);if(s){s.value=type;s.dispatchEvent(new Event('change',{bubbles:true}));s.dispatchEvent(new Event('input',{bubbles:true}));s.closest('.ux-page,main,section')?.scrollIntoView({behavior:'smooth'});if(typeof toast==='function')toast('التقرير جاهز — اضغط طباعة أو PDF',2500)}}},120)}
  function quickMenu(anchor){document.querySelector('.fx-qr-menu')?.remove();
    const m=el('div',{class:'fx-qr-menu',role:'menu'},el('div',{class:'fx-qr-h'},'📄 تقرير بضغطة وحدة'),QR.map(([k,e,t])=>el('button',{type:'button',role:'menuitem',onclick:()=>{m.remove();openReport(k)}},el('span',null,e),t)));
    document.body.append(m);const r=anchor.getBoundingClientRect();m.style.top=Math.min(innerHeight-m.offsetHeight-12,r.bottom+8)+'px';m.style.left=Math.max(12,r.left)+'px';
    setTimeout(()=>addEventListener('click',function c(e){if(!m.contains(e.target)){m.remove();removeEventListener('click',c)}}),0)}
  function quickBtn(cls){const b=el('button',{type:'button',class:'fx-qr '+(cls||''),onclick:e=>{e.stopPropagation();quickMenu(b)}},el('span',null,'📄'),'تقرير سريع');return b}

  /* ---------- 4) حالة الموظفين الرقميين ---------- */
  const CHECK={'مساعد الصباح':()=>{const m=uxMorning();return statRecs('hearings').length+statRecs('cases').length},
    'مساعد التحصيل':()=>{uxCollectList();return statRecs('executions').length},
    'مساعد جودة البيانات':()=>{uxQualityChecks();return Object.keys(MODS).reduce((s,k)=>s+safe(()=>statRecs(k).length,0),0)}};
  function empStatus(root){
    for(const st of root.querySelectorAll('.ux-emp-st:not([data-fx])')){
      if(!/يعمل الآن/.test(st.textContent))continue;
      const card=st.closest('.ux-emp');const name=card?.querySelector('.ux-emp-t b')?.textContent?.trim()||'';
      const f=CHECK[name];const t0=performance.now();let ok=true,n=0,err='';
      try{n=f?f():0}catch(e){ok=false;err=e.message||'خطأ'}
      const ms=Math.max(1,Math.round(performance.now()-t0));
      st.dataset.fx='1';st.classList.add(ok?'fx-ok':'fx-bad');
      st.replaceChildren(el('i'),ok?(f?`✓ اشتغل فعلًا الساعة ${hhmm(new Date())} · فحص ${uxN(n)} سجل في ${ms} م.ث`:`✓ جاهز · تم التحقق الساعة ${hhmm(new Date())}`):`⚠ توقف: ${err}`);
      if(!ok)card?.classList.add('off')}
    /* بطاقات صفحة «فريق تمكين» الحالية */
    for(const card of root.querySelectorAll('.ai-emp')){
      const em=card.querySelector('em');if(!em||em.querySelector('.fx-run'))continue;
      const name=card.querySelector('b')?.textContent?.trim()||'';const txt=em.textContent.trim();
      if(txt==='أعطه مهمة'||txt==='يعمل تلقائيًا')continue;
      const f=CHECK[name];const t0=performance.now();let ok=true,err='';
      if(f){try{f()}catch(e){ok=false;err=e.message||'خطأ'}}
      const ms=Math.max(1,Math.round(performance.now()-t0));
      em.append(el('span',{class:'fx-run '+(ok?'fx-ok':'fx-bad')},ok?`✓ اشتغل فعلًا ${hhmm(new Date())}`:`⚠ توقف: ${err}`))}}

  /* ---------- التركيب ---------- */
  let busy=false;
  function mount(){if(busy)return;busy=true;try{
    const home=document.querySelector('.ux-home');
    if(home&&!home.querySelector('.fx-today')&&home.querySelector('.ux-hero')){
      const hero=home.querySelector('.ux-hero');const t=safe(todayPanel,null),m=safe(finPanel,null);
      if(t)hero.after(t);if(m)(t||hero).after(m)}
    safe(trimKpis,null);
    empStatus(document);
    document.querySelectorAll('.fx-qr-float').forEach(b=>b.remove()); /* زر واحد فقط: اللي داخل شاشة اليوم */
  }finally{busy=false}}
  let raf=0;const kick=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;mount()})};
  addEventListener('DOMContentLoaded',()=>{new MutationObserver(kick).observe(document.body,{childList:true,subtree:true});kick()});
})();
