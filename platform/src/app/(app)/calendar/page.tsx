import Link from "next/link";
import { formatGregorian, formatHijri, formatTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { nowMs } from "@/lib/clock";

export const metadata = { title: "التقويم" };

const KIND: Record<string, [string, string]> = {
  hearing: ["جلسة", "bg-accent-soft text-accent"], settlement_session: ["صلح", "bg-ok-soft text-ok"],
  objection_deadline: ["اعتراض", "bg-warn-soft text-warn"], judgment_objection: ["اعتراض على حكم", "bg-warn-soft text-warn"],
  contract_end: ["انتهاء عقد", "bg-bad-soft text-bad"], investigation: ["تحقيق", "bg-surface-2 text-muted"], task: ["مهمة", "bg-surface-2 text-muted"],
};

export default async function CalendarPage() {
  const { sb } = await requireSession();
  const start = new Date(nowMs() - 86_400_000).toISOString();
  const end = new Date(nowMs() + 90 * 86_400_000).toISOString();
  const { data, error } = await sb.from("calendar_events").select("id, kind, title, starts_at, all_day, source_table, source_id, record_ref")
    .gte("starts_at", start).lte("starts_at", end).order("starts_at");
  const days = new Map<string, NonNullable<typeof data>>();
  for (const e of data ?? []) {
    const k = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date(e.starts_at));
    days.set(k, [...(days.get(k) ?? []), e]);
  }
  return (
    <div className="grid gap-4 max-w-[900px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">التقويم القانوني</h1>
          <p className="text-[13px] text-muted">كل المواعيد في مكان واحد: الجلسات والتراضي ومواعيد الاعتراض وانتهاء العقود والتحقيقات والمهام. تُضاف وتتحدث تلقائيًا من الملفات، ولا تُكتب يدويًا.</p>
        </div>
        <a href="/calendar/export" className="btn">تنزيل (ICS) لتقويم Apple وGoogle وOutlook</a>
      </div>
      {error && <p className="card p-4 text-bad">{error.message}</p>}
      {days.size === 0 && <p className="card p-8 text-center text-muted">لا توجد مواعيد خلال 90 يومًا.</p>}
      {[...days.entries()].map(([day, list]) => (
        <section key={day} className="card p-4 grid gap-2">
          <h2 className="text-sm font-semibold">{formatHijri(`${day}T12:00:00+03:00`, "ar", true)} <span className="text-muted font-normal">· {formatGregorian(`${day}T12:00:00+03:00`)}</span></h2>
          <ul className="divide-y divide-line">
            {list.map((e) => {
              const [l, c] = KIND[e.kind] ?? [e.kind, "bg-surface-2"];
              const t = e.source_table === "hearings" || e.source_table === "judgments" ? "cases" : e.source_table;
              return (
                <li key={e.id} className="flex gap-3 py-2 items-center text-[13.5px]">
                  <span className="w-14 text-muted num shrink-0">{e.all_day ? "اليوم كله" : formatTime(e.starts_at)}</span>
                  <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 shrink-0 ${c}`}>{l}</span>
                  <span className="flex-1 truncate">{e.title}</span>
                  {t !== "hearings" && <Link href={`/r/${t}/${e.source_id}`} className="text-accent text-[12.5px] num" dir="ltr">{e.record_ref}</Link>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
