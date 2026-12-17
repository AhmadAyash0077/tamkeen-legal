/* عداد السندات: سند نافذ الإلكتروني يبقى 7 أيام من تاريخه، إذا ما انوقّع ينتهي ويلزم سند جديد.
   يظهر في الرئيسية تحت «ماذا يحتاج اهتمامي اليوم؟» لملفات الجملة اللي سندها ما انوقّع. */
(function(){
  'use strict';
  const DAYS=7,KEEP=14;/* يبقى السند المنتهي ظاهر أسبوعين بعد انتهائه ثم يختفي */
  const safe=(f,d)=>{try{return f()}catch(e){console.warn('bond-countdown',e);return d}};
  const addDays=(iso,n)=>{const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
  const bondWord=n=>n===1?'سند واحد':n===2?'سندين':n<=10?n+' سندات':n+' سند';
  const dayWord=n=>n===1?'يوم':n===2?'يومين':n<=10?n+' أيام':n+' يوم';

  function items(){
    return recs('contracts').filter(c=>{
      if(!c||c.deleted||!uxIsWhole(c)||c.status==='ساري')return false;
      if(c.stages&&c.stages.bondSignedAt)return false;
      const t=String(c.bond_type||'');if(!/إلكتروني|نافذ/.test(t))return false;
      const g=dateG(c.bond_date);if(!g)return false;
      const left=daysUntil(addDays(g,DAYS));return left>=-KEEP&&left<=DAYS;
    }).map(c=>{const g=dateG(c.bond_date),exp=addDays(g,DAYS),left=daysUntil(exp);return{c,g,exp,left}}).sort((a,b)=>a.left-b.left)}

  function card(x,i){
    const {c,exp,left}=x;const gone=left<0;
    const lv=gone?'gone':left<=1?'hot':left<=3?'warn':'ok';
    const used=gone?DAYS:Math.min(DAYS,Math.max(0,DAYS-left));
    const pct=Math.round(used/DAYS*100);
    const big=gone?'⛔':String(left);
    const unit=gone?'انتهى':left===0?'آخر يوم':left===1?'يوم باقي':left===2?'يومين باقية':'أيام باقية';
    const line=gone?'انتهى من '+dayWord(-left)+' — سوّ سند جديد':left===0?'ينتهي اليوم — وقّعه الحين':'ينتهي '+safe(()=>fmtG(exp),exp);
    return h('button',{type:'button',class:'bcd-card bcd-'+lv,style:'--i:'+i,title:'افتح ملف '+(c.trade_name||''),onclick:()=>{location.hash='contracts-'+c.id}},
      h('span',{class:'bcd-ring',style:'--p:'+pct},h('b',null,big),h('small',null,unit)),
      h('span',{class:'bcd-txt'},
        h('b',null,c.trade_name||'بدون اسم'),
        h('small',null,(c.bond_amount?safe(()=>uxMoney(Number(c.bond_amount)),c.bond_amount)+' ر.س · ':'')+'بتاريخ '+safe(()=>fmtG(x.g),x.g)),
        h('em',null,line)),
      h('span',{class:'bcd-go'},'←'))}

  function panel(){
    const L=items();const hot=L.filter(x=>x.left>=0&&x.left<=1).length,gone=L.filter(x=>x.left<0).length;
    const sub=!L.length?'✓ ما فيه سند ينتظر التوقيع':
      `${bondWord(L.length)} بانتظار التوقيع`+(hot?` · ${hot} ينتهي خلال يوم`:'')+(gone?` · ${gone} انتهى ويحتاج سند جديد`:'');
    return h('section',{class:'bcd fx-panel','aria-label':'عداد السندات'},
      h('div',{class:'bcd-h'},
        h('div',null,h('div',{class:'fx-kick'},h('i',{class:'fx-pulse'}),'⏳ عداد السندات'),
          h('h2',null,'سندات نافذ بانتظار التوقيع'),
          h('p',{class:'fx-sub'},sub+'. السند يبقى 7 أيام من تاريخه، إذا ما انوقّع ينتهي.'))),
      L.length?h('div',{class:'bcd-list'},L.slice(0,8).map(card)):null,
      L.length>8?h('a',{class:'fx-more',href:'#contracts~ct_whole'},'عرض الكل ('+L.length+')'):null)}

  function css(){if(document.getElementById('bcdCss'))return;document.head.append(h('style',{id:'bcdCss'},`
.bcd{margin-top:14px}
.bcd-h h2{margin:2px 0 2px}
.bcd-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:10px;margin-top:12px}
.bcd-card{--c:#6ee7c8;display:flex;align-items:center;gap:12px;text-align:start;padding:12px;border-radius:16px;cursor:pointer;color:inherit;font:inherit;
  background:linear-gradient(135deg,rgba(255,255,255,.05),rgba(255,255,255,.015));border:1px solid rgba(255,255,255,.08);border-inline-start:3px solid var(--c);
  animation:bcdIn .45s ease both;animation-delay:calc(var(--i)*60ms);transition:transform .15s,box-shadow .15s}
.bcd-card:hover{transform:translateY(-2px);box-shadow:0 8px 24px -10px var(--c)}
.bcd-warn{--c:#ffc46b}.bcd-hot{--c:#ff6b81}.bcd-gone{--c:#9aa3b2;opacity:.85}
.bcd-ring{--p:0;position:relative;flex:none;width:64px;height:64px;border-radius:50%;display:grid;place-content:center;text-align:center;line-height:1.05;background:rgba(127,127,127,.06)}
.bcd-ring::before{content:'';position:absolute;inset:0;border-radius:50%;background:conic-gradient(var(--c) calc(var(--p)*1%),rgba(127,127,127,.22) 0);-webkit-mask:radial-gradient(closest-side,transparent 80%,#000 83%);mask:radial-gradient(closest-side,transparent 80%,#000 83%)}
.bcd-ring b{font-size:22px;color:var(--c);font-variant-numeric:tabular-nums}
.bcd-ring small{font-size:9.5px;opacity:.8}
.bcd-hot .bcd-ring{animation:bcdPulse 1.6s ease-in-out infinite}
.bcd-txt{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1}
.bcd-txt b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bcd-txt small{opacity:.7;font-size:12px}
.bcd-txt em{font-style:normal;font-size:12.5px;color:var(--c);font-weight:600}
.bcd-go{opacity:.4;font-size:18px}
@keyframes bcdIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes bcdPulse{0%,100%{box-shadow:0 0 0 0 rgba(255,107,129,.45)}50%{box-shadow:0 0 0 8px rgba(255,107,129,0)}}
@media print{.bcd{display:none}}`))}

  let busy=false;
  function mount(){if(busy)return;busy=true;try{
    const home=document.querySelector('.ux-home');if(!home||home.querySelector('.bcd'))return;
    const anchor=home.querySelector('.fx-today');if(!anchor)return;
    if(typeof recs!=='function'||typeof uxIsWhole!=='function')return;
    css();const p=safe(panel,null);if(p)anchor.after(p);
  }finally{busy=false}}
  let raf=0;const kick=()=>{if(raf)return;raf=requestAnimationFrame(()=>{raf=0;mount()})};
  addEventListener('DOMContentLoaded',()=>{new MutationObserver(kick).observe(document.body,{childList:true,subtree:true});kick()});
})();
