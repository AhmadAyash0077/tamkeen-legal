"use server";
import { z } from "zod";
import { requireSession } from "@/lib/session";

export async function activateEmergency(reason: string, hours: number) {
  const { sb } = await requireSession();
  const r = z.string().trim().min(10).max(500).safeParse(reason);
  if (!r.success) return { ok: false, message: "اكتب سببًا واضحًا (10 أحرف على الأقل)." };
  const { error } = await sb.rpc("activate_emergency", { p_reason: r.data, p_hours: Math.min(Math.max(Math.trunc(hours) || 8, 1), 24) });
  if (error) return { ok: false, message: error.message.includes("not_allowed") ? "حسابك ليس حساب طوارئ." : error.message };
  return { ok: true, message: "فُعّلت الصلاحية." };
}

export async function endEmergency(id: string) {
  const { sb } = await requireSession();
  await sb.rpc("end_emergency", { p_id: z.string().uuid().parse(id) });
}
