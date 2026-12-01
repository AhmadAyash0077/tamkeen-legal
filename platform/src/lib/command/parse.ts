import { normAr } from "@/lib/intake/text";

// مركز الأوامر: فهم قواعدي للأوامر العربية الشائعة، يحوّلها إلى استعلامات محددة مسبقًا ومسموح بها فقط.
// لا يُنفَّذ أي SQL حر، ولا تعديل دون تأكيد.
export type Range = { from: string; to: string; label: string };

export type Intent =
  | { kind: "hearings"; range: Range }
  | { kind: "remaining_collection" }
  | { kind: "finance_summary" }
  | { kind: "violations_need_objection" }
  | { kind: "wholesale_incomplete" }
  | { kind: "contracts_expiring"; range: Range }
  | { kind: "executions_list" }
  | { kind: "report"; range: Range }
  | { kind: "today" }
  | { kind: "open_investigations" }
  | { kind: "attach_document" }
  | { kind: "law_search"; query: string }
  | { kind: "search"; query: string };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export function riyadhToday(now = new Date()) {
  return new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(now)}T00:00:00Z`);
}

const AR_MONTHS: Record<string, number> = {
  يناير: 1, فبراير: 2, مارس: 3, ابريل: 4, مايو: 5, يونيو: 6, يوليو: 7, اغسطس: 8, سبتمبر: 9, اكتوبر: 10, نوفمبر: 11, ديسمبر: 12,
};

function monthRange(year: number, month: number): Range {
  const from = new Date(Date.UTC(year, month - 1, 1));
  const to = new Date(Date.UTC(year, month, 0));
  return { from: iso(from), to: iso(to), label: `شهر ${month}/${year}` };
}

export function parseRange(text: string, now = new Date()): Range | null {
  const t = normAr(text);
  const today = riyadhToday(now);
  const dow = today.getUTCDay(); // 0 الأحد: بداية أسبوع العمل في المملكة
  if (/اليوم/.test(t)) return { from: iso(today), to: iso(today), label: "اليوم" };
  if (/غدا|بكره|بكرا/.test(t)) return { from: iso(addDays(today, 1)), to: iso(addDays(today, 1)), label: "غدًا" };
  if (/الاسبوع (القادم|الجاي|المقبل)/.test(t)) {
    const s = addDays(today, 7 - dow);
    return { from: iso(s), to: iso(addDays(s, 6)), label: "الأسبوع القادم" };
  }
  if (/(هذا|هالـ?)\s*الاسبوع|الاسبوع (الحالي|ده)/.test(t)) {
    const s = addDays(today, -dow);
    return { from: iso(s), to: iso(addDays(s, 6)), label: "هذا الأسبوع" };
  }
  if (/الشهر (القادم|الجاي|المقبل)/.test(t)) {
    const y = today.getUTCFullYear(), m = today.getUTCMonth() + 2;
    return { ...monthRange(m > 12 ? y + 1 : y, m > 12 ? 1 : m), label: "الشهر القادم" };
  }
  if (/الشهر (الماضي|السابق|اللي فات)/.test(t)) {
    const y = today.getUTCFullYear(), m = today.getUTCMonth();
    return { ...monthRange(m < 1 ? y - 1 : y, m < 1 ? 12 : m), label: "الشهر الماضي" };
  }
  if (/(هذا|هالـ?)\s*الشهر|الشهر الحالي/.test(t)) return { ...monthRange(today.getUTCFullYear(), today.getUTCMonth() + 1), label: "هذا الشهر" };
  const within = /خلال\s*(\d{1,3})\s*(يوم|ايام)/.exec(t);
  if (within) return { from: iso(today), to: iso(addDays(today, Number(within[1]))), label: `خلال ${within[1]} يومًا` };
  const monthNum = /شهر\s*(\d{1,2})(?:\s*[/\-]?\s*(\d{4}))?/.exec(t);
  if (monthNum && Number(monthNum[1]) >= 1 && Number(monthNum[1]) <= 12) {
    const m = Number(monthNum[1]);
    let y = monthNum[2] ? Number(monthNum[2]) : today.getUTCFullYear();
    if (!monthNum[2] && m > today.getUTCMonth() + 1) y -= 1; // «شهر 11» تعني آخر شهر 11 مضى
    return monthRange(y, m);
  }
  for (const [name, m] of Object.entries(AR_MONTHS)) {
    if (t.includes(name)) {
      const y = m > today.getUTCMonth() + 1 ? today.getUTCFullYear() - 1 : today.getUTCFullYear();
      return monthRange(y, m);
    }
  }
  if (/(هذه|هالـ?)\s*السنه|هذا العام|السنه الحاليه/.test(t)) {
    const y = today.getUTCFullYear();
    return { from: `${y}-01-01`, to: `${y}-12-31`, label: `عام ${y}` };
  }
  return null;
}

export function parseCommand(input: string, now = new Date()): Intent {
  const raw = input.trim();
  const t = normAr(raw);
  const range = parseRange(raw, now);
  const today = riyadhToday(now);

  if (/^(ماده|نظام|ابحث في الانظمه|ما نص)/.test(t) || /في نظام|حسب نظام/.test(t)) {
    return { kind: "law_search", query: raw.replace(/^(ابحث في الأنظمة عن|ابحث في الانظمة عن|ما نص)\s*/, "") };
  }
  if (/(اضف|ارفق|اربط).*(مستند|ملف|المرفق)/.test(t)) return { kind: "attach_document" };
  if (/تقرير/.test(t) && /تنفيذ/.test(t) && !range) return { kind: "executions_list" };
  if (/تقرير|انجازات|ملخص (الشهر|الاسبوع|السنه)/.test(t)) {
    return { kind: "report", range: range ?? monthRange(today.getUTCFullYear(), today.getUTCMonth() + 1) };
  }
  if (/جلس/.test(t)) {
    return { kind: "hearings", range: range ?? { from: iso(today), to: iso(addDays(today, 7)), label: "خلال 7 أيام" } };
  }
  if (/(متبقي|المتبقي|باقي).*(تحصيل|التحصيل)|(تحصيل|التحصيل).*(متبقي|المتبقي|باقي)/.test(t)) return { kind: "remaining_collection" };
  if (/الوضع المالي|المبالغ|المحرك المالي|كم (المطالبات|المحصل|المحكوم)/.test(t)) return { kind: "finance_summary" };
  if (/مخالف/.test(t) && /اعتراض/.test(t)) return { kind: "violations_need_objection" };
  if (/(عملاء الجمله|ملفات الجمله|الجمله)/.test(t) && /(غير (ال)?مكتمل|ناقص|اكتمال)/.test(t)) return { kind: "wholesale_incomplete" };
  if (/عقود|العقود|عقد/.test(t) && /(تنتهي|انتهاء|ستنتهي|تجديد)/.test(t)) {
    return { kind: "contracts_expiring", range: range ?? { from: iso(today), to: iso(addDays(today, 30)), label: "خلال 30 يومًا" } };
  }
  if (/طلبات التنفيذ|طلب تنفيذ/.test(t)) return { kind: "executions_list" };
  if (/تحقيق/.test(t)) return { kind: "open_investigations" };
  if (/(اهم|ابرز|اولويات).*(اليوم|الاجراءات)|ماذا (علي|يحتاج)|وش (عندي|المطلوب)/.test(t)) return { kind: "today" };
  return { kind: "search", query: raw };
}
