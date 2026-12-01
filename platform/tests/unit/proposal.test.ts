import { describe, expect, it } from "vitest";
import { classify } from "@/lib/intake/classify";
import { buildProposal } from "@/lib/intake/proposal";
import { coerce } from "@/lib/fields";

describe("اقتراح الوارد", () => {
  const notice = "نفيدكم بموعد جلسة القضية رقم 4471234567 لدى المحكمة التجارية بالرياض بتاريخ 2026/12/15 الساعة 9:30 صباحًا";

  it("إشعار جلسة لقضية موجودة: إضافة جلسة دون إعادة إدخال", () => {
    const p = buildProposal(classify(notice), [{ table: "cases", id: "c1", ref: "TL-CAS-2026-000001", title: "قضية", by: "رقم القضية" }]);
    expect(p).toMatchObject({ action: "update", table: "cases", targetId: "c1", fields: { date: "2026-12-15", time: "09:30" }, missing: [] });
    expect(p.steps.join(" ")).toMatch(/التقويم/);
  });

  it("إشعار جلسة لقضية غير موجودة: إنشاء ملف ويطلب الحقول الناقصة فقط", () => {
    const p = buildProposal(classify(notice), []);
    expect(p.action).toBe("create");
    expect(p.fields.case_number).toBe("4471234567");
    expect(p.missing).toEqual(["subject", "company_role"]);
  });

  it("الحكم لا يحسب موعد الاعتراض آليًا", () => {
    const p = buildProposal(classify("حكمت الدائرة بإلزام المدعى عليها بمبلغ 80,000 ريال في القضية رقم 4471234567 بتاريخ 2026/11/30"),
      [{ table: "cases", id: "c1", ref: "R", title: "t", by: "x" }]);
    expect(p.fields.objection_deadline).toBe("");
    expect(p.fields.amount).toBe("80000");
    expect(p.steps.join(" ")).toMatch(/لا يُحسب آليًا/);
  });

  it("تحذير عند تعدد المبالغ أو التواريخ", () => {
    const p = buildProposal(classify("مخالفة رقم المخالفة: A-1234 بقيمة 5000 ريال وغرامة 7000 ريال بتاريخ 2026/11/01 و 2026/11/03"), []);
    expect(p.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("الدفعة دون سجل مرتبط لا تُحفظ تلقائيًا", () => {
    const p = buildProposal(classify("تم إيداع مبلغ 15,000 ريال"), []);
    expect(p.targetId).toBeUndefined();
    expect(p.steps[0]).toMatch(/اختر السجل يدويًا/);
  });
});

describe("التحقق من الحقول", () => {
  it("يقبل المبالغ بالأرقام العربية والفواصل ويحفظها نصًا دقيقًا", () => {
    expect(coerce("violations", { amount: "١٢,٥٠٠.٧٥" }).values.amount).toBe("12500.75");
  });
  it("يرفض المفاتيح غير المعرّفة", () => {
    const r = coerce("cases", { subject: "x", deleted_at: "2020-01-01", created_by: "hack" });
    expect(r.values).toEqual({ subject: "x" });
  });
  it("يطلب الحقول الإلزامية في الإضافة السريعة", () => {
    expect(coerce("cases", { case_number: "1" }, true).errors).toEqual(["موضوع الدعوى مطلوب", "صفة الشركة مطلوب"]);
  });
  it("يرفض القيمة خارج القائمة", () => {
    expect(coerce("cases", { company_role: "judge" }).errors[0]).toMatch(/غير مسموحة/);
  });
  it("الموعد يُفسَّر بتوقيت الرياض", () => {
    expect(coerce("tasks", { due_at: "2026-12-15T09:30" }).values.due_at).toBe("2026-12-15T06:30:00.000Z");
  });
});
