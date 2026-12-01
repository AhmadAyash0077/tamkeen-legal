/* الأقسام القانونية: شاشة موحدة تجمع كل أعمال الإدارة القانونية في مكان واحد.
   لا تنشئ بيانات جديدة؛ تقرأ السجلات المتاحة للمستخدم عبر recs() وتعرض لكل قسم
   عدد المفتوح والمتأخر والقريب، مع روابط للشاشات القائمة. الأقسام غير المغطاة
   تظهر صراحة كفجوات ولا تُعرض كأنها موجودة. */
(function(root){
  'use strict';
  const DEPARTMENTS=[
    {id:'intake',name:'الطلبات والاستشارات',desc:'استقبال طلبات الإدارات وإعداد الآراء والاستشارات القانونية',mods:['requests','consults']},
    {id:'litigation',name:'التقاضي والمنازعات',desc:'القضايا والجلسات والمذكرات وجلسات الصلح (تراضي)',mods:['cases','hearings','taradi']},
    {id:'collection',name:'التنفيذ والتحصيل',desc:'طلبات التنفيذ والسندات والضمانات ومطالبات الإفلاس',mods:['executions','bonds','bankrupt']},
    {id:'contracts',name:'العقود والتوثيق',desc:'صياغة العقود ومراجعتها وتجديدها وتصديقات الغرفة التجارية',mods:['contracts','attest']},
    {id:'compliance',name:'الامتثال والتراخيص والوكالات',desc:'المخالفات ومهل الاعتراض والسداد، والوكالات والتراخيص وانتهاؤها',mods:['violations','poa']},
    {id:'investigations',name:'التحقيقات الداخلية',desc:'التحقيق في المخالفات والبلاغات الداخلية',mods:['investigations']},
    {id:'external',name:'المحامون الخارجيون',desc:'مكاتب المحاماة المتعاقد معها وتراخيصها',mods:['lawyers']},
    {id:'knowledge',name:'المعرفة القانونية',desc:'الأنظمة واللوائح والنماذج والمستندات',mods:[],links:[['#library','المكتبة القانونية'],['#docs','المستندات']]},
    {id:'admin',name:'الإدارة والتقارير',desc:'تقارير الأداء وطلبات تطوير البرنامج',mods:['devreqs'],links:[['#reports','التقارير']]}
  ];
  // أقسام معتادة في الإدارات القانونية لا توجد لها شاشة بعد. تُعرض كفجوات صريحة.
  const GAPS=[
    {name:'حوكمة الشركات وشؤون مجلس الإدارة',desc:'الجمعيات العمومية ومحاضر المجلس والسجل التجاري وعقد التأسيس'},
    {name:'الملكية الفكرية',desc:'تسجيل العلامات التجارية وتجديدها والاعتراضات'},
    {name:'حماية البيانات الشخصية',desc:'الالتزام بنظام حماية البيانات الشخصية وسياسات الخصوصية'},
    {name:'العمل والموارد البشرية',desc:'الجزاءات وإنهاء الخدمة وعقود الموظفين؛ القضايا العمالية تُسجل حاليًا ضمن القضايا'}
  ];
  // حقول المواعيد التي يُقاس عليها التأخر والقرب لكل شاشة.
  const DEADLINES={requests:['due'],hearings:['date','tasksDue'],taradi:['date'],contracts:['end'],bonds:['dueDate'],
    violations:['objDeadline','payDeadline','deadline'],devreqs:['needBy'],poa:['expiry']};
  const SOON_DAYS=7;

  const dateOf=v=>{const g=v&&typeof v==='object'?v.g:v;return typeof g==='string'&&/^\d{4}-\d{2}-\d{2}/.test(g)?g.slice(0,10):null};
  const addDays=(iso,n)=>{const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
  function isOpen(r,closed){return!r.deleted&&!(closed||[]).includes(String(r.status||'').trim())}
  // أقرب موعد قادم أو أقدم موعد فائت لم يُغلق السجل بعده.
  function deadlineState(r,fields,today){
    let late=false,soon=false;const limit=addDays(today,SOON_DAYS);
    for(const f of fields||[]){const d=dateOf(r[f]);if(!d)continue;if(d<today)late=true;else if(d<=limit)soon=true}
    return late?'late':soon?'soon':null;
  }
  function moduleStats(rows,mod,closed,today){
    const s={total:0,open:0,late:0,soon:0};
    for(const r of rows||[]){if(!r||r.deleted)continue;s.total++;if(!isOpen(r,closed))continue;s.open++;
      const st=deadlineState(r,DEADLINES[mod],today);if(st==='late')s.late++;else if(st==='soon')s.soon++}
    return s;
  }
  function departmentStats(dep,getRows,getClosed,today,visible){
    const mods=dep.mods.filter(m=>!visible||visible(m));const per={};const sum={total:0,open:0,late:0,soon:0};
    for(const m of mods){const s=moduleStats(getRows(m),m,getClosed(m),today);per[m]=s;for(const k in sum)sum[k]+=s[k]}
    return{mods,per,sum};
  }
  const core={DEPARTMENTS,GAPS,DEADLINES,SOON_DAYS,dateOf,isOpen,deadlineState,moduleStats,departmentStats};
  if(typeof module==='object'&&module.exports){module.exports=core;return}
  root.LegalDepartments=core;

  /* ===== واجهة المتصفح ===== */
  if(typeof META==='object')META.departments=['layers','#5e5ce6'];
  if(typeof UXS==='object'&&Array.isArray(UXS.navBase)){
    const g=UXS.navBase.find(x=>x.grp==='العمل اليومي');
    if(g&&!g.items.some(([k])=>k==='departments')){const i=g.items.findIndex(([k])=>k==='team');g.items.splice(i<0?0:i+1,0,['departments','الأقسام القانونية'])}
  }
  const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
  const visible=m=>!!MODS[m]&&canSee(m)&&!(typeof uxHidden==='function'&&uxHidden(m));
  const num=(n,label,cls)=>h('span',{class:'dep-n'+(cls?' '+cls:'')},h('b',null,String(n)),h('small',null,label));

  function viewDepartments(){
    const el=h('div',{class:'dep-page'});
    function refresh(){
      const t=today();const all={total:0,open:0,late:0,soon:0};
      const cards=DEPARTMENTS.map(dep=>{
        const st=departmentStats(dep,m=>recs(m),m=>MODS[m]?.closed,t,visible);
        if(!st.mods.length&&!(dep.links||[]).length)return null;
        for(const k in all)all[k]+=st.sum[k];
        const rows=st.mods.map(m=>{const s=st.per[m];return h('a',{class:'dep-mod',href:'#'+m},chip(m,'sm'),h('span',{class:'dep-mod-t'},MODS[m].t),
          h('span',{class:'dep-mod-c'},s.late?h('em',{class:'late',title:'موعد فائت ولم يُغلق'},s.late+' متأخر'):null,s.soon?h('em',{class:'soon',title:'خلال '+SOON_DAYS+' أيام'},s.soon+' قريب'):null,h('span',null,s.open+' مفتوح من '+s.total)))});
        const links=(dep.links||[]).map(([href,label])=>h('a',{class:'dep-mod',href},h('span',{class:'dep-mod-t'},label),h('span',{class:'dep-mod-c'},'فتح')));
        return h('section',{class:'dep-card'+(st.sum.late?' has-late':'')},
          h('div',{class:'dep-head'},h('h2',null,dep.name),st.mods.length?h('div',{class:'dep-nums'},num(st.sum.open,'مفتوح'),num(st.sum.late,'متأخر',st.sum.late?'late':''),num(st.sum.soon,'قريب',st.sum.soon?'soon':'')):null),
          h('p',null,dep.desc),h('div',{class:'dep-mods'},...rows,...links));
      }).filter(Boolean);
      const gaps=h('section',{class:'dep-card dep-gaps'},h('div',{class:'dep-head'},h('h2',null,'أقسام غير مغطاة بعد')),
        h('p',null,'أقسام معتادة في الإدارات القانونية لا توجد لها شاشة في البرنامج حاليًا. سجّل أعمالها مؤقتًا كطلبات قانونية.'),
        h('ul',null,...GAPS.map(g=>h('li',null,h('b',null,g.name),' — ',g.desc))),
        h('div',{class:'dep-mods'},h('a',{class:'dep-mod',href:'#new-requests'},chip('requests','sm'),h('span',{class:'dep-mod-t'},'تسجيل طلب قانوني جديد'),h('span',{class:'dep-mod-c'},'+'))));
      el.replaceChildren(
        pageHead('الأقسام القانونية','كل أعمال الإدارة القانونية في مكان واحد — الأعداد من السجلات المتاحة لك',h('a',{class:'btn primary',href:'#command'},'مركز الإنجاز ←')),
        h('div',{class:'dep-summary'},num(all.open,'عمل مفتوح'),num(all.late,'متأخر',all.late?'late':''),num(all.soon,'خلال '+SOON_DAYS+' أيام',all.soon?'soon':''),num(all.total,'إجمالي السجلات')),
        h('div',{class:'dep-grid'},...cards,gaps));
    }
    refresh();return{key:'departments',el,refresh};
  }
  root.viewDepartments=viewDepartments;

  const _route=route;
  route=function(){
    const a=(location.hash.slice(1)||'home').split('-')[0].split('~')[0];
    if(a!=='departments')return _route();
    if(typeof uxCloseDrawerNow==='function')uxCloseDrawerNow();
    S.dirty=false;const v=viewDepartments();S.view=v;
    {const bb=$('#backBtn');if(bb)bb.hidden=false}
    $('#view').replaceChildren(v.el);window.scrollTo(0,0);renderNav();
  };
  const css=document.createElement('style');
  css.textContent=`.dep-summary{display:flex;flex-wrap:wrap;gap:12px;margin:8px 0 18px}
.dep-summary .dep-n{flex:1 1 140px;padding:14px;border-radius:14px;background:var(--card,rgba(127,127,127,.08))}
.dep-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px}
.dep-card{padding:16px;border-radius:16px;background:var(--card,rgba(127,127,127,.08));border:1px solid var(--line,rgba(127,127,127,.18))}
.dep-card.has-late{border-color:rgba(255,69,58,.55)}
.dep-head{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.dep-head h2{margin:0;font-size:1.05rem}.dep-card>p{margin:6px 0 10px;opacity:.75;font-size:.88rem}
.dep-nums{display:flex;gap:10px}.dep-n{display:flex;flex-direction:column;align-items:center;min-width:44px}
.dep-n b{font-size:1.25rem}.dep-n small{opacity:.7;font-size:.75rem}.dep-n.late b{color:#ff453a}.dep-n.soon b{color:#ff9f0a}
.dep-mods{display:flex;flex-direction:column;gap:6px}
.dep-mod{display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;text-decoration:none;color:inherit;background:rgba(127,127,127,.07)}
.dep-mod:hover{background:rgba(127,127,127,.15)}.dep-mod-t{flex:1;min-width:0}
.dep-mod-c{display:flex;gap:6px;font-size:.8rem;opacity:.85;flex-wrap:wrap;justify-content:flex-end}
.dep-mod-c em{font-style:normal;padding:1px 6px;border-radius:6px}.dep-mod-c em.late{background:rgba(255,69,58,.18);color:#ff453a}.dep-mod-c em.soon{background:rgba(255,159,10,.18);color:#ff9f0a}
.dep-gaps ul{margin:0 0 10px;padding-inline-start:18px;font-size:.88rem;line-height:1.7}
@media (max-width:420px){.dep-grid{grid-template-columns:1fr}}`;
  document.head.append(css);
})(typeof window!=='undefined'?window:globalThis);
