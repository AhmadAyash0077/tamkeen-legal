"""يبني preview-future.html من index.html الحالي: نفس البرنامج ببيانات وهمية وتخزين منفصل.
ما يلمس بيانات حقيقية: قاعدة محلية باسم مختلف، والسحابة مطفأة، وlocalStorage بمفتاح tlpv:."""
import pathlib,sys
root=pathlib.Path(__file__).resolve().parent.parent
s=(root/'index.html').read_text(encoding='utf-8')
shim='<script>(function(){try{var R=window.localStorage,P="tlpv:";function ks(){return Object.keys(R).filter(function(k){return k.indexOf(P)===0})}var S={getItem:function(k){return R.getItem(P+k)},setItem:function(k,v){R.setItem(P+k,String(v))},removeItem:function(k){R.removeItem(P+k)},clear:function(){ks().forEach(function(k){R.removeItem(k)})},key:function(i){var a=ks();return a[i]?a[i].slice(P.length):null},get length(){return ks().length}};Object.defineProperty(window,"localStorage",{configurable:true,get:function(){return S}})}catch(e){}})();</script>'
demo='<script src="v2/demo-data.js?v=1"></script><script>if(/[?&]sheet/.test(location.search)){window.print=function(){};document.write(\'<style>body.printing>*:not(.print-sheet){display:none!important}body.printing{background:#fff!important}body.printing .print-sheet{display:block!important;background:#fff;color:#000;position:fixed!important;inset:0;overflow:auto;z-index:2147483000;padding:18px!important}body.printing::before,body.printing::after{display:none!important}</style>\')}window.FX_NEW=1;document.documentElement.dataset.skin="silver";try{if(!localStorage.getItem("uxSkin")){localStorage.setItem("theme","\\"dark\\"");localStorage.setItem("uxSkin","\\"silver\\"")}localStorage.setItem("uxBriefOff","1")}catch(e){}addEventListener("DOMContentLoaded",()=>{const d=document.createElement("div");d.className="fx-demo";d.textContent="🧪 معاينة ببيانات وهمية — برنامجك الحقيقي ما تغيّر";document.body.append(d)})</script>'
rep=[('<meta charset="utf-8">','<meta charset="utf-8">'+shim+'<!--DEMO-->',1),
 ("const DBN='tamkeen-legal-local'","const DBN=/[?&]shots/.test(location.search)?'tamkeen-legal-shots'+((location.search.match(/[?&]db=(\\w+)/)||[])[1]||''):'tamkeen-legal-preview3'",1),
 ("const ready=(async()=>{idb=await open();for(const[k,v]of await all('docs'))mem.set(k,v);",
  "const ready=(async()=>{idb=await open();for(const[k,v]of await all('docs'))mem.set(k,v);if(![...mem.keys()].some(k=>['cases','executions','hearings'].includes(k.split('/')[0]))&&window.TL_DEMO){const t=new Date(Date.now()+3*3600e3).toISOString().slice(0,10);const D=window.TL_DEMO(t);for(const[c,arr]of Object.entries(D))if(Array.isArray(arr))for(const r of arr){const{id,...rest}=r;if(Array.isArray(rest.deadlines))rest.deadlines=rest.deadlines.map(x=>({kind:x.label,...x}));mem.set(c+'/'+id,rest)}}",1),
 ("  window.claude={use:async n=>{const mode=await start();","  window.__cloudOff={use:async n=>{const mode=await start();",1),
 ("<title>المساعد القانوني — تمكين الدولية</title>","<title>معاينة — المساعد القانوني (بيانات وهمية)</title>",1)]
for a,b,n in rep:
    if s.count(a)<1: sys.exit('missing: '+a[:60])
    s=s.replace(a,b,n)
s=s.replace('<!--DEMO-->',demo,1)
(root/'preview-future.html').write_text(s,encoding='utf-8')
print('ok')
