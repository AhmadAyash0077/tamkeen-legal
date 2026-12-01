/* مركز الإنجاز: قائمة عمل موحدة للتحقيقات والتصديقات والملفات والمخالفات والقضايا
   والجلسات وتراضي والتنفيذ، مرتبة حسب الاستعجال، مع زر «الخطوة التالية» لكل سجل.
   كل نقرة تمر عبر writeDoc بفحص المراجعة (rev) وتُسجل في سجل التدقيق، ويمكن التراجع
   عنها خلال ثوانٍ. لا ينشئ سجلات ولا يحذفها. */
(function(root){
  'use strict';
  const Dep=(typeof module==='object'&&module.exports)?require('./departments.js'):root.LegalDepartments;
  const SECTIONS=[
    {mod:'investigations',label:'التحقيقات'},
    {mod:'attest',label:'التصديقات'},
    {mod:'contracts',label:'الملفات والعقود'},
    {mod:'violations',label:'المخالفات'},
    {mod:'cases',label:'القضايا'},
    {mod:'hearings',label:'الجلسات'},
    {mod:'taradi',label:'تراضي'},
    {mod:'executions',label:'التنفيذ'}
  ];
  // الانتقالات المسموح بها بنقرة واحدة. الحالة التي لها أكثر من نتيجة تعرض خيارًا لكل نتيجة.
  // الحالات التي تحتاج قرارًا تفصيليًا (مثل تجديد عقد ساري) بلا زر وتُفتح للمراجعة.
  const NEXT={
    investigations:{'مفتوح':['قيد التحقيق'],'قيد التحقيق':['مغلق']},
    attest:{'جديد':['مُقدَّم للغرفة'],'مُقدَّم للغرفة':['مُصدَّق','عليه ملاحظات'],'عليه ملاحظات':['مُقدَّم للغرفة'],'مُصدَّق':['مُسلَّم']},
    contracts:{'طلب':['إعداد'],'إعداد':['مراجعة'],'مراجعة':['تفاوض','اعتماد'],'تفاوض':['اعتماد'],'اعتماد':['توقيع'],'توقيع':['ساري']},
    violations:{'غير مسدد':['مسددة','قيد الاعتراض'],'قيد الاعتراض':['ملغاة','نهائية']},
    cases:{'قيد الإعداد':['قيد النظر'],'قيد النظر':['محجوزة للحكم'],'محجوزة للحكم':['صدر حكم'],'صدر حكم':['في التنفيذ','في الاستئناف','منتهية'],'في الاستئناف':['صدر حكم'],'في التنفيذ':['منتهية']},
    hearings:{'مجدولة':['منعقدة','مؤجلة'],'مؤجلة':['مجدولة']},
    taradi:{'مجدولة':['منعقدة','مؤجلة'],'مؤجلة':['مجدولة'],'منعقدة':['تم الصلح','تعذر الصلح']},
    executions:{'قيد التنفيذ':['تم الإمهال','منتهي'],'تم الإمهال':['قيد التنفيذ','منتهي']},
    requests:{'مقدم':['مسند'],'مسند':['قيد المعالجة'],'قيد المعالجة':['قيد المراجعة'],'معاد للاستكمال':['قيد المعالجة'],'قيد المراجعة':['بانتظار الاعتماد','معاد للاستكمال'],'بانتظار الاعتماد':['معتمد','معاد للاستكمال'],'معتمد':['مغلق']},
    consults:{'مسودة':['قيد المراجعة'],'قيد المراجعة':['معتمد']}
  };
  const statusOf=(r,st)=>String(r.status||'').trim()||(st&&st[0])||'';
  function nextSteps(mod,status){return(NEXT[mod]&&NEXT[mod][status])||[]}
  const RANK={late:0,soon:1};
  // يبني القائمة من السجلات المفتوحة فقط، ويرتب المتأخر ثم القريب ثم الأقدم تحديثًا.
  function buildQueue(sections,getRows,getMeta,today){
    const out=[];
    for(const s of sections){const meta=getMeta(s.mod);if(!meta)continue;
      for(const r of getRows(s.mod)||[]){if(!r||!Dep.isOpen(r,meta.closed))continue;
        const status=statusOf(r,meta.st);
        out.push({mod:s.mod,label:s.label,r,status,urgency:Dep.deadlineState(r,Dep.DEADLINES[s.mod],today),next:nextSteps(s.mod,status)})}}
    const k=x=>x.urgency in RANK?RANK[x.urgency]:2;
    return out.sort((a,b)=>k(a)-k(b)||String(a.r.updatedAt||'').localeCompare(String(b.r.updatedAt||'')));
  }
  function summarize(queue){const s={all:queue.length,late:0,soon:0,ready:0,by:{}};
    for(const x of queue){if(x.urgency==='late')s.late++;else if(x.urgency==='soon')s.soon++;if(x.next.length)s.ready++;s.by[x.mod]=(s.by[x.mod]||0)+1}return s}
  const core={SECTIONS,NEXT,statusOf,nextSteps,buildQueue,summarize};
  if(typeof module==='object'&&module.exports){module.exports=core;return}
  root.CommandCenter=core;

  /* ===== واجهة المتصفح ===== */
  if(typeof META==='object')META.command=['sparkles','#ff9f0a'];
  if(typeof UXS==='object'&&Array.isArray(UXS.navBase)){
    const g=UXS.navBase.find(x=>x.grp==='العمل اليومي');
    if(g&&!g.items.some(([k])=>k==='command'))g.items.unshift(['command','مركز الإنجاز'])}
  const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
  const visible=m=>!!MODS[m]&&canSee(m)&&!(typeof uxHidden==='function'&&uxHidden(m));
  const sections=()=>SECTIONS.filter(s=>visible(s.mod));
  const nameOf=(mod,r)=>{try{return titleOf(mod,r)}catch(e){return r.title||r.name||'سجل'}};
  const view={filter:'all',mod:'',q:''};
  const busy=new Set();

  async function advance(item,to,refresh){
    const key=item.mod+'/'+item.r.id;if(busy.has(key))return;busy.add(key);
    const from=item.status;
    try{
      const res=await writeDoc(item.mod,item.r.id,{status:to},item.r.rev);
      if(res.conflict){toast('عدّل شخص آخر هذا السجل الآن. افتحه وراجع التغيير قبل المتابعة');return}
      if(!res.ok)return;
      audit('مركز الإنجاز: '+from+' ← '+to,item.mod,item.r.id,nameOf(item.mod,item.r));
      const t=h('div',{class:'toast cc-toast',role:'status'},h('span',null,'«'+nameOf(item.mod,item.r)+'» أصبح: '+to),
        h('button',{type:'button',class:'btn sm',onclick:async()=>{t.remove();const u=await writeDoc(item.mod,item.r.id,{status:from},res.rev);
          if(u.ok){audit('مركز الإنجاز: تراجع إلى '+from,item.mod,item.r.id,nameOf(item.mod,item.r));toast('تم التراجع')}else if(u.conflict)toast('تغيّر السجل بعد النقرة؛ افتحه للتراجع يدويًا')}},'تراجع'));
      document.body.append(t);setTimeout(()=>t.remove(),6000);
    }finally{busy.delete(key);refresh()}
  }

  function viewCommand(){
    const el=h('div',{class:'cc-page'});
    const q=h('input',{type:'search',placeholder:'ابحث بالاسم أو الرقم…','aria-label':'بحث',value:view.q});
    q.oninput=()=>{view.q=q.value.trim();paint()};
    let queue=[];
    function paint(){
      const keep=document.activeElement===q;
      const sum=summarize(queue);const canAct=!S.readOnly&&S.canWrite!==false;
      const norm=s=>String(s||'').toLowerCase();
      const rows=queue.filter(x=>(!view.mod||x.mod===view.mod)&&(view.filter==='all'||(view.filter==='ready'?x.next.length:x.urgency===view.filter))
        &&(!view.q||norm(nameOf(x.mod,x.r)+' '+(x.r.caseNo||'')+' '+(x.r.ref_no||'')+' '+(x.r.number||'')).includes(norm(view.q))));
      const tab=(k,l,n,cls)=>h('button',{type:'button',class:'cc-tab'+(view.filter===k?' on':'')+(cls?' '+cls:''),'aria-pressed':String(view.filter===k),onclick:()=>{view.filter=k;paint()}},h('b',null,String(n)),h('span',null,l));
      const chips=h('div',{class:'cc-chips'},h('button',{type:'button',class:'cc-chip'+(!view.mod?' on':''),onclick:()=>{view.mod='';paint()}},'الكل'),
        ...sections().map(s=>h('button',{type:'button',class:'cc-chip'+(view.mod===s.mod?' on':''),onclick:()=>{view.mod=view.mod===s.mod?'':s.mod;paint()}},chip(s.mod,'sm'),s.label,h('em',null,String(sum.by[s.mod]||0)))));
      const list=rows.length?h('div',{class:'cc-list'},...rows.slice(0,300).map(x=>h('div',{class:'cc-row'+(x.urgency?' '+x.urgency:'')},
        h('a',{class:'cc-main',href:'#'+x.mod+'-'+x.r.id},chip(x.mod,'sm'),h('span',{class:'cc-t'},h('b',null,nameOf(x.mod,x.r)),h('small',null,x.label+' · '+x.status+(x.urgency==='late'?' · موعد فائت':x.urgency==='soon'?' · خلال 7 أيام':'')))),
        h('div',{class:'cc-act'},canAct&&x.next.length?x.next.map((to,i)=>h('button',{type:'button',class:'btn sm'+(i===0?' primary':''),title:'نقل الحالة إلى '+to,onclick:()=>advance(x,to,refresh)},to+' ←')):h('a',{class:'btn sm',href:'#'+x.mod+'-'+x.r.id},'فتح'))))
        ,rows.length>300?h('p',{class:'cc-more'},'يُعرض أول 300 سجل؛ استخدم البحث أو التصفية'):null)
        :h('div',{class:'ux-empty big'},h('b',null,queue.length?'لا شيء يطابق التصفية':'لا توجد أعمال مفتوحة 🎉'));
      el.replaceChildren(
        pageHead('مركز الإنجاز','كل الأعمال المفتوحة في مكان واحد، ونقرة واحدة تنقل السجل إلى خطوته التالية'),
        h('div',{class:'cc-tabs'},tab('all','كل المفتوح',sum.all),tab('late','متأخر',sum.late,'late'),tab('soon','خلال 7 أيام',sum.soon,'soon'),tab('ready','جاهز لخطوة تالية',sum.ready)),
        h('div',{class:'cc-tools'},q,chips),list,
        canAct?null:h('p',{class:'cc-more'},'صلاحيتك قراءة فقط؛ الأزرار مخفية'));
      if(keep){q.focus();try{q.setSelectionRange(q.value.length,q.value.length)}catch(e){}}
    }
    function refresh(){queue=buildQueue(sections(),m=>recs(m),m=>MODS[m],today());paint()}
    refresh();return{key:'command',el,refresh};
  }
  root.viewCommand=viewCommand;
  core.advance=advance;core.nameOf=nameOf;

  const _route=route;
  route=function(){
    const a=(location.hash.slice(1)||'home').split('-')[0].split('~')[0];
    if(a!=='command')return _route();
    if(typeof uxCloseDrawerNow==='function')uxCloseDrawerNow();
    S.dirty=false;const v=viewCommand();S.view=v;
    {const bb=$('#backBtn');if(bb)bb.hidden=false}
    $('#view').replaceChildren(v.el);window.scrollTo(0,0);renderNav();
  };
  const css=document.createElement('style');
  css.textContent=`.cc-tabs{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin:6px 0 14px}
.cc-tab{display:flex;flex-direction:column;align-items:center;gap:2px;padding:14px;border-radius:14px;border:1px solid var(--line,rgba(127,127,127,.2));background:var(--card,rgba(127,127,127,.08));color:inherit;cursor:pointer;font:inherit}
.cc-tab b{font-size:1.6rem}.cc-tab span{font-size:.8rem;opacity:.75}.cc-tab.on{outline:2px solid #ff9f0a;outline-offset:-2px}
.cc-tab.late b{color:#ff453a}.cc-tab.soon b{color:#ff9f0a}
.cc-tools{display:flex;flex-direction:column;gap:10px;margin-bottom:12px}.cc-tools input{width:100%;box-sizing:border-box}
.cc-chips{display:flex;flex-wrap:wrap;gap:6px}
.cc-chip{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border-radius:999px;border:1px solid var(--line,rgba(127,127,127,.2));background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:.85rem}
.cc-chip.on{background:rgba(255,159,10,.18);border-color:#ff9f0a}.cc-chip em{font-style:normal;opacity:.7}
.cc-list{display:flex;flex-direction:column;gap:8px}
.cc-row{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:var(--card,rgba(127,127,127,.08));border-inline-start:4px solid transparent;flex-wrap:wrap}
.cc-row.late{border-inline-start-color:#ff453a}.cc-row.soon{border-inline-start-color:#ff9f0a}
.cc-main{display:flex;align-items:center;gap:10px;flex:1 1 260px;min-width:0;text-decoration:none;color:inherit}
.cc-t{display:flex;flex-direction:column;min-width:0}.cc-t b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cc-t small{opacity:.7}
.cc-act{display:flex;gap:6px;flex-wrap:wrap}.cc-more{opacity:.7;font-size:.85rem;text-align:center}
.cc-toast{display:flex;align-items:center;gap:10px}`;
  document.head.append(css);
})(typeof window!=='undefined'?window:globalThis);
