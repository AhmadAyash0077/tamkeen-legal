/* مزامنة نافذ: يستقبل قائمة سندات الشركة من إضافة «لوحة سندات تمكين» في متصفح المسؤول ويحفظها في meta/nafith.
   - المصدر قراءة شاشة نافذ في متصفح المستخدم، وليس ربطًا رسميًا مع نافذ. يتحدث كل ما اتفتح نافذ والإضافة شغالة.
   - ملف العميل يرتبط بالسند برقم السند نفسه فقط (bond_no). لا مطابقة بالاسم ولا بالتاريخ ولا بالمبلغ.
   - لا يعدّل ملفات العملاء: حالة التوقيع تُحسب وقت العرض من حالة السند في نافذ. */
(function(root){
  'use strict';
  const TYPES={person:'شخصي',company:'شركة',single_owned:'مؤسسة','':'غير محدد'};
  const MAX=5000,LOG=80;
  const str=(v,n)=>String(v==null?'':v).replace(/[\u0000-\u001f]/g,' ').trim().slice(0,n);
  const num=v=>{const n=Number(v);return Number.isFinite(n)&&n>=0?n:0};
  const digits=v=>String(v==null?'':v).replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g,'');
  function clean(rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>MAX)return null;const seen=new Set(),out=[];
    for(const r of rows){if(!r||typeof r!=='object')return null;const u=str(r.u,60);if(!u||seen.has(u))return null;seen.add(u);
      out.push({u,n:str(r.n,160),t:TYPES[r.t]?r.t:'',N:str(r.N,40),v:num(r.v),s:str(r.s,40),sd:str(r.sd,80),d:/^\d{4}-\d{2}-\d{2}$/.test(r.d||'')?r.d:'',no:digits(r.no).slice(0,20)})}
    return out.sort((a,b)=>a.u<b.u?-1:1)}
  const sig=rows=>(rows||[]).map(r=>[r.u,r.n,r.t,r.N,r.v,r.s,r.sd,r.d,r.no].join('\u0001')).sort().join('\u0002');
  /* وش تغيّر بين قراءتين: سند جديد أو حالة تغيّرت */
  function changes(prev,next,at){
    if(!prev||!prev.length)return[];const m=new Map(prev.map(r=>[r.u,r]));const out=[];
    for(const r of next){const o=m.get(r.u);const base={at,no:r.no,n:r.n,v:r.v,to:r.sd};if(!o)out.push({...base,k:'new'});else if(o.s!==r.s)out.push({...base,k:'st',from:o.sd})}
    return out}
  const index=rows=>{const m=new Map(),dup=new Set();for(const r of rows||[])if(r.no){if(m.has(r.no))dup.add(r.no);m.set(r.no,r)}for(const k of dup)m.delete(k);return m};/* رقم مكرر: لا يُربط */
  const sum=a=>a.reduce((x,r)=>x+r.v,0);
  function totals(rows){const ap=rows.filter(r=>r.s==='approved'),pn=rows.filter(r=>r.s==='pending');const by=(a,f)=>{const m=new Map();for(const r of a){const k=f(r);const x=m.get(k)||{k,n:0,v:0};x.n++;x.v+=r.v;m.set(k,x)}return[...m.values()].sort((a,b)=>b.v-a.v)};
    return{all:{n:rows.length,v:sum(rows)},approved:{n:ap.length,v:sum(ap)},pending:pn.slice().sort((a,b)=>b.d.localeCompare(a.d)),type:by(ap,r=>TYPES[r.t]||TYPES['']),nat:by(ap,r=>r.N||'غير محدد')}}
  const core={clean,sig,changes,index,totals,digits,TYPES};
  if(typeof module!=='undefined'&&module.exports){module.exports=core;return}

  /* ===== البرنامج ===== */
  const N=root.NafithSync={core,doc:null,seen:null,map:new Map()};
  const safe=(f,d)=>{try{return f()}catch(e){console.warn('nafith-sync',e);return d}};
  const F=v=>Number(v).toLocaleString('en-US',{maximumFractionDigits:2});
  const cnt=n=>n===1?'سند واحد':n===2?'سندين':n>=3&&n<=10?n+' سندات':F(n)+' سند';
  const M=v=>F(v)+' ر.س';
  N.find=no=>N.map.get(digits(no))||null;

  let q=Promise.resolve();
  async function receive(m){
    if(!db||S.readOnly||S.canWrite!==true||!canAdmin())return;
    const rows=clean(m.rows);if(!rows||rows.length!==m.exp)return;/* قراءة ناقصة: لا تُحفظ */
    const at=new Date(Number(m.at)||Date.now()).toISOString();
    const cur=await db.doc('meta/nafith').get();const d=cur.exists?cur.data():{};
    if(d.at&&at<d.at){ack(m);return}
    if(sig(d.rows)!==sig(rows)){
      const ch=changes(d.rows,rows,at);
      const r=await writeDoc('meta','nafith',{rows,at,log:[...ch,...(d.log||[])].slice(0,LOG)},d.rev,{force:true});if(!r||!r.ok)return;
      audit('تحديث سندات نافذ','meta','nafith',ch.length?cnt(ch.length)+' اتغيرت':cnt(rows.length));if(ch.length)toast('سندات نافذ اتحدثت: '+cnt(ch.length)+' تغيّرت')}
    else{const s=(N.seen&&N.seen.at)||d.at||'';if(Date.parse(at)-Date.parse(s||0)>3600e3)await writeDoc('meta','nafith-seen',{at},null,{force:true})}
    ack(m)}
  const ack=m=>root.postMessage({tk:'nafith-ok',id:String(m.id||'')},location.origin);
  root.addEventListener('message',e=>{if(e.source!==root||e.origin!==location.origin||!e.data||e.data.tk!=='nafith-data')return;const m=e.data;q=q.then(()=>receive(m)).catch(x=>console.warn('nafith-sync',x))});

  function css(){if(document.getElementById('nfsCss'))return;document.head.append(h('style',{id:'nfsCss'},`
.nfs{margin-top:14px}.nfs-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:12px 0}
.nfs-c{padding:12px 14px;border-radius:16px;border:1px solid rgba(140,150,170,.25);border-top:3px solid var(--c,#6ee7c8);background:rgba(127,127,127,.05);min-width:0}
.nfs-c small,.nfs-s small{opacity:.75;font-size:12.5px}.nfs-c b{display:block;font-size:20px;font-variant-numeric:tabular-nums;line-height:1.5}
.nfs-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px}.nfs-s h3{margin:0 0 6px;font-size:14.5px}
.nfs-r{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid rgba(140,150,170,.18);font-size:13.5px}.nfs-r:last-child{border:0}.nfs-r span:first-child{min-width:0;overflow-wrap:anywhere}.nfs-r span:last-child{white-space:nowrap;font-variant-numeric:tabular-nums}
.nfs-t{max-height:60vh;overflow:auto}.nfs-t table{width:100%;border-collapse:collapse;font-size:13px}.nfs-t th,.nfs-t td{padding:7px 9px;text-align:start;border-bottom:1px solid rgba(140,150,170,.2)}.nfs-t td.n{white-space:nowrap;font-variant-numeric:tabular-nums}
.nfs-f{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px}.nfs-f input{flex:1;min-width:180px}
.nfs-file{display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-inline-start:4px solid var(--c)}@media print{.nfs{display:none}}`))}
  const COLOR={approved:'#30b27c',pending:'#e6a020',no_response:'#e6a020'};
  const color=r=>COLOR[r.s]||'#e0566b';
  const row=(a,b)=>h('div',{class:'nfs-r'},h('span',null,a),h('span',null,b));

  function listDlg(){const rows=N.doc.rows;const st=[...new Map(rows.map(r=>[r.s,r.sd]))];
    const inp=h('input',{type:'search',placeholder:'ابحث بالاسم أو رقم السند','aria-label':'بحث في السندات'}),sel=h('select',{'aria-label':'الحالة'},h('option',{value:''},'كل الحالات'),st.map(([k,l])=>h('option',{value:k},l))),out=h('div',{class:'nfs-t'}),info=h('p',{class:'small muted'});let lim=100;
    const files=new Map();for(const c of recs('contracts')){const n=digits(c.bond_no);if(n)files.set(n,c)}
    const draw=()=>{const t=inp.value.trim(),d=digits(t);const L=rows.filter(r=>(!sel.value||r.s===sel.value)&&(!t||r.n.includes(t)||(d&&r.no.includes(d)))).sort((a,b)=>b.d.localeCompare(a.d));
      info.textContent=cnt(L.length)+' بمجموع '+M(sum(L));
      out.replaceChildren(h('table',null,h('thead',null,h('tr',null,['المدين','النوع','الجنسية','المبلغ','الحالة','التاريخ','رقم السند','ملف العميل'].map(x=>h('th',null,x)))),h('tbody',null,L.slice(0,lim).map(r=>{const c=files.get(r.no);return h('tr',null,h('td',null,r.n||'بدون اسم'),h('td',null,TYPES[r.t]),h('td',null,r.N),h('td',{class:'n'},F(r.v)),h('td',{style:'color:'+color(r)},r.sd),h('td',{class:'n'},r.d),h('td',{class:'n'},r.no),h('td',null,c?h('a',{href:'#contracts-'+c.id,onclick:()=>dlg.close()},'فتح'):'—'))}))),L.length>lim?h('button',{class:'btn ghost',onclick:()=>{lim+=200;draw()}},'عرض المزيد'):'')};
    inp.oninput=sel.onchange=()=>{lim=100;draw()};const dlg=uxModal('سندات نافذ',h('div',null,h('div',{class:'nfs-f'},inp,sel),info,out));if(dlg)dlg.style.cssText='width:min(1100px,96vw);max-width:none';draw()}

  function panel(){const d=N.doc;if(!d||!Array.isArray(d.rows)||!d.rows.length)return null;const T=totals(d.rows);const pv=sum(T.pending);
    const at=[d.at,N.seen&&N.seen.at].filter(Boolean).sort().pop();
    const card=(l,v,s,c)=>h('div',{class:'nfs-c',style:'--c:'+c},h('small',null,l),h('b',null,v),h('small',null,s));
    return h('section',{class:'nfs fx-panel','aria-label':'سندات نافذ'},
      h('div',{class:'fx-kick'},'🏦 سندات نافذ'),h('h2',null,'السندات الموافق عليها '+M(T.approved.v)),
      h('p',{class:'fx-sub'},cnt(T.approved.n)+' · آخر قراءة من نافذ '+fmtTs(at)+'. تتحدث كل ما اتفتح نافذ على جهاز المسؤول.'),
      h('div',{class:'nfs-k'},card('في الانتظار',M(pv),T.pending.length?cnt(T.pending.length):'ما فيه سند ينتظر','#e6a020'),T.type.map(x=>card(x.k,M(x.v),cnt(x.n),'#5e8bff'))),
      h('div',{class:'nfs-2'},
        T.pending.length?h('div',{class:'nfs-s'},h('h3',null,'في الانتظار'),T.pending.slice(0,6).map(r=>row(r.n||'بدون اسم',M(r.v)+' · '+r.d))):null,
        h('div',{class:'nfs-s'},h('h3',null,'حسب الجنسية (الموافق عليها)'),T.nat.slice(0,8).map(x=>row(x.k,M(x.v)+' · '+cnt(x.n)))),
        (d.log||[]).length?h('div',{class:'nfs-s'},h('h3',null,'آخر التغييرات'),d.log.slice(0,6).map(x=>row((x.n||x.no)+' — '+(x.k==='new'?'سند جديد: '+x.to:x.from+' ← '+x.to),M(x.v)))):null),
      h('div',{class:'row',style:'margin-top:12px'},h('button',{type:'button',class:'btn',onclick:listDlg},'عرض كل السندات ('+d.rows.length+')')))}

  function fileBox(c){const r=c&&!c.deleted&&c.bond_no?N.find(c.bond_no):null;if(!r)return null;
    const diff=c.bond_amount!=null&&c.bond_amount!==''&&Number(digits(String(c.bond_amount).split('.')[0]))!==Math.trunc(r.v);
    return h('div',{id:'nfsFile',class:'panel nfs-file',style:'--c:'+color(r)},h('b',null,'🏦 حالة السند في نافذ: '+r.sd),h('span',{class:'small'},'رقم '+r.no+' · '+M(r.v)+(r.d?' · '+fmtG(r.d):'')+' · '+(r.n||'')),diff?h('span',{class:'pill warn'},'المبلغ في الملف يختلف عن نافذ'):null)}

  let ver=0;
  function mount(){const home=document.querySelector('.ux-home');if(!home||!N.doc)return;const old=home.querySelector('.nfs');if(old&&old.dataset.v===String(ver))return;
    const anchor=home.querySelector('.bcd')||home.querySelector('.fx-today');if(!anchor)return;css();const p=safe(panel,null);old&&old.remove();if(p){p.dataset.v=String(ver);anchor.after(p)}}
  let raf=0;const kick=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;safe(mount)})};

  /* توقيع السند الحالي: إذا نافذ يقول «تمت الموافقة» لنفس الرقم يُحسب موقّعًا */
  if(typeof uxBondSigned==='function'){const _s=uxBondSigned;uxBondSigned=function(c){if(_s(c))return true;const r=c&&c.bond_no?N.find(c.bond_no):null;return !!(r&&r.s==='approved')}}
  if(typeof viewDetail==='function'){const _v=viewDetail;viewDetail=function(mod,id){const v=_v(mod,id);if(mod!=='contracts')return v;
    const inject=()=>safe(()=>{v.el.querySelector('#nfsFile')?.remove();const main=v.el.querySelector('.mainc');const b=main&&fileBox(rec('contracts',id));if(!b)return;css();const ref=main.querySelector('#uxSgBox');if(ref)ref.after(b);else main.prepend(b)});
    const r0=v.refresh;v.refresh=f=>{r0&&r0(f);inject()};inject();return v}}

  let tries=0;const t=setInterval(()=>{if(++tries>1200)return clearInterval(t);if(typeof db==='undefined'||!db||!S.me.id)return;clearInterval(t);
    db.doc('meta/nafith').onSnapshot(s=>{N.doc=s.exists?s.data():null;N.map=index(N.doc&&N.doc.rows);ver++;kick();scheduleRender()},()=>{});
    db.doc('meta/nafith-seen').onSnapshot(s=>{N.seen=s.exists?s.data():null;ver++;kick()},()=>{});
    new MutationObserver(kick).observe(document.body,{childList:true,subtree:true});kick();
    if(canAdmin()&&!S.readOnly)root.postMessage({tk:'nafith-ready'},location.origin)},300);
})(typeof window!=='undefined'?window:globalThis);
