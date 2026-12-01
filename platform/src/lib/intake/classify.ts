import { extract, type Extracted } from "./extract";
import { cleanText, normAr } from "./text";

export type IntakeType =
  | "hearing_notice" | "settlement_notice" | "judgment" | "execution" | "payment" | "violation"
  | "attestation" | "contract" | "lawyer_memo" | "investigation" | "unknown";

export const TYPE_LABEL: Record<IntakeType, string> = {
  hearing_notice: "إشعار جلسة", settlement_notice: "طلب أو جلسة تراضٍ", judgment: "حكم", execution: "طلب تنفيذ",
  payment: "دفعة أو سداد", violation: "مخالفة", attestation: "تصديق", contract: "عقد", lawyer_memo: "مذكرة أو لائحة",
  investigation: "تحقيق إداري", unknown: "غير مصنف",
};

// كلمات دالة لكل نوع ووزنها. التصنيف قواعدي وقابل للاختبار، والمستخدم يراجعه دائمًا قبل الحفظ.
const RULES: Record<Exclude<IntakeType, "unknown">, [RegExp, number][]> = {
  hearing_notice: [[/موعد (?:ال)?جلس|جلسة|الجلسة/, 2], [/القضيه|الدعوي/, 2], [/الدائره|المحكمه/, 1], [/حضور/, 1]],
  settlement_notice: [[/صلح|تراضي|مصالحه/, 4], [/طالب الصلح|الطرف الاخر/, 2], [/عن بعد/, 1]],
  judgment: [[/حكمت الدائره|منطوق الحكم|صك الحكم|صدر الحكم|نص الحكم/, 5], [/حكم(?!\s*التنفيذ)/, 1], [/الاعتراض|الاستئناف/, 1], [/اكتسب الحكم/, 2]],
  execution: [[/طلب تنفيذ|طلب التنفيذ|محكمه التنفيذ|دائره التنفيذ/, 4], [/سند تنفيذي|السند التنفيذي/, 3], [/الماده (?:34|46|83)|ايقاف خدمات|حجز/, 2], [/المنفذ ضده|طالب التنفيذ/, 2]],
  payment: [[/تم ايداع|تم تحويل|تم سداد|ايصال|حواله|سند قبض|تم استلام مبلغ/, 6], [/دفعه/, 2]],
  violation: [[/مخالفه/, 3], [/غرامه/, 2], [/رقم المخالفه|محضر ضبط/, 3], [/الاعتراض خلال|مهله الاعتراض/, 2]],
  attestation: [[/تصديق/, 4], [/الغرفه التجاريه|وزاره الخارجيه/, 3]],
  contract: [[/عقد|اتفاقيه/, 2], [/الطرف الاول/, 2], [/الطرف الثاني/, 1], [/مده العقد|قيمه العقد|يلتزم الطرف/, 3]],
  lawyer_memo: [[/مذكره(?: جوابيه| رد| دفاع)?|لائحه (?:اعتراضيه|دعوي|استئناف)/, 4], [/المحامي|مكتب المحاماه/, 2], [/نلتمس|نطلب من فضيلتكم/, 2]],
  investigation: [[/محضر تحقيق|التحقيق الاداري|استدعاء للتحقيق|لجنه التحقيق/, 5], [/الموظف|الرقم الوظيفي/, 1], [/المخالفه الوظيفيه|الجزاء التاديبي/, 3]],
};

export type Classification = {
  type: IntakeType;
  label: string;
  confidence: number;      // 0..1
  alternatives: { type: IntakeType; score: number }[];
  extracted: Extracted;
};

export function classify(raw: string): Classification {
  const text = normAr(cleanText(raw));
  const extracted = extract(raw);
  const scores = (Object.keys(RULES) as (keyof typeof RULES)[]).map((type) => ({
    type: type as IntakeType,
    score: RULES[type].reduce((s, [re, w]) => s + (re.test(text) ? w : 0), 0),
  }));
  // أدلة من الحقول المستخرجة
  const bump = (t: IntakeType, n: number) => { const s = scores.find((x) => x.type === t); if (s) s.score += n; };
  if (extracted.caseNumbers.length) { bump("hearing_notice", 1); bump("judgment", 1); }
  if (extracted.violationNumbers.length) bump("violation", 2);
  if (extracted.requestNumbers.length && /صلح|تراضي/.test(text)) bump("settlement_notice", 2);
  if (extracted.times.length && extracted.dates.length) { bump("hearing_notice", 1); bump("settlement_notice", 1); }
  // الصلح يحتوي غالبًا كلمة «جلسة»: لا يُصنف إشعار جلسة قضية إن غلبت دلائل الصلح
  scores.sort((a, b) => b.score - a.score);
  const [top, second] = scores;
  if (!top || top.score < 3) {
    return { type: "unknown", label: TYPE_LABEL.unknown, confidence: 0, alternatives: scores.slice(0, 3), extracted };
  }
  const margin = top.score - (second?.score ?? 0);
  const confidence = Math.min(0.95, Math.round((0.4 + Math.min(top.score, 10) * 0.04 + Math.min(margin, 5) * 0.05) * 100) / 100);
  return { type: top.type, label: TYPE_LABEL[top.type], confidence, alternatives: scores.slice(1, 3).filter((s) => s.score > 0), extracted };
}
