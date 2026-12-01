import Link from "next/link";
import { formatDual, formatMoney } from "@/lib/format";
import { requireSession } from "@/lib/session";

export const metadata = { title: "المالية" };

// الفئات منفصلة: المطالبة والحكم والتحصيل أرقام عن الحق نفسه، فلا تُجمع معًا
const GROUPS: { title: string; note?: string; items: [string, string][] }[] = [
  { title: "لصالح الشركة", note: "المتبقي يُحسب لكل مطالبة على حدة: المحكوم به (أو المطالب به إن لم يصدر حكم) ناقص المحصّل منها.",
    items: [["claims_for", "المطالبات"], ["awarded_for", "المحكوم به"], ["collected", "المحصّل فعليًا"]] },
  { title: "ضد الشركة", items: [["claims_against", "المطالبات ضد الشركة"], ["awarded_against", "المحكوم به ضد الشركة"], ["paid_out", "المسدد من الشركة"]] },
  { title: "المخالفات", items: [["violations_total", "قيمة المخالفات"], ["violations_paid", "المسدد"], ["violations_saved", "الملغى أو المخفض بالاعتراض"]] },
  { title: "مصروفات القسم", items: [["lawyer_fees", "أتعاب المحاماة"], ["legal_expenses", "المصروفات القانونية"], ["attestation_fees", "رسوم التصديقات"]] },
  { title: "العقود", items: [["contracts_value", "قيمة العقود السارية"], ["obligations_due", "التزامات مالية قائمة"]] },
];
const LABEL = Object.fromEntries(GROUPS.flatMap((g) => g.items));

type Summary = { generated_at: string; categories: Record<string, { amount: string; count: number }>; remaining_for: string; remaining_against: string };

export default async function FinancePage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const { sb } = await requireSession();
  const c = (await searchParams).c;
  const { data, error } = await sb.rpc("finance_summary");
  const s = data as Summary | null;
  const ledger = c && LABEL[c] ? (await sb.from("finance_ledger").select("*").eq("category", c).order("on_date", { ascending: false }).limit(500)).data ?? [] : null;
  const amount = (k: string) => s?.categories[k]?.amount ?? "0";
  const count = (k: string) => s?.categories[k]?.count ?? 0;

  return (
    <div className="grid gap-4 max-w-[1180px]">
      <div>
        <h1 className="text-xl font-semibold">المحرك المالي</h1>
        <p className="text-[13px] text-muted">كل الأرقام محسوبة من السجلات مباشرة. اضغط أي مبلغ لترى مصدره سجلًا سجلًا.</p>
      </div>
      {error && <p className="card p-4 text-bad">{error.message}</p>}
      {s && (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="card p-4 border-accent"><div className="text-xs text-muted">المتبقي للتحصيل لصالح الشركة</div><div className="font-display text-2xl font-semibold num">{formatMoney(s.remaining_for)}</div></div>
            <div className="card p-4"><div className="text-xs text-muted">المتبقي على الشركة</div><div className="font-display text-2xl font-semibold num">{formatMoney(s.remaining_against)}</div></div>
          </div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {GROUPS.map((g) => (
              <section key={g.title} className="card p-4 grid gap-2">
                <h2 className="text-sm font-semibold">{g.title}</h2>
                <ul className="grid gap-1">
                  {g.items.map(([k, l]) => (
                    <li key={k}>
                      <Link href={`/finance?c=${k}`} className={`flex justify-between gap-2 rounded-lg px-2 py-1.5 text-[13.5px] hover:bg-surface-2 ${c === k ? "bg-accent-soft" : ""}`}>
                        <span>{l} <span className="text-muted text-xs num">({count(k)})</span></span><b className="num">{formatMoney(amount(k))}</b>
                      </Link>
                    </li>
                  ))}
                </ul>
                {g.note && <p className="text-[11.5px] text-muted">{g.note}</p>}
              </section>
            ))}
          </div>
        </>
      )}
      {ledger && (
        <section className="card overflow-x-auto">
          <h2 className="text-sm font-semibold p-4 pb-2">مصدر «{LABEL[c!]}»: {ledger.length} سجل</h2>
          <table className="w-full text-[13px] min-w-[560px]">
            <thead className="bg-surface-2 text-muted text-xs"><tr>{["التاريخ", "البيان", "المرجع", "المبلغ"].map((h) => <th key={h} className="text-start font-semibold px-3 py-2">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">
              {ledger.map((x, i) => (
                <tr key={i}>
                  <td className="px-3 py-2 text-muted">{x.on_date ? formatDual(x.on_date) : "—"}</td>
                  <td className="px-3 py-2">{x.label}</td>
                  <td className="px-3 py-2"><Link className="text-accent num" dir="ltr" href={`/r/${x.source_table}/${x.source_id}`}>{x.ref}</Link></td>
                  <td className="px-3 py-2 num font-semibold">{formatMoney(x.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
