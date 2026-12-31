/* قراءة الملف داخل المتصفح: PDF نصي، PDF ممسوح، وورد، صورة. ما يطلع أي شي برا الجهاز. */
(function (root) {
'use strict';
const url = p => new URL(p, document.baseURI).href;
const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = url(src); s.onload = ok; s.onerror = () => no(new Error('ما قدرت أحمّل ' + src)); document.head.append(s); });
const once = {}; const lib = (k, f) => once[k] || (once[k] = f().catch(e => { delete once[k]; throw e; }));
const pdfjs = () => lib('pdf', async () => { const m = await import(url('lib/pdf.min.mjs')); m.GlobalWorkerOptions.workerSrc = url('lib/pdf.worker.min.mjs'); return m; });
const tess = () => lib('tess', () => load('lib/tesseract.min.js'));
const lang = l => lib('td' + l, async () => { const r = await fetch(url('lib/' + l + '.traineddata.gz')); if (!r.ok) throw new Error('ملف القراءة ناقص'); return new Uint8Array(await r.arrayBuffer()); });
const limit = (p, ms, m) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error(m)), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });
async function worker(l) {
  await tess(); const data = await lang(l);
  const start = blob => { const p = root.Tesseract.createWorker([{ code: l, data: data.slice() }], 1, { workerPath: url('lib/tesseract-worker.min.js'), corePath: url('lib/tesseract-core-simd-lstm.wasm.js'), cacheMethod: 'none', workerBlobURL: blob }); return limit(p, 45000, 'slow').catch(e => { p.then(w => w.terminate(), () => {}); throw e; }); };
  let w; try { w = await start(true); } catch (e) { try { w = await start(false); } catch (e2) { throw new Error('قارئ الصور ما اشتغل في هذا المتصفح. جرّب من الكمبيوتر، أو الصق نص العقد مباشرة.'); } }
  await w.setParameters({ tessedit_pageseg_mode: '3' }); return w;
}

/* يقرأ مجموعة صفحات (canvas) بعاملين على الأكثر */
async function ocr(getPage, idx, tick) {
  const out = [], n = Math.min(idx.length, (navigator.hardwareConcurrency || 2) >= 4 ? 2 : 1); let k = 0;
  const run = async () => {
    const ar = await worker('ara'); let en = null;
    try { while (k < idx.length) { const i = idx[k++]; const cv = await getPage(i); tick(i, 'start', cv);
      const a = (await ar.recognize(cv)).data; let e = null;
      if (root.CR_OCR.needsEnglish(a)) { if (!en) en = await worker('eng'); e = (await en.recognize(cv)).data; }
      const j = root.CR_OCR.join(a, e); out[i] = { ar: j.ar, en: j.en, conf: a.confidence }; cv.width = cv.height = 1; tick(i, 'done'); } }
    finally { ar.terminate(); if (en) en.terminate(); }
  };
  await Promise.all(Array.from({ length: n }, run)); return out;
}
async function readPdf(file, on) {
  const P = await pdfjs(), doc = await P.getDocument({ data: new Uint8Array(await file.arrayBuffer()), verbosity: 0 }).promise;
  const n = doc.numPages, txt = [], scan = []; on({ step: 'فتحت الملف', total: n, done: 0 });
  for (let i = 0; i < n; i++) { const t = root.CR_PDF.pageText((await (await doc.getPage(i + 1)).getTextContent()).items); txt[i] = t; if ((t.match(/[\u0621-\u064AA-Za-z\uFB50-\uFEFC]/g) || []).length < 120 || root.CR_PDF.broken(t)) scan.push(i); on({ step: 'أقرأ النص', total: n, done: i + 1 - scan.length }); }
  if (!scan.length) return { text: root.CR.joinPages(txt), pages: n, src: 'PDF نصي', conf: 0 };
  let done = n - scan.length; on({ step: 'أقرأ الصفحات كصور', total: n, done });
  const get = async i => { const pg = await doc.getPage(i + 1), v0 = pg.getViewport({ scale: 1 }), s = Math.min(3, 1660 / Math.min(v0.width, v0.height)), v = pg.getViewport({ scale: s }), cv = document.createElement('canvas'); cv.width = Math.round(v.width); cv.height = Math.round(v.height); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); await pg.render({ canvasContext: g, viewport: v }).promise; return cv; };
  const o = await ocr(get, scan, (i, w, cv) => { if (w === 'done') done++; on({ step: w === 'start' ? 'أقرأ صفحة ' + (i + 1) : 'خلصت صفحة ' + (i + 1), total: n, done, canvas: cv }); });
  const conf = scan.reduce((a, i) => a + o[i].conf, 0) / scan.length, en = scan.map(i => o[i].en).filter(Boolean);
  const ar = txt.map((t, i) => o[i] ? o[i].ar : t);
  return { text: root.CR.joinPages(ar) + (en.length ? '\n\n' + root.CR.joinPages(en) : ''), pages: n, src: 'PDF ممسوح', conf: Math.round(conf) };
}
async function readImages(files, on) {
  const get = async i => { const b = await createImageBitmap(files[i]), s = Math.min(3, Math.max(1, 1660 / Math.min(b.width, b.height))), k = Math.max(b.width, b.height) * s > 3400 ? 3400 / Math.max(b.width, b.height) : s, cv = document.createElement('canvas'); cv.width = Math.round(b.width * k); cv.height = Math.round(b.height * k); const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(b, 0, 0, cv.width, cv.height); return cv; };
  let done = 0; on({ step: 'أقرأ الصورة', total: files.length, done });
  const o = await ocr(get, files.map((_, i) => i), (i, w, cv) => { if (w === 'done') done++; on({ step: 'أقرأ صورة ' + (i + 1), total: files.length, done, canvas: cv }); });
  const en = o.map(x => x.en).filter(Boolean);
  return { text: root.CR.joinPages(o.map(x => x.ar)) + (en.length ? '\n\n' + root.CR.joinPages(en) : ''), pages: files.length, src: 'صورة', conf: Math.round(o.reduce((a, x) => a + x.conf, 0) / o.length) };
}
async function read(files, on) {
  files = [...files]; const f = files[0], nm = (f.name || '').toLowerCase();
  if (files.length > 1 && files.every(x => /^image\//.test(x.type))) return readImages(files, on);
  if (/pdf$/.test(f.type) || nm.endsWith('.pdf')) return readPdf(f, on);
  if (/^image\//.test(f.type) || /\.(png|jpe?g|webp|bmp)$/.test(nm)) return readImages([f], on);
  if (nm.endsWith('.docx')) { on({ step: 'أقرأ ملف الوورد', total: 1, done: 0 }); await lib('mam', () => load('lib/mammoth.browser.min.js')); const r = await root.mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() }); return { text: r.value, pages: 0, src: 'وورد', conf: 0 }; }
  if (/^text\//.test(f.type) || nm.endsWith('.txt')) return { text: await f.text(), pages: 0, src: 'نص', conf: 0 };
  throw new Error('النوع هذا ما أقرأه. ارفع PDF أو وورد docx أو صورة.');
}
root.CR_READ = { read, load, url };
})(window);
