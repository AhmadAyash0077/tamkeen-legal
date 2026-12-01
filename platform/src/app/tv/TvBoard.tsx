"use client";
import { createClient } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { compactMoney, formatGregorian, formatHijri, formatTime } from "@/lib/format";

type S = {
  generated_at: string; mode: "static" | "rotate"; name: string;
  counts: Record<"cases_open" | "cases_closed" | "executions" | "settlements" | "violations" | "investigations" | "contracts" | "attestations" | "wholesale", number>;
  money: { claimed: string; awarded: string; collected: string; remaining: string };
  violations: { amount: string; saved: string };
  risk: { high: number; medium: number; low: number };
  achievements: { closed_this_year: number; tasks_done_30d: number; objections_won_year: number };
  completion_rate: number | null;
  yearly: { this_year: string; last_year: string };
  monthly: { month: string; collected: string }[];
  upcoming: { kind: string; starts_at: string }[];
};

const REFRESH_MS = 15_000;
// قيم عامة تُضمَّن عند البناء، فهي متطابقة في الخادم والمتصفح
const CONFIGURED = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const ROTATE_MS = 12_000;
const STORE = "display-token";
const KIND: Record<string, string> = { hearing: "جلسة قضية", settlement_session: "جلسة تراضٍ", objection_deadline: "موعد اعتراض", contract_end: "انتهاء عقد" };
const C = { bg: "#0b1118", tile: "#131c27", line: "#223042", muted: "#9fb0c4", dim: "#7b8ca1", ok: "#7fd3a4", bad: "#ef7d74", warn: "#e3a54a", accent: "#6aa9de" };

function Tile({ k, v, s, tone }: { k: string; v: React.ReactNode; s?: string; tone?: string }) {
  return (
    <div className="rounded-[1.2vw] p-[1.2vw] flex flex-col justify-between" style={{ background: C.tile, border: `1px solid ${C.line}` }}>
      <div style={{ color: C.muted, fontSize: "1.05vw" }}>{k}</div>
      <div className="font-display font-semibold leading-tight num" style={{ fontSize: "2.9vw", color: tone }}>{v}</div>
      <div style={{ color: C.ok, fontSize: "0.95vw" }}>{s ?? "\u00a0"}</div>
    </div>
  );
}

export function TvBoard() {
  const [data, setData] = useState<S | null>(null);
  const [error, setError] = useState("");
  const [lastOk, setLastOk] = useState<number>(0);
  const [now, setNow] = useState(() => new Date());
  const [panel, setPanel] = useState(0);
  useEffect(() => {
    // يُنشأ الاتصال في المتصفح فقط، فلا تتعطل الصفحة عند عرضها في الخادم
    if (!CONFIGURED) return;
    const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { db: { schema: "app" }, auth: { persistSession: false, autoRefreshToken: false } });
    // تفويض الجهاز: الرمز يُحفظ على جهاز العرض بعد أول فتح، فيعمل تلقائيًا كل يوم حتى يُلغى عن بعد
    let token = location.hash.slice(1);
    try {
      if (/^[0-9a-f]{64}$/.test(token)) { localStorage.setItem(STORE, token); history.replaceState(null, "", "/tv"); }
      else token = localStorage.getItem(STORE) ?? "";
    } catch { /* التخزين غير متاح */ }
    let stop = false;
    async function load() {
      if (!token) { setError("هذا الجهاز غير مفوض. افتح رابط الشاشة من إعدادات «الشاشة التنفيذية»."); return; }
      const { data, error } = await sb.rpc("display_stats", { p_token: token });
      if (stop) return;
      if (error) {
        if (error.message.includes("invalid_token")) {
          try { localStorage.removeItem(STORE); } catch { /* */ }
          token = "";
          setData(null);
          setError("أُلغي تفويض هذا الجهاز أو انتهت صلاحيته.");
        } else setError("تعذر الاتصال. ستُعاد المحاولة تلقائيًا.");
      } else { setData(data as S); setError(""); setLastOk(Date.now()); }
    }
    load();
    const a = setInterval(load, REFRESH_MS);
    const b = setInterval(() => setNow(new Date()), 1000);
    const c = setInterval(() => setPanel((p) => p + 1), ROTATE_MS);
    navigator.wakeLock?.request("screen").catch(() => undefined);
    return () => { stop = true; clearInterval(a); clearInterval(b); clearInterval(c); };
  }, []);

  const stale = lastOk > 0 && now.getTime() - lastOk > 3 * REFRESH_MS;
  const max = Math.max(1, ...(data?.monthly ?? []).map((m) => Number(m.collected)));
  const yoy = data && Number(data.yearly.last_year) > 0 ? Math.round(((Number(data.yearly.this_year) - Number(data.yearly.last_year)) / Number(data.yearly.last_year)) * 100) : null;

  const panels = data ? [
    // ١: المعاملات
    <div key="counts" className="grid grid-cols-4 grid-rows-2 gap-[1vw] h-full">
      <Tile k="القضايا القائمة" v={data.counts.cases_open} s={`${data.counts.cases_closed} منتهية`} />
      <Tile k="طلبات التنفيذ" v={data.counts.executions} />
      <Tile k="جلسات التراضي" v={data.counts.settlements} />
      <Tile k="المخالفات" v={data.counts.violations} />
      <Tile k="التحقيقات المفتوحة" v={data.counts.investigations} />
      <Tile k="العقود السارية" v={data.counts.contracts} />
      <Tile k="معاملات التصديق" v={data.counts.attestations} />
      <Tile k="ملفات عملاء الجملة" v={data.counts.wholesale} />
    </div>,
    // ٢: المال
    <div key="money" className="grid grid-cols-3 grid-rows-2 gap-[1vw] h-full">
      <Tile k="المطالبات لصالح الشركة" v={compactMoney(data.money.claimed)} s="ريال" />
      <Tile k="المحكوم به" v={compactMoney(data.money.awarded)} s="ريال" />
      <Tile k="المحصّل" v={compactMoney(data.money.collected)} s="ريال" tone={C.ok} />
      <Tile k="المتبقي للتحصيل" v={compactMoney(data.money.remaining)} s="ريال" />
      <Tile k="قيمة المخالفات" v={compactMoney(data.violations.amount)} s="ريال" />
      <Tile k="التوفير من الاعتراضات" v={compactMoney(data.violations.saved)} s="ريال" tone={C.ok} />
    </div>,
    // ٣: الأداء والمخاطر
    <div key="perf" className="grid grid-cols-[1.6fr_1fr] gap-[1vw] h-full">
      <div className="rounded-[1.2vw] p-[1.4vw] flex flex-col" style={{ background: C.tile, border: `1px solid ${C.line}` }}>
        <div style={{ color: C.muted, fontSize: "1.05vw" }}>التحصيل الشهري · هذا العام {compactMoney(data.yearly.this_year)}{yoy !== null ? ` (${yoy >= 0 ? "+" : ""}${yoy}% عن العام الماضي)` : ""}</div>
        <div className="flex items-end gap-[0.6vw] flex-1 pt-[1vw]">
          {data.monthly.map((m) => (
            <div key={m.month} className="flex-1 flex flex-col items-center gap-[0.3vw] h-full justify-end">
              <div className="w-full rounded-t-[0.4vw]" style={{ background: C.accent, height: `${(Number(m.collected) / max) * 100}%`, minHeight: 3 }} />
              <span style={{ color: C.dim, fontSize: "0.8vw" }}>{new Date(m.month).toLocaleDateString("ar-SA-u-ca-gregory", { month: "short" })}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-rows-2 gap-[1vw]">
        <div className="rounded-[1.2vw] p-[1.2vw]" style={{ background: C.tile, border: `1px solid ${C.line}` }}>
          <div style={{ color: C.muted, fontSize: "1.05vw" }}>مخاطر القضايا القائمة</div>
          <div className="grid grid-cols-3 gap-[0.6vw] mt-[0.8vw] text-center num">
            {([["مرتفع", data.risk.high, C.bad], ["متوسط", data.risk.medium, C.warn], ["منخفض", data.risk.low, C.ok]] as const).map(([l, v, c]) => (
              <div key={l}><div className="font-display font-semibold" style={{ fontSize: "2.6vw", color: c }}>{v}</div><div style={{ color: C.muted, fontSize: "0.9vw" }}>{l}</div></div>
            ))}
          </div>
        </div>
        <div className="rounded-[1.2vw] p-[1.2vw] grid gap-[0.4vw]" style={{ background: C.tile, border: `1px solid ${C.line}` }}>
          <div style={{ color: C.muted, fontSize: "1.05vw" }}>الإنجازات</div>
          <div style={{ fontSize: "1.25vw" }}>قضايا أُغلقت هذا العام: <b>{data.achievements.closed_this_year}</b></div>
          <div style={{ fontSize: "1.25vw" }}>اعتراضات مقبولة هذا العام: <b>{data.achievements.objections_won_year}</b></div>
          <div style={{ fontSize: "1.25vw" }}>نسبة إنجاز المهام (90 يومًا): <b>{data.completion_rate === null ? "—" : `${data.completion_rate}%`}</b></div>
        </div>
      </div>
    </div>,
  ] : [];
  const current = data?.mode === "static" ? 0 : panel % Math.max(panels.length, 1);

  return (
    <div className="h-dvh w-full overflow-hidden grid grid-rows-[auto_1fr_auto] gap-[1.2vw] p-[2vw] num" style={{ background: `${C.bg} url(/brand/watermark-dark.png) no-repeat left 3% bottom 8% / 34vw auto`, color: "#e9eef5" }}
      onDoubleClick={() => document.documentElement.requestFullscreen?.().catch(() => undefined)}>
      <header className="flex justify-between items-center">
        <div>
          <div className="font-display font-semibold leading-none" style={{ fontSize: "4.2vw" }} dir="ltr">{formatTime(now)}</div>
          <div style={{ color: C.muted, fontSize: "1.2vw" }}>{formatHijri(now, "ar", true)} · {formatGregorian(now)}</div>
        </div>
        <div className="text-end grid justify-items-end gap-[0.3vw]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/logo-white.png" alt="شركة تمكين الدولية للأجهزة المنزلية" style={{ height: "5vw", width: "auto" }} />
          <div className="font-display" style={{ fontSize: "1.3vw" }}>إدارة الشؤون القانونية</div>
          <div style={{ fontSize: "1vw", color: stale || error ? C.bad : C.ok }}>
            {data ? `آخر تحديث ${formatTime(data.generated_at)}${stale ? " · البيانات قديمة: لا يوجد اتصال" : ""}` : "…"}
          </div>
        </div>
      </header>

      <main className="min-h-0">
        {!CONFIGURED && <div className="h-full grid place-items-center" style={{ fontSize: "1.6vw", color: C.bad }}>الشاشة غير مهيأة: عنوان قاعدة البيانات غير محدد.</div>}
        {error && !data && <div className="h-full grid place-items-center text-center" style={{ fontSize: "1.6vw", color: C.bad }}>{error}</div>}
        {data && (
          <div className="grid grid-cols-[3fr_1fr] gap-[1vw] h-full">
            <div className="min-h-0 transition-opacity duration-700">{panels[current]}</div>
            <div className="rounded-[1.2vw] p-[1.2vw] flex flex-col gap-[0.6vw] min-h-0" style={{ background: C.tile, border: `1px solid ${C.line}` }}>
              <div style={{ color: C.muted, fontSize: "1.05vw" }}>المواعيد القادمة</div>
              {data.upcoming.length === 0 ? <div style={{ color: C.dim, fontSize: "1vw" }}>لا توجد مواعيد قادمة.</div> : data.upcoming.map((u, i) => (
                <div key={i} className="flex justify-between gap-2 border-b pb-[0.5vw]" style={{ borderColor: C.line, fontSize: "1.05vw" }}>
                  <span>{KIND[u.kind] ?? u.kind}</span><span style={{ color: C.muted }}>{formatHijri(u.starts_at)} {u.kind.endsWith("session") || u.kind === "hearing" ? formatTime(u.starts_at) : ""}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      <footer className="flex justify-between" style={{ color: C.dim, fontSize: "0.85vw" }}>
        <span>للعرض فقط · أرقام إجمالية دون أسماء أو أرقام هويات أو تفاصيل تحقيقات</span>
        {data && data.mode === "rotate" && <span>{panels.map((_, i) => <span key={i} style={{ color: i === current ? C.accent : C.line }}>● </span>)}</span>}
      </footer>
    </div>
  );
}
