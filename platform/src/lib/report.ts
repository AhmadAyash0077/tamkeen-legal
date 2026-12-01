import "server-only";
import type { supabaseServer } from "@/lib/supabase/server";

export type Metric = { key: string; label: string; value: number | string; money?: boolean; source: string };
export type ReportData = {
  period: { from: string; to: string };
  generated_at: string;
  metrics: Metric[];
  finance: { categories: Record<string, { amount: string; count: number }>; remaining_for: string; remaining_against: string };
  open_now: { cases: { open: number; high_risk: number }; executions: { active: number }; investigations: { open: number }; contracts: { active: number; expiring_30d: number } };
};

type SB = Awaited<ReturnType<typeof supabaseServer>>;

export async function loadReport(sb: SB, from: string, to: string) {
  const { data, error } = await sb.rpc("report_data", { p_from: from, p_to: to });
  if (error) throw new Error(error.message);
  return data as ReportData;
}

export function defaultPeriod(now = new Date()) {
  const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(now);
  const [y, m] = ymd.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${y}-${String(m).padStart(2, "0")}-01`, to: `${y}-${String(m).padStart(2, "0")}-${last}` };
}

export const FIN_LABEL: Record<string, string> = {
  claims_for: "المطالبات لصالح الشركة", awarded_for: "المحكوم به لصالح الشركة", collected: "المحصّل",
  claims_against: "المطالبات ضد الشركة", awarded_against: "المحكوم به ضد الشركة", paid_out: "المسدد من الشركة",
  violations_total: "قيمة المخالفات", violations_paid: "المخالفات المسددة", violations_saved: "الملغى أو المخفض بالاعتراض",
  lawyer_fees: "أتعاب المحاماة", legal_expenses: "المصروفات القانونية", attestation_fees: "رسوم التصديقات",
  contracts_value: "قيمة العقود السارية", obligations_due: "التزامات مالية قائمة",
};
