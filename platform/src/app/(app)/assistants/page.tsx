import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDual, formatTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { DismissButton, RunButton } from "./AssistantClient";

export const metadata = { title: "الفريق الإلكتروني" };

const ENGINE: Record<string, string> = { rules: "قواعد ثابتة", retrieval: "بحث في مكتبة الأنظمة", ai: "ذكاء اصطناعي" };

export default async function AssistantsPage() {
  const { sb, can } = await requireSession();
  if (!can("assistants")) notFound();
  const [{ data: team }, { data: findings }] = await Promise.all([
    sb.from("assistants").select("*").order("key"),
    sb.from("assistant_findings").select("id, assistant, title, detail, suggestion, severity, source_table, source_id, record_ref, first_seen")
      .is("resolved_at", null).is("dismissed_at", null).order("severity").order("first_seen", { ascending: false }).limit(300),
  ]);
  const byKey = new Map<string, NonNullable<typeof findings>>();
  (findings ?? []).forEach((f) => byKey.set(f.assistant, [...(byKey.get(f.assistant) ?? []), f]));
  const canRun = can("assistants", "edit");

  return (
    <div className="grid gap-4 max-w-[1180px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">الفريق الإلكتروني</h1>
          <p className="text-[13px] text-muted">كل موظف محرك يعمل على قاعدة البيانات مباشرة كل 15 دقيقة (عند تفعيل الجدولة)، ويكتب ملاحظاته دون تكرار، ويغلقها تلقائيًا عند زوال سببها. لا ينفذ أي إجراء قانوني أو مالي بنفسه.</p>
        </div>
        {canRun && <RunButton label="تشغيل الفريق الآن" />}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {(team ?? []).map((a) => {
          const list = byKey.get(a.key) ?? [];
          const state = a.last_run_at === null ? ["لم يعمل بعد", "bg-surface-2 text-muted"] : a.last_ok ? ["يعمل", "bg-ok-soft text-ok"] : ["متعطل", "bg-bad-soft text-bad"];
          return (
            <section key={a.key} className="card p-4 grid gap-2 content-start">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold flex-1">{a.name_ar}</h2>
                <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${state[1]}`}>{state[0]}</span>
                {canRun && <RunButton keyName={a.key} label="تشغيل" small />}
              </div>
              <p className="text-[12.5px] text-muted">{a.description} · {ENGINE[a.engine]}</p>
              {a.last_run_at && <p className="text-[11.5px] text-muted">آخر تشغيل {formatDual(a.last_run_at)} {formatTime(a.last_run_at)}{a.last_duration_ms !== null ? ` · ${a.last_duration_ms} ملي ثانية` : ""}</p>}
              {a.last_ok === false && <p className="text-[12px] text-bad">الخطأ: {a.last_error === "law_library_empty" ? "مكتبة الأنظمة غير محمّلة (شغّل scripts/load-laws.mjs)" : a.last_error}</p>}
              {list.length > 0 && (
                <ul className="divide-y divide-line text-[13px]">
                  {list.slice(0, 8).map((f) => (
                    <li key={f.id} className="py-1.5 flex gap-2 items-start">
                      <span className={`mt-1.5 size-2 rounded-full shrink-0 ${f.severity === "high" ? "bg-bad" : f.severity === "medium" ? "bg-warn" : "bg-line"}`} />
                      <div className="flex-1 min-w-0">
                        {f.source_id ? <Link href={`/r/${f.source_table}/${f.source_id}`} className="font-semibold hover:text-accent">{f.title}</Link> : <b>{f.title}</b>}
                        <div className="text-muted text-[12px]">{[f.detail, f.suggestion].filter(Boolean).join(" · ")}</div>
                      </div>
                      {canRun && <DismissButton id={f.id} />}
                    </li>
                  ))}
                  {list.length > 8 && <li className="py-1.5 text-muted text-[12px]">و{list.length - 8} ملاحظة أخرى</li>}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
