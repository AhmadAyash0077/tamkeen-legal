// التواريخ: تُخزن ميلاديًا وتُعرض بالهجري (أم القرى) والميلادي.
// المبالغ: تصل من قاعدة البيانات نصًا (numeric) وتُعرض دون تحويلها إلى عدد عشري لتجنب أخطاء التقريب.

export type Locale = "ar" | "en";
const TZ = "Asia/Riyadh";

const loc = (l: Locale, cal: "islamic-umalqura" | "gregory") =>
  `${l === "ar" ? "ar-SA" : "en-GB"}-u-ca-${cal}-nu-latn`;

export function formatHijri(d: Date | string, l: Locale = "ar", withWeekday = false) {
  return new Intl.DateTimeFormat(loc(l, "islamic-umalqura"), {
    timeZone: TZ, day: "numeric", month: "long", year: "numeric", ...(withWeekday ? { weekday: "long" } : {}),
  }).format(new Date(d));
}

export function formatGregorian(d: Date | string, l: Locale = "ar") {
  return new Intl.DateTimeFormat(loc(l, "gregory"), { timeZone: TZ, day: "numeric", month: "long", year: "numeric" }).format(new Date(d));
}

export function formatDual(d: Date | string, l: Locale = "ar") {
  return `${formatHijri(d, l)} · ${formatGregorian(d, l)}`;
}

export function formatTime(d: Date | string) {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(d));
}

/** "1234567.5" -> "1,234,567.50". Works on the decimal string, never on a float. */
export function formatMoney(value: string | number | null | undefined, currency = "SAR", l: Locale = "ar") {
  if (value === null || value === undefined || value === "") return "—";
  const s = typeof value === "number" ? value.toFixed(2) : String(value);
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s.trim());
  if (!m) throw new Error(`invalid_money: ${s}`);
  const [, sign, int, frac = ""] = m;
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const out = `${sign}${grouped}.${(frac + "00").slice(0, 2)}`;
  const unit = currency === "SAR" ? (l === "ar" ? "ريال" : "SAR") : currency;
  return `${out} ${unit}`;
}

/** Compact form for KPI tiles: 18,400,000 -> 18.4M */
export function compactMoney(value: string | number | null | undefined) {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(1).replace(/\.0$/, "")}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(0)}K`;
  return n.toFixed(0);
}

export function daysUntil(d: Date | string, now = new Date()) {
  const ms = new Date(d).getTime() - now.getTime();
  return Math.ceil(ms / 86_400_000);
}
