/* المكتبة النظامية: سريان الأنظمة حسب تاريخها، التصفح حسب الجهة، والأساس النظامي لكل نموذج أو عقد.
   المصدر الوحيد للنصوص laws/*.json؛ لا يُولَّد هنا أي نص نظامي. */
(function(root){
'use strict';
const ORGS=[['gov','مجلس الوزراء','scale','#e6c174'],['saso','الجودة والمواصفات','check','#64d2ff'],['misa','الاستثمار والإقامة المميزة','layers','#30d158'],['sama','البنك المركزي (مؤسسة النقد)','coins','#ffc46b'],['sdaia','سدايا وحماية البيانات','shield','#a78bfa'],['hrsd','مكتب العمل','briefcase','#5ac8fa'],['mc','وزارة التجارة','book','#ff9f6b'],['moj','القضاء والتنفيذ','scale','#8eb9ef'],['gen','ضرائب وبلديات وأنظمة عامة','list','#9aa3b2']];
const SRC={hrsd:['وزارة الموارد البشرية والتنمية الاجتماعية','الملف الرسمي'],moj:['البوابة القانونية — وزارة العدل','البوابة القانونية'],mc:['وزارة التجارة','وزارة التجارة'],uqn:['جريدة أم القرى','أم القرى'],misa:['وزارة الاستثمار','وزارة الاستثمار'],ncar:['المركز الوطني للوثائق والمحفوظات','المركز الوطني للوثائق'],pr:['مركز الإقامة المميزة','موقع المركز'],sdaia:['الهيئة السعودية للبيانات والذكاء الاصطناعي','موقع سدايا']};
const srcOf=L=>SRC[L.src]||(L.custom?['مصدر مضاف','المصدر']:['هيئة الخبراء بمجلس الوزراء','هيئة الخبراء']);
const PENDING='لم يُعمل به بعد';
/* حالة النظام في يوم معيّن: يبدأ في تاريخ نفاذه ويُلغى في تاريخ إلغائه بدون تدخل */
function stateOn(L,today){if(L.rep&&today>=L.rep)return'لاغي';if(L.eff)return today>=L.eff?'ساري':PENDING;return L.st}
function applyDates(laws,today,overrides){for(const L of laws)if(!(overrides&&overrides[L.id]))L.st=stateOn(L,today);return laws}
/* يحوّل مراجع النموذج إلى مواد فعلية؛ المرجع اللي ما له نص يُسقط ولا يُعرض */
function resolve(type,laws){const out=[];for(const[id,n,why]of type.refs){const li=laws.findIndex(L=>L.id===id);if(li<0)continue;const ai=laws[li].a.findIndex(a=>a[0]===n);if(ai<0||laws[li].st==='لاغي')continue;out.push({li,ai,n,why,L:laws[li],a:laws[li].a[ai]})}return out}
function pack(type,items){const line=x=>`• ${x.L.t} — المادة ${x.n} (${x.why}):\n${x.a[2]}\nالمصدر: ${x.L.u}`;const now=items.filter(x=>x.L.st==='ساري'),next=items.filter(x=>x.L.st===PENDING);
  return`الأساس النظامي لـ «${type.t}» من مكتبة المساعد القانوني:\n\n${now.map(line).join('\n\n')}`+(next.length?`\n\nأنظمة صدرت ولم يبدأ العمل بها بعد (للاستعداد فقط، لا يُستند عليها الآن):\n\n${next.map(x=>line(x)+`\nيبدأ العمل به نحو: ${x.L.eff}`).join('\n\n')}`:'')+(type.notes.length?`\n\nتنبيهات:\n${type.notes.map(n=>'- '+n).join('\n')}`:'')}
const typeFor=(types,ctype)=>types.find(t=>t.ct.includes(ctype))||null;
const api={ORGS,srcOf,stateOn,applyDates,resolve,pack,typeFor,PENDING};
if(typeof module==='object'&&module.exports){module.exports=api;return}

let B=null,busy=null;
const today=()=>todayISO();
async function ready(){if(B&&UXL.data)return B;if(!busy)busy=(async()=>{await uxLawsLoad();const m=await fetch('laws/basis.json?v=20261230b').then(r=>{if(!r.ok)throw new Error('تعذر تحميل الأساس النظامي');return r.json()});B=m.types;return B})();try{return await busy}catch(e){busy=null;throw e}}
{const _load=uxLawsLoad;uxLawsLoad=async function(p){const d=await _load(p);applyDates(d.laws,today(),UXLX.cfg?.st);return d}}
const copyText=async t=>{try{await navigator.clipboard.writeText(t);toast('نُسخت المواد مع مصادرها')}catch(e){toast('تعذر النسخ')}};
const loadErr=e=>h('div',{class:'banner bad'},'تعذر تحميل المكتبة: '+(e.message||e));

function lawRow(L){return h('a',{href:'#law~'+L.id,class:'ux-law-li',onclick:()=>uxCloseDrawerNow()},h('b',null,L.t),h('small',null,[L.k,L.st+(L.st===PENDING?` (نحو ${L.eff})`:L.rep&&L.st!=='لاغي'?` — يُلغى نحو ${L.rep}`:''),L.a.length+(L.ocr?' قسم':' مادة'),srcOf(L)[0]].filter(Boolean).join(' · ')))}
function openOrg(id,t,ic,c){const rows=UXL.data.laws.filter(L=>(L.org||'gen')===id&&!L.hidden).sort((a,b)=>(a.st==='لاغي')-(b.st==='لاغي'));const list=h('div',{class:'ux-laws-list'});const f=h('input',{type:'search',placeholder:'ابحث باسم النظام','aria-label':'ابحث باسم النظام'});const paint=()=>{const w=uxNormAr(f.value).split(/\s+/).filter(Boolean);list.replaceChildren(...rows.filter(L=>w.every(x=>L.nt.includes(x))).map(lawRow))};f.oninput=paint;paint();
  uxDrawer({title:t,sub:'العدد: '+rows.length,icon:ic,color:c,items:[]});document.querySelector('.ux-dr-body').replaceChildren(f,list)}
function orgPanel(){const g=h('div',{class:'lb-orgs'});const next=h('div');const box=h('section',{class:'ux-panel',style:'--pc:#64d2ff'},h('div',{class:'ux-panel-h'},h('h2',null,h('span',{class:'ux-ph-ic'},icon('layers')),'المكتبة حسب الجهة')),next,g);
  g.append(h('div',{class:'ux-loading'},h('i'),'جارٍ تحميل المكتبة…'));
  uxLawsLoad().then(d=>{const laws=d.laws.filter(L=>!L.hidden);g.replaceChildren(...ORGS.map(([id,t,ic,c])=>{const n=laws.filter(L=>(L.org||'gen')===id).length;return h('button',{type:'button',class:'lb-org',style:'--c:'+c,onclick:()=>openOrg(id,t,ic,c)},h('span',{class:'lb-ic'},icon(ic)),h('b',null,t),h('small',null,n===1?'وثيقة واحدة':n===2?'وثيقتان':n<=10?n+' وثائق':n+' وثيقة'))}));
    const p=laws.filter(L=>L.st===PENDING).sort((a,b)=>a.eff.localeCompare(b.eff));next.replaceChildren(...p.map(L=>{const days=Math.round((Date.parse(L.eff)-Date.parse(today()))/864e5);const gone=laws.filter(x=>x.rep===L.eff).map(x=>x.t);return h('a',{class:'lb-next',href:'#law~'+L.id},h('b',null,'⏳ '+L.t),h('span',null,`صدر ويبدأ العمل به بعد نحو ${days} يومًا (${L.eff})`),gone.length?h('small',null,'يلغي: '+gone.join('، ')):null)}))}).catch(e=>g.replaceChildren(loadErr(e)));return box}

function basisList(type,compact){const items=resolve(type,UXL.data.laws);const now=items.filter(x=>x.L.st==='ساري'),next=items.filter(x=>x.L.st===PENDING);const row=x=>h('details',{class:'lb-art'},h('summary',null,h('span',{class:'lb-n'},'م '+x.n),h('span',{class:'lb-w'},h('b',null,x.why),h('small',null,x.L.t+(x.L.rep?` · يُلغى نحو ${x.L.rep}`:'')))),h('p',null,x.a[2]),h('a',{class:'btn sm ghost',href:'#law~'+x.L.id+'~'+x.ai},'فتحها في المكتبة'));
  return h('div',{class:'lb-basis'},type.notes.map(n=>h('div',{class:'banner warn'},n)),h('div',{class:'row'},h('button',{class:'btn sm',type:'button',onclick:()=>copyText(pack(type,items))},icon('copy'),'نسخ المواد كلها')),h('div',{class:'lb-arts'},now.map(row)),next.length?h('details',{class:'ux-det',open:!compact},h('summary',null,`يتغير مع الأنظمة الجديدة (${next.length})`),h('p',{class:'small muted'},'صدرت ولم يبدأ العمل بها. جهّز نماذجك عليها، ولا تستند عليها الآن.'),h('div',{class:'lb-arts'},next.map(row))):null)}
function basisPanel(){const chips=h('div',{class:'ux-chips',role:'tablist'}),out=h('div');const box=h('section',{class:'ux-panel',id:'lbBasis',style:'--pc:#30d158'},h('div',{class:'ux-panel-h'},h('h2',null,h('span',{class:'ux-ph-ic'},icon('shield')),'الأساس النظامي للنماذج والعقود')),h('p',{class:'small muted'},'اختر النموذج وتطلع لك المواد اللي يستند عليها بنصها ومصدرها. المواد مختارة للمساعدة والمراجعة النهائية عليك.'),chips,out);
  ready().then(types=>{let cur=types[0].k;const paint=()=>{chips.replaceChildren(...types.map(t=>h('button',{type:'button',role:'tab',class:'ux-chipf'+(t.k===cur?' on':''),'aria-selected':String(t.k===cur),onclick:()=>{cur=t.k;paint()}},t.t)));out.replaceChildren(basisList(types.find(t=>t.k===cur),true))};paint()}).catch(e=>out.replaceChildren(loadErr(e)));return box}
{const _vl=viewLibrary;viewLibrary=function(){const v=_vl();const p=v.el.querySelector('.ux-laws');css();const a=orgPanel(),b=basisPanel();p?p.after(a,b):v.el.append(a,b);return v}}

/* داخل سجل العقد أو السند */
function recordPanel(mod,r){if(!['contracts','bonds'].includes(mod))return null;css();const out=h('div');const d=h('details',{class:'panel lb-rec'},h('summary',null,'📚 الأساس النظامي'),out);let done=false;d.ontoggle=()=>{if(!d.open||done)return;done=true;out.replaceChildren(h('div',{class:'ux-loading'},h('i'),'جارٍ تحميل المواد…'));ready().then(types=>{const t=mod==='bonds'?types.find(x=>x.k==='bond'):typeFor(types,ctType(r));out.replaceChildren(t?basisList(t,true):h('p',{class:'small muted'},'ما فيه مواد محددة لهذا النوع. اختر النموذج الأقرب من ',h('a',{href:'#library'},'المكتبة القانونية'),'.'))}).catch(e=>{done=false;out.replaceChildren(loadErr(e))})};return d}

/* المستشار: يرفق نصوص المواد بالطلب بدل الاعتماد على الذاكرة */
const ADV={'نموذج فتح حساب توريد':'supply','عقد توريد بالآجل':'supply','عقد تركيب':'install','سند لأمر':'bond','إقرار مديونية أو تسوية':'ack','كفالة':'guar','إنذار أو إخطار مطالبة':'notice','تفويض أو وكالة':'poa','عقد عمل':'labor','سياسة خصوصية أو نموذج بيانات':'privacy'};
const last=ADV_TYPES['سؤال حر'];delete ADV_TYPES['سؤال حر'];
for(const k of Object.keys(ADV))ADV_TYPES[k]=`صُغ «${k}» باسم الشركة، كاملًا وجاهزًا للمراجعة، واستند فقط على المواد المرفقة من المكتبة واذكر رقم المادة واسم النظام عند كل بند يستند عليها.`;
ADV_TYPES['سؤال حر']=last;
function context(advType){const k=ADV[advType];if(!k)return'';if(!B||!UXL.data)return null;const t=B.find(x=>x.k===k);return t?'\n\n'+pack(t,resolve(t,UXL.data.laws)):''}

function css(){if(document.getElementById('lbCss'))return;document.head.append(h('style',{id:'lbCss'},`
.lb-orgs{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-top:10px}
.lb-org{display:flex;flex-direction:column;align-items:flex-start;gap:4px;padding:14px;border-radius:16px;text-align:start;font:inherit;color:inherit;cursor:pointer;background:color-mix(in srgb,var(--c) 9%,transparent);border:1px solid color-mix(in srgb,var(--c) 28%,transparent);transition:transform .15s,border-color .15s}
.lb-org:hover,.lb-org:focus-visible{transform:translateY(-2px);border-color:var(--c)}
.lb-ic{color:var(--c);width:24px;height:24px;display:inline-grid}.lb-org small,.lb-next small,.lb-w small{opacity:.75;font-size:12px}
.lb-next{display:flex;flex-direction:column;gap:2px;padding:12px 14px;margin-top:8px;border-radius:14px;color:inherit;text-decoration:none;background:rgba(255,196,107,.09);border:1px solid rgba(255,196,107,.35)}
.lb-basis{display:flex;flex-direction:column;gap:10px;margin-top:12px}.lb-arts{display:grid;gap:8px}
.lb-art{border:1px solid rgba(127,127,127,.22);border-radius:14px;padding:10px 12px}.lb-art summary{display:flex;gap:10px;align-items:center;cursor:pointer;list-style:none}.lb-art summary::-webkit-details-marker{display:none}
.lb-n{flex:none;min-width:52px;text-align:center;padding:4px 8px;border-radius:10px;background:rgba(48,209,88,.14);font-weight:700;font-variant-numeric:tabular-nums}.lb-w{display:flex;flex-direction:column;min-width:0}
.lb-art p{white-space:pre-wrap;line-height:1.9;margin:10px 0}.lb-rec>summary{cursor:pointer;font-weight:700}
@media(max-width:480px){.lb-orgs{grid-template-columns:1fr 1fr}}`))}
root.LegalBasis={...api,ready,context,recordPanel};
})(typeof globalThis!=='undefined'?globalThis:this);
