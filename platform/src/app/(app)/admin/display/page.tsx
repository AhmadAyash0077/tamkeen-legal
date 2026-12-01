import { notFound } from "next/navigation";
import { requireSession } from "@/lib/session";
import { formatDual } from "@/lib/format";
import { DisplayTokens } from "./DisplayTokens";

export const metadata = { title: "شاشة العرض التنفيذية" };

export default async function DisplayAdmin() {
  const { sb, can } = await requireSession();
  if (!can("display")) notFound();
  const { data } = await sb.from("display_tokens").select("id, name, privacy_mode, created_at, expires_at, revoked_at, last_seen_at").order("created_at", { ascending: false });
  const rows = (data ?? []).map((r) => ({
    ...r,
    created: formatDual(r.created_at),
    expires: formatDual(r.expires_at),
    seen: r.last_seen_at ? formatDual(r.last_seen_at) : "لم تُفتح بعد",
  }));
  return (
    <div className="grid gap-4 max-w-[980px]">
      <div>
        <h1 className="text-xl font-semibold">شاشة العرض التنفيذية</h1>
        <p className="text-[13px] text-muted">رابط مستقل للشاشة الكبيرة يعرض أرقامًا مجمعة فقط، دون تسجيل دخول ودون أي قدرة على التعديل. يُعرض الرابط مرة واحدة عند إنشائه، ويمكن إلغاؤه في أي وقت.</p>
      </div>
      <DisplayTokens rows={rows} canCreate={can("display", "create")} />
    </div>
  );
}
