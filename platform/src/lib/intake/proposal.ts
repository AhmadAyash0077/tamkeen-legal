import type { Classification, IntakeType } from "./classify";

// يحوّل نتيجة التصنيف والسجلات المطابقة إلى اقتراح قابل للتعديل. لا يحفظ شيئًا.
export type Match = { table: string; id: string; ref: string; title: string; by: string };

export type Proposal = {
  type: IntakeType;
  action: "create" | "update" | "attach";
  table: string;
  targetId?: string;
  targetRef?: string;
  fields: Record<string, string>;
  steps: string[];      // ما سيحدث عند الاعتماد، بلغة واضحة
  missing: string[];    // معلومات يجب أن يكملها المستخدم قبل الاعتماد
  warnings: string[];
};

export const PROPOSAL_FIELD_LABEL: Record<string, string> = {
  case_number: "رقم القضية", court: "المحكمة", subject: "الموضوع", company_role: "صفة الشركة (plaintiff مدعية / defendant مدعى عليها)",
  date: "التاريخ", time: "الوقت", meeting_url: "رابط الحضور", request_no: "رقم الطلب", amount: "المبلغ",
  violation_no: "رقم المخالفة", issuer: "الجهة المصدرة", objection_deadline: "آخر موعد للاعتراض", summary: "الملخص",
  instrument_type: "نوع السند", authority: "الجهة (chamber غرفة / mofa خارجية / other)", title: "العنوان",
  employee_name: "اسم الموظف", violation_type: "نوع المخالفة", document_title: "عنوان المستند", plaintiff: "المدعي / الطرف الأول",
  defendant: "المدعى عليه / الطرف الثاني", contract_type: "نوع العقد", value: "القيمة", end_date: "تاريخ النهاية",
};

const first = <T,>(a: T[]) => (a.length === 1 ? a[0] : undefined);

export function buildProposal(c: Classification, matches: Match[], fileName?: string): Proposal {
  const e = c.extracted;
  const date = first(e.dates) ?? "";
  const time = first(e.times) ?? "";
  const amount = e.amounts.length ? String(Math.max(...e.amounts)) : "";
  const warnings: string[] = [];
  if (e.dateAmbiguous) warnings.push("في النص أكثر من تاريخ مختلف. اختر التاريخ الصحيح.");
  if (e.caseNumbers.length > 1) warnings.push("في النص أكثر من رقم قضية.");
  if (e.amounts.length > 1) warnings.push(`في النص أكثر من مبلغ (${e.amounts.join("، ")}). اخترت الأكبر، فتحقق منه.`);
  const m = matches[0];
  if (matches.length > 1) warnings.push("وُجد أكثر من سجل مطابق. اخترت الأول، فتحقق منه.");
  const docTitle = fileName ?? "";

  const base = (p: Omit<Proposal, "type" | "warnings" | "missing"> & { required?: string[] }): Proposal => ({
    type: c.type, warnings,
    missing: (p.required ?? []).filter((k) => !p.fields[k]),
    action: p.action, table: p.table, targetId: p.targetId, targetRef: p.targetRef, fields: p.fields, steps: p.steps,
  });

  switch (c.type) {
    case "hearing_notice":
      return m
        ? base({ action: "update", table: "cases", targetId: m.id, targetRef: m.ref,
            fields: { date, time, meeting_url: e.links[0] ?? "", court: e.court ?? "" },
            steps: [`إضافة جلسة إلى القضية ${m.ref}`, "إضافتها إلى التقويم والتنبيهات تلقائيًا", ...(docTitle ? ["إرفاق المستند بالقضية"] : [])],
            required: ["date", "time"] })
        : base({ action: "create", table: "cases",
            fields: { case_number: first(e.caseNumbers) ?? "", court: e.court ?? "", subject: e.subject ?? "", company_role: "", date, time, meeting_url: e.links[0] ?? "" },
            steps: ["لم أجد قضية بهذا الرقم: إنشاء ملف قضية جديد", "إضافة الجلسة والتقويم والتنبيه"],
            required: ["subject", "company_role", "date", "time"] });
    case "settlement_notice":
      return m
        ? base({ action: "update", table: "settlements", targetId: m.id, targetRef: m.ref,
            fields: { date, time, meeting_url: e.links[0] ?? "" },
            steps: [`تحديث موعد الجلسة في طلب التراضي ${m.ref}`, "تحديث التقويم والتنبيه"], required: ["date", "time"] })
        : base({ action: "create", table: "settlements",
            fields: { request_no: first(e.requestNumbers) ?? "", subject: e.subject ?? "", date, time, meeting_url: e.links[0] ?? "", plaintiff: e.plaintiff ?? "", defendant: e.defendant ?? "" },
            steps: ["إنشاء طلب تراضٍ جديد", "إضافة الجلسة إلى التقويم"], required: ["subject", "date"] });
    case "judgment":
      return m
        ? base({ action: "update", table: "cases", targetId: m.id, targetRef: m.ref,
            fields: { date, amount, summary: "", objection_deadline: "" },
            steps: [`تسجيل الحكم في القضية ${m.ref} وخطها الزمني`, ...(amount ? ["تسجيل المبلغ المحكوم به في المطالبة المالية للقضية (دون تكراره)"] : []),
              "موعد الاعتراض لا يُحسب آليًا: أدخله من نص الحكم ليُضاف للتقويم"],
            required: ["date"] })
        : base({ action: "create", table: "cases", fields: { case_number: first(e.caseNumbers) ?? "", subject: e.subject ?? "", company_role: "", date, amount },
            steps: ["لم أجد القضية: إنشاء ملف قضية وتسجيل الحكم فيه"], required: ["subject", "company_role", "date"] });
    case "execution":
      return m && m.table === "executions"
        ? base({ action: "update", table: "executions", targetId: m.id, targetRef: m.ref, fields: { summary: "" },
            steps: [`إضافة الإجراء إلى طلب التنفيذ ${m.ref}`] })
        : base({ action: "create", table: "executions",
            fields: { request_no: first(e.requestNumbers) ?? "", court: e.court ?? "", instrument_type: "", amount, case_number: first(e.caseNumbers) ?? "" },
            steps: ["إنشاء طلب تنفيذ", ...(amount ? ["ربطه بمطالبة مالية (أو إنشاؤها) حتى يُحسب التحصيل والمتبقي"] : []),
              ...(m?.table === "cases" ? [`ربطه بالقضية ${m.ref}`] : [])],
            required: ["request_no"] });
    case "payment":
      return base({ action: "update", table: m?.table ?? "executions", targetId: m?.id, targetRef: m?.ref, fields: { amount, date },
        steps: m ? [`تسجيل دفعة على المطالبة المرتبطة بـ ${m.ref}`, "تحديث المحصّل والمتبقي تلقائيًا"] : ["لم أجد طلب التنفيذ أو القضية: اختر السجل يدويًا"],
        required: ["amount", "date"] });
    case "violation":
      return m
        ? base({ action: "update", table: "violations", targetId: m.id, targetRef: m.ref, fields: { amount, objection_deadline: "" },
            steps: [`تحديث المخالفة ${m.ref}`] })
        : base({ action: "create", table: "violations",
            fields: { violation_no: first(e.violationNumbers) ?? "", issuer: e.issuer ?? "", amount, date, objection_deadline: "" },
            steps: ["إنشاء مخالفة جديدة", "إضافة موعد الاعتراض إلى التقويم عند إدخاله"], required: ["violation_no", "issuer"] });
    case "attestation":
      return base({ action: "create", table: "attestations",
        fields: { request_no: first(e.requestNumbers) ?? "", authority: /الخارجي/.test(c.label + JSON.stringify(e)) ? "mofa" : "chamber", amount, title: "" },
        steps: ["إنشاء معاملة تصديق", ...(amount ? ["تسجيل الرسوم في المحرك المالي"] : [])], required: ["authority"] });
    case "contract":
      return base({ action: "create", table: "contracts", fields: { title: docTitle, contract_type: "", value: amount, date, end_date: "" },
        steps: ["إنشاء عقد", "تفعيل تنبيهات الانتهاء (90/60/30/7 يومًا) عند إدخال تاريخ النهاية"], required: ["title", "contract_type"] });
    case "lawyer_memo":
      return m
        ? base({ action: "attach", table: "cases", targetId: m.id, targetRef: m.ref, fields: { document_title: docTitle || "مذكرة" },
            steps: [`إرفاق المذكرة بالقضية ${m.ref}`, "إضافتها إلى الخط الزمني للقضية"] })
        : base({ action: "create", table: "documents", fields: { document_title: docTitle || "مذكرة" },
            steps: ["لم أجد القضية: حفظ المذكرة في الأرشيف، ويمكن ربطها لاحقًا"] });
    case "investigation":
      return base({ action: "create", table: "investigations", fields: { employee_name: "", violation_type: "", date },
        steps: ["إنشاء ملف تحقيق (سري للغاية)"], required: ["employee_name", "violation_type"] });
    default:
      return base({ action: "create", table: "documents", fields: { document_title: docTitle || "وارد غير مصنف" },
        steps: ["لم أتعرف على نوع المعاملة: حفظه في الأرشيف، أو اختر النوع يدويًا"] });
  }
}
