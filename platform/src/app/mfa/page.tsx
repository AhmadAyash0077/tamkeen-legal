"use client";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { AuthCard } from "@/components/AuthCard";
import { supabaseBrowser } from "@/lib/supabase/client";
import { t } from "@/lib/i18n";

type State =
  | { step: "loading" }
  | { step: "enroll"; factorId: string; qr: string; secret: string }
  | { step: "verify"; factorId: string };

export default function MfaPage() {
  const L = t("ar");
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "loading" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const sb = supabaseBrowser();
      const { data: user } = await sb.auth.getUser();
      if (!user.user) return router.replace("/login");
      const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel === "aal2") return router.replace("/");
      const { data: factors } = await sb.auth.mfa.listFactors();
      const verified = factors?.totp.find((f: { id: string; status: string }) => f.status === "verified");
      if (verified) return setState({ step: "verify", factorId: verified.id });
      // إزالة أي تسجيل سابق لم يكتمل، ثم تسجيل جديد
      for (const f of factors?.all ?? []) if (f.status !== "verified") await sb.auth.mfa.unenroll({ factorId: f.id });
      const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "Authenticator" });
      if (error || !data) return setError(error?.message ?? "enroll_failed");
      const qr = await QRCode.toDataURL(data.totp.uri, { margin: 1, width: 220 });
      setState({ step: "enroll", factorId: data.id, qr, secret: data.totp.secret });
    })();
  }, [router]);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state.step === "loading") return;
    setBusy(true);
    setError("");
    const code = String(new FormData(e.currentTarget).get("code")).replace(/\D/g, "");
    const sb = supabaseBrowser();
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: state.factorId, code });
    if (error) {
      setError(L.mfaWrong);
      setBusy(false);
      return;
    }
    if (state.step === "enroll") await sb.rpc("log_access", { p_action: "mfa_enroll" }).then(() => undefined, () => undefined);
    router.replace("/");
    router.refresh();
  }

  return (
    <AuthCard title={L.mfaTitle} intro={state.step === "enroll" ? L.mfaEnrollIntro : L.mfaVerifyIntro}>
      {state.step === "loading" && !error && <p className="text-sm text-muted">…</p>}
      {state.step === "enroll" && (
        <div className="grid justify-items-center gap-2 mb-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={state.qr} alt="رمز QR للمصادقة الثنائية" width={220} height={220} className="rounded-lg bg-white p-2" />
          <code dir="ltr" className="text-xs text-muted break-all select-all">{state.secret}</code>
        </div>
      )}
      {state.step !== "loading" && (
        <form onSubmit={onSubmit} className="grid gap-4">
          <label className="grid gap-1.5 text-sm">
            <span>{L.mfaCode}</span>
            <input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6}
              required dir="ltr" className="field text-center tracking-[0.4em] text-lg num" />
          </label>
          <button className="btn btn-primary" disabled={busy}>{L.verify}</button>
        </form>
      )}
      {error && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2 mt-4">{error}</p>}
    </AuthCard>
  );
}
