import { notFound } from "next/navigation";
import { formatDual } from "@/lib/format";
import { NAV, STATUS_LABEL, TABLE_BY_MODULE, type ModuleKey } from "@/lib/modules";
import { requireSession } from "@/lib/session";

// عرض موحد للسجلات حسب صلاحية المستخدم (RLS). نماذج الإضافة والتعديل لكل قسم تأتي في الإصدار ب.
const TITLE_COL: Record<string, string> = {
  cases: "subject", executions: "request_no", settlements: "subject", investigations: "violation_type",
  violations: "violation_no", contracts: "title", wholesale_profiles: "client_no", attestations: "request_no",
  instruments: "instrument_no", financial_claims: "description", parties: "name_ar", documents: "title", tasks: "title",
};

export default async function ModuleList({ params, searchParams }: { params: Promise<{ module: string }>; searchParams: Promise<{ page?: string }> }) {
  const { module } = await params;
  const table = TABLE_BY_MODULE[module as ModuleKey];
  if (!table) notFound();
  const { sb, can } = await requireSession();
  if (!can(module)) notFound();

  const page = Math.max(1, Number((await searchParams).page ?? 1) || 1);
  const size = 50;
  const titleCol = TITLE_COL[table];
  const { data, count, error } = await sb.from(table)
    .select(`id, ref, status, confidentiality, created_at, ${titleCol}`, { count: "exact" })
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .range((page - 1) * size, page * size - 1);

  const label = NAV.find((n) => n.key === module)?.key;
  const rows = (data ?? []) as unknown as Record<string, string | number | null>[];

  return (
    <div className="grid gap-4 max-w-[1280px]">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold">{({ cases: "القضايا", executions: "طلبات التنفيذ", settlements: "التراضي والصلح", investigations: "التحقيقات", violations: "المخالفات", contracts: "العقود", wholesale: "عملاء الجملة", attestations: "التصديقات", instruments: "السندات والضمانات", claims: "المطالبات المالية", parties: "الأطراف", documents: "المستندات", tasks: "المهام" } as Record<string, string>)[label ?? module]}</h1>
          <p className="text-[13px] text-muted num">{count ?? 0} سجل ضمن صلاحيتك</p>
        </div>
      </div>
      {error && <p className="card p-4 text-bad">{error.message}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full text-[13.5px] min-w-[620px]">
          <thead className="bg-surface-2 text-muted text-xs">
            <tr>
              <th className="text-start font-semibold px-3 py-2.5">المرجع</th>
              <th className="text-start font-semibold px-3 py-2.5">البيان</th>
              <th className="text-start font-semibold px-3 py-2.5">الحالة</th>
              <th className="text-start font-semibold px-3 py-2.5">السرية</th>
              <th className="text-start font-semibold px-3 py-2.5">تاريخ الإنشاء</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-8 text-center text-muted">لا توجد سجلات ضمن صلاحيتك في هذا القسم.</td></tr>
            )}
            {rows.map((r) => (
              <tr key={String(r.id)}>
                <td className="px-3 py-2.5 num" dir="ltr" style={{ textAlign: "start" }}>{r.ref}</td>
                <td className="px-3 py-2.5 max-w-[380px] truncate">{r[titleCol] ?? "—"}</td>
                <td className="px-3 py-2.5">{STATUS_LABEL[String(r.status)] ?? r.status}</td>
                <td className="px-3 py-2.5">{["", "داخلي", "سري", "سري للغاية"][Number(r.confidentiality)]}</td>
                <td className="px-3 py-2.5 text-muted">{formatDual(String(r.created_at))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
