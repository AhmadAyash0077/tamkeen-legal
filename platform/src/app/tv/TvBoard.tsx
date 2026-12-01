"use client";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useMemo, useState } from "react";
import { compactMoney, formatGregorian, formatHijri, formatTime } from "@/lib/format";

type S = {
  generated_at: string; privacy: boolean;
  cases: { total: number; open: number; closed: number };
  executions: number;
  money: { claimed: string; collected: string; remaining: string };
  violations: { total: number; amount: string; cancelled_by_objection: string };
  investigations: number; contracts: number; attestations: number;
  completion_rate: number | null;
  monthly: { month: string; collected: string }[];
  upcoming: { kind: string; starts_at: string; title: string | null }[];
};

const REFRESH_MS = 15_000;

export function TvBoard() {
  const [data, setData] = useState<S | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(() => new Date());
  const sb = useMemo(() => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    db: { schema: "app" }, auth: { persistSession: false, autoRefreshToken: false },
  }), []);

  useEffect(() => {
    const token = location.hash.slice(1);
    let stop = false;
    async function load() {
      const { data, error } = await sb.rpc("display_stats", { p_token: token });
      if (stop) return;
      if (error) setError(error.message.includes("invalid_token") ? "الرابط غير صالح أو أُلغي." : "تعذر الاتصال. ستُعاد المحاولة تلقائيًا.");
      else { setData(data as S); setError(""); }
    }
    load();
    const a = setInterval(load, REFRESH_MS);
    const b = setInterval(() => setNow(new Date()), 1000);
    navigator.wakeLock?.request("screen").catch(() => undefined);
    return () => { stop = true; clearInterval(a); clearInterval(b); };
  }, [sb]);

  const max = Math.max(1, ...(data?.monthly ?? []).map((m) => Number(m.collected)));

  return (
    <div data-theme="dark" className="min-h-dvh bg-[#0b1118] text-[#e9eef5] p-6 lg:p-10 grid gap-6 content-start num"
      onDoubleClick={() => document.documentElement.requestFullscreen?.().catch(() => undefined)}>
      <header className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <div className="font-display text-5xl lg:text-6xl font-semibold" dir="ltr">{formatTime(now)}</div>
          <div className="text-[#9fb0c4] mt-1">{formatHijri(now, "ar", true)} · {formatGregorian(now)}</div>
        </div>
        <div className="text-end">
          <div className="font-display text-xl">إدارة الشؤون القانونية</div>
          <div className="text-sm text-[#7fd3a4]">{data ? `آخر تحديث ${formatTime(data.generated_at)}` : "…"}{data?.privacy ? " · وضع الخصوصية" : ""}</div>
        </div>
      </header>

      {error && <div className="rounded-2xl bg-[#3d1c1a] text-[#ef7d74] p-4">{error}</div>}

      {data && (
        <>
          <section className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,210px),1fr))]">
            {[
              ["إجمالي القضايا", data.cases.total, `${data.cases.open} قائمة · ${data.cases.closed} منتهية`],
              ["طلبات التنفيذ", data.executions, ""],
              ["المطالبات المالية", compactMoney(data.money.claimed), "ريال"],
              ["التحصيلات", compactMoney(data.money.collected), "ريال"],
              ["المتبقي", compactMoney(data.money.remaining), "ريال"],
              ["المخالفات", data.violations.total, `${compactMoney(data.violations.amount)} ريال`],
              ["الملغى بالاعتراض", compactMoney(data.violations.cancelled_by_objection), "ريال"],
              ["التحقيقات", data.investigations, ""],
              ["العقود", data.contracts, ""],
              ["معاملات التصديق", data.attestations, ""],
              ["نسبة الإنجاز", data.completion_rate === null ? "—" : `${data.completion_rate}%`, "آخر 90 يومًا"],
            ].map(([k, v, s]) => (
              <div key={String(k)} className="rounded-2xl bg-[#131c27] border border-[#223042] p-5">
                <div className="text-[#9fb0c4] text-sm">{k}</div>
                <div className="font-display text-4xl font-semibold mt-1">{v}</div>
                {s && <div className="text-sm text-[#7fd3a4] mt-1">{s}</div>}
              </div>
            ))}
          </section>

          <section className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
            <div className="rounded-2xl bg-[#131c27] border border-[#223042] p-5">
              <div className="text-[#9fb0c4] text-sm mb-4">التحصيل الشهري (آخر 12 شهرًا)</div>
              <div className="flex items-end gap-2 h-44">
                {data.monthly.map((m) => (
                  <div key={m.month} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                    <div className="w-full max-w-8 rounded-t-md bg-[#6aa9de]" style={{ height: `${(Number(m.collected) / max) * 100}%`, minHeight: 2 }} />
                    <span className="text-[11px] text-[#7b8ca1]">{new Date(m.month).toLocaleDateString("ar-SA-u-ca-gregory", { month: "short" })}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="rounded-2xl bg-[#131c27] border border-[#223042] p-5">
              <div className="text-[#9fb0c4] text-sm mb-3">الجلسات القادمة</div>
              {data.upcoming.length === 0 ? <p className="text-[#7b8ca1]">لا توجد جلسات قادمة.</p> : (
                <ul className="divide-y divide-[#223042]">
                  {data.upcoming.map((u, i) => (
                    <li key={i} className="flex justify-between gap-3 py-2.5">
                      <span>{u.kind === "hearing" ? "جلسة قضية" : "جلسة تراضٍ"}{u.title ? ` · ${u.title}` : ""}</span>
                      <span className="text-[#9fb0c4]">{formatHijri(u.starts_at)} · {formatTime(u.starts_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
          <footer className="text-xs text-[#7b8ca1]">للعرض فقط. لا يمكن تعديل أي بيانات من هذه الشاشة. انقر مرتين لملء الشاشة.</footer>
        </>
      )}
    </div>
  );
}
