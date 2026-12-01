import { requireSession } from "@/lib/session";
import { EmergencyForm } from "./EmergencyForm";

export const metadata = { title: "صلاحية الطوارئ" };

export default async function EmergencyPage() {
  const { sb, user } = await requireSession();
  const [{ data: roles }, { data: active }] = await Promise.all([
    sb.from("user_roles").select("role_key").eq("user_id", user.id),
    sb.from("emergency_activations").select("id, reason, expires_at").eq("user_id", user.id).is("ended_at", null).gt("expires_at", new Date().toISOString()).limit(1),
  ]);
  const isEmergency = (roles ?? []).some((r) => r.role_key === "emergency");
  return (
    <div className="grid gap-4 max-w-[640px]">
      <h1 className="text-xl font-semibold">صلاحية الطوارئ</h1>
      {!isEmergency ? <p className="card p-4 text-muted">حسابك ليس حساب طوارئ.</p> : (
        <div className="card p-4 grid gap-3 text-[14px]">
          <p>تمنحك هذه الصلاحية الاطلاع على كل الملفات وتصديرها عند غياب مسؤول الشؤون القانونية، دون أي قدرة على التعديل. تنتهي تلقائيًا خلال 24 ساعة كحد أقصى، ويصل المسؤول إشعار فوري، ويُسجل كل ما تطلع عليه.</p>
          <EmergencyForm activeId={active?.[0]?.id ?? null} expires={active?.[0]?.expires_at ?? null} />
        </div>
      )}
    </div>
  );
}
