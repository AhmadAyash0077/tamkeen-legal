import Link from "next/link";
import { formatDual, formatTime } from "@/lib/format";
import { TYPE_LABEL, type IntakeType } from "@/lib/intake/classify";
import { requireSession } from "@/lib/session";

export const metadata = { title: "الوارد" };

const STATUS: Record<string, [string, string]> = {
  proposed: ["بانتظار مراجعتك", "bg-accent-soft text-accent"], needs_info: ["يحتاج استكمالًا", "bg-warn-soft text-warn"],
  open: ["جديد", "bg-accent-soft text-accent"], accepted: ["اعتُمد", "bg-ok-soft text-ok"], rejected: ["مرفوض", "bg-surface-2 text-muted"],
};

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { sb } = await requireSession();
  const all = (await searchParams).all === "1";
  let q = sb.from("intake_items").select("id, ref, source_kind, file_name, raw_text, detected_type, confidence, status, created_at, result_table, result_id")
    .is("deleted_at", null).order("created_at", { ascending: false }).limit(100);
  if (!all) q = q.in("status", ["open", "proposed", "needs_info"]);
  const { data, error } = await q;
  return (
    <div className="grid gap-4 max-w-[1100px]">
      <div className="flex flex-wrap justify-between items-end gap-3">
        <div>
          <h1 className="text-xl font-semibold">الوارد القانوني</h1>
          <p className="text-[13px] text-muted">أضف أي مستند أو صورة أو رسالة من زر «إضافة» أو بسحبه إلى الصفحة. يقرأه النظام ويقترح أين يُحفظ، ولا يُحفظ شيء قبل موافقتك.</p>
        </div>
        <Link href={all ? "/inbox" : "/inbox?all=1"} className="btn">{all ? "بانتظار المراجعة فقط" : "عرض الكل"}</Link>
      </div>
      {error && <p className="card p-4 text-bad">{error.message}</p>}
      <ul className="card divide-y divide-line">
        {(data ?? []).length === 0 && <li className="p-8 text-center text-muted">لا يوجد وارد بانتظار المراجعة.</li>}
        {(data ?? []).map((i) => {
          const [sl, sc] = STATUS[i.status] ?? [i.status, "bg-surface-2"];
          return (
            <li key={i.id}>
              <Link href={`/inbox/${i.id}`} className="flex gap-3 p-3.5 hover:bg-surface-2">
                <div className="min-w-0 flex-1 grid gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[14px]">{TYPE_LABEL[(i.detected_type ?? "unknown") as IntakeType] ?? i.detected_type}</span>
                    <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${sc}`}>{sl}</span>
                    {i.confidence !== null && i.status !== "accepted" && <span className="text-[11px] text-muted num">ثقة التصنيف {Math.round(Number(i.confidence) * 100)}%</span>}
                  </div>
                  <p className="text-[12.5px] text-muted truncate">{i.file_name ?? i.raw_text?.slice(0, 160)}</p>
                </div>
                <span className="text-xs text-muted num shrink-0">{formatDual(i.created_at)} {formatTime(i.created_at)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
