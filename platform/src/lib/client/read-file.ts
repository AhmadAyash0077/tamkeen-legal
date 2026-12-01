"use client";

// قراءة نص المستند داخل المتصفح نفسه. لا يُرسل الملف إلى أي خدمة قراءة خارجية.
export const ACCEPT = ".pdf,.docx,.txt,.eml,.png,.jpg,.jpeg,.webp,.heic,image/*,application/pdf,text/plain";
const MAX = 50 * 1024 * 1024;

export async function sha256(buf: ArrayBuffer) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function pdfText(buf: ArrayBuffer, onProgress?: (m: string) => void) {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/vendor/pdf.worker.min.mjs";
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const parts: string[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, 30); i++) {
    onProgress?.(`قراءة الصفحة ${i} من ${doc.numPages}`);
    const page = await doc.getPage(i);
    const c = await page.getTextContent();
    parts.push(c.items.map((it) => ("str" in it ? it.str : "")).join(" "));
  }
  const text = parts.join("\n").trim();
  // PDF ممسوح ضوئيًا دون نص: يُقرأ بالتعرف الضوئي على الصفحة الأولى
  if (text.replace(/\s/g, "").length < 20 && doc.numPages > 0) {
    onProgress?.("الملف صورة ممسوحة: تعرّف ضوئي على الصفحة الأولى");
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement("canvas");
    canvas.width = viewport.width; canvas.height = viewport.height;
    await page.render({ canvasContext: canvas.getContext("2d")!, viewport }).promise;
    return ocr(canvas, onProgress);
  }
  return text;
}

async function ocr(src: HTMLCanvasElement | Blob, onProgress?: (m: string) => void) {
  const { createWorker } = await import("tesseract.js");
  onProgress?.("تجهيز القراءة الآلية العربية (أول مرة قد تستغرق دقيقة)");
  const worker = await createWorker(["ara", "eng"], 1, {
    workerPath: "/vendor/tesseract/worker.min.js",
    corePath: "/vendor/tesseract",
    langPath: "/vendor/tesseract/lang",
    logger: (m: { status: string; progress: number }) => m.status === "recognizing text" && onProgress?.(`قراءة النص ${Math.round(m.progress * 100)}%`),
  });
  try {
    const r = await worker.recognize(src);
    return r.data.text ?? "";
  } finally {
    await worker.terminate();
  }
}

export async function readFileText(file: File, onProgress?: (m: string) => void): Promise<{ text: string; buf: ArrayBuffer }> {
  if (file.size > MAX) throw new Error("الملف أكبر من 50 ميجابايت.");
  const buf = await file.arrayBuffer();
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return { text: await pdfText(buf, onProgress), buf };
  if (name.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    return { text: (await mammoth.extractRawText({ arrayBuffer: buf })).value, buf };
  }
  if (file.type.startsWith("text/") || name.endsWith(".txt") || name.endsWith(".eml")) return { text: new TextDecoder().decode(buf), buf };
  if (file.type.startsWith("image/")) return { text: await ocr(new Blob([buf], { type: file.type }), onProgress), buf };
  return { text: "", buf };
}
