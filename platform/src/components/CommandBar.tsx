"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { runCommand, type CommandResult } from "@/app/(app)/actions";

const EXAMPLES = [
  "ما أهم الإجراءات اليوم؟", "اعرض الجلسات هذا الأسبوع", "كم المبلغ المتبقي للتحصيل؟", "اعرض المخالفات التي تحتاج اعتراضًا",
  "ما العقود التي ستنتهي الشهر القادم؟", "جهز تقرير إنجازات شهر 11", "اعرض ملفات عملاء الجملة غير المكتملة", "مادة التكاليف القضائية",
];

export function CommandBar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState("");
  const [res, setRes] = useState<CommandResult | null>(null);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { d.showModal(); setTimeout(() => input.current?.focus(), 0); }
    if (!open && d.open) d.close();
  }, [open]);

  function run(text: string) {
    setQ(text);
    start(async () => {
      const r = await runCommand(text);
      if (r.ok) { setRes(r.data!); setErr(""); } else { setErr(r.message); setRes(null); }
    });
  }

  return (
    <dialog ref={ref} onClose={onClose} onCancel={onClose}
      className="mt-[8vh] mx-auto w-[min(760px,calc(100vw-24px))] max-h-[80dvh] rounded-2xl border border-line bg-surface text-fg p-0 shadow-card backdrop:bg-black/40">
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) run(q); }} className="border-b border-line p-3 flex gap-2">
        <input ref={input} id="command-input" value={q} onChange={(e) => setQ(e.target.value)} className="field border-0 shadow-none text-[15px]"
          placeholder="اكتب أمرًا أو ابحث برقم قضية أو اسم أو مرجع…" autoComplete="off" />
        <button className="btn btn-primary" disabled={pending}>تنفيذ</button>
      </form>
      <div className="p-4 overflow-y-auto max-h-[64dvh] grid gap-3">
        {pending && <p className="text-sm text-muted">جارٍ التنفيذ…</p>}
        {err && <p className="text-sm text-bad">{err}</p>}
        {!res && !pending && (
          <div className="grid gap-2">
            <p className="text-xs text-muted">أمثلة. ينفذ المساعد الاستعلامات المسموح بها فقط، ولا يعدّل أي بيانات دون تأكيدك.</p>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map((x) => <button key={x} type="button" onClick={() => run(x)} className="text-[13px] rounded-full border border-line px-3 py-1 hover:border-accent">{x}</button>)}
            </div>
          </div>
        )}
        {res && (
          <div className="grid gap-3">
            <h3 className="font-semibold">{res.title}</h3>
            {res.answer && <p className="text-[15px]">{res.answer}</p>}
            {res.rows && res.rows.length > 0 && (
              <div className="overflow-x-auto border border-line rounded-xl">
                <table className="w-full text-[13px]">
                  {res.columns && <thead className="bg-surface-2 text-muted text-xs"><tr>{res.columns.map((c) => <th key={c} className="text-start px-3 py-2 font-semibold">{c}</th>)}</tr></thead>}
                  <tbody className="divide-y divide-line">
                    {res.rows.map((r, i) => (
                      <tr key={i} className="hover:bg-surface-2">
                        {r.cells.map((c, j) => (
                          <td key={j} className="px-3 py-2 align-top">
                            {j === 0 && r.href ? (r.href.startsWith("http")
                              ? <a href={r.href} target="_blank" rel="noreferrer" className="text-accent">{c}</a>
                              : <Link href={r.href} onClick={onClose} className="text-accent">{c}</Link>) : c}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {res.note && <p className="text-xs text-muted">{res.note}</p>}
            {res.href && <Link href={res.href} onClick={onClose} className="btn w-fit">{res.hrefLabel ?? "فتح"}</Link>}
          </div>
        )}
      </div>
    </dialog>
  );
}
