// تعريف حقول كل قسم: تُستخدم للإضافة السريعة والتعديل المباشر وعرض الملف الموحد.
// الحقول المعلَّمة quick تظهر وحدها في الإضافة السريعة، والبقية تُستكمل لاحقًا.
export type FieldType = "text" | "textarea" | "number" | "money" | "date" | "datetime" | "select" | "boolean";
export type Field = { key: string; label: string; type: FieldType; options?: [string, string][]; quick?: boolean; required?: boolean; ltr?: boolean };

const RISK: [string, string][] = [["low", "منخفض"], ["medium", "متوسط"], ["high", "مرتفع"]];

export const TABLES = {
  cases: { label: "قضية", plural: "القضايا", titleKey: "subject", fields: [
    { key: "subject", label: "موضوع الدعوى", type: "text", quick: true, required: true },
    { key: "company_role", label: "صفة الشركة", type: "select", quick: true, required: true,
      options: [["plaintiff", "مدعية"], ["defendant", "مدعى عليها"], ["intervener", "متدخلة"], ["other", "أخرى"]] },
    { key: "case_number", label: "رقم القضية", type: "text", quick: true, ltr: true },
    { key: "court", label: "المحكمة", type: "text", quick: true },
    { key: "circuit", label: "الدائرة", type: "text" },
    { key: "case_type", label: "نوع القضية", type: "text" },
    { key: "filed_on", label: "تاريخ الرفع", type: "date" },
    { key: "lawyer_name", label: "المحامي", type: "text" },
    { key: "risk_level", label: "مستوى المخاطر", type: "select", options: RISK },
    { key: "next_action", label: "الإجراء القادم", type: "text" },
    { key: "next_action_due", label: "موعد الإجراء القادم", type: "date" },
    { key: "status", label: "الحالة", type: "select", options: [["open", "قائمة"], ["pending_judgment", "بانتظار الحكم"], ["judged", "صدر حكم"], ["appealed", "مستأنفة"], ["closed", "منتهية"], ["archived", "مؤرشفة"]] },
    { key: "closed_on", label: "تاريخ الإغلاق", type: "date" },
    { key: "outcome", label: "النتيجة", type: "textarea" },
  ] },
  executions: { label: "طلب تنفيذ", plural: "طلبات التنفيذ", titleKey: "request_no", fields: [
    { key: "request_no", label: "رقم الطلب", type: "text", quick: true, ltr: true },
    { key: "court", label: "المحكمة / الدائرة", type: "text", quick: true },
    { key: "instrument_type", label: "نوع السند التنفيذي", type: "text", quick: true },
    { key: "instrument_no", label: "رقم السند", type: "text", ltr: true },
    { key: "instrument_value", label: "قيمة السند", type: "money", quick: true },
    { key: "submitted_on", label: "تاريخ التقديم", type: "date" },
    { key: "decisions", label: "القرارات والإجراءات", type: "textarea" },
    { key: "next_action", label: "الإجراء القادم", type: "text" },
    { key: "next_action_due", label: "موعد الإجراء القادم", type: "date" },
    { key: "status", label: "الحالة", type: "select", options: [["open", "مفتوح"], ["in_progress", "قيد التنفيذ"], ["partially_collected", "تحصيل جزئي"], ["collected", "محصّل"], ["suspended", "موقوف"], ["closed", "مغلق"]] },
  ] },
  settlements: { label: "طلب تراضٍ", plural: "التراضي والصلح", titleKey: "subject", fields: [
    { key: "subject", label: "موضوع النزاع", type: "text", quick: true, required: true },
    { key: "request_no", label: "رقم الطلب", type: "text", quick: true, ltr: true },
    { key: "session_at", label: "موعد الجلسة", type: "datetime", quick: true },
    { key: "meeting_url", label: "رابط الحضور", type: "text", ltr: true },
    { key: "mediator", label: "المصلح", type: "text" },
    { key: "outcome", label: "النتيجة", type: "select", options: [["pending", "معلقة"], ["settled", "صلح"], ["partially_settled", "صلح جزئي"], ["failed", "لم يتم الصلح"], ["postponed", "مؤجلة"]] },
    { key: "financial_obligations", label: "الالتزامات المالية", type: "textarea" },
    { key: "minutes", label: "محضر الصلح", type: "textarea" },
    { key: "status", label: "الحالة", type: "select", options: [["open", "مفتوح"], ["scheduled", "مجدول"], ["completed", "منتهٍ"], ["converted", "محوّل"], ["closed", "مغلق"]] },
  ] },
  violations: { label: "مخالفة", plural: "المخالفات", titleKey: "violation_no", fields: [
    { key: "violation_no", label: "رقم المخالفة", type: "text", quick: true, required: true, ltr: true },
    { key: "issuer", label: "الجهة المصدرة", type: "text", quick: true, required: true },
    { key: "amount", label: "قيمة المخالفة", type: "money", quick: true },
    { key: "objection_deadline", label: "آخر موعد للاعتراض", type: "date", quick: true },
    { key: "violation_date", label: "تاريخ المخالفة", type: "date" },
    { key: "facility", label: "الفرع أو المنشأة", type: "text" },
    { key: "violation_type", label: "نوع المخالفة", type: "text" },
    { key: "description", label: "الوصف", type: "textarea" },
    { key: "payment_status", label: "حالة السداد", type: "select", options: [["unpaid", "غير مسددة"], ["partially_paid", "مسددة جزئيًا"], ["paid", "مسددة"], ["cancelled", "ملغاة"]] },
    { key: "paid_amount", label: "المبلغ المسدد", type: "money" },
    { key: "objection_status", label: "حالة الاعتراض", type: "select", options: [["none", "لا يوجد"], ["submitted", "مقدم"], ["accepted", "مقبول"], ["partially_accepted", "مقبول جزئيًا"], ["rejected", "مرفوض"]] },
    { key: "objection_no", label: "رقم الاعتراض", type: "text", ltr: true },
    { key: "amount_after_reduction", label: "المبلغ بعد التخفيض", type: "money" },
    { key: "objection_result", label: "نتيجة الاعتراض", type: "textarea" },
  ] },
  investigations: { label: "تحقيق", plural: "التحقيقات", titleKey: "violation_type", fields: [
    { key: "employee_name", label: "اسم الموظف", type: "text", quick: true, required: true },
    { key: "violation_type", label: "نوع المخالفة", type: "text", quick: true, required: true },
    { key: "employee_no", label: "الرقم الوظيفي", type: "text", quick: true, ltr: true },
    { key: "department", label: "الإدارة", type: "text" },
    { key: "incident_date", label: "تاريخ الواقعة", type: "date" },
    { key: "investigation_date", label: "تاريخ التحقيق", type: "date" },
    { key: "incident_details", label: "تفاصيل الواقعة", type: "textarea" },
    { key: "employee_statement", label: "أقوال الموظف", type: "textarea" },
    { key: "minutes", label: "محضر التحقيق", type: "textarea" },
    { key: "recommendation", label: "التوصية القانونية", type: "textarea" },
    { key: "final_decision", label: "القرار النهائي", type: "textarea" },
    { key: "status", label: "الحالة", type: "select", options: [["open", "مفتوح"], ["in_progress", "قيد التحقيق"], ["pending_decision", "بانتظار القرار"], ["closed", "مغلق"]] },
  ] },
  contracts: { label: "عقد", plural: "العقود", titleKey: "title", fields: [
    { key: "title", label: "اسم العقد", type: "text", quick: true, required: true },
    { key: "contract_type", label: "نوع العقد", type: "text", quick: true, required: true },
    { key: "contract_kind", label: "الفئة", type: "select", options: [["corporate", "عقد شركة"], ["installation", "عقد تركيب"]] },
    { key: "value", label: "قيمة العقد", type: "money", quick: true },
    { key: "start_date", label: "تاريخ البداية", type: "date", quick: true },
    { key: "end_date", label: "تاريخ النهاية", type: "date", quick: true },
    { key: "contract_no", label: "رقم العقد", type: "text", ltr: true },
    { key: "auto_renew", label: "تجديد تلقائي", type: "boolean" },
    { key: "renewal_terms", label: "شروط التجديد", type: "textarea" },
    { key: "termination_terms", label: "شروط الإنهاء", type: "textarea" },
    { key: "penalty_terms", label: "شروط الجزاءات", type: "textarea" },
    { key: "guarantees", label: "الضمانات", type: "textarea" },
    { key: "project", label: "المشروع", type: "text" },
    { key: "site", label: "الموقع", type: "text" },
    { key: "scope_of_work", label: "نطاق الأعمال", type: "textarea" },
    { key: "execution_status", label: "حالة التنفيذ", type: "text" },
    { key: "status", label: "الحالة", type: "select", options: [["draft", "مسودة"], ["active", "ساري"], ["expired", "منتهٍ"], ["terminated", "مُنهى"], ["renewed", "مُجدد"]] },
    { key: "legal_notes", label: "ملاحظات قانونية", type: "textarea" },
  ] },
  attestations: { label: "تصديق", plural: "التصديقات", titleKey: "document_type", fields: [
    { key: "authority", label: "الجهة", type: "select", quick: true, required: true, options: [["chamber", "الغرفة التجارية"], ["mofa", "وزارة الخارجية"], ["other", "أخرى"]] },
    { key: "attestation_type", label: "نوع التصديق", type: "select", quick: true, required: true,
      options: [["letter", "خطاب"], ["cheque", "شيك"], ["contract", "عقد"], ["power_of_attorney", "تفويض"], ["other", "أخرى"]] },
    { key: "document_type", label: "المستند", type: "text", quick: true },
    { key: "fees", label: "الرسوم", type: "money", quick: true },
    { key: "request_no", label: "رقم الطلب", type: "text", ltr: true },
    { key: "request_date", label: "تاريخ الطلب", type: "date" },
    { key: "attested_on", label: "تاريخ التصديق", type: "date" },
    { key: "account_label", label: "الحساب المستخدم (دون كلمة مرور)", type: "text" },
    { key: "facility", label: "المنشأة / الفرع", type: "text" },
  ] },
  financial_claims: { label: "مطالبة مالية", plural: "المطالبات المالية", titleKey: "description", fields: [
    { key: "description", label: "الوصف", type: "text", quick: true },
    { key: "company_side", label: "الاتجاه", type: "select", quick: true, required: true, options: [["creditor", "لصالح الشركة"], ["debtor", "ضد الشركة"]] },
    { key: "claimed_amount", label: "مبلغ المطالبة", type: "money", quick: true, required: true },
    { key: "awarded_amount", label: "المبلغ المحكوم به", type: "money" },
  ] },
  parties: { label: "طرف", plural: "الأطراف", titleKey: "name_ar", fields: [
    { key: "name_ar", label: "الاسم", type: "text", quick: true, required: true },
    { key: "kind", label: "النوع", type: "select", quick: true, required: true,
      options: [["company", "منشأة"], ["individual", "فرد"], ["government", "جهة حكومية"], ["court", "محكمة"], ["law_firm", "مكتب محاماة"], ["employee", "موظف"]] },
    { key: "cr_number", label: "السجل التجاري", type: "text", quick: true, ltr: true },
    { key: "vat_number", label: "الرقم الضريبي", type: "text", ltr: true },
    { key: "phone", label: "الجوال", type: "text", ltr: true },
    { key: "email", label: "البريد", type: "text", ltr: true },
    { key: "notes", label: "ملاحظات", type: "textarea" },
  ] },
  tasks: { label: "مهمة", plural: "المهام", titleKey: "title", fields: [
    { key: "title", label: "المهمة", type: "text", quick: true, required: true },
    { key: "due_at", label: "الموعد", type: "datetime", quick: true },
    { key: "priority", label: "الأولوية", type: "select", quick: true, options: [["low", "منخفضة"], ["normal", "عادية"], ["high", "مرتفعة"], ["urgent", "عاجلة"]] },
    { key: "description", label: "التفاصيل", type: "textarea" },
    { key: "status", label: "الحالة", type: "select", options: [["open", "مفتوحة"], ["in_progress", "قيد العمل"], ["done", "منجزة"], ["cancelled", "ملغاة"]] },
  ] },
  instruments: { label: "سند أو ضمان", plural: "السندات والضمانات", titleKey: "instrument_no", fields: [
    { key: "kind", label: "النوع", type: "select", quick: true, required: true, options: [["promissory_note", "سند لأمر"], ["cheque", "شيك"], ["bank_guarantee", "ضمان بنكي"], ["other", "أخرى"]] },
    { key: "instrument_no", label: "الرقم", type: "text", quick: true, required: true, ltr: true },
    { key: "amount", label: "المبلغ", type: "money", quick: true, required: true },
    { key: "due_date", label: "تاريخ الاستحقاق", type: "date", quick: true },
    { key: "issue_date", label: "تاريخ الإصدار", type: "date" },
    { key: "expiry_date", label: "تاريخ الانتهاء", type: "date" },
    { key: "bank", label: "البنك", type: "text" },
  ] },
  legal_expenses: { label: "مصروف قانوني", plural: "الأتعاب والمصروفات", titleKey: "description", fields: [
    { key: "description", label: "البيان", type: "text", quick: true, required: true },
    { key: "kind", label: "النوع", type: "select", quick: true, required: true,
      options: [["lawyer_fee", "أتعاب محاماة"], ["court_fee", "رسوم قضائية"], ["expert_fee", "أتعاب خبير"], ["attestation_fee", "رسوم تصديق"], ["travel", "سفر"], ["other", "أخرى"]] },
    { key: "amount", label: "المبلغ", type: "money", quick: true, required: true },
    { key: "incurred_on", label: "التاريخ", type: "date", quick: true },
    { key: "paid_on", label: "تاريخ السداد", type: "date" },
  ] },
  wholesale_profiles: { label: "ملف عميل جملة", plural: "عملاء الجملة", titleKey: "client_no", fields: [
    { key: "client_no", label: "رقم العميل", type: "text", quick: true, ltr: true },
    { key: "credit_limit", label: "الحد الائتماني", type: "money", quick: true },
    { key: "risk_level", label: "مستوى المخاطر", type: "select", options: RISK },
  ] },
  documents: { label: "مستند", plural: "المستندات", titleKey: "title", fields: [
    { key: "title", label: "العنوان", type: "text", quick: true, required: true },
    { key: "folder", label: "المجلد", type: "text" },
    { key: "category", label: "التصنيف", type: "text" },
  ] },
  intake_items: { label: "وارد", plural: "الوارد", titleKey: "detected_type", fields: [] },
} satisfies Record<string, { label: string; plural: string; titleKey: string; fields: Field[] }>;

export type TableKey = keyof typeof TABLES;
export const isTable = (t: string): t is TableKey => t in TABLES;
export const fieldsOf = (t: TableKey): Field[] => TABLES[t].fields as Field[];

/** يحوّل قيم النموذج إلى قيم الجدول، ويتجاهل أي مفتاح غير معرّف (لا كتابة لحقول غير مسموحة). */
export function coerce(table: TableKey, input: Record<string, unknown>, onlyQuick = false) {
  const out: Record<string, unknown> = {};
  const errors: string[] = [];
  for (const f of fieldsOf(table)) {
    if (onlyQuick && !f.quick) continue;
    if (!(f.key in input)) continue;
    const raw = input[f.key];
    const s = typeof raw === "string" ? raw.trim() : raw;
    if (s === "" || s === null || s === undefined) {
      if (f.required) errors.push(`${f.label} مطلوب`);
      else out[f.key] = null;
      continue;
    }
    switch (f.type) {
      case "money":
      case "number": {
        const n = String(s).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[,٬\s]/g, "");
        if (!/^\d+(\.\d{1,2})?$/.test(n)) { errors.push(`${f.label}: رقم غير صحيح`); break; }
        out[f.key] = n; // يُرسل نصًا فيحفظه numeric بدقة دون تحويل عشري
        break;
      }
      case "date":
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) errors.push(`${f.label}: تاريخ غير صحيح`); else out[f.key] = s;
        break;
      case "datetime": {
        const d = new Date(String(s).length === 16 ? `${s}:00+03:00` : String(s));
        if (Number.isNaN(d.getTime())) errors.push(`${f.label}: موعد غير صحيح`); else out[f.key] = d.toISOString();
        break;
      }
      case "boolean": out[f.key] = s === true || s === "true" || s === "on"; break;
      case "select":
        if (f.options && !f.options.some(([v]) => v === s)) errors.push(`${f.label}: قيمة غير مسموحة`); else out[f.key] = s;
        break;
      default: out[f.key] = String(s).slice(0, 5000);
    }
  }
  // عند الإنشاء: الحقول الإلزامية في الإضافة السريعة يجب أن تصل
  if (onlyQuick) for (const f of fieldsOf(table)) if (f.required && f.quick && !(f.key in input)) errors.push(`${f.label} مطلوب`);
  return { values: out, errors };
}
