/* الوضع المبسط — لوحة القيادة التنفيذية للشؤون القانونية.
   شاشة واحدة بجانب البرنامج الكامل وعلى البيانات نفسها: مؤشرات تنفيذية، نسبة الالتزام
   بالمواعيد، ما يتطلب الإجراء، مواعيد 14 يومًا، توزيع العمل، لوحة أوامر (Ctrl+K)
   وتقرير تنفيذي للطباعة. كل حفظ يمر عبر writeDoc بفحص rev وسجل التدقيق؛ لا مخزن جديد
   ولا مكتبات خارجية. يُلغى بزر «الوضع الكامل». */
(function(root){
  'use strict';
  const Dep=(typeof module==='object'&&module.exports)?require('./departments.js'):root.LegalDepartments;
  const GROUPS=[
    {id:'courts',name:'القضايا والجلسات',hint:'القضايا · الجلسات · تراضي',mods:['cases','hearings','taradi'],color:'#e5484d'},
    {id:'enforce',name:'التنفيذ والمخالفات',hint:'طلبات التنفيذ · المخالفات',mods:['executions','violations'],color:'#f59e0b'},
    {id:'files',name:'العقود والملفات',hint:'العقود · ملفات العملاء · التصديقات',mods:['contracts','attest'],color:'#10b981'},
    {id:'internal',name:'التحقيقات والطلبات',hint:'التحقيقات · الطلبات · الاستشارات',mods:['investigations','requests','consults'],color:'#8b5cf6'}
  ];
  const ADD=[['cases','قضية'],['hearings','جلسة'],['taradi','جلسة تراضي'],['executions','طلب تنفيذ'],['violations','مخالفة'],
    ['contracts','عقد / ملف عميل'],['attest','تصديق'],['investigations','تحقيق'],['requests','طلب قانوني'],['consults','استشارة']];
  const NUM_FIELDS=['caseNo','ref_no','number','execNo','violationNo','bondNo','cr_no','customer_code','poaNo'];
  const norm=s=>String(s==null?'':s).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ً-ْ]/g,'').replace(/\s+/g,' ').trim();
  function search(term,mods,getRows,nameOf,limit=50){
    const q=norm(term);if(q.length<2)return[];const out=[];
    for(const m of mods)for(const r of getRows(m)||[]){if(!r||r.deleted)continue;
      const hay=norm([nameOf(m,r),...NUM_FIELDS.map(k=>r[k]),r.plaintiff,r.defendant,r.trade_name,r.subject,r.title].filter(Boolean).join(' '));
      if(hay.includes(q)){out.push({mod:m,r});if(out.length>=limit)return out}}
    return out;
  }
  // المؤشرات التنفيذية من قائمة الأعمال المفتوحة. الالتزام = المفتوح غير المتأخر ÷ المفتوح.
  function kpis(queue){const k={open:queue.length,late:0,soon:0};for(const x of queue){if(x.urgency==='late')k.late++;else if(x.urgency==='soon')k.soon++}
    k.onTrack=k.open?Math.round((k.open-k.late)/k.open*100):100;return k}
  const addDays=(iso,n)=>{const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
  // أقرب موعد قادم لكل سجل مفتوح خلال المدة، مجمّعة حسب اليوم.
  function upcoming(queue,today,days=14){
    const end=addDays(today,days);const out=[];
    for(const x of queue){let best=null;for(const f of Dep.DEADLINES[x.mod]||[]){const d=Dep.dateOf(x.r[f]);if(d&&d>=today&&d<=end&&(!best||d<best))best=d}
      if(best)out.push({...x,date:best})}
    out.sort((a,b)=>a.date.localeCompare(b.date));
    const byDay=[];for(const x of out){let g=byDay[byDay.length-1];if(!g||g.date!==x.date)byDay.push(g={date:x.date,items:[]});g.items.push(x)}
    return byDay;
  }
  function load(groups,queue){return groups.map(g=>{const it=queue.filter(x=>g.mods.includes(x.mod));return{id:g.id,name:g.name,color:g.color,open:it.length,late:it.filter(x=>x.urgency==='late').length,soon:it.filter(x=>x.urgency==='soon').length}})}
  const core={GROUPS,ADD,norm,search,kpis,upcoming,load};
  if(typeof module==='object'&&module.exports){module.exports=core;return}
  root.EasyMode=core;

  /* ===================== واجهة المتصفح ===================== */
  const KEY='tamkeenEasyMode';
  const ls={get(){try{return localStorage.getItem(KEY)==='1'}catch(e){return false}},set(v){try{v?localStorage.setItem(KEY,'1'):localStorage.removeItem(KEY)}catch(e){}}};
  try{const u=new URL(location.href);if(u.searchParams.get('simple')==='1'){ls.set(true);u.searchParams.delete('simple');history.replaceState(null,'',u.pathname+u.search+(u.hash||'#easy'))}}catch(e){}
  if(location.hash==='#easy')ls.set(true);
  const CC=root.CommandCenter;
  const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
  const visible=m=>!!MODS[m]&&canSee(m)&&!(typeof uxHidden==='function'&&uxHidden(m));
  const nameOf=(m,r)=>CC.nameOf(m,r);
  const LABEL={cases:'قضية',hearings:'جلسة',taradi:'تراضي',executions:'تنفيذ',violations:'مخالفة',contracts:'عقد',attest:'تصديق',investigations:'تحقيق',requests:'طلب',consults:'استشارة'};
  const groupOf=m=>GROUPS.find(g=>g.mods.includes(m));
  const reduced=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return true}};
  const fmt=(iso,opt)=>{try{return new Intl.DateTimeFormat('ar-SA-u-nu-latn',{timeZone:'UTC',...opt}).format(new Date(iso+'T00:00:00Z'))}catch(e){return iso}};
  const hijri=iso=>{try{return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn',{timeZone:'UTC',day:'numeric',month:'long',year:'numeric'}).format(new Date(iso+'T00:00:00Z'))}catch(e){return''}};
  const dayLabel=(iso,t)=>iso===t?'اليوم':iso===addDays(t,1)?'غدًا':fmt(iso,{weekday:'long',day:'numeric',month:'short'});
  const st={group:'',late:false,limit:12,open:null};
  const canAct=()=>!S.readOnly&&S.canWrite!==false;
  const groups=()=>GROUPS.map(g=>({...g,mods:g.mods.filter(visible)})).filter(g=>g.mods.length);

  function applyChrome(){
    const on=ls.get();document.body.classList.toggle('easy-mode',on);
    const back=document.getElementById('backBtn');
    if(on&&back&&!document.getElementById('easyHomeBtn'))back.after(h('a',{id:'easyHomeBtn',class:'btn ghost sm',href:'#easy'},'⌂ لوحة القيادة'));
  }
  function exitEasy(){ls.set(false);document.body.classList.remove('easy-mode');document.getElementById('easyHomeBtn')?.remove();location.hash='home'}

  function countUp(node,to){if(reduced()||!to){node.textContent=String(to);return}const t0=performance.now(),dur=650;
    const step=t=>{const p=Math.min(1,(t-t0)/dur);node.textContent=String(Math.round(to*(1-Math.pow(1-p,3))));if(p<1)requestAnimationFrame(step)};requestAnimationFrame(step)}
  const svg=(tag,attrs,...kids)=>{const e=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const k in attrs)e.setAttribute(k,attrs[k]);e.append(...kids);return e};
  function ring(pct){const r=34,c=2*Math.PI*r;const col=pct>=90?'#10b981':pct>=70?'#f59e0b':'#e5484d';
    const fg=svg('circle',{cx:42,cy:42,r,fill:'none',stroke:col,'stroke-width':8,'stroke-linecap':'round','stroke-dasharray':c,'stroke-dashoffset':reduced()?c*(1-pct/100):c,transform:'rotate(-90 42 42)',class:'ex-ring-fg'});
    if(!reduced())requestAnimationFrame(()=>requestAnimationFrame(()=>fg.setAttribute('stroke-dashoffset',c*(1-pct/100))));
    return svg('svg',{viewBox:'0 0 84 84',width:84,height:84,role:'img','aria-label':'نسبة الالتزام '+pct+'%'},svg('circle',{cx:42,cy:42,r,fill:'none',stroke:'currentColor','stroke-opacity':.12,'stroke-width':8}),fg)}

  function addSheet(){
    const close=()=>{ov.remove();document.removeEventListener('keydown',esc)};const esc=e=>{if(e.key==='Escape')close()};
    const ov=h('div',{class:'ex-ov',onclick:e=>{if(e.target===ov)close()}},
      h('div',{class:'ex-sheet',role:'dialog','aria-modal':'true','aria-label':'إضافة جديد'},
        h('div',{class:'ex-sheet-h'},h('b',null,'إضافة سجل جديد'),h('button',{type:'button',class:'btn ghost sm',onclick:close},'إغلاق')),
        ...groups().map(g=>h('div',{class:'ex-add-g'},h('small',{style:'color:'+g.color},g.name),
          h('div',{class:'ex-add'},...ADD.filter(([m])=>g.mods.includes(m)).map(([m,l])=>h('a',{href:'#new-'+m,onclick:close},chip(m,'sm'),h('span',null,l))))))));
    document.body.append(ov);document.addEventListener('keydown',esc);ov.querySelector('a')?.focus();
  }

  /* ---------- لوحة الأوامر Ctrl+K ---------- */
  function palette(){
    if(document.querySelector('.ex-pal'))return;
    const input=h('input',{type:'search',placeholder:'اكتب أمرًا أو اسمًا أو رقمًا…','aria-label':'لوحة الأوامر',autocomplete:'off'});
    const list=h('div',{class:'ex-pal-l',role:'listbox'});let items=[],sel=0;
    const close=()=>{ov.remove();document.removeEventListener('keydown',key,true)};
    const go=it=>{close();it.run()};
    const actions=()=>[
      ...ADD.filter(([m])=>visible(m)).map(([m,l])=>({k:'إضافة '+l,s:'إجراء',run:()=>{location.hash='new-'+m}})),
      ...groups().map(g=>({k:'عرض '+g.name,s:'قسم',run:()=>{st.group=g.id;location.hash='easy';S.view?.refresh?.()}})),
      {k:'التقرير التنفيذي (طباعة / PDF)',s:'تقرير',run:report},
      {k:'المتأخر فقط',s:'تصفية',run:()=>{st.late=true;st.group='';location.hash='easy';S.view?.refresh?.()}},
      {k:'المكتبة القانونية',s:'انتقال',run:()=>{location.hash='library'}},
      {k:'الوضع الكامل للبرنامج',s:'انتقال',run:exitEasy}];
    function paint(){
      const q=norm(input.value);
      const acts=actions().filter(a=>!q||norm(a.k).includes(q)).slice(0,q?6:8);
      const recsFound=q.length>=2?search(input.value,groups().flatMap(g=>g.mods),m=>recs(m),nameOf,8).map(x=>({k:nameOf(x.mod,x.r),s:LABEL[x.mod]+(x.r.status?' · '+x.r.status:''),run:()=>{location.hash=x.mod+'-'+x.r.id}})):[];
      items=[...recsFound,...acts];sel=Math.min(sel,Math.max(0,items.length-1));
      list.replaceChildren(...(items.length?items.map((it,i)=>h('button',{type:'button',role:'option','aria-selected':String(i===sel),class:'ex-pal-i'+(i===sel?' on':''),onmouseenter:()=>{sel=i;paint()},onclick:()=>go(it)},h('span',null,it.k),h('small',null,it.s))):[h('div',{class:'ex-pal-e'},'لا نتائج')]));
      list.querySelector('.on')?.scrollIntoView({block:'nearest'});
    }
    function key(e){if(e.key==='Escape'){e.preventDefault();close()}else if(e.key==='ArrowDown'){e.preventDefault();sel=Math.min(items.length-1,sel+1);paint()}else if(e.key==='ArrowUp'){e.preventDefault();sel=Math.max(0,sel-1);paint()}else if(e.key==='Enter'&&items[sel]){e.preventDefault();go(items[sel])}}
    input.oninput=()=>{sel=0;paint()};
    const ov=h('div',{class:'ex-ov ex-pal-ov',onclick:e=>{if(e.target===ov)close()}},h('div',{class:'ex-pal',role:'dialog','aria-modal':'true','aria-label':'لوحة الأوامر'},
      h('div',{class:'ex-pal-in'},h('span',{'aria-hidden':'true'},'⌕'),input,h('kbd',null,'Esc')),list,
      h('div',{class:'ex-pal-f'},h('span',null,h('kbd',null,'↑'),h('kbd',null,'↓'),' للتنقل'),h('span',null,h('kbd',null,'Enter'),' للتنفيذ'))));
    document.body.append(ov);document.addEventListener('keydown',key,true);paint();input.focus();
  }
  document.addEventListener('keydown',e=>{
    if(!ls.get())return;const tag=(e.target&&e.target.tagName)||'';const typing=/INPUT|TEXTAREA|SELECT/.test(tag)||e.target?.isContentEditable;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();palette();return}
    if(typing||e.ctrlKey||e.metaKey||e.altKey||document.querySelector('.ex-ov'))return;
    if(e.key==='/'){e.preventDefault();palette()}else if(e.key==='n'||e.key==='ن'){if(S.view?.key==='easy'){e.preventDefault();addSheet()}}
  });

  /* ---------- التقرير التنفيذي ---------- */
  function report(){
    const t=today();const gs=groups();const queue=CC.buildQueue(gs.flatMap(g=>g.mods.map(m=>({mod:m,label:LABEL[m]}))),m=>recs(m),m=>MODS[m],t);
    const k=kpis(queue);const ld=load(gs,queue);const up=upcoming(queue,t,14);const late=queue.filter(x=>x.urgency==='late').slice(0,25);
    const tbl=(head,rows)=>h('table',null,h('thead',null,h('tr',null,...head.map(x=>h('th',null,x)))),h('tbody',null,...rows.map(r=>h('tr',null,...r.map(c=>h('td',null,String(c)))))));
    const sheet=h('div',{class:'ex-print'},
      h('header',null,h('div',null,h('h1',null,'التقرير التنفيذي — الشؤون القانونية'),h('p',null,fmt(t,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · '+hijri(t))),h('div',{class:'ex-print-brand'},'تمكين')),
      h('section',{class:'ex-print-k'},...[['الأعمال المفتوحة',k.open],['متأخرة',k.late],['خلال 7 أيام',k.soon],['نسبة الالتزام بالمواعيد',k.onTrack+'%']].map(([l,v])=>h('div',null,h('b',null,String(v)),h('span',null,l)))),
      h('h2',null,'الأعمال حسب القسم'),tbl(['القسم','مفتوح','متأخر','خلال 7 أيام'],ld.map(x=>[x.name,x.open,x.late,x.soon])),
      h('h2',null,'المتأخر ويتطلب قرارًا'+(late.length?'':' — لا يوجد')),late.length?tbl(['السجل','النوع','الحالة'],late.map(x=>[nameOf(x.mod,x.r),LABEL[x.mod],x.status])):null,
      h('h2',null,'مواعيد الأسبوعين القادمين'+(up.length?'':' — لا يوجد')),up.length?tbl(['التاريخ','السجل','النوع'],up.flatMap(d=>d.items.map(x=>[dayLabel(d.date,t),nameOf(x.mod,x.r),LABEL[x.mod]]))):null,
      h('footer',null,'أُعد آليًا من سجلات البرنامج المتاحة لـ '+(S.me?.name||'المستخدم')+' — للاستخدام الداخلي'));
    document.querySelector('.ex-print')?.remove();document.body.append(sheet);document.body.classList.add('ex-printing');
    const done=()=>{document.body.classList.remove('ex-printing');sheet.remove();window.removeEventListener('afterprint',done)};
    window.addEventListener('afterprint',done);
    try{audit('طباعة التقرير التنفيذي','reports','','لوحة القيادة')}catch(e){}
    setTimeout(()=>{try{window.print()}catch(e){done()}},60);
  }

  /* ---------- الشاشة ---------- */
  function viewEasy(){
    const el=h('div',{class:'ex-page'});let queue=[];
    function row(x,compact){
      const act=canAct()&&x.next&&x.next.length;const more=act&&x.next.length>1;const id=x.mod+'/'+x.r.id;const g=groupOf(x.mod);
      return h('div',{class:'ex-row'+(x.urgency?' '+x.urgency:'')+(compact?' compact':''),style:'--c:'+(g?g.color:'#888')},
        h('a',{class:'ex-row-m',href:'#'+x.mod+'-'+x.r.id},
          h('span',{class:'ex-dot','aria-hidden':'true'}),
          h('span',{class:'ex-row-t'},h('b',null,nameOf(x.mod,x.r)),h('small',null,LABEL[x.mod]+' · '+(x.status||x.r.status||'—')+(x.urgency==='late'?' · متأخر':x.urgency==='soon'?' · قريب':'')))),
        act?h('div',{class:'ex-row-a'},st.open===id&&more?x.next.map(to=>h('button',{type:'button',class:'btn sm',onclick:()=>{st.open=null;CC.advance(x,to,refresh)}},to))
          :[h('button',{type:'button',class:'btn sm primary',title:'نقل إلى: '+x.next[0],onclick:()=>CC.advance(x,x.next[0],refresh)},x.next[0]),
            more?h('button',{type:'button',class:'btn sm ghost','aria-label':'خيارات أخرى',onclick:()=>{st.open=id;paint()}},'⋯'):null]):null);
    }
    function paint(){
      const t=today();const gs=groups();const k=kpis(queue);const ld=load(gs,queue);const up=upcoming(queue,t,14);
      const kpi=(label,val,cls,sub)=>{const n=h('b',null,'0');countUp(n,val);return h('div',{class:'ex-kpi'+(cls?' '+cls:'')},h('span',{class:'ex-kpi-l'},label),n,sub?h('small',null,sub):null)};
      const maxOpen=Math.max(1,...ld.map(x=>x.open));
      const g=gs.find(x=>x.id===st.group);
      const rows=queue.filter(x=>(!g||g.mods.includes(x.mod))&&(!st.late||x.urgency==='late'));
      el.replaceChildren(
        h('header',{class:'ex-head'},
          h('div',{class:'ex-head-t'},h('span',{class:'ex-eyebrow'},'الشؤون القانونية · لوحة القيادة'),h('h1',null,(new Date().getHours()<12?'صباح الخير':'مساء الخير')+(S.me?.name?'، '+S.me.name:'')),
            h('p',null,fmt(t,{weekday:'long',day:'numeric',month:'long',year:'numeric'})+(hijri(t)?' · '+hijri(t):''))),
          h('div',{class:'ex-head-a'},
            h('button',{type:'button',class:'ex-cmd',onclick:palette,'aria-label':'بحث وأوامر'},h('span',null,'⌕ ابحث أو نفّذ أمرًا…'),h('kbd',null,'Ctrl K')),
            h('button',{type:'button',class:'btn primary',onclick:addSheet,title:'اختصار: N'},'+ إضافة'),
            h('button',{type:'button',class:'btn',onclick:report},'التقرير التنفيذي'),
            h('button',{type:'button',class:'btn ghost sm',onclick:exitEasy},'الوضع الكامل'))),
        h('section',{class:'ex-kpis'},
          kpi('الأعمال المفتوحة',k.open,'','في '+gs.length+' أقسام'),
          kpi('متأخرة',k.late,k.late?'bad':'','موعد فائت ولم يُغلق'),
          kpi('خلال 7 أيام',k.soon,k.soon?'warn':'','مواعيد قريبة'),
          h('div',{class:'ex-kpi ex-kpi-ring'},ring(k.onTrack),h('div',null,h('span',{class:'ex-kpi-l'},'الالتزام بالمواعيد'),h('b',null,k.onTrack+'%'),h('small',null,k.onTrack>=90?'ممتاز':k.onTrack>=70?'يحتاج متابعة':'يتطلب تدخلًا')))),
        h('section',{class:'ex-tiles'},...ld.map(x=>h('button',{type:'button',class:'ex-tile'+(st.group===x.id?' on':''),style:'--c:'+x.color,'aria-pressed':String(st.group===x.id),onclick:()=>{st.group=st.group===x.id?'':x.id;st.limit=12;paint()}},
          h('div',{class:'ex-tile-h'},h('b',null,x.name),x.late?h('em',null,x.late+' متأخر'):null),
          h('div',{class:'ex-tile-n'},String(x.open),h('small',null,' مفتوح')),
          h('div',{class:'ex-bar','aria-hidden':'true'},h('i',{style:'width:'+(x.open/maxOpen*100)+'%'}),h('i',{class:'late',style:'width:'+(x.late/maxOpen*100)+'%'})),
          h('small',{class:'ex-tile-s'},GROUPS.find(G=>G.id===x.id).hint)))),
        h('div',{class:'ex-grid'},
          h('section',{class:'ex-card'},
            h('div',{class:'ex-card-h'},h('h2',null,g?g.name:'يتطلب إجراءك'),h('span',{class:'ex-count'},String(rows.length)),
              h('label',{class:'ex-switch'},h('input',{type:'checkbox',checked:st.late,onchange:e=>{st.late=e.target.checked;st.limit=12;paint()}}),h('span',null,'المتأخر فقط'))),
            rows.length?h('div',{class:'ex-list'},...rows.slice(0,st.limit).map(x=>row(x))):h('div',{class:'ex-empty'},h('b',null,'كل شيء تحت السيطرة'),h('span',null,'لا توجد أعمال مفتوحة هنا')),
            rows.length>st.limit?h('button',{type:'button',class:'btn ghost ex-more',onclick:()=>{st.limit+=24;paint()}},'عرض المزيد ('+(rows.length-st.limit)+')'):null),
          h('aside',{class:'ex-side'},
            h('section',{class:'ex-card'},h('div',{class:'ex-card-h'},h('h2',null,'الأسبوعان القادمان'),h('span',{class:'ex-count'},String(up.reduce((a,d)=>a+d.items.length,0)))),
              up.length?h('ol',{class:'ex-tl'},...up.slice(0,8).map(d=>h('li',null,h('div',{class:'ex-tl-d'+(d.date===t?' today':'')},dayLabel(d.date,t)),
                ...d.items.slice(0,4).map(x=>h('a',{class:'ex-tl-i',href:'#'+x.mod+'-'+x.r.id,style:'--c:'+(groupOf(x.mod)?.color||'#888')},h('span',null,nameOf(x.mod,x.r)),h('small',null,LABEL[x.mod]))),
                d.items.length>4?h('small',{class:'ex-tl-more'},'+'+(d.items.length-4)+' أخرى'):null))):h('div',{class:'ex-empty'},h('span',null,'لا مواعيد خلال 14 يومًا'))),
            h('section',{class:'ex-card ex-shortcuts'},h('h2',null,'اختصارات'),
              h('ul',null,h('li',null,h('kbd',null,'Ctrl K'),' بحث وأوامر'),h('li',null,h('kbd',null,'/'),' بحث سريع'),h('li',null,h('kbd',null,'N'),' إضافة سجل')),
              h('div',{class:'ex-links'},h('a',{href:'#library'},'المكتبة القانونية'),h('a',{href:'#docs'},'المستندات'),h('a',{href:'#reports'},'التقارير'))))),
        canAct()?null:h('p',{class:'ex-ro'},'صلاحيتك اطلاع فقط — أزرار التنفيذ مخفية'));
    }
    function refresh(){queue=CC.buildQueue(groups().flatMap(g=>g.mods.map(m=>({mod:m,label:LABEL[m]}))),m=>recs(m),m=>MODS[m],today());paint()}
    refresh();return{key:'easy',el,refresh};
  }
  root.viewEasy=viewEasy;

  const _route=route;
  route=function(){
    applyChrome();
    const a=(location.hash.slice(1)||'home').split('-')[0].split('~')[0];
    if(a==='easy'){ls.set(true);applyChrome()}
    if(!(a==='easy'||(ls.get()&&a==='home'&&!location.hash.includes('~'))))return _route();
    // لوحة القيادة تعرض ملخص اليوم؛ تثبيت العنوان على #easy يمنع نافذة «مساعد الصباح» من تغطيتها.
    if(a==='home'){try{history.replaceState(null,'','#easy')}catch(e){}}
    if(typeof uxCloseDrawerNow==='function')uxCloseDrawerNow();
    S.dirty=false;const v=viewEasy();S.view=v;
    {const bb=$('#backBtn');if(bb)bb.hidden=true}
    $('#view').replaceChildren(v.el);window.scrollTo(0,0);renderNav();
  };
  if(typeof META==='object')META.easy=['home','#10b981'];
  if(typeof UXS==='object'&&Array.isArray(UXS.navBase)){const g=UXS.navBase[0];if(g&&!g.items.some(([k])=>k==='easy'))g.items.push(['easy','لوحة القيادة'])}

  const css=document.createElement('style');
  css.textContent=`
body.easy-mode #rail,body.easy-mode #menuBtn,body.easy-mode #shareProgramBtn,body.easy-mode .topbar .search{display:none!important}
body.easy-mode .app{display:block!important}body.easy-mode .main{margin:0!important;max-width:none!important;width:100%!important}
.ex-page{--ink:var(--g-ink,currentColor);--ink2:var(--g-ink-2,rgba(127,127,127,.9));--ink3:var(--g-ink-3,rgba(127,127,127,.7));--panel:var(--g-panel,rgba(127,127,127,.07));--line:var(--g-line,rgba(127,127,127,.18));--acc:var(--g-accent,#6366f1);--r:18px;
  max-width:1180px;margin:0 auto;padding:8px 0 48px;display:flex;flex-direction:column;gap:18px;font-variant-numeric:tabular-nums}
.ex-head{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;flex-wrap:wrap}
.ex-eyebrow{font-size:.72rem;letter-spacing:.04em;color:var(--ink3);text-transform:uppercase}
.ex-head h1{margin:4px 0 2px;font-family:var(--f-display,inherit);font-size:clamp(1.5rem,2.6vw,2.1rem);font-weight:800;letter-spacing:-.01em}
.ex-head p{margin:0;color:var(--ink2);font-size:.9rem}
.ex-head-a{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.ex-cmd{display:flex;align-items:center;gap:18px;padding:9px 12px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink2);font:inherit;cursor:pointer;min-width:230px;justify-content:space-between}
.ex-cmd:hover{border-color:var(--acc)}
kbd{font-family:var(--f-num,ui-monospace,monospace);font-size:.7rem;padding:2px 6px;border-radius:6px;border:1px solid var(--line);border-bottom-width:2px;background:rgba(127,127,127,.08);color:var(--ink2);white-space:nowrap}
.ex-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.ex-kpi{position:relative;display:flex;flex-direction:column;gap:2px;padding:18px;border-radius:var(--r);background:var(--panel);border:1px solid var(--line);overflow:hidden}
.ex-kpi::after{content:"";position:absolute;inset:auto 0 0 0;height:3px;background:var(--acc);opacity:.55}
.ex-kpi.bad::after{background:#e5484d;opacity:1}.ex-kpi.warn::after{background:#f59e0b;opacity:1}
.ex-kpi-l{font-size:.8rem;color:var(--ink2)}.ex-kpi b{font-family:var(--f-num,inherit);font-size:2.4rem;line-height:1.1;font-weight:800}
.ex-kpi.bad b{color:#e5484d}.ex-kpi.warn b{color:#f59e0b}.ex-kpi small{color:var(--ink3);font-size:.75rem}
.ex-kpi-ring{flex-direction:row;align-items:center;gap:14px}.ex-kpi-ring svg{flex:none}.ex-kpi-ring b{font-size:1.9rem}
.ex-ring-fg{transition:stroke-dashoffset 1s cubic-bezier(.2,.8,.2,1)}
.ex-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.ex-tile{display:flex;flex-direction:column;gap:8px;padding:16px;border-radius:var(--r);background:var(--panel);border:1px solid var(--line);color:inherit;font:inherit;text-align:start;cursor:pointer;transition:transform .15s,border-color .15s,box-shadow .15s}
.ex-tile:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--c) 55%,transparent)}
.ex-tile.on{border-color:var(--c);box-shadow:0 0 0 3px color-mix(in srgb,var(--c) 22%,transparent)}
.ex-tile-h{display:flex;justify-content:space-between;align-items:center;gap:8px}.ex-tile-h b{font-size:.95rem}
.ex-tile-h em{font-style:normal;font-size:.7rem;padding:2px 8px;border-radius:999px;background:rgba(229,72,77,.15);color:#e5484d;white-space:nowrap}
.ex-tile-n{font-family:var(--f-num,inherit);font-size:1.9rem;font-weight:800;color:var(--c)}.ex-tile-n small{font-size:.8rem;color:var(--ink3);font-weight:500}
.ex-bar{position:relative;height:6px;border-radius:99px;background:rgba(127,127,127,.14);overflow:hidden}
.ex-bar i{position:absolute;inset-block:0;inset-inline-start:0;border-radius:99px;background:var(--c);opacity:.85}.ex-bar i.late{background:#e5484d;opacity:1}
.ex-tile-s{color:var(--ink3);font-size:.72rem}
.ex-grid{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);gap:14px;align-items:start}
.ex-side{display:flex;flex-direction:column;gap:14px}
.ex-card{padding:18px;border-radius:var(--r);background:var(--panel);border:1px solid var(--line)}
.ex-card-h{display:flex;align-items:center;gap:10px;margin-bottom:12px}.ex-card h2{margin:0;font-size:1.02rem;font-weight:700}
.ex-count{font-family:var(--f-num,inherit);font-size:.75rem;padding:2px 9px;border-radius:999px;background:rgba(127,127,127,.14);color:var(--ink2)}
.ex-switch{margin-inline-start:auto;display:flex;align-items:center;gap:6px;font-size:.82rem;color:var(--ink2);cursor:pointer}
.ex-list{display:flex;flex-direction:column}
.ex-row{display:flex;align-items:center;gap:12px;padding:11px 6px;border-top:1px solid var(--line)}.ex-row:first-child{border-top:0}
.ex-row-m{display:flex;align-items:center;gap:12px;flex:1;min-width:0;text-decoration:none;color:inherit}
.ex-dot{flex:none;width:10px;height:10px;border-radius:50%;background:var(--c);box-shadow:0 0 0 4px color-mix(in srgb,var(--c) 16%,transparent)}
.ex-row.late .ex-dot{background:#e5484d;box-shadow:0 0 0 4px rgba(229,72,77,.18)}
.ex-row-t{display:flex;flex-direction:column;min-width:0}.ex-row-t b{font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ex-row-t small{color:var(--ink3);font-size:.78rem}.ex-row.late .ex-row-t small{color:#e5484d}.ex-row.soon .ex-row-t small{color:#d97706}
.ex-row-a{display:flex;gap:6px;flex:none}.ex-row-a .btn{white-space:nowrap}
.ex-more{width:100%;margin-top:8px}
.ex-empty{display:flex;flex-direction:column;align-items:center;gap:4px;padding:26px;color:var(--ink3);text-align:center}.ex-empty b{color:var(--ink)}
.ex-tl{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}
.ex-tl-d{font-size:.78rem;font-weight:700;color:var(--ink2);margin-bottom:6px}.ex-tl-d.today{color:var(--acc)}
.ex-tl-i{display:flex;justify-content:space-between;gap:8px;padding:7px 10px;margin-bottom:4px;border-radius:10px;border-inline-start:3px solid var(--c);background:rgba(127,127,127,.06);text-decoration:none;color:inherit;font-size:.86rem}
.ex-tl-i span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ex-tl-i small{color:var(--ink3);flex:none}.ex-tl-more{color:var(--ink3);font-size:.75rem}
.ex-shortcuts h2{margin-bottom:10px}.ex-shortcuts ul{list-style:none;margin:0 0 12px;padding:0;display:flex;flex-direction:column;gap:8px;font-size:.85rem;color:var(--ink2)}
.ex-links{display:flex;flex-wrap:wrap;gap:12px;font-size:.85rem;padding-top:10px;border-top:1px solid var(--line)}
.ex-ro{text-align:center;color:var(--ink3);font-size:.85rem}
.ex-ov{position:fixed;inset:0;z-index:9999;background:rgba(8,10,18,.55);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:16px}
.ex-sheet,.ex-pal{width:min(620px,100%);max-height:82vh;overflow:auto;border-radius:20px;background:var(--g-panel-solid,var(--g-bg,#15171f));color:var(--g-ink,inherit);border:1px solid var(--g-line,rgba(127,127,127,.25));box-shadow:0 30px 80px rgba(0,0,0,.45);padding:18px;box-sizing:border-box}
.ex-sheet-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.ex-add-g{margin-top:10px}.ex-add-g>small{font-weight:700;font-size:.75rem}
.ex-add{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px;margin-top:6px}
.ex-add a{display:flex;align-items:center;gap:8px;padding:12px;border-radius:12px;background:rgba(127,127,127,.08);text-decoration:none;color:inherit;border:1px solid transparent}
.ex-add a:hover,.ex-add a:focus-visible{border-color:var(--g-accent,#6366f1)}
.ex-pal-ov{align-items:flex-start;padding-top:12vh}.ex-pal{padding:0;overflow:hidden;display:flex;flex-direction:column}
.ex-pal-in{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--g-line,rgba(127,127,127,.2))}
.ex-pal-in input{flex:1;border:0!important;background:transparent!important;font-size:1.05rem;outline:none;box-shadow:none!important;color:inherit}
.ex-pal-l{max-height:50vh;overflow:auto;padding:6px}
.ex-pal-i{display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;padding:10px 12px;border:0;border-radius:10px;background:transparent;color:inherit;font:inherit;text-align:start;cursor:pointer}
.ex-pal-i small{opacity:.6;flex:none}.ex-pal-i.on{background:color-mix(in srgb,var(--g-accent,#6366f1) 18%,transparent)}
.ex-pal-e{padding:20px;text-align:center;opacity:.6}
.ex-pal-f{display:flex;gap:16px;padding:10px 16px;border-top:1px solid var(--g-line,rgba(127,127,127,.2));font-size:.75rem;opacity:.75}
.ex-print{display:none}
@media print{body.ex-printing>*:not(.ex-print){display:none!important}body.ex-printing .ex-print{display:block;color:#111;background:#fff;font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;direction:rtl;padding:0 6mm}
  .ex-print header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #111;padding-bottom:8px;margin-bottom:14px}
  .ex-print h1{margin:0;font-size:20pt}.ex-print header p{margin:4px 0 0;color:#555}.ex-print-brand{font-weight:800;font-size:16pt}
  .ex-print-k{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px}.ex-print-k div{border:1px solid #ccc;border-radius:8px;padding:10px;text-align:center}
  .ex-print-k b{display:block;font-size:22pt}.ex-print-k span{color:#555;font-size:9pt}
  .ex-print h2{font-size:12pt;margin:16px 0 6px}.ex-print table{width:100%;border-collapse:collapse;font-size:9.5pt}
  .ex-print th,.ex-print td{border:1px solid #ccc!important;padding:5px 7px!important;text-align:right;height:auto!important;line-height:1.4!important}.ex-print th{background:#f2f2f2}.ex-print tr{break-inside:avoid}
  .ex-print footer{margin-top:18px;color:#777;font-size:8pt;border-top:1px solid #ccc;padding-top:6px}@page{size:A4;margin:14mm}}
@media (max-width:980px){.ex-grid{grid-template-columns:1fr}.ex-kpis,.ex-tiles{grid-template-columns:repeat(2,1fr)}}
@media (max-width:560px){.ex-head-a{width:100%}.ex-cmd{flex:1 1 100%;min-width:0}.ex-cmd kbd{display:none}.ex-head-a>.btn{flex:1 1 auto}.ex-kpi b{font-size:1.9rem}.ex-kpi-ring{flex-direction:column;align-items:flex-start;gap:6px}.ex-kpi-ring svg{width:52px;height:52px}
  .ex-row{flex-wrap:wrap}.ex-row-a{width:100%;padding-inline-start:22px}.ex-kpis,.ex-tiles{gap:8px}}
@media (prefers-reduced-motion:reduce){.ex-tile,.ex-ring-fg{transition:none}}`;
  document.head.append(css);
  applyChrome();
})(typeof window!=='undefined'?window:globalThis);
