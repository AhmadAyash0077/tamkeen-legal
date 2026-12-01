import { formatDual, formatMoney, formatTime } from "@/lib/format";
import { defaultPeriod, FIN_LABEL, loadReport } from "@/lib/report";
import { requireSession } from "@/lib/session";
import { PrintButton } from "./PrintButton";

export const metadata = { title: "التقارير" };

const PRESETS = (now = new Date()) => {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(now);
  const [y, m] = ymd.split("-").map(Number);
  const mm = (yy: number, mo: number) => ({ from: `${yy}-${String(mo).padStart(2, "0")}-01`, to: `${yy}-${String(mo).padStart(2, "0")}-${new Date(Date.UTC(yy, mo, 0)).getUTCDate()}` });
  const prev = m === 1 ? mm(y - 1, 12) : mm(y, m - 1);
  return [["هذا الشهر", mm(y, m)], ["الشهر الماضي", prev], ["هذا العام", { from: `${y}-01-01`, to: `${y}-12-31` }], ["العام الماضي", { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` }]] as const;
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const { sb } = await requireSession();
  const sp = await searchParams;
  const d = defaultPeriod();
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const from = sp.from && iso.test(sp.from) ? sp.from : d.from;
  const to = sp.to && iso.test(sp.to) ? sp.to : d.to;
  const r = await loadReport(sb, from, to);
  const { data: snaps } = await sb.from("report_snapshots").select("id, period_kind, period_from, period_to, created_at").order("created_at", { ascending: false }).limit(12);

  return (
    <div className="grid gap-4 max-w-[1000px] print:max-w-none">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-semibold">التقارير</h1>
          <p className="text-[13px] text-muted">تقرير جاهز من البيانات الحالية بضغطة واحدة. كل رقم بمصدره، ولا يُقدَّر أي إنجاز أو مبلغ.</p>
        </div>
        <div className="flex gap-2">
          <PrintButton />
          <a className="btn btn-primary" href={`/reports/export?from=${from}&to=${to}`}>تنزيل Excel</a>
        </div>
      </div>
      <form className="card p-3 flex flex-wrap gap-2 items-end print:hidden">
        {PRESETS().map(([l, p]) => <a key={l} href={`/reports?from=${p.from}&to=${p.to}`} className={`btn py-1.5 text-[13px] ${p.from === from && p.to === to ? "border-accent text-accent" : ""}`}>{l}</a>)}
        <label className="grid gap-1 text-[12px]"><span>من</span><input id="r-from" name="from" type="date" defaultValue={from} className="field py-1.5" dir="ltr" /></label>
        <label className="grid gap-1 text-[12px]"><span>إلى</span><input id="r-to" name="to" type="date" defaultValue={to} className="field py-1.5" dir="ltr" /></label>
        <button className="btn py-1.5">عرض</button>
      </form>

      <article className="watermark card p-6 grid gap-5 print:border-0 print:p-0">
        <header className="flex justify-between items-start gap-4 border-b border-line pb-4">
          <div className="grid gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/logo.png" alt="شركة تمكين الدولية للأجهزة المنزلية" className="h-14 w-auto" />
            <h2 className="text-lg font-semibold">تقرير إدارة الشؤون القانونية</h2>
            <p className="text-[13px] text-muted">الفترة: {formatDual(from)} إلى {formatDual(to)}</p>
          </div>
          <div className="text-end text-[12px] text-muted">صدر {formatDual(r.generated_at)} {formatTime(r.generated_at)}<br />من قاعدة البيانات مباشرة</div>
        </header>
        <section>
          <h3 className="text-sm font-semibold mb-2">الإنجازات والحركة خلال الفترة</h3>
          <table className="w-full text-[13px]">
            <thead className="text-muted text-xs"><tr><th className="text-start py-1">المؤشر</th><th className="text-start py-1">القيمة</th><th className="text-start py-1">المصدر</th></tr></thead>
            <tbody className="divide-y divide-line">
              {r.metrics.map((m) => <tr key={m.key}><td className="py-1.5">{m.label}</td><td className="py-1.5 font-semibold num">{m.money ? formatMoney(String(m.value)) : String(m.value)}</td><td className="py-1.5 text-[11.5px] text-muted">{m.source}</td></tr>)}
            </tbody>
          </table>
        </section>
        <section>
          <h3 className="text-sm font-semibold mb-2">الوضع المالي الحالي</h3>
          <table className="w-full text-[13px]"><tbody className="divide-y divide-line">
            <tr><td className="py-1.5 font-semibold">المتبقي للتحصيل لصالح الشركة</td><td className="py-1.5 font-semibold num">{formatMoney(r.finance.remaining_for)}</td></tr>
            <tr><td className="py-1.5 font-semibold">المتبقي على الشركة</td><td className="py-1.5 font-semibold num">{formatMoney(r.finance.remaining_against)}</td></tr>
            {Object.entries(FIN_LABEL).filter(([k]) => r.finance.categories[k]).map(([k, l]) => (
              <tr key={k}><td className="py-1.5">{l} <span className="text-muted text-xs">({r.finance.categories[k].count})</span></td><td className="py-1.5 num">{formatMoney(r.finance.categories[k].amount)}</td></tr>
            ))}
          </tbody></table>
          <p className="text-[11.5px] text-muted mt-1">المطالبة والحكم والتحصيل أرقام عن الحق نفسه وتُعرض منفصلة ولا تُجمع.</p>
        </section>
        <section>
          <h3 className="text-sm font-semibold mb-2">القائم الآن</h3>
          <p className="text-[13px]">قضايا قائمة {r.open_now.cases.open} (مرتفعة المخاطر {r.open_now.cases.high_risk}) · طلبات تنفيذ نشطة {r.open_now.executions.active} · تحقيقات مفتوحة {r.open_now.investigations.open} · عقود سارية {r.open_now.contracts.active} (تنتهي خلال 30 يومًا {r.open_now.contracts.expiring_30d})</p>
        </section>
      </article>

      {(snaps ?? []).length > 0 && (
        <section className="card p-4 print:hidden">
          <h2 className="text-sm font-semibold mb-2">تقارير جاهزة تلقائيًا</h2>
          <ul className="text-[13px] grid gap-1">{snaps!.map((s) => (
            <li key={s.id}><a className="text-accent" href={`/reports?from=${s.period_from}&to=${s.period_to}`}>
              {({ daily: "يومي", weekly: "أسبوعي", monthly: "شهري", yearly: "سنوي" } as Record<string, string>)[s.period_kind]} · {formatDual(s.period_from)}</a></li>
          ))}</ul>
        </section>
      )}
    </div>
  );
}
