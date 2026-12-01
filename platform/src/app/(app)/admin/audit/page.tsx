import { notFound } from "next/navigation";
import { formatDual, formatTime } from "@/lib/format";
import { requireSession } from "@/lib/session";

export const metadata = { title: "سجل التدقيق" };

const ACTION: Record<string, string> = { INSERT: "إضافة", UPDATE: "تعديل", DELETE: "حذف", SOFT_DELETE: "نقل للسلة", RESTORE: "استرجاع" };

export default async function AuditPage() {
  const { sb, can } = await requireSession();
  if (!can("audit")) notFound();
  const [{ data: rows }, { data: chain }] = await Promise.all([
    sb.from("audit_log").select("id, at, actor_email, action, table_name, row_ref").order("id", { ascending: false }).limit(200),
    sb.rpc("verify_audit_chain"),
  ]);
  const v = (chain as { ok: boolean; checked: number; first_broken_id: number | null }[] | null)?.[0];
  await sb.rpc("log_access", { p_action: "view", p_table: "audit_log" });

  return (
    <div className="grid gap-4 max-w-[1180px]">
      <div>
        <h1 className="text-xl font-semibold">سجل التدقيق</h1>
        <p className="text-[13px] text-muted">يُسجَّل كل إنشاء وتعديل وحذف تلقائيًا في قاعدة البيانات. السجل للإضافة فقط، وكل صف يحمل بصمة الصف السابق.</p>
      </div>
      {v && (
        <div className={`card p-4 text-sm ${v.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>
          {v.ok ? `السلسلة سليمة: تم التحقق من ${v.checked} عملية.` : `تحذير: انكسرت السلسلة عند العملية رقم ${v.first_broken_id}. يلزم التحقيق فورًا.`}
        </div>
      )}
      <div className="card overflow-x-auto">
        <table className="w-full text-[13px] min-w-[720px]">
          <thead className="bg-surface-2 text-muted text-xs"><tr>
            {["#", "الوقت", "المستخدم", "العملية", "الجدول", "المرجع"].map((h) => <th key={h} className="text-start font-semibold px-3 py-2.5">{h}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-line">
            {(rows ?? []).map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 num text-muted">{r.id}</td>
                <td className="px-3 py-2">{formatDual(r.at)} <span className="text-muted num">{formatTime(r.at)}</span></td>
                <td className="px-3 py-2" dir="ltr" style={{ textAlign: "start" }}>{r.actor_email ?? "النظام"}</td>
                <td className="px-3 py-2">{ACTION[r.action] ?? r.action}</td>
                <td className="px-3 py-2 font-mono text-xs" dir="ltr" style={{ textAlign: "start" }}>{r.table_name}</td>
                <td className="px-3 py-2 num" dir="ltr" style={{ textAlign: "start" }}>{r.row_ref ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
