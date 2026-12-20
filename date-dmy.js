/* date-dmy.js — خانات التاريخ تظهر يوم-شهر-سنة (مثال 16-12-2026) مهما كانت لغة المتصفح.
   الخانة الأصلية input[type=date] تبقى كما هي (مخفية) وتحمل القيمة yyyy-mm-dd،
   فكل الكود القديم يقرأ ويكتب منها بدون تغيير. فوقها خانة نص تعرض وتستقبل يوم-شهر-سنة. */
(function(){
  'use strict';
  if (window.__dmyOn) return; window.__dmyOn = true;
  var P = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  var AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
  function digits(s){ return String(s||'').replace(/[٠-٩۰-۹]/g, function(c){ var i=AR.indexOf(c); return String(i>=0?i:FA.indexOf(c)); }); }
  function iso2dmy(v){ var m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(v||''); return m ? m[3]+'-'+m[2]+'-'+m[1] : ''; }
  function dmy2iso(s){
    var m=/^(\d{1,2})[-\/.\s](\d{1,2})[-\/.\s](\d{4})$/.exec(digits(s).trim()); if(!m) return null;
    var d=+m[1], mo=+m[2], y=+m[3]; if(mo<1||mo>12||d<1||y<1000) return null;
    var dt=new Date(Date.UTC(y,mo-1,d)); if(dt.getUTCDate()!==d||dt.getUTCMonth()!==mo-1) return null;
    return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');
  }
  // كتابة سريعة: 16122026 ← 16-12-2026
  function autoDash(s){
    s = digits(s).replace(/[\/.\s]/g,'-').replace(/[^\d-]/g,'');
    var parts=s.split('-');
    if (parts.length>1 && parts.length<=3 && parts[0].length<=2 && parts[1].length<=2 && (parts[2]||'').length<=4) return s;
    var d=s.replace(/-/g,'').slice(0,8); if(d.length>4) return d.slice(0,2)+'-'+d.slice(2,4)+'-'+d.slice(4);
    if(d.length>2) return d.slice(0,2)+'-'+d.slice(2); return d;
  }
  var HIDE = 'position:fixed!important;left:-10000px!important;top:0!important;width:1px!important;height:1px!important;opacity:0!important;pointer-events:none!important;margin:0!important;padding:0!important;border:0!important';

  function enhance(inp){
    if (inp.__dmy || !inp.isConnected || !inp.parentNode) return;
    inp.__dmy = true;
    var box = document.createElement('input');
    box.type = 'text'; box.className = ((inp.className||'') + ' dmy num').trim();
    box.dir = 'ltr'; box.inputMode = 'numeric'; box.maxLength = 10;
    // Chrome يتجاهل autocomplete=off ويطلع قائمة العناوين فوق الخانة؛ قيمة غير معروفة توقفها
    box.setAttribute('autocomplete', 'dmy-date-off'); box.name = 'dmy_' + Math.random().toString(36).slice(2, 8);
    box.setAttribute('autocorrect', 'off'); box.setAttribute('autocapitalize', 'off'); box.spellcheck = false;
    box.setAttribute('data-lpignore', 'true'); box.setAttribute('data-1p-ignore', 'true'); box.setAttribute('data-form-type', 'other');
    box.placeholder = 'يوم-شهر-سنة';
    if (inp.style.cssText) box.style.cssText = inp.style.cssText;
    var al = inp.getAttribute('aria-label'); box.setAttribute('aria-label', (al||'التاريخ') + ' (يوم-شهر-سنة)');
    box.title = 'اكتب التاريخ يوم-شهر-سنة، أو اضغط 📅 تختاره من التقويم';
    inp.__dmyBox = box;
    inp.setAttribute('tabindex','-1'); inp.setAttribute('aria-hidden','true');
    inp.style.cssText += ';' + HIDE;
    inp.parentNode.insertBefore(box, inp.nextSibling);

    function mirror(){ box.disabled = inp.disabled; box.readOnly = inp.readOnly; }
    function sync(){ if (document.activeElement !== box) box.value = iso2dmy(P.get.call(inp)); box.classList.remove('dmy-bad'); }
    try {
      Object.defineProperty(inp, 'value', { configurable:true,
        get: function(){ return P.get.call(this); },
        set: function(v){ P.set.call(this, v); sync(); } });
    } catch(e){}
    function commit(iso){
      if (P.get.call(inp) === iso) return;
      P.set.call(inp, iso);
      inp.dispatchEvent(new Event('input', {bubbles:true}));
      inp.dispatchEvent(new Event('change', {bubbles:true}));
    }
    function inRange(iso){ return (!inp.min || iso >= inp.min) && (!inp.max || iso <= inp.max); }
    function openPicker(){
      if (box.disabled || box.readOnly || typeof inp.showPicker !== 'function') return;
      var r = box.getBoundingClientRect();
      inp.style.setProperty('left', r.left+'px', 'important'); inp.style.setProperty('top', r.top+'px', 'important');
      inp.style.setProperty('width', r.width+'px', 'important'); inp.style.setProperty('height', r.height+'px', 'important');
      try { inp.showPicker(); } catch(e){}
      setTimeout(function(){ inp.style.setProperty('left','-10000px','important'); inp.style.setProperty('width','1px','important'); inp.style.setProperty('height','1px','important'); }, 400);
    }
    box.addEventListener('input', function(){
      var pos = box.selectionStart, before = box.value.length;
      box.value = autoDash(box.value);
      if (pos === before) box.setSelectionRange(box.value.length, box.value.length);
      var v = box.value.trim();
      if (!v){ box.classList.remove('dmy-bad'); commit(''); return; }
      var iso = dmy2iso(v);
      if (iso && inRange(iso)){ box.classList.remove('dmy-bad'); commit(iso); }
      else box.classList.toggle('dmy-bad', v.length >= 10);
    });
    box.addEventListener('blur', function(){ box.value = iso2dmy(P.get.call(inp)); box.classList.remove('dmy-bad'); });
    // التقويم يفتح من أيقونة 📅 بس. قبل كان يفتح بأي ضغطة على خانة فاضية، ونافذة التقويم
    // تاخذ الكيبورد فما تقدر تكتب. الحين الضغط على الخانة للكتابة، والأيقونة للتقويم.
    function onIcon(e){ var r = box.getBoundingClientRect(); return e.clientX >= r.right - 36; }
    box.addEventListener('mousemove', function(e){ box.style.cursor = onIcon(e) ? 'pointer' : 'text'; });
    box.addEventListener('click', function(e){ if (onIcon(e)) openPicker(); });
    box.addEventListener('keydown', function(e){ if (e.key === 'F4' || (e.altKey && e.key === 'ArrowDown')){ e.preventDefault(); openPicker(); } });
    inp.addEventListener('input', sync); inp.addEventListener('change', sync);
    new MutationObserver(mirror).observe(inp, {attributes:true, attributeFilter:['disabled','readonly']});
    mirror(); sync();
  }

  function scan(root){
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches('input[type=date]')) enhance(root);
    root.querySelectorAll('input[type=date]').forEach(enhance);
  }
  var css = document.createElement('style'); css.id = 'dmyCss';
  css.textContent =
    'input.dmy{background-image:none;padding-inline-end:34px!important;font-variant-numeric:tabular-nums;letter-spacing:.02em;text-align:left}'+
    'input.dmy{background:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%2399a3b3%27 stroke-width=%272%27 stroke-linecap=%27round%27%3E%3Crect x=%273%27 y=%275%27 width=%2718%27 height=%2716%27 rx=%272%27/%3E%3Cpath d=%27M16 3v4M8 3v4M3 10h18%27/%3E%3C/svg%3E") no-repeat right 10px center/16px 16px;cursor:text}'+
    'html[data-skin] input.dmy{background-image:url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%2399a3b3%27 stroke-width=%272%27 stroke-linecap=%27round%27%3E%3Crect x=%273%27 y=%275%27 width=%2718%27 height=%2716%27 rx=%272%27/%3E%3Cpath d=%27M16 3v4M8 3v4M3 10h18%27/%3E%3C/svg%3E")!important;background-repeat:no-repeat!important;background-position:right 10px center!important;background-size:16px 16px!important}'+
    'input.dmy.dmy-bad{border-color:#ff6b81!important;box-shadow:0 0 0 3px rgba(255,107,129,.18)!important}'+
    '.f input.dmy{min-width:0;max-width:100%}'+
    '.dual>span>input.dmy{min-width:128px;font-size:.95em}';
  function start(){
    document.head.appendChild(css);
    scan(document.body);
    new MutationObserver(function(list){
      for (var i=0;i<list.length;i++){ var a=list[i].addedNodes; for (var j=0;j<a.length;j++) if (a[j].nodeType===1) scan(a[j]); }
      document.querySelectorAll('input.dmy').forEach(function(b){ if (!b.previousSibling || !b.previousSibling.__dmy) b.remove(); });
    }).observe(document.body, {childList:true, subtree:true});
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  window.__dmy = { iso2dmy: iso2dmy, dmy2iso: dmy2iso, autoDash: autoDash, version: 3 };
})();
