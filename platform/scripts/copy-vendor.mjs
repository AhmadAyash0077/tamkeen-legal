// ينسخ ملفات القراءة الآلية (PDF وOCR العربي) إلى public/vendor لتُخدم من النظام نفسه،
// فلا يُرسل أي مستند أو صورة إلى خدمة خارجية. يعمل تلقائيًا بعد npm install.
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const nm = "node_modules";
const out = join("public", "vendor");
mkdirSync(join(out, "tesseract", "lang"), { recursive: true });

const copy = (from, to) => copyFileSync(join(nm, from), join(out, to));
copy("pdfjs-dist/build/pdf.worker.min.mjs", "pdf.worker.min.mjs");
copy("tesseract.js/dist/worker.min.js", "tesseract/worker.min.js");
for (const f of readdirSync(join(nm, "tesseract.js-core")).filter((f) => /^tesseract-core.*\.(js|wasm)$/.test(f))) {
  copy(`tesseract.js-core/${f}`, `tesseract/${f}`);
}
copy("@tesseract.js-data/ara/4.0.0_best_int/ara.traineddata.gz", "tesseract/lang/ara.traineddata.gz");
copy("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "tesseract/lang/eng.traineddata.gz");
console.log("vendor files copied to public/vendor");
