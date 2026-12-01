"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { requireSession } from "@/lib/session";
import { supabaseAdmin } from "@/lib/supabase/server";

export type ActionResult = { ok: boolean; message: string };

const ROLES = ["operator","emergency","auditor","executive","viewer","system_admin","legal_manager","legal_counsel","cases_officer",
  "contracts_officer","investigations_officer","collections_officer"] as const;

const inviteSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  full_name: z.string().trim().min(3).max(80),
  role_key: z.enum(ROLES),
  branch_id: z.string().uuid().or(z.literal("")).transform((v) => v || null),
  max_confidentiality: z.coerce.number().int().min(1).max(3),
});

export async function inviteUser(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const { sb, can } = await requireSession();
  if (!can("users", "create")) return { ok: false, message: "لا تملك صلاحية دعوة المستخدمين." };
  const parsed = inviteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "تحقق من البريد والاسم والدور." };

  // 1) الدعوة تُسجَّل بصلاحية المستخدم الحالي (RLS)، فلا يدعو إلا من يملك الصلاحية
  const { data: inv, error } = await sb.from("invitations").insert(parsed.data).select("id").single();
  if (error) return { ok: false, message: error.code === "23505" ? "توجد دعوة مفتوحة لهذا البريد." : error.message };

  // 2) إرسال رابط الدعوة عبر Supabase Auth (يحتاج مفتاح الخدمة في الخادم فقط)
  const { error: mailErr } = await supabaseAdmin().auth.admin.inviteUserByEmail(parsed.data.email, {
    redirectTo: `${serverEnv().APP_ORIGIN}/auth/callback`,
  });
  if (mailErr) {
    await sb.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", inv.id);
    return { ok: false, message: `تعذر إرسال الدعوة: ${mailErr.message}` };
  }
  revalidatePath("/admin/users");
  return { ok: true, message: `أُرسلت الدعوة إلى ${parsed.data.email}. صلاحيتها 7 أيام.` };
}

export async function setActive(userId: string, active: boolean): Promise<ActionResult> {
  const { sb, can } = await requireSession();
  if (!can("users", "edit")) return { ok: false, message: "لا تملك الصلاحية." };
  const { error } = await sb.from("profiles").update({ is_active: active }).eq("id", z.string().uuid().parse(userId));
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin/users");
  return { ok: true, message: active ? "تم تفعيل الحساب." : "تم إيقاف الحساب." };
}

export async function changeRole(userId: string, roleKey: string): Promise<ActionResult> {
  const { sb, can } = await requireSession();
  if (!can("users", "edit")) return { ok: false, message: "لا تملك الصلاحية." };
  const id = z.string().uuid().parse(userId);
  const role = z.enum(ROLES).parse(roleKey);
  // يُحتفظ بقيد الفرع الحالي عند تغيير الدور
  const { data: current } = await sb.from("user_roles").select("branch_id").eq("user_id", id).limit(1).maybeSingle();
  const { error: delErr } = await sb.from("user_roles").delete().eq("user_id", id);
  if (delErr) return { ok: false, message: delErr.message };
  const { error } = await sb.from("user_roles").insert({ user_id: id, role_key: role, branch_id: current?.branch_id ?? null });
  if (error) return { ok: false, message: error.message };
  revalidatePath("/admin/users");
  return { ok: true, message: "تم تغيير الدور." };
}

// تسجيل خروج كل الأجهزة (عند فقدان جهاز أو الاشتباه في حساب)
export async function revokeSessions(userId?: string): Promise<ActionResult> {
  const { sb } = await requireSession();
  const { data, error } = await sb.rpc("revoke_sessions", { p_user: userId ? z.string().uuid().parse(userId) : null });
  if (error) return { ok: false, message: error.message.includes("not_allowed") ? "لا تملك الصلاحية." : error.message };
  return { ok: true, message: `أُنهيت ${data ?? 0} جلسة. سيُطلب تسجيل الدخول من جديد على كل الأجهزة.` };
}
