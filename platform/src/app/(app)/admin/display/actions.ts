"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createHash } from "node:crypto";
import { requireSession } from "@/lib/session";

const sha256Hex = async (s: string) => createHash("sha256").update(s).digest("hex");

export async function createToken(name: string, privacy: boolean, mode: "static" | "rotate" = "rotate") {
  const { sb } = await requireSession();
  const n = z.string().trim().min(2).max(80).safeParse(name);
  if (!n.success) return { ok: false as const, message: "أدخل اسمًا للشاشة." };
  const { data, error } = await sb.rpc("create_display_token", { p_name: n.data, p_privacy: privacy });
  if (error) return { ok: false as const, message: error.message.includes("not_allowed") ? "لا تملك الصلاحية." : error.message };
  await sb.from("display_tokens").update({ mode: mode === "static" ? "static" : "rotate" }).eq("token_hash", await sha256Hex(String(data)));
  revalidatePath("/admin/display");
  return { ok: true as const, token: String(data) };
}

export async function revokeToken(id: string) {
  const { sb } = await requireSession();
  await sb.from("display_tokens").update({ revoked_at: new Date().toISOString() }).eq("id", z.string().uuid().parse(id));
  revalidatePath("/admin/display");
}

export async function setMode(id: string, mode: "static" | "rotate") {
  const { sb } = await requireSession();
  await sb.from("display_tokens").update({ mode }).eq("id", z.string().uuid().parse(id));
  revalidatePath("/admin/display");
}
