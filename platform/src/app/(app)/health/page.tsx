import { notFound } from "next/navigation";
import { formatDual, formatTime } from "@/lib/format";
import { requireSession } from "@/lib/session";
import { nowMs } from "@/lib/clock";

export const metadata = { title: "سلامة النظام" };

type H = {
  checked_at: string;
  database: { ok: boolean; size: string; version: string };
  audit_chain: { ok: boolean; checked: number; first_broken_id: number | null };
  last_backup: { started_at: string; finished_at: string; ok: boolean; destination: string; size_bytes: number; error: string | null } | null;
  last_restore_test: { started_at: string; ok: boolean; error: string | null } | null;
  scheduler: { available: boolean; jobs?: { name: string; schedule: string; active: boolean; last_status: string | null; last_run: string | null }[] };
  assistants: { key: string; name: string; enabled: boolean; last_run_at: string | null; ok: boolean | null; error: string | null; open: number }[];
  law_library: { articles: number; version: string | null };
  inbox_pending: number;
  incomplete: { cases_without_number: number; executions_without_claim: number; drafts: number };
  last_change: string | null;
  active_emergency: number;
};

type State = "ok" | "bad" | "unknown" | "off";
const BADGE: Record<State, [string, string]> = {
  ok: ["يعمل (تم التحقق)", "bg-ok-soft text-ok"], bad: ["مشكلة", "bg-bad-soft text-bad"],
  unknown: ["غير مؤكد", "bg-warn-soft text-warn"], off: ["غير مفعّل", "bg-surface-2 text-muted"],
};
const when = (s?: string | null) => (s ? `${formatDual(s)} ${formatTime(s)}` : "—");

function Item({ title, state, detail }: { title: string; state: State; detail: React.ReactNode }) {
  const [l, c] = BADGE[state];
  return (
    <li className="flex gap-3 py-3 items-start">
      <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 shrink-0 w-[118px] text-center ${c}`}>{l}</span>
      <div className="min-w-0"><div className="font-semibold text-[14px]">{title}</div><div className="text-[12.5px] text-muted">{detail}</div></div>
    </li>
  );
}

export default async function HealthPage() {
  const { sb, can } = await requireSession();
  if (!can("health")) notFound();
  const t0 = nowMs();
  const { data, error } = await sb.rpc("system_health");
  const latency = nowMs() - t0;
  const h = data as H | null;
  // فحص فعلي للتخزين: محاولة قراءة قائمة الحاوية، وليس افتراض أنها تعمل
  const storage = await sb.storage.from("documents").list("", { limit: 1 });
  const ageDays = (s?: string | null) => (s ? (nowMs() - new Date(s).getTime()) / 86_400_000 : Infinity);

  return (
    <div className="grid gap-4 max-w-[980px]">
      <div>
        <h1 className="text-xl font-semibold">سلامة النظام</h1>
        <p className="text-[13px] text-muted">لا تُعرض أي خدمة على أنها تعمل إلا بعد فحصها الآن أو بسجل تشغيل فعلي. آخر فحص: {h ? when(h.checked_at) : "—"}</p>
      </div>
      {error && <p className="card p-4 text-bad">تعذر الفحص: {error.message}</p>}
      {h && (
        <ul className="card px-4 divide-y divide-line">
          <Item title="قاعدة البيانات" state="ok" detail={`استجابت خلال ${latency} ملي ثانية · الحجم ${h.database.size} · PostgreSQL ${h.database.version}`} />
          <Item title="تخزين المستندات" state={storage.error ? "bad" : "ok"} detail={storage.error ? `تعذر الوصول: ${storage.error.message}` : "الحاوية الخاصة متاحة وقابلة للقراءة"} />
          <Item title="سجل التدقيق" state={h.audit_chain.ok ? "ok" : "bad"}
            detail={h.audit_chain.ok ? `السلسلة سليمة (${h.audit_chain.checked} عملية) · آخر تعديل ${when(h.last_change)}` : `انكسرت السلسلة عند العملية ${h.audit_chain.first_broken_id}`} />
          <Item title="آخر نسخة احتياطية" state={!h.last_backup ? "bad" : h.last_backup.ok && ageDays(h.last_backup.finished_at) <= 7 ? "ok" : "bad"}
            detail={!h.last_backup ? "لا يوجد أي نسخ احتياطي مسجل. شغّل scripts/backup.sh (انظر دليل التشغيل)." : `${when(h.last_backup.finished_at)} · ${h.last_backup.ok ? "ناجحة" : `فشلت: ${h.last_backup.error}`} · ${h.last_backup.destination ?? ""}`} />
          <Item title="اختبار الاستعادة" state={!h.last_restore_test ? "bad" : h.last_restore_test.ok && ageDays(h.last_restore_test.started_at) <= 31 ? "ok" : "bad"}
            detail={!h.last_restore_test ? "لم يُختبر استرجاع أي نسخة بعد." : `${when(h.last_restore_test.started_at)} · ${h.last_restore_test.ok ? "نجحت الاستعادة ومطابقة الأعداد" : `فشل: ${h.last_restore_test.error}`}`} />
          <Item title="الجدولة (التنبيهات والفريق والتقارير التلقائية)" state={!h.scheduler.available ? "off" : h.scheduler.jobs?.every((j) => j.active && j.last_status !== "failed") ? (h.scheduler.jobs.some((j) => j.last_run) ? "ok" : "unknown") : "bad"}
            detail={!h.scheduler.available ? "امتداد pg_cron غير مفعّل في قاعدة البيانات، فالفريق يعمل عند الضغط على «تشغيل» فقط." :
              h.scheduler.jobs?.map((j) => `${j.name}: ${j.last_run ? `${j.last_status} ${when(j.last_run)}` : "لم يعمل بعد"}`).join(" · ")} />
          <Item title="الفريق الإلكتروني" state={h.assistants.some((a) => a.enabled && a.ok === false) ? "bad" : h.assistants.every((a) => a.last_run_at) ? "ok" : "unknown"}
            detail={h.assistants.map((a) => `${a.name}: ${a.last_run_at === null ? "لم يعمل" : a.ok ? `يعمل (${a.open})` : "متعطل"}`).join(" · ")} />
          <Item title="مكتبة الأنظمة" state={h.law_library.articles > 0 ? "ok" : "off"}
            detail={h.law_library.articles > 0 ? `${h.law_library.articles} مادة · نسخة ${h.law_library.version}` : "غير محمّلة. المستشار القانوني لا يعمل بدونها."} />
          <Item title="الذكاء الاصطناعي" state="off" detail="غير مفعّل بقرار المشروع. التصنيف والاستخراج قواعدي، والقراءة الآلية داخل الجهاز، ولا يُرسل أي مستند لخدمة خارجية." />
          <Item title="التكاملات الحكومية (ناجز، تراضي، نافذ، إيفاء...)" state="off" detail="لا يوجد ربط مباشر: لا واجهة رسمية متاحة. البديل المعمول به: إضافة الإشعارات والملفات إلى الوارد." />
          <Item title="البريد والتنبيهات الخارجية" state="off" detail="غير مهيأ. التنبيهات تظهر داخل النظام في شاشة اليوم." />
          <Item title="معاملات تحتاج استكمالًا" state={h.inbox_pending + h.incomplete.drafts > 0 ? "unknown" : "ok"}
            detail={`وارد بانتظار المراجعة ${h.inbox_pending} · قضايا دون رقم ${h.incomplete.cases_without_number} · طلبات تنفيذ دون مطالبة ${h.incomplete.executions_without_claim}`} />
          <Item title="صلاحية الطوارئ" state={h.active_emergency ? "bad" : "ok"} detail={h.active_emergency ? "مفعّلة الآن. راجع الحسابات." : "غير مفعّلة"} />
        </ul>
      )}
    </div>
  );
}
