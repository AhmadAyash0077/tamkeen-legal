/* 🛡️ عقود الموردين: قسم يفحص عقد المورد قبل التوقيع ويطلع المخاطر على تمكين.
   الصفحة نفسها في مجلد supplier-contracts وتشتغل داخل المتصفح، والحفظ في جدول sup_contracts (حساب المالك فقط، والتحقق في الخادم). */
(() => {
  const C = () => window.__CLOUD;
  const on = () => !!(C() && C().supTable && C().active && C().active());
  const T = () => { if (!on()) throw new Error('سجّل الدخول للبرنامج أولًا'); return C().supTable(); };
  const ok = r => { if (r.error) throw new Error(r.error.message || 'تعذر الاتصال بقاعدة البيانات'); return r.data; };
  const MAILX = /\.(pdf|docx|png|jpe?g|webp)$/i;
  const day = v => { const n = Number(v); if (!n) return ''; return new Date(n).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' }); };
  let drafts = [];
  window.__SUP = {
    list: async kind => { const out = []; for (let i = 0; ; i += 500) { const d = ok(await T().select('id,data').eq('kind', kind).order('id').range(i, i + 499)); out.push(...d); if (d.length < 500) return out; } },
    get: async (kind, id) => { const d = ok(await T().select('data').eq('kind', kind).eq('id', id).maybeSingle()); return d ? d.data : null; },
    set: async (kind, id, data) => { data = JSON.parse(JSON.stringify(data, (k, v) => typeof v === 'string' ? v.replace(/\u0000/g, '') : v)); ok(await T().upsert({ kind, id, data }, { onConflict: 'kind,id' })); },
    del: async (kind, id) => { ok(await T().delete().eq('kind', kind).eq('id', id)); },
    save: (name, blob) => saveFile(name, blob),
    mail: {
      link: './#team~mail',
      /* يستخدم خدمة «بريد العقود» الموجودة في البرنامج: قراءة فقط */
      list: async () => {
        const W = window.__WHOLESALE_MAIL; if (!W) throw new Error('خدمة البريد مو متاحة');
        let note = ''; if (W.sync) { try { await W.sync(); } catch (e) { if (/ربط Zoho|مخوّل|الدخول/.test(e.message || '')) throw e; if (!/1000/.test(e.message || '')) note = 'ما قدرت أحدّث البريد الحين، وهذي آخر رسايل وصلت.'; } }
        drafts = (await W.drafts()).filter(d => (d.attachments || []).some(a => MAILX.test(a.name))).sort((a, b) => Number(b.received || 0) - Number(a.received || 0));
        return { note, items: drafts.slice(0, 60).map(d => ({ id: d.id, subject: d.subject, sender: d.sender, date: day(d.received), files: d.attachments.map(a => ({ id: a.id, name: a.name, size: a.size })) })) };
      },
      file: async (id, fid) => { const d = drafts.find(x => x.id === id), a = d && d.attachments.find(x => x.id === fid); if (!a) throw new Error('الملف مو موجود'); return window.__WHOLESALE_MAIL.attachment(d, a); }
    }
  };
  window.supplierOk = () => !!(typeof S !== 'undefined' && S.me && S.me.isOwner && on());
  window.viewSupplier = function () {
    if (!window.supplierOk()) return { key: 'supplier', el: h('div', null, pageHead('عقود الموردين', 'تفتح بحساب مدير النظام بعد تسجيل الدخول.')) };
    const f = h('iframe', { class: 'sup-frame', src: 'supplier-contracts/index.html?v=1', title: 'عقود الموردين', allow: 'clipboard-read; clipboard-write' });
    const fit = () => { if (!f.isConnected) { window.removeEventListener('resize', fit); return; } const t = f.getBoundingClientRect().top + window.scrollY; f.style.height = Math.max(460, window.innerHeight - t - 14) + 'px'; };
    window.addEventListener('resize', fit); requestAnimationFrame(fit); setTimeout(fit, 400); setTimeout(fit, 1300);
    return { key: 'supplier', el: h('div', null, f) };
  };
  const css = document.createElement('style');
  css.textContent = '.content:has(.sup-frame){padding-block-end:14px!important}.sup-frame{display:block;width:100%;height:78vh;border:1px solid rgba(127,127,127,.22);border-radius:20px;background:#111413}@media(max-width:700px){.sup-frame{border-radius:14px}}';
  document.head.append(css);
})();
