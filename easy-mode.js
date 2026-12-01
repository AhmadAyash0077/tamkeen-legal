/* الوضع المبسط: شاشة واحدة بجانب البرنامج الكامل وعلى البيانات نفسها.
   بحث واحد، أربع بطاقات للأقسام، زر إضافة واحد، وقائمة أعمال بزر واحد لكل سجل.
   يخفي القائمة الجانبية وأزرار الشريط العلوي ما دام مفعّلًا، ويُلغى بزر «الوضع الكامل».
   كل الحفظ يمر عبر writeDoc والصلاحيات الحالية؛ لا مخزن بيانات جديد. */
(function(root){
  'use strict';
  const GROUPS=[
    {id:'courts',name:'القضايا والجلسات',hint:'القضايا · الجلسات · تراضي',mods:['cases','hearings','taradi'],color:'#ff375f'},
    {id:'enforce',name:'التنفيذ والمخالفات',hint:'طلبات التنفيذ · المخالفات',mods:['executions','violations'],color:'#ff9f0a'},
    {id:'files',name:'العقود والملفات',hint:'العقود · ملفات العملاء · التصديقات',mods:['contracts','attest'],color:'#30d158'},
    {id:'internal',name:'التحقيقات والطلبات',hint:'التحقيقات · الطلبات · الاستشارات',mods:['investigations','requests','consults'],color:'#bf5af2'}
  ];
  const ADD=[['cases','قضية'],['hearings','جلسة'],['taradi','جلسة تراضي'],['executions','طلب تنفيذ'],['violations','مخالفة'],
    ['contracts','عقد / ملف عميل'],['attest','تصديق'],['investigations','تحقيق'],['requests','طلب قانوني'],['consults','استشارة']];
  const NUM_FIELDS=['caseNo','ref_no','number','execNo','violationNo','bondNo','cr_no','customer_code','poaNo'];
  const norm=s=>String(s==null?'':s).toLowerCase().replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/[ً-ْ]/g,'').replace(/\s+/g,' ').trim();
  // بحث في كل سجلات الأقسام، المفتوح والمغلق، بالاسم أو أي رقم معروف.
  function search(term,mods,getRows,nameOf,limit=50){
    const q=norm(term);if(q.length<2)return[];const out=[];
    for(const m of mods)for(const r of getRows(m)||[]){if(!r||r.deleted)continue;
      const hay=norm([nameOf(m,r),...NUM_FIELDS.map(k=>r[k]),r.plaintiff,r.defendant,r.trade_name,r.subject,r.title].filter(Boolean).join(' '));
      if(hay.includes(q)){out.push({mod:m,r});if(out.length>=limit)return out}}
    return out;
  }
  const core={GROUPS,ADD,norm,search};
  if(typeof module==='object'&&module.exports){module.exports=core;return}
  root.EasyMode=core;

  /* ===== واجهة المتصفح ===== */
  const KEY='tamkeenEasyMode';
  const ls={get(){try{return localStorage.getItem(KEY)==='1'}catch(e){return false}},set(v){try{v?localStorage.setItem(KEY,'1'):localStorage.removeItem(KEY)}catch(e){}}};
  try{const u=new URL(location.href);if(u.searchParams.get('simple')==='1'){ls.set(true);u.searchParams.delete('simple');history.replaceState(null,'',u.pathname+u.search+(u.hash||'#easy'))}}catch(e){}
  if(location.hash==='#easy')ls.set(true);
  const CC=root.CommandCenter;
  const today=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
  const visible=m=>!!MODS[m]&&canSee(m)&&!(typeof uxHidden==='function'&&uxHidden(m));
  const nameOf=(m,r)=>CC.nameOf(m,r);
  const LABEL={cases:'قضية',hearings:'جلسة',taradi:'تراضي',executions:'تنفيذ',violations:'مخالفة',contracts:'عقد',attest:'تصديق',investigations:'تحقيق',requests:'طلب',consults:'استشارة'};
  const st={group:'',late:false,q:'',open:null};

  function applyChrome(){
    const on=ls.get();document.body.classList.toggle('easy-mode',on);
    const back=document.getElementById('backBtn');
    if(on&&back&&!document.getElementById('easyHomeBtn'))back.after(h('a',{id:'easyHomeBtn',class:'btn ghost sm',href:'#easy'},'⌂ الرئيسية'));
  }
  function exitEasy(){ls.set(false);document.body.classList.remove('easy-mode');document.getElementById('easyHomeBtn')?.remove();location.hash='home'}

  function addSheet(){
    const close=()=>ov.remove();
    const ov=h('div',{class:'easy-ov',onclick:e=>{if(e.target===ov)close()}},
      h('div',{class:'easy-sheet',role:'dialog','aria-label':'إضافة جديد'},
        h('div',{class:'easy-sheet-h'},h('b',null,'وش تبغى تضيف؟'),h('button',{type:'button',class:'btn ghost sm',onclick:close},'إغلاق')),
        h('div',{class:'easy-add'},...ADD.filter(([m])=>visible(m)).map(([m,l])=>h('a',{href:'#new-'+m,onclick:close},chip(m,'sm'),h('span',null,l))))));
    document.body.append(ov);ov.querySelector('a')?.focus();
  }

  function viewEasy(){
    const el=h('div',{class:'easy-page'});
    const q=h('input',{type:'search',class:'easy-q',placeholder:'ابحث: اسم، رقم قضية، رقم ملف…','aria-label':'بحث',value:st.q});
    q.oninput=()=>{st.q=q.value;paint()};
    let queue=[];
    const groups=()=>GROUPS.map(g=>({...g,mods:g.mods.filter(visible)})).filter(g=>g.mods.length);
    function row(x,withAction){
      const canAct=withAction&&!S.readOnly&&S.canWrite!==false&&x.next&&x.next.length;
      const more=canAct&&x.next.length>1;
      const id=x.mod+'/'+x.r.id;
      return h('div',{class:'easy-row'+(x.urgency?' '+x.urgency:'')},
        h('a',{class:'easy-row-main',href:'#'+x.mod+'-'+x.r.id},
          h('span',{class:'easy-tag'},LABEL[x.mod]||''),
          h('span',{class:'easy-row-t'},h('b',null,nameOf(x.mod,x.r)),h('small',null,(x.status||x.r.status||'')+(x.urgency==='late'?' · متأخر':x.urgency==='soon'?' · قريب':'')))),
        canAct?h('div',{class:'easy-row-a'},
          st.open===id&&more?x.next.map(to=>h('button',{type:'button',class:'btn sm',onclick:()=>{st.open=null;CC.advance(x,to,refresh)}},to))
            :[h('button',{type:'button',class:'btn sm primary',title:'نقل إلى: '+x.next[0],onclick:()=>CC.advance(x,x.next[0],refresh)},x.next[0]+' ✓'),
              more?h('button',{type:'button',class:'btn sm ghost','aria-label':'خيارات أخرى',onclick:()=>{st.open=id;paint()}},'⋯'):null]):null);
    }
    function paint(){
      const keep=document.activeElement===q;const gs=groups();
      const tiles=h('div',{class:'easy-tiles'},...gs.map(g=>{const items=queue.filter(x=>g.mods.includes(x.mod));const late=items.filter(x=>x.urgency==='late').length;
        return h('button',{type:'button',class:'easy-tile'+(st.group===g.id?' on':''),style:'--c:'+g.color,'aria-pressed':String(st.group===g.id),onclick:()=>{st.group=st.group===g.id?'':g.id;paint()}},
          h('span',{class:'easy-tile-n'},String(items.length)),h('b',null,g.name),h('small',null,g.hint),late?h('em',null,late+' متأخر'):null)}));
      let body;
      if(norm(st.q).length>=2){
        const res=search(st.q,gs.flatMap(g=>g.mods),m=>recs(m),nameOf);
        body=h('div',{class:'easy-list'},h('div',{class:'easy-list-h'},h('b',null,res.length?'نتائج البحث ('+res.length+(res.length>=50?'+':'')+')':'ما فيه نتائج')),
          ...res.map(x=>row({...x,status:x.r.status},false)));
      }else{
        const g=gs.find(x=>x.id===st.group);
        const rows=queue.filter(x=>(!g||g.mods.includes(x.mod))&&(!st.late||x.urgency==='late'));
        body=h('div',{class:'easy-list'},
          h('div',{class:'easy-list-h'},h('b',null,(g?g.name:'شغلي المفتوح')+' ('+rows.length+')'),
            h('label',{class:'easy-late'},h('input',{type:'checkbox',checked:st.late,onchange:e=>{st.late=e.target.checked;paint()}}),'المتأخر فقط')),
          ...(rows.length?rows.slice(0,150).map(x=>row(x,true)):[h('div',{class:'easy-empty'},'ما فيه شي هنا 👌')]),
          rows.length>150?h('div',{class:'easy-empty'},'يظهر أول 150؛ استخدم البحث'):null);
      }
      el.replaceChildren(
        h('div',{class:'easy-top'},
          h('div',null,h('h1',null,'هلا '+(S.me?.name||'')),h('p',null,'كل شغل القانونية في شاشة وحدة')),
          h('div',{class:'easy-top-a'},h('button',{type:'button',class:'btn primary easy-add-btn',onclick:addSheet},'+ إضافة'),h('button',{type:'button',class:'btn ghost sm',onclick:exitEasy},'الوضع الكامل'))),
        q,tiles,body,
        h('div',{class:'easy-foot'},h('a',{href:'#library'},'المكتبة القانونية'),h('a',{href:'#docs'},'المستندات'),h('a',{href:'#reports'},'التقارير')));
      if(keep){q.focus();try{q.setSelectionRange(q.value.length,q.value.length)}catch(e){}}
    }
    function refresh(){queue=CC.buildQueue(groups().flatMap(g=>g.mods.map(m=>({mod:m,label:LABEL[m]}))),m=>recs(m),m=>MODS[m],today());paint()}
    refresh();return{key:'easy',el,refresh};
  }
  root.viewEasy=viewEasy;

  const _route=route;
  route=function(){
    applyChrome();
    const a=(location.hash.slice(1)||'home').split('-')[0].split('~')[0];
    if(a==='easy')ls.set(true),applyChrome();
    if(!(a==='easy'||(ls.get()&&a==='home'&&!location.hash.includes('~'))))return _route();
    if(typeof uxCloseDrawerNow==='function')uxCloseDrawerNow();
    S.dirty=false;const v=viewEasy();S.view=v;
    {const bb=$('#backBtn');if(bb)bb.hidden=true}
    $('#view').replaceChildren(v.el);window.scrollTo(0,0);renderNav();
  };
  // رابط في القائمة الكاملة للانتقال إلى الوضع المبسط.
  if(typeof META==='object')META.easy=['home','#30d158'];
  if(typeof UXS==='object'&&Array.isArray(UXS.navBase)){const g=UXS.navBase[0];if(g&&!g.items.some(([k])=>k==='easy'))g.items.push(['easy','الوضع المبسط'])}

  const css=document.createElement('style');
  css.textContent=`body.easy-mode #rail,body.easy-mode #menuBtn,body.easy-mode #shareProgramBtn,body.easy-mode .topbar .search{display:none!important}
body.easy-mode .app{display:block!important}body.easy-mode .main{margin:0!important;max-width:none!important;width:100%!important}
.easy-page{max-width:880px;margin:0 auto;padding:4px 0 40px;display:flex;flex-direction:column;gap:14px}
.easy-top{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}
.easy-top h1{margin:0;font-size:1.6rem}.easy-top p{margin:2px 0 0;opacity:.7}
.easy-top-a{display:flex;gap:8px;align-items:center}.easy-add-btn{font-size:1.05rem;padding:10px 22px;border-radius:14px}
.easy-q{width:100%;box-sizing:border-box;font-size:1.1rem;padding:14px 16px;border-radius:14px}
.easy-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.easy-tile{position:relative;display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:14px;border-radius:16px;border:1px solid var(--line,rgba(127,127,127,.2));border-top:4px solid var(--c);background:var(--card,rgba(127,127,127,.08));color:inherit;font:inherit;cursor:pointer;text-align:start}
.easy-tile.on{outline:2px solid var(--c);outline-offset:-2px}.easy-tile-n{font-size:1.8rem;font-weight:800;color:var(--c)}
.easy-tile small{opacity:.65;font-size:.75rem}.easy-tile em{position:absolute;top:10px;inset-inline-end:10px;font-style:normal;font-size:.72rem;padding:2px 7px;border-radius:999px;background:rgba(255,69,58,.18);color:#ff453a}
.easy-list{display:flex;flex-direction:column;gap:8px}.easy-list-h{display:flex;justify-content:space-between;align-items:center;padding:0 4px}
.easy-late{display:flex;gap:6px;align-items:center;font-size:.85rem;cursor:pointer}
.easy-row{display:flex;align-items:center;gap:10px;padding:12px 14px;border-radius:14px;background:var(--card,rgba(127,127,127,.08));border-inline-start:4px solid transparent}
.easy-row.late{border-inline-start-color:#ff453a}.easy-row.soon{border-inline-start-color:#ff9f0a}
.easy-row-main{display:flex;align-items:center;gap:10px;flex:1;min-width:0;text-decoration:none;color:inherit}
.easy-tag{flex:none;font-size:.72rem;padding:3px 8px;border-radius:8px;background:rgba(127,127,127,.15)}
.easy-row-t{display:flex;flex-direction:column;min-width:0}.easy-row-t b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.easy-row-t small{opacity:.65}
.easy-row-a{display:flex;gap:6px;flex:none;flex-wrap:wrap;justify-content:flex-end}
.easy-empty{text-align:center;opacity:.6;padding:18px}
.easy-foot{display:flex;gap:16px;justify-content:center;font-size:.85rem;opacity:.75}
.easy-ov{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center;z-index:9999}
.easy-sheet{width:min(560px,100%);max-height:85vh;overflow:auto;background:var(--bg,#14141c);border-radius:20px 20px 0 0;padding:18px;box-sizing:border-box}
.easy-sheet-h{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}
.easy-add{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
.easy-add a{display:flex;align-items:center;gap:8px;padding:14px;border-radius:12px;background:rgba(127,127,127,.1);text-decoration:none;color:inherit}
@media (max-width:640px){.easy-tiles{grid-template-columns:repeat(2,1fr)}.easy-row{flex-wrap:wrap}.easy-row-a{width:100%;justify-content:flex-start}}`;
  document.head.append(css);
  applyChrome();
})(typeof window!=='undefined'?window:globalThis);
