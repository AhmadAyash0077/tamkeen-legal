import { cleanText, hijriToGregorian, isValidIsoDate } from "./text";

// استخراج قواعدي من النص. كل قيمة لها أصلها في النص حتى يراجعها المستخدم، ولا يُخمَّن أي شيء.
export type Extracted = {
  caseNumbers: string[];
  requestNumbers: string[];
  violationNumbers: string[];
  crNumbers: string[];
  dates: string[];          // ISO ميلادي، بعد تحويل الهجري
  times: string[];          // HH:MM
  amounts: number[];
  links: string[];
  court?: string;
  circuit?: string;
  plaintiff?: string;
  defendant?: string;
  subject?: string;
  issuer?: string;
  dateAmbiguous: boolean;
};

const uniq = <T,>(a: T[]) => [...new Set(a)];

export function extractDates(text: string): { dates: string[]; ambiguous: boolean } {
  const t = cleanText(text);
  const out: string[] = [];
  for (const m of t.matchAll(/(?<!\d)(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})(?!\d)|(?<!\d)(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})(?!\d)/g)) {
    const y = Number(m[1] ?? m[6]), mo = Number(m[2] ?? m[5]), d = Number(m[3] ?? m[4]);
    let iso: string | null = null;
    if (y >= 1350 && y < 1600) iso = hijriToGregorian(y, mo, d);
    else if (y >= 1950 && y < 2100) {
      const cand = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      iso = isValidIsoDate(cand) ? cand : null;
    }
    if (iso) out.push(iso);
  }
  const dates = uniq(out);
  return { dates, ambiguous: dates.length > 1 };
}

export function extractTimes(text: string): string[] {
  const t = cleanText(text);
  const out: string[] = [];
  for (const m of t.matchAll(/(?:الساعة|الساعه|الوقت|تمام الساعة|time)\s*[:：]?\s*(\d{1,2})(?:\s*[:：.]\s*(\d{2}))?\s*(صباح[اًا]*|مساء[ًا]*|ص|م|AM|PM)?/gi)) {
    let hr = Number(m[1]);
    const min = Number(m[2] ?? 0), period = m[3] ?? "";
    if (hr > 23 || min > 59 || (period && (hr < 1 || hr > 12))) continue;
    if (/^(م|PM|مساء)/i.test(period)) hr = (hr % 12) + 12;
    else if (/^(ص|AM|صباح)/i.test(period)) hr %= 12;
    out.push(`${String(hr).padStart(2, "0")}:${String(min).padStart(2, "0")}`);
  }
  return uniq(out);
}

export function extractAmounts(text: string): number[] {
  const t = cleanText(text);
  const out: number[] = [];
  const re = /(\d{1,3}(?:[,٬]\d{3})+|\d+)(?:[.٫](\d{1,2}))?\s*(?:ريال|ر\.س|SAR|﷼)|(?:مبلغ(?:\s*وقدره)?|بقيمة|قيمة(?:\s*المخالفة|\s*السند|\s*المطالبة|\s*العقد)?|المبلغ)\s*[:：]?\s*(\d{1,3}(?:[,٬]\d{3})+|\d+)(?:[.٫](\d{1,2}))?/g;
  for (const m of t.matchAll(re)) {
    const int = (m[1] ?? m[3] ?? "").replace(/[,٬]/g, "");
    const frac = m[2] ?? m[4] ?? "";
    const n = Number(frac ? `${int}.${frac}` : int);
    if (Number.isFinite(n) && n > 0 && n < 1e13) out.push(n);
  }
  return uniq(out);
}

function labelValue(text: string, labels: string[]): string | undefined {
  for (const label of labels) {
    const m = new RegExp(`(?:^|\\n)\\s*(?:${label})\\s*[:：\\-–]\\s*([^\\n]{2,120})`).exec(text);
    if (m) return m[1].trim().replace(/[.،]+$/, "");
  }
  return undefined;
}

export function extract(raw: string): Extracted {
  const text = cleanText(raw);
  const { dates, ambiguous } = extractDates(text);
  const caseNumbers = uniq([...text.matchAll(/(?:القضية|القضيه|للقضية|الدعوى|للدعوى|رقم القضية|قضية)\s*(?:رقم)?\s*[:：#(]?\s*(\d{5,})/g)].map((m) => m[1]));
  const requestNumbers = uniq([...text.matchAll(/(?:الطلب|طلب\s*(?:الصلح|صلح|المصالحة|التنفيذ|تنفيذ)?|رقم الطلب)\s*(?:رقم)?\s*[:：#(]?\s*(\d[\d\-–—]*\d)/g)]
    .map((m) => m[1]).filter((n) => n.replace(/\D/g, "").length >= 5));
  const violationNumbers = uniq([...text.matchAll(/(?:رقم المخالفة|المخالفة رقم|مخالفة رقم|رقم المحضر)\s*[:：#]?\s*([A-Za-z0-9\-]{4,})/g)].map((m) => m[1]));
  const crNumbers = uniq([...text.matchAll(/(?:السجل التجاري|سجل تجاري|س\.ت|الرقم الوطني الموحد)\s*(?:رقم)?\s*[:：]?\s*(\d{10})(?!\d)/g)].map((m) => m[1]));
  const links = uniq([...text.matchAll(/https:\/\/[^\s<>"،]+/g)].map((m) => m[0]))
    .filter((u) => { try { return !/(^|\.)(youtu\.be|youtube\.com)$/.test(new URL(u).hostname); } catch { return false; } });
  const court = /(?:المحكمة\s+(?:التجارية|العمالية|العامة|الإدارية|الجزائية)(?:\s+(?:ب|في)\s*\S+)?|محكمة\s+التنفيذ(?:\s+(?:ب|في)\s*\S+)?|ديوان المظالم)/.exec(text)?.[0];
  const circuit = /الدائرة\s+(?:[ء-ي]+\s+){0,3}(?:\d+|[ء-ي]+)/.exec(text)?.[0];
  const issuer = /(?:أمانة|بلدية|الدفاع المدني|وزارة الموارد البشرية|هيئة الزكاة والضريبة والجمارك|وزارة التجارة|المرور|هيئة الغذاء والدواء)(?:\s+(?:منطقة|محافظة)?\s*[ء-ي]+)?/.exec(text)?.[0];
  return {
    caseNumbers, requestNumbers, violationNumbers, crNumbers, dates, times: extractTimes(text),
    amounts: extractAmounts(text), links, court, circuit, issuer,
    plaintiff: labelValue(text, ["المدعي", "طالب الصلح", "مقدم الطلب", "طالب التنفيذ", "الطرف الأول"]),
    defendant: labelValue(text, ["المدعى عليه", "المدعى عليها", "الطرف الآخر", "المطلوب ضده الصلح", "المنفذ ضده", "الطرف الثاني"]),
    subject: labelValue(text, ["موضوع الدعوى", "موضوع النزاع", "موضوع الطلب", "الموضوع", "نوع المخالفة"]),
    dateAmbiguous: ambiguous,
  };
}
