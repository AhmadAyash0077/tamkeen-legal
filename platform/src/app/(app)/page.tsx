import Link from "next/link";
import { compactMoney, formatDual, formatHijri, formatTime } from "@/lib/format";
import { requireSession } from "@/lib/session";

export const metadata = { title: "لوحة التحكم" };

type Stats = {
  generated_at: string;
  cases: { total: number; open: number; closed: number; as_plaintiff: number; as_defendant: number; high_risk: number; medium_risk: number; low_risk: number };
  money: { claimed: string; awarded: string; collected: string; remaining: string; claims_against_company: string };
  executions: { total: number; active: number };
  settlements: { total: number; upcoming: number };
  violations: { total: number; amount: string; objected: number; objection_due_7d: number; savings: string };
  investigations: { open: number; closed: number };
  contracts: { active: number; expired: number; expiring_30d: number };
  attestations: number;
  wholesale: number;
  tasks: { open: number; overdue: number };
  upcoming: { kind: string; title: string; starts_at: string; all_day: boolean; ref: string | null }[];
};

const KIND: Record<string, [string, string]> = {
  hearing: ["جلسة", "bg-accent-soft text-accent"],
  settlement_session: ["صلح", "bg-ok-soft text-ok"],
  objection_deadline: ["اعتراض", "bg-warn-soft text-warn"],
  judgment_objection: ["اعتراض", "bg-warn-soft text-warn"],
  contract_end: ["عقد", "bg-bad-soft text-bad"],
  investigation: ["تحقيق", "bg-surface-2 text-muted"],
  task: ["مهمة", "bg-surface-2 text-muted"],
};

function Kpi({ href, label, value, sub, tone }: { href?: string; label: string; value: string | number; sub?: string; tone?: "ok" | "warn" | "bad" }) {
  const color = tone === "ok" ? "text-ok" : tone === "warn" ? "text-warn" : tone === "bad" ? "text-bad" : "text-muted";
  const body = (
    <>
      <div className="text-xs text-muted">{label}</div>
      <div className={`font-display text-[22px] font-semibold num leading-snug ${tone === "warn" || tone === "bad" ? color : ""}`}>{value}</div>
      {sub && <div className={`text-[11.5px] ${color}`}>{sub}</div>}
    </>
  );
  const cls = "card p-3.5 block transition hover:border-accent hover:-translate-y-px";
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

export default async function Dashboard() {
  const { sb, profile, can } = await requireSession();
  const { data, error } = await sb.rpc("dashboard_stats");
  const s = data as Stats | null;
  const now = new Date();

  return (
    <div className="grid gap-4 max-w-[1280px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">مرحبًا، {profile.full_name}</h1>
          <p className="text-[13px] text-muted">{formatHijri(now, "ar", true)} · {formatDual(now).split(" · ")[1]}</p>
        </div>
        {s && <p className="text-xs text-muted">آخر تحديث {formatTime(s.generated_at)}</p>}
      </div>

      {error && <p className="card p-4 text-bad">تعذر تحميل المؤشرات: {error.message}</p>}

      {s && (
        <>
          <section className="grid gap-2.5 grid-cols-[repeat(auto-fill,minmax(min(100%,170px),1fr))]" aria-label="المؤشرات">
            {can("cases") && <Kpi href="/m/cases" label="القضايا القائمة" value={s.cases.open} sub={`من ${s.cases.total} · ${s.cases.closed} منتهية`} />}
            {can("cases") && <Kpi href="/m/cases" label="مرفوعة من الشركة / ضدها" value={`${s.cases.as_plaintiff} / ${s.cases.as_defendant}`} />}
            {can("claims") && <Kpi href="/m/claims" label="المطالبات المالية" value={compactMoney(s.money.claimed)} sub="ريال · كل مطالبة مرة واحدة" />}
            {can("claims") && <Kpi href="/m/claims" label="المحكوم به" value={compactMoney(s.money.awarded)} sub="ريال" />}
            {can("claims") && <Kpi href="/m/claims" label="المحصّل" value={compactMoney(s.money.collected)} tone="ok"
              sub={Number(s.money.awarded) > 0 ? `${Math.round((100 * Number(s.money.collected)) / Number(s.money.awarded))}% من المحكوم به` : "ريال"} />}
            {can("claims") && <Kpi href="/m/claims" label="المتبقي للتحصيل" value={compactMoney(s.money.remaining)} sub="ريال" />}
            {can("executions") && <Kpi href="/m/executions" label="طلبات التنفيذ" value={s.executions.total} sub={`${s.executions.active} نشطة`} />}
            {can("settlements") && <Kpi href="/m/settlements" label="جلسات تراضٍ قادمة" value={s.settlements.upcoming} sub={`من ${s.settlements.total} طلب`} />}
            {can("violations") && <Kpi href="/m/violations" label="مواعيد اعتراض قريبة" value={s.violations.objection_due_7d} tone={s.violations.objection_due_7d ? "warn" : undefined} sub="خلال 7 أيام" />}
            {can("violations") && <Kpi href="/m/violations" label="توفير الاعتراضات" value={compactMoney(s.violations.savings)} tone="ok" sub={`${s.violations.objected} مخالفة معترض عليها`} />}
            {can("investigations") && <Kpi href="/m/investigations" label="التحقيقات المفتوحة" value={s.investigations.open} sub={`${s.investigations.closed} مغلقة`} />}
            {can("contracts") && <Kpi href="/m/contracts" label="العقود السارية" value={s.contracts.active} sub={`${s.contracts.expiring_30d} تنتهي خلال 30 يومًا`} tone={s.contracts.expiring_30d ? "warn" : undefined} />}
            {can("attestations") && <Kpi href="/m/attestations" label="معاملات التصديق" value={s.attestations} />}
            {can("wholesale") && <Kpi href="/m/wholesale" label="ملفات عملاء الجملة" value={s.wholesale} />}
            {can("tasks") && <Kpi href="/m/tasks" label="المهام المتأخرة" value={s.tasks.overdue} tone={s.tasks.overdue ? "bad" : undefined} sub={`${s.tasks.open} مفتوحة`} />}
          </section>

          <section className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
            <div className="card p-4 min-w-0">
              <h2 className="text-[14px] font-semibold mb-3">الجلسات والمواعيد القادمة</h2>
              {s.upcoming.length === 0 ? (
                <p className="text-sm text-muted">لا توجد مواعيد قادمة. تظهر هنا الجلسات ومواعيد الاعتراض وانتهاء العقود تلقائيًا عند إضافتها.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {s.upcoming.map((u, i) => {
                    const d = new Date(u.starts_at);
                    const [label, cls] = KIND[u.kind] ?? [u.kind, "bg-surface-2 text-muted"];
                    return (
                      <li key={i} className="flex items-center gap-3 py-2 text-[13px]">
                        <div className="w-12 shrink-0 text-center rounded-lg bg-surface-2 py-1 leading-tight num">
                          <b className="block font-display text-[15px]">{d.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", timeZone: "Asia/Riyadh" })}</b>
                          <span className="text-[11px] text-muted">{d.toLocaleDateString("ar-SA-u-ca-gregory", { month: "short", timeZone: "Asia/Riyadh" })}</span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{u.title}</div>
                          <div className="text-xs text-muted num">{u.all_day ? formatHijri(d) : formatTime(d)}{u.ref ? ` · ${u.ref}` : ""}</div>
                        </div>
                        <span className={`text-[11.5px] font-semibold rounded-full px-2.5 py-0.5 ${cls}`}>{label}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            {can("cases") && (
              <div className="card p-4">
                <h2 className="text-[14px] font-semibold mb-3">مستوى المخاطر في القضايا القائمة</h2>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="rounded-lg bg-bad-soft text-bad p-2.5"><b className="block font-display text-lg num">{s.cases.high_risk}</b>مرتفع</div>
                  <div className="rounded-lg bg-warn-soft text-warn p-2.5"><b className="block font-display text-lg num">{s.cases.medium_risk}</b>متوسط</div>
                  <div className="rounded-lg bg-ok-soft text-ok p-2.5"><b className="block font-display text-lg num">{s.cases.low_risk}</b>منخفض</div>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
