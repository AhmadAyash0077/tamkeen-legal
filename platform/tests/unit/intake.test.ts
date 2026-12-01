import { describe, expect, it } from "vitest";
import { classify } from "@/lib/intake/classify";
import { extract, extractAmounts, extractDates } from "@/lib/intake/extract";
import { gregorianToHijri, hijriToGregorian } from "@/lib/intake/text";
import { parseCommand, parseRange } from "@/lib/command/parse";

// كل النصوص اصطناعية.
describe("التاريخ الهجري", () => {
  it("يحول أم القرى إلى ميلادي وبالعكس", () => {
    expect(hijriToGregorian(1448, 5, 28)).toBe("2026-11-08");
    expect(hijriToGregorian(1447, 9, 1)).toBe("2026-02-18");
    expect(gregorianToHijri("2026-02-18")).toEqual({ y: 1447, m: 9, d: 1 });
  });
  it("يرفض التاريخ غير الصحيح", () => {
    expect(hijriToGregorian(1447, 13, 1)).toBeNull();
    expect(hijriToGregorian(1200, 1, 1)).toBeNull();
  });
});

describe("الاستخراج", () => {
  it("التاريخ الهجري والميلادي المتطابقان تاريخ واحد", () => {
    expect(extractDates("بتاريخ 1448/05/28 هـ الموافق 2026/11/08")).toEqual({ dates: ["2026-11-08"], ambiguous: false });
  });
  it("تاريخان مختلفان يُعلَّمان للمراجعة", () => {
    expect(extractDates("2026/11/20 و 2026/11/21").ambiguous).toBe(true);
  });
  it("المبالغ بالأرقام العربية والفواصل", () => {
    expect(extractAmounts("بمبلغ وقدره ١٢٥,٠٠٠ ريال")).toEqual([125000]);
    expect(extractAmounts("قيمة المخالفة: 5000")).toEqual([5000]);
    expect(extractAmounts("المبلغ 1,250.50 ر.س")).toEqual([1250.5]);
  });
  it("الحقول المسماة", () => {
    const e = extract("المدعي: شركة النخبة الاصطناعية\nالمدعى عليه: مؤسسة الأفق الاصطناعية\nموضوع الدعوى: مطالبة مالية");
    expect(e.plaintiff).toBe("شركة النخبة الاصطناعية");
    expect(e.defendant).toBe("مؤسسة الأفق الاصطناعية");
    expect(e.subject).toBe("مطالبة مالية");
  });
});

describe("التصنيف", () => {
  it("إشعار جلسة قضية", () => {
    const c = classify("نفيدكم بموعد جلسة القضية رقم ٤٤٧١٢٣٤٥٦٧ لدى المحكمة التجارية بالرياض الدائرة التجارية الثالثة بتاريخ 2026/12/15 الساعة 9:30 صباحًا");
    expect(c.type).toBe("hearing_notice");
    expect(c.extracted.caseNumbers).toEqual(["4471234567"]);
    expect(c.extracted.dates).toEqual(["2026-12-15"]);
    expect(c.extracted.times).toEqual(["09:30"]);
    expect(c.extracted.court).toMatch(/المحكمة التجارية/);
    expect(c.confidence).toBeGreaterThan(0.6);
  });

  it("رسالة تراضٍ تُصنف صلحًا لا جلسة قضية", () => {
    const c = classify("نبلغكم بموعد جلسة صلح (عن بعد) للطلب رقم:\n01-4805081907\nبتاريخ: 1448/05/28 هـ\nالساعة: 11:15 AM");
    expect(c.type).toBe("settlement_notice");
    expect(c.extracted.requestNumbers).toEqual(["01-4805081907"]);
    expect(c.extracted.dates).toEqual(["2026-11-08"]);
    expect(c.extracted.times).toEqual(["11:15"]);
  });

  it("حكم", () => {
    const c = classify("حكمت الدائرة بإلزام المدعى عليها بأن تدفع للمدعية مبلغ 80,000 ريال في القضية رقم 4471234567، ولمن لم يقنع الاعتراض خلال ثلاثين يومًا");
    expect(c.type).toBe("judgment");
    expect(c.extracted.amounts).toContain(80000);
  });

  it("مخالفة", () => {
    const c = classify("تم تسجيل مخالفة على المنشأة رقم المخالفة: VN-77821 من أمانة منطقة الرياض بقيمة 10,000 ريال، ويحق لكم الاعتراض خلال 30 يومًا");
    expect(c.type).toBe("violation");
    expect(c.extracted.violationNumbers).toEqual(["VN-77821"]);
    expect(c.extracted.issuer).toMatch(/أمانة منطقة الرياض/);
  });

  it("طلب تنفيذ", () => {
    expect(classify("تم قيد طلب التنفيذ رقم 4580001234 لدى محكمة التنفيذ بالرياض بموجب السند التنفيذي (سند لأمر) بقيمة 45000 ريال").type).toBe("execution");
  });

  it("دفعة", () => {
    expect(classify("تم إيداع مبلغ 15,000 ريال في حساب الشركة عن طلب التنفيذ رقم 4580001234").type).toBe("payment");
  });

  it("مذكرة محامٍ", () => {
    expect(classify("مذكرة جوابية مقدمة من مكتب المحاماة في القضية رقم 4471234567 نلتمس من فضيلتكم رد الدعوى").type).toBe("lawyer_memo");
  });

  it("تحقيق", () => {
    expect(classify("محضر تحقيق إداري مع الموظف صاحب الرقم الوظيفي 1023 بشأن المخالفة الوظيفية").type).toBe("investigation");
  });

  it("تصديق", () => {
    expect(classify("طلب تصديق خطاب لدى الغرفة التجارية رقم الطلب 99887766 الرسوم 150 ريال").type).toBe("attestation");
  });

  it("نص بلا دلائل كافية يبقى غير مصنف", () => {
    expect(classify("السلام عليكم، تم الاستلام").type).toBe("unknown");
  });
});

describe("مركز الأوامر", () => {
  const now = new Date("2026-12-02T08:00:00Z"); // الأربعاء
  it("جلسات هذا الأسبوع (أسبوع العمل يبدأ الأحد)", () => {
    expect(parseCommand("اعرض القضايا التي لديها جلسات هذا الأسبوع", now)).toEqual({
      kind: "hearings", range: { from: "2026-11-29", to: "2026-12-05", label: "هذا الأسبوع" } });
  });
  it("تقرير إنجازات شهر 11", () => {
    expect(parseCommand("جهز تقرير إنجازات شهر 11", now)).toEqual({ kind: "report", range: { from: "2026-11-01", to: "2026-11-30", label: "شهر 11/2026" } });
  });
  it("الأوامر الشائعة", () => {
    expect(parseCommand("كم المبلغ المتبقي للتحصيل؟", now).kind).toBe("remaining_collection");
    expect(parseCommand("اعرض المخالفات التي تحتاج اعتراضًا", now).kind).toBe("violations_need_objection");
    expect(parseCommand("اعرض ملفات عملاء الجملة غير المكتملة", now).kind).toBe("wholesale_incomplete");
    expect(parseCommand("جهز تقرير جميع طلبات التنفيذ", now).kind).toBe("executions_list");
    expect(parseCommand("أضف هذا المستند إلى القضية المرتبطة به", now).kind).toBe("attach_document");
    expect(parseCommand("ما أهم الإجراءات التي يجب تنفيذها اليوم؟", now).kind).toBe("today");
    expect(parseCommand("4471234567", now)).toEqual({ kind: "search", query: "4471234567" });
  });
  it("العقود التي ستنتهي الشهر القادم", () => {
    expect(parseCommand("ما العقود التي ستنتهي الشهر القادم؟", now)).toEqual({
      kind: "contracts_expiring", range: { from: "2027-01-01", to: "2027-01-31", label: "الشهر القادم" } });
  });
  it("النطاقات", () => {
    expect(parseRange("خلال 10 أيام", now)).toEqual({ from: "2026-12-02", to: "2026-12-12", label: "خلال 10 يومًا" });
    expect(parseRange("غدًا", now)?.from).toBe("2026-12-03");
  });
});
