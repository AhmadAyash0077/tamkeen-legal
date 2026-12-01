import Link from "next/link";
import { compactMoney, formatGregorian, formatHijri, formatTime } from "@/lib/format";
import { isTable, TABLES } from "@/lib/fields";
import { requireSession } from "@/lib/session";
import { AttentionList, type Item } from "./AttentionList";

export const metadata = { title: "اليوم" };

type Stats = {
  generated_at: string;
  money: { remaining: string; collected: string };
  cases: { open: number };
  executions: { active: number };
  violations: { objection_due_7d: number };
  contracts: { expiring_30d: number };
  tasks: { overdue: number };
};

export default async function Today() {
  const { sb, profile, can, user } = await requireSession();
  const [{ data: items, error }, { data: stats }, { data: favs }, { data: recent }, { data: brief }] = await Promise.all([
    sb.rpc("today", { p_limit: 60 }),
    sb.rpc("dashboard_stats"),
    sb.from("favorites").select("entity_table, entity_id").order("created_at", { ascending: false }).limit(8),
    sb.from("access_log").select("entity_table, entity_id, at").eq("user_id", user.id).eq("action", "view").not("entity_id", "is", null).order("at", { ascending: false }).limit(30),
    can("assistants") ? sb.from("briefings").select("kind, content, created_at").order("created_at", { ascending: false }).limit(1) : Promise.resolve({ data: null }),
  ]);
  const s = stats as Stats | null;
  const now = new Date();
  const list = (items ?? []) as Item[];
  const urgent = list.filter((i) => i.priority >= 70).length;
  const seen = new Set<string>();
  const recentUnique = (recent ?? []).filter((r) => { const k = `${r.entity_table}:${r.entity_id}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
  const b = brief?.[0] as { kind: string; content: { total: number; hearings_tomorrow: number; changes_today: number }; created_at: string } | undefined;

  return (
    <div className="grid gap-5 max-w-[1240px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold">ماذا يحتاج اهتمامك اليوم؟</h1>
          <p className="text-[13px] text-muted">{formatHijri(now, "ar", true)} · {formatGregorian(now)} · {profile.full_name}</p>
        </div>
        <p className="text-[13px]">
          {list.length === 0 ? <span className="text-ok font-semibold">لا شيء يحتاج تدخلك الآن.</span>
            : <><b className="num">{list.length}</b> بندًا{urgent ? <>، منها <b className="text-bad num">{urgent}</b> عاجل</> : ""}</>}
        </p>
      </div>

      {s && (
        <section className="flex flex-wrap gap-2 text-[13px]" aria-label="ملخص">
          {[
            can("claims") && ["المتبقي للتحصيل", `${compactMoney(s.money.remaining)} ريال`, "/finance"],
            can("cases") && ["قضايا قائمة", s.cases.open, "/m/cases"],
            can("executions") && ["تنفيذ نشط", s.executions.active, "/m/executions"],
            can("violations") && ["اعتراضات خلال 7 أيام", s.violations.objection_due_7d, "/m/violations"],
            can("contracts") && ["عقود تنتهي خلال 30 يومًا", s.contracts.expiring_30d, "/m/contracts"],
            can("tasks") && ["مهام متأخرة", s.tasks.overdue, "/m/tasks"],
          ].filter(Boolean).map((x) => {
            const [l, v, h] = x as [string, string | number, string];
            return <Link key={l} href={h} className="rounded-full border border-line bg-surface px-3 py-1.5 hover:border-accent">{l}: <b className="num">{v}</b></Link>;
          })}
        </section>
      )}

      {error && <p className="card p-4 text-bad">تعذر تحميل قائمة اليوم: {error.message}</p>}

      <div className="grid gap-4 lg:grid-cols-[1fr_300px] items-start">
        <AttentionList items={list} />
        <aside className="grid gap-4">
          {b && (
            <div className="card p-4 text-[13px] grid gap-1">
              <h2 className="text-sm font-semibold">ملخص {b.kind === "morning" ? "بداية" : "نهاية"} اليوم</h2>
              <p className="text-muted">أعده مدير المكتب الإلكتروني الساعة {formatTime(b.created_at)}</p>
              <p>{b.content.total} بندًا تحتاج اهتمامًا · {b.content.hearings_tomorrow} جلسة غدًا · {b.content.changes_today} تعديلًا اليوم</p>
            </div>
          )}
          <div className="card p-4">
            <h2 className="text-sm font-semibold mb-2">المفضلة</h2>
            {(favs ?? []).length === 0 ? <p className="text-xs text-muted">ثبّت أي ملف بالنجمة في صفحته ليظهر هنا.</p> : (
              <ul className="grid gap-1 text-[13px]">{favs!.map((f) => (
                <li key={f.entity_id}><Link className="text-accent" href={`/r/${f.entity_table}/${f.entity_id}`}>{isTable(f.entity_table) ? TABLES[f.entity_table].label : f.entity_table} · فتح</Link></li>
              ))}</ul>
            )}
          </div>
          <div className="card p-4">
            <h2 className="text-sm font-semibold mb-2">آخر ما فتحته</h2>
            {recentUnique.length === 0 ? <p className="text-xs text-muted">يظهر هنا آخر الملفات التي فتحتها.</p> : (
              <ul className="grid gap-1 text-[13px]">{recentUnique.map((r) => (
                <li key={`${r.entity_table}:${r.entity_id}`} className="flex justify-between gap-2">
                  <Link className="text-accent truncate" href={`/r/${r.entity_table}/${r.entity_id}`}>{isTable(r.entity_table ?? "") ? TABLES[r.entity_table as keyof typeof TABLES].label : r.entity_table}</Link>
                  <span className="text-muted text-xs num">{formatTime(r.at)}</span>
                </li>
              ))}</ul>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
