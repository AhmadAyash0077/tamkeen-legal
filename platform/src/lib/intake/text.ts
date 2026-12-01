// أدوات نص عربية مشتركة: توحيد الأرقام والحروف، والتاريخ الهجري (أم القرى)

export function normDigits(s: string) {
  return s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)));
}

export function cleanText(raw: string) {
  return normDigits(String(raw ?? ""))
    .replace(/[‎‏‪-‮⁦-⁩]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ");
}

/** توحيد للمقارنة والبحث: دون همزات أو تشكيل أو تطويل */
export function normAr(s: string) {
  return normDigits(s).replace(/[ً-ٟـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase().trim();
}

const hijriParts = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });

export function gregorianToHijri(iso: string) {
  const parts = hijriParts.formatToParts(new Date(`${iso}T12:00:00Z`));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day") };
}

/** تحويل تاريخ هجري (أم القرى) إلى ميلادي ISO، أو null إن لم يكن تاريخًا صحيحًا */
export function hijriToGregorian(y: number, m: number, d: number): string | null {
  if (!(y >= 1300 && y <= 1600 && m >= 1 && m <= 12 && d >= 1 && d <= 30)) return null;
  // تقدير أولي ثم بحث قريب للتطابق التام
  const approx = Date.UTC(622, 6, 19) + ((y - 1) * 354.36707 + (m - 1) * 29.530589 + (d - 1)) * 86_400_000;
  for (let off = -3; off <= 3; off++) {
    for (const sign of off === 0 ? [0] : [-1, 1]) {
      const t = new Date(approx + sign * Math.abs(off) * 86_400_000);
      const iso = t.toISOString().slice(0, 10);
      const h = gregorianToHijri(iso);
      if (h.y === y && h.m === m && h.d === d) return iso;
    }
  }
  // بحث أوسع عند ابتعاد التقدير
  for (let off = -40; off <= 40; off++) {
    const iso = new Date(approx + off * 86_400_000).toISOString().slice(0, 10);
    const h = gregorianToHijri(iso);
    if (h.y === y && h.m === m && h.d === d) return iso;
  }
  return null;
}

export function isValidIsoDate(iso: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && new Date(`${iso}T12:00:00Z`).toISOString().slice(0, 10) === iso;
}
