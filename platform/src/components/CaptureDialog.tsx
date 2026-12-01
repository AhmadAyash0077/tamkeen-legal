"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { captureFile, captureText, createRecord } from "@/app/(app)/actions";
import { fieldsOf, TABLES, type TableKey } from "@/lib/fields";
import { ACCEPT, readFileText, sha256 } from "@/lib/client/read-file";
import { supabaseBrowser } from "@/lib/supabase/client";
import { FieldInput } from "./FieldInput";

const QUICK_TABLES: TableKey[] = ["tasks", "cases", "executions", "settlements", "violations", "contracts", "attestations", "investigations",
  "financial_claims", "legal_expenses", "instruments", "parties", "wholesale_profiles"];
const DRAFT_KEY = "capture-draft";

export function CaptureDialog({ open, onClose, initialFile }: { open: boolean; onClose: () => void; initialFile?: File | null }) {
  const router = useRouter();
  const [tab, setTab] = useState<"inbox" | "quick">("inbox");
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [table, setTable] = useState<TableKey>("tasks");
  const fileRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // استرجاع المسودة المحفوظة على هذا الجهاز (مزامنة مع عنصر الصفحة مباشرة)
      try { if (textRef.current && !textRef.current.value) textRef.current.value = localStorage.getItem(DRAFT_KEY) ?? ""; } catch { /* التخزين غير متاح */ }
    }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => { if (open && initialFile) void handleFile(initialFile); }, [open, initialFile]); // eslint-disable-line react-hooks/exhaustive-deps

  function saveDraft(v: string) {
    try { localStorage.setItem(DRAFT_KEY, v); } catch { /* التخزين غير متاح */ }
  }

  function done(href: string) {
    try { localStorage.removeItem(DRAFT_KEY); } catch { /* */ }
    if (textRef.current) textRef.current.value = "";
    setBusy(""); onClose(); router.push(href);
  }

  async function submitText() {
    setError(""); setBusy("جارٍ القراءة والتصنيف…");
    const text = textRef.current?.value ?? "";
    if (text.trim().length < 3) { setError("الصق نصًا أو أرفق ملفًا."); setBusy(""); return; }
    const r = await captureText(text, /\[\d{1,2}[:/]\d{2}/.test(text) || /واتساب|WhatsApp/i.test(text) ? "whatsapp" : "text");
    if (!r.ok) { setError(r.message); setBusy(""); return; }
    done(`/inbox/${r.data!.id}`);
  }

  async function handleFile(file: File) {
    setError("");
    try {
      setBusy("قراءة الملف داخل جهازك…");
      const { text: content, buf } = await readFileText(file, setBusy);
      const hash = await sha256(buf);
      setBusy("حفظ النسخة الأصلية…");
      let storagePath: string | null = null;
      const safe = file.name.replace(/[^\w.\-؀-ۿ]+/g, "_").slice(-100);
      const path = `${new Date().getFullYear()}/${crypto.randomUUID()}/${safe}`;
      const up = await supabaseBrowser().storage.from("documents").upload(path, file, { contentType: file.type || undefined, upsert: false });
      if (!up.error) storagePath = path;
      setBusy("التصنيف والبحث عن المعاملة المرتبطة…");
      const r = await captureFile({ name: file.name, mime: file.type, size: file.size, sha256: hash, storagePath, text: content.slice(0, 200_000) });
      if (!r.ok) { setError(r.message); setBusy(""); return; }
      if (!storagePath) setError("لم يُحفظ الملف الأصلي (تخزين الملفات غير مهيأ). حُفظ النص المستخرج فقط.");
      done(`/inbox/${r.data!.id}`);
    } catch (e) {
      setError((e as Error).message); setBusy("");
    }
  }

  async function submitQuick(form: FormData) {
    setError(""); setBusy("حفظ…");
    const input = Object.fromEntries([...form.entries()].map(([k, v]) => [k, String(v)]));
    const r = await createRecord(table, input);
    if (!r.ok) { setError(r.message); setBusy(""); return; }
    done(`/r/${r.data!.table}/${r.data!.id}`);
  }

  return (
    <dialog ref={dialogRef} onClose={onClose} onCancel={onClose}
      className="m-auto w-[min(640px,calc(100vw-24px))] max-h-[90dvh] rounded-2xl border border-line bg-surface text-fg p-0 shadow-card backdrop:bg-black/40">
      <div className="p-5 grid gap-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-semibold flex-1">إضافة</h2>
          <button className="text-muted text-sm" onClick={onClose} aria-label="إغلاق">إغلاق ✕</button>
        </div>
        <div role="tablist" className="flex gap-1 bg-surface-2 rounded-xl p-1 text-sm">
          {([["inbox", "لصق أو إرفاق (يصنفه النظام)"], ["quick", "إضافة سريعة بنوع محدد"]] as const).map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`flex-1 rounded-lg py-1.5 ${tab === k ? "bg-surface shadow-card font-semibold" : "text-muted"}`}>{l}</button>
          ))}
        </div>

        {tab === "inbox" ? (
          <>
            <textarea id="capture-text" ref={textRef} onChange={(e) => saveDraft(e.target.value)} rows={7} className="field resize-y"
              placeholder="الصق رسالة نصية أو واتساب أو نص إشعار أو حكم… أو اسحب ملفًا إلى هنا"
              onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) void handleFile(f); }}
              onPaste={(e) => { const f = e.clipboardData.files[0]; if (f) { e.preventDefault(); void handleFile(f); } }} />
            <div className="flex flex-wrap gap-2 items-center">
              <button className="btn btn-primary" disabled={!!busy} onClick={submitText}>قراءة واقتراح</button>
              <button className="btn" disabled={!!busy} onClick={() => fileRef.current?.click()}>إرفاق ملف أو صورة</button>
              <input ref={fileRef} type="file" accept={ACCEPT} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); e.target.value = ""; }} />
              <span className="text-xs text-muted">PDF، Word، صور، لقطات شاشة. القراءة تتم داخل جهازك.</span>
            </div>
          </>
        ) : (
          <form action={submitQuick} className="grid gap-3">
            <label className="grid gap-1 text-[13px]"><span>النوع</span>
              <select id="quick-table" className="field" value={table} onChange={(e) => setTable(e.target.value as TableKey)}>
                {QUICK_TABLES.map((t) => <option key={t} value={t}>{TABLES[t].label}</option>)}
              </select>
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              {table === "wholesale_profiles" && (
                <>
                  <label className="grid gap-1 text-[13px]"><span>اسم العميل أو المنشأة *</span><input id="q-party_name" name="party_name" required className="field" /></label>
                  <label className="grid gap-1 text-[13px]"><span>السجل التجاري</span><input id="q-cr" name="cr_number" dir="ltr" className="field" /></label>
                </>
              )}
              {fieldsOf(table).filter((f) => f.quick).map((f) => (
                <label key={`${table}-${f.key}`} className="grid gap-1 text-[13px]">
                  <span>{f.label}{f.required ? " *" : ""}</span>
                  <FieldInput field={f} name={f.key} />
                </label>
              ))}
            </div>
            <p className="text-xs text-muted">الحقول الأساسية فقط. تكمل البقية لاحقًا من ملف المعاملة.</p>
            <button className="btn btn-primary w-fit" disabled={!!busy}>حفظ</button>
          </form>
        )}

        {busy && <p role="status" className="text-sm text-accent">{busy}</p>}
        {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
      </div>
    </dialog>
  );
}
