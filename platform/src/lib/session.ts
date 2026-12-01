import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Locale } from "./format";
import { supabaseServer } from "./supabase/server";

export type Perm = { module: string; action: string };

export async function getLocale(): Promise<Locale> {
  const v = (await cookies()).get("locale")?.value;
  return v === "en" ? "en" : "ar";
}

/**
 * Loads the signed-in user, enforcing MFA: a user whose profile requires MFA
 * and whose session is not aal2 is sent to /mfa. The database enforces the same rule in RLS.
 */
export const requireSession = cache(async () => {
  const sb = await supabaseServer();
  const { data: userData } = await sb.auth.getUser();
  if (!userData.user) redirect("/login");

  const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
  const { data: profile } = await sb.from("profiles").select("id, full_name, email, mfa_required, is_active, branch_id, max_confidentiality, locale").eq("id", userData.user.id).maybeSingle();

  if (!profile || !profile.is_active) {
    await sb.auth.signOut();
    redirect("/login?e=inactive");
  }
  if (profile.mfa_required && aal?.currentLevel !== "aal2") redirect("/mfa");

  const { data: perms } = await sb.rpc("my_permissions");
  const set = new Set(((perms ?? []) as Perm[]).map((p) => `${p.module}:${p.action}`));
  return { sb, user: userData.user, profile, can: (module: string, action = "view") => set.has(`${module}:${action}`) };
});
