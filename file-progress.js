/* ملفات الجملة الجديدة: وين واقف كل ملف.
   يظهر في الرئيسية لكل ملف جملة لسه ما صار «ساري»: المرحلة الحالية من الأربع وإيش الناقص بالضبط.
   يقرأ نفس منطق «مراحل الملف» (uxStages) اللي في صفحة العقد، فما فيه حساب ثاني يختلف عنه. */
(function(){
  'use strict';
  const safe=(f,d)=>{try{return f()}catch(e){console.warn('file-progress',e);return d}};
  const DONE=/^(ساري|مجدد|منته|مؤرشف|ملغ|مرفوض|مفسوخ)/;
  const NAMES=['','السند','الغرفة والتوقيع','العقد والكود','جاهز للاعتماد'];
  const ICONS=['','🧾','🏛️','✍️','✅'];
  const dayWord=n=>n<=0?'اليوم':n===1?'من يوم':n===2?'من يومين':n<=10?'من '+n+' أيام':'من '+n+' يوم';
  let filter=0;

  function missing(c,n){
    const st=c.stages||{};const m=[];
    if(n===1){
      if(!c.bond_type)m.push('نوع السند');
      if(!(typeof UXSG_NUM==='function'?UXSG_NUM(c.bond_amount):Number(c.bond_amount)))m.push('مبلغ السند');
      if(!c.bond_date)m.push('تاريخ السند');
      if(!m.length&&safe(()=>uxNeedsGuarantor(c),false))m.push('كفيل ضامن (المبلغ 150 ألف فأكثر)');
    }else if(n===2){
      if(!safe(()=>uxIsBondUpdate(c),false)&&!st.chamberAt)m.push('تصديق الغرفة');
      if(!(typeof uxBondSigned==='function'?uxBondSigned(c):st.bondSignedAt))m.push('توقيع السند');
    }else if(n===3){
      const sg=safe(()=>uxStages(c),{});
      if(!sg.hasSigned)m.push('رفع العقد الموقّع');
      if(!sg.code)m.push('كود العميل');
    }
    return m}

  function items(){
    return recs('contracts').filter(c=>c&&!c.deleted&&uxIsWhole(c)&&!DONE.test(String(c.status||''))).map(c=>{
      const sg=safe(()=>uxStages(c),null);if(!sg)return null;
      const cur=sg.list.find(s=>!s.ok);if(!cur)return null;
      const t=c.createdAt||c.created_at||'';const age=t?Math.max(0,Math.floor((Date.now()-new Date(t).getTime())/864e5)):null;
      return{c,n:cur.n,miss:missing(c,cur.n),age}}).filter(Boolean)
      .sort((a,b)=>b.n-a.n||(b.age||0)-(a.age||0))}

  function card(x,i){
    const {c,n,miss,age}=x;
    const steps=h('span',{class:'fp-steps'},[1,2,3,4].map(k=>h('i',{class:k<n?'ok':k===n?'cur':'',title:NAMES[k]},k<n?'✓':String(k))));
    const need=n===4?'كل شي مكتمل، باقي تعتمده «ساري»':'ينقص: '+(miss.length?miss.join('، '):NAMES[n]);
    return h('button',{type:'button',class:'fp-card fp-s'+n,style:'--i:'+i,title:'افتح ملف '+(c.trade_name||''),onclick:()=>{location.hash='contracts-'+c.id}},
      h('span',{class:'fp-ico'},ICONS[n]),
      h('span',{class:'fp-txt'},
        h('b',null,c.trade_name||'بدون اسم'),
        h('small',null,'المرحلة '+n+' من 4: '+NAMES[n]+(age!=null?' · أُنشئ '+dayWord(age):'')),
        steps,
        h('em',null,need)),
      h('span',{class:'fp-go'},'←'))}

  function panel(){
    const all=items();
    const box=h('section',{class:'fp fx-panel','aria-label':'ملفات الجملة الجديدة'});
    const slot=h('div',{class:'fp-bonds'});
    const draw=()=>{
      const L=filter?all.filter(x=>x.n===filter):all;
      const cnt=k=>all.filter(x=>x.n===k).length;
      const chips=h('div',{class:'fp-chips'},
        h('button',{type:'button',class:'fp-chip'+(filter?'':' on'),onclick:()=>{filter=0;draw()}},'الكل ',h('b',null,String(all.length))),
        [1,2,3,4].map(k=>h('button',{type:'button',class:'fp-chip fp-s'+k+(filter===k?' on':''),disabled:!cnt(k),onclick:()=>{filter=k;draw()}},ICONS[k]+' '+NAMES[k]+' ',h('b',null,String(cnt(k))))));
      const ready=cnt(4);
      const sub=!all.length?'✓ ما فيه ملف جملة جديد معلّق، كل الملفات سارية':
        (all.length===1?'ملف واحد':all.length===2?'ملفين':all.length+' ملفات')+' لسه ما صارت سارية'+(ready?' · '+ready+' جاهز تعتمده الحين':'');
      box.replaceChildren(
        h('div',{class:'fp-h'},h('div',null,h('div',{class:'fx-kick'},h('i',{class:'fx-pulse'}),'🗂️ ملفات الجملة الجديدة'),
          h('h2',null,'وين واقف كل ملف'),h('p',{class:'fx-sub'},sub))),
        slot,
        all.length?h('div',{class:'fp-sec'},'🗂️ كل الملفات حسب المرحلة'):null,
        all.length?chips:null,
        L.length?h('div',{class:'fp-list'},L.slice(0,9).map(card)):null,
        L.length>9?h('a',{class:'fx-more',href:'#contracts~ct_whole'},'عرض الكل ('+L.length+')'):null)};
    draw();return box}

  function css(){if(document.getElementById('fpCss'))return;document.head.append(h('style',{id:'fpCss'},`
.fp{margin-top:14px}
.fp-h h2{margin:2px 0 2px}
.fp-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.fp-chip{font:inherit;font-size:12.5px;color:inherit;cursor:pointer;padding:5px 11px;border-radius:999px;background:rgba(127,127,127,.08);border:1px solid rgba(127,127,127,.2);transition:background .15s}
.fp-chip b{font-variant-numeric:tabular-nums;margin-inline-start:2px}
.fp-chip.on{background:color-mix(in srgb,var(--c,#8eb9ef) 22%,transparent);border-color:var(--c,#8eb9ef)}
.fp-chip:disabled{opacity:.4;cursor:default}
.fp-s1{--c:#ffc46b}.fp-s2{--c:#8eb9ef}.fp-s3{--c:#c4a1ff}.fp-s4{--c:#6ee7c8}
.fp-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px;margin-top:12px}
.fp-card{display:flex;align-items:center;gap:12px;text-align:start;padding:12px;border-radius:16px;cursor:pointer;color:inherit;font:inherit;
  background:linear-gradient(135deg,rgba(255,255,255,.05),rgba(255,255,255,.015));border:1px solid rgba(255,255,255,.08);border-inline-start:3px solid var(--c);
  animation:fpIn .45s ease both;animation-delay:calc(var(--i)*55ms);transition:transform .15s,box-shadow .15s}
.fp-card:hover{transform:translateY(-2px);box-shadow:0 8px 24px -10px var(--c)}
.fp-ico{flex:none;width:46px;height:46px;border-radius:14px;display:grid;place-content:center;font-size:22px;background:color-mix(in srgb,var(--c) 14%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c) 35%,transparent)}
.fp-s4 .fp-ico{animation:fpGlow 2s ease-in-out infinite}
.fp-txt{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.fp-txt b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fp-txt small{opacity:.7;font-size:12px}
.fp-txt em{font-style:normal;font-size:12.5px;color:var(--c);font-weight:600}
.fp-steps{display:flex;align-items:center;gap:0;margin:2px 0}
.fp-steps i{font-style:normal;width:20px;height:20px;border-radius:50%;display:grid;place-content:center;font-size:10.5px;font-weight:700;background:rgba(127,127,127,.18);flex:none}
.fp-steps i+i{margin-inline-start:18px;position:relative}
.fp-steps i+i::before{content:'';position:absolute;inset-inline-end:100%;top:50%;width:18px;height:2px;background:rgba(127,127,127,.25)}
.fp-steps i.ok{background:#1f9d63;color:#fff}.fp-steps i.ok+i::before{background:#1f9d63}
.fp-steps i.cur{background:var(--c);color:#111;box-shadow:0 0 0 3px color-mix(in srgb,var(--c) 30%,transparent)}
.fp-go{opacity:.4;font-size:18px}
@keyframes fpIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes fpGlow{0%,100%{box-shadow:inset 0 0 0 1px var(--c),0 0 0 0 color-mix(in srgb,var(--c) 45%,transparent)}50%{box-shadow:inset 0 0 0 1px var(--c),0 0 0 7px transparent}}
.fp-bonds:empty{display:none}
.fp-bonds{margin-top:12px}
.fp .bcd{margin:0;padding:12px 14px;border-radius:16px;background:rgba(110,231,200,.04);border:1px dashed rgba(110,231,200,.28);box-shadow:none}
.fp .bcd .fx-kick{display:none}
.fp .bcd .bcd-h h2{font-size:15px;margin:0 0 2px}
.fp .bcd .fx-sub{margin:0}
.fp-sec{margin-top:16px;padding-top:12px;border-top:1px solid rgba(127,127,127,.18);font-size:14px;font-weight:700}
@media print{.fp{display:none}}`))}

  let busy=false;
  // عداد السندات يدخل داخل اللوحة نفسها: مكان واحد لكل ملفات الجملة الجديدة.
  function merge(home){const fp=home.querySelector('.fp'),b=home.querySelector('.bcd');if(!fp||!b)return;const slot=fp.querySelector('.fp-bonds');if(!slot||slot.contains(b))return;b.classList.remove('fx-panel');slot.append(b)}
  function mount(){if(busy)return;busy=true;try{
    const home=document.querySelector('.ux-home');if(!home)return;if(home.querySelector('.fp'))return merge(home);
    const anchor=home.querySelector('.bcd')||home.querySelector('.fx-today');if(!anchor)return;
    if(typeof recs!=='function'||typeof uxIsWhole!=='function'||typeof uxStages!=='function')return;
    css();const p=safe(panel,null);if(p){anchor.after(p);merge(home)}
  }finally{busy=false}}
  let raf=0;const kick=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;mount()})};
  addEventListener('DOMContentLoaded',()=>{new MutationObserver(kick).observe(document.body,{childList:true,subtree:true});kick()});
})();
