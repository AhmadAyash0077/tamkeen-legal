"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AuthCard } from "@/components/AuthCard";
import { supabaseBrowser } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

export default function SetPasswordPage() {
  const L = t("ar");
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const p1 = String(f.get("p1"));
    const p2 = String(f.get("p2"));
    if (p1.length < 12) return setError(L.passwordWeak);
    if (p1 !== p2) return setError(L.passwordMismatch);
    setBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password: p1 });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    router.replace("/mfa");
  }

  return (
    <AuthCard title={L.setPassword} intro={L.setPasswordIntro}>
      <form onSubmit={onSubmit} className="grid gap-4">
        <label className="grid gap-1.5 text-sm">
          <span>{L.newPassword}</span>
          <input id="p1" name="p1" type="password" autoComplete="new-password" minLength={12} required dir="ltr" className="field" />
        </label>
        <label className="grid gap-1.5 text-sm">
          <span>{L.confirmPassword}</span>
          <input id="p2" name="p2" type="password" autoComplete="new-password" minLength={12} required dir="ltr" className="field" />
        </label>
        {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>{L.save}</button>
      </form>
    </AuthCard>
  );
}
