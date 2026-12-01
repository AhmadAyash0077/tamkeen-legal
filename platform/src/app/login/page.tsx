"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { AuthCard } from "@/components/AuthCard";
import { supabaseBrowser } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

function LoginForm() {
  const L = t("ar");
  const router = useRouter();
  const params = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get("e") === "inactive" ? "الحساب موقوف. تواصل مع مدير النظام." : "");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const f = new FormData(e.currentTarget);
    const sb = supabaseBrowser();
    const { error } = await sb.auth.signInWithPassword({
      email: String(f.get("email")).trim().toLowerCase(),
      password: String(f.get("password")),
    });
    if (error) {
      setError(L.invalidLogin);
      setBusy(false);
      return;
    }
    await sb.rpc("log_access", { p_action: "login", p_user_agent: navigator.userAgent }).then(() => undefined, () => undefined);
    router.replace("/mfa");
  }

  return (
    <AuthCard title={L.signIn} intro={L.inviteOnly}>
      <form onSubmit={onSubmit} className="grid gap-4" noValidate>
        <label className="grid gap-1.5 text-sm">
          <span>{L.email}</span>
          <input id="email" name="email" type="email" autoComplete="username" required dir="ltr" className="field" />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span>{L.password}</span>
          <input id="password" name="password" type="password" autoComplete="current-password" required dir="ltr" className="field" />
        </label>
        {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? L.signingIn : L.signIn}</button>
      </form>
    </AuthCard>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
