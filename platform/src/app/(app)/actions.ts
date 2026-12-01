"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { parseCommand, riyadhToday } from "@/lib/command/parse";
import { coerce, isTable, TABLES, type TableKey } from "@/lib/fields";
import { analyze, applyProposal } from "@/lib/intake/apply";
import type { Proposal } from "@/lib/intake/proposal";
import { requireSession } from "@/lib/session";

export type Result<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; message: string };
const fail = (message: string): Result<never> => ({ ok: false, message });
const uuid = z.string().uuid();

function friendly(msg: string) {
  if (/row-level security|not_allowed|42501/.test(msg)) return "لا تملك صلاحية هذا الإجراء.";
  if (/duplicate key/.test(msg)) return "يوجد سجل بالبيانات نفسها (منع التكرار). ابحث عنه بدل إضافته مرة أخرى.";
  if (/check constraint/.test(msg)) return "قيمة غير مقبولة في أحد الحقول.";
  return msg;
}

// ───────── قائمة اليوم ─────────
export async function attentionAct(key: string, action: "done" | "snoozed" | "reopen", untilHours?: number): Promise<Result> {
  const { sb } = await requireSession();
  const until = untilHours ? new Date(Date.now() + untilHours * 3_600_000).toISOString() : null;
  const { error } = await sb.rpc("attention_act", { p_key: z.string().max(300).parse(key), p_action: action, p_until: until });
  if (error) return fail(friendly(error.message));
  revalidatePath("/");
  return { ok: true };
}

// ───────── الإضافة السريعة والتعديل المباشر ─────────
export async function createRecord(table: string, input: Record<string, string>): Promise<Result<{ id: string; table: string }>> {
  if (!isTable(table)) return fail("قسم غير معروف");
  const { sb } = await requireSession();
  if (table === "wholesale_profiles") {
    const name = (input.party_name ?? "").trim();
    if (name.length < 2) return fail("اسم العميل مطلوب");
    const { values, errors } = coerce("wholesale_profiles", input, true);
    if (errors.length) return fail(errors.join("، "));
    const party = await sb.from("parties").insert({ kind: "company", name_ar: name, cr_number: input.cr_number || null }).select("id").single();
    if (party.error) return fail(friendly(party.error.message));
    const w = await sb.from("wholesale_profiles").insert({ ...values, party_id: party.data.id }).select("id").single();
    if (w.error) return fail(friendly(w.error.message));
    return { ok: true, data: { id: w.data.id, table } };
  }
  const { values, errors } = coerce(table, input, true);
  if (errors.length) return fail(errors.join("، "));
  const { data, error } = await sb.from(table).insert(values).select("id").single();
  if (error) return fail(friendly(error.message));
  revalidatePath("/");
  return { ok: true, data: { id: data.id, table } };
}

export async function updateField(table: string, id: string, key: string, value: string): Promise<Result> {
  if (!isTable(table)) return fail("قسم غير معروف");
  const { sb } = await requireSession();
  const { values, errors } = coerce(table as TableKey, { [key]: value });
  if (errors.length) return fail(errors.join("، "));
  if (!(key in values)) return fail("هذا الحقل غير قابل للتعديل من هنا");
  const { error } = await sb.from(table).update(values).eq("id", uuid.parse(id)).select("id").single();
  if (error) return fail(friendly(error.message));
  revalidatePath(`/r/${table}/${id}`);
  return { ok: true, message: "حُفظ" };
}

export async function undoChange(table: string, id: string): Promise<Result> {
  const { sb } = await requireSession();
  const { error } = await sb.rpc("undo_last_change", { p_table: table, p_id: uuid.parse(id) });
  if (error) {
    const m = error.message;
    return fail(m.includes("nothing_to_undo") ? "لا يوجد تعديل للتراجع عنه." : m.includes("changed_by_other") ? "عدّل غيرك السجل بعد تعديلك، فلا يمكن التراجع آليًا."
      : m.includes("too_old") ? "التراجع متاح خلال 24 ساعة من التعديل فقط." : friendly(m));
  }
  revalidatePath(`/r/${table}/${id}`);
  return { ok: true, message: "تم التراجع عن آخر تعديل." };
}

export async function softDelete(table: string, id: string, restore = false): Promise<Result> {
  if (!isTable(table)) return fail("قسم غير معروف");
  const { sb } = await requireSession();
  const { error } = await sb.from(table).update({ deleted_at: restore ? null : new Date().toISOString() }).eq("id", uuid.parse(id)).select("id").single();
  if (error) return fail(friendly(error.message));
  revalidatePath(`/r/${table}/${id}`);
  return { ok: true, message: restore ? "استُعيد السجل." : "نُقل السجل إلى سلة المحذوفات، ويمكن استعادته." };
}

export async function toggleFavorite(table: string, id: string, on: boolean): Promise<Result> {
  const { sb } = await requireSession();
  const q = on
    ? sb.from("favorites").insert({ entity_table: table, entity_id: uuid.parse(id) })
    : sb.from("favorites").delete().eq("entity_table", table).eq("entity_id", uuid.parse(id));
  const { error } = await q;
  if (error && !/duplicate/.test(error.message)) return fail(friendly(error.message));
  revalidatePath(`/r/${table}/${id}`);
  return { ok: true };
}

export async function convertRecord(kind: "settlement_to_case" | "case_to_execution", id: string, role?: string): Promise<Result<{ table: string; id: string }>> {
  const { sb } = await requireSession();
  const r = kind === "settlement_to_case"
    ? await sb.rpc("convert_settlement_to_case", { p_settlement: uuid.parse(id), p_company_role: z.enum(["plaintiff", "defendant", "intervener", "other"]).parse(role ?? "plaintiff") })
    : await sb.rpc("convert_case_to_execution", { p_case: uuid.parse(id) });
  if (r.error) return fail(friendly(r.error.message));
  return { ok: true, data: { table: kind === "settlement_to_case" ? "cases" : "executions", id: String(r.data) } };
}

// ───────── الوارد ─────────
export async function captureText(text: string, source: "text" | "whatsapp" | "sms" | "email" = "text"): Promise<Result<{ id: string }>> {
  const t = z.string().trim().min(3).max(100_000).safeParse(text);
  if (!t.success) return fail("الصق نصًا أو أرفق ملفًا.");
  const { sb } = await requireSession();
  const a = await analyze(sb, t.data);
  const { data, error } = await sb.from("intake_items").insert({
    source_kind: source, raw_text: t.data, detected_type: a.classification.type, confidence: a.classification.confidence,
    extracted: a.classification.extracted, proposal: a.proposal, matches: a.matches, status: "proposed",
  }).select("id").single();
  if (error) return fail(friendly(error.message));
  revalidatePath("/inbox");
  return { ok: true, data: { id: data.id } };
}

const fileSchema = z.object({
  name: z.string().min(1).max(200), mime: z.string().max(120), size: z.number().int().positive().max(50 * 1024 * 1024),
  sha256: z.string().regex(/^[0-9a-f]{64}$/), storagePath: z.string().max(400).nullable(), text: z.string().max(200_000),
});

export async function captureFile(input: z.infer<typeof fileSchema>): Promise<Result<{ id: string }>> {
  const f = fileSchema.safeParse(input);
  if (!f.success) return fail("الملف غير مقبول (الحد الأقصى 50 ميجابايت).");
  const { sb } = await requireSession();
  let documentId: string | null = null;
  if (f.data.storagePath) {
    const doc = await sb.from("documents").insert({ title: f.data.name, category: "وارد" }).select("id").single();
    if (doc.error) return fail(friendly(doc.error.message));
    documentId = doc.data.id;
    const v = await sb.from("document_versions").insert({ document_id: documentId, version_no: 1, storage_path: f.data.storagePath,
      mime_type: f.data.mime || "application/octet-stream", size_bytes: f.data.size, sha256: f.data.sha256 });
    if (v.error) return fail(friendly(v.error.message));
  }
  const a = await analyze(sb, f.data.text || f.data.name, f.data.name);
  const { data, error } = await sb.from("intake_items").insert({
    source_kind: "file", raw_text: f.data.text || null, file_name: f.data.name, file_mime: f.data.mime, document_id: documentId,
    detected_type: a.classification.type, confidence: a.classification.confidence, extracted: a.classification.extracted,
    proposal: a.proposal, matches: a.matches, status: f.data.text ? "proposed" : "needs_info",
  }).select("id").single();
  if (error) return fail(friendly(error.message));
  revalidatePath("/inbox");
  return { ok: true, data: { id: data.id } };
}

export async function reclassify(id: string, type: string): Promise<Result> {
  const { sb } = await requireSession();
  const item = await sb.from("intake_items").select("raw_text, file_name").eq("id", uuid.parse(id)).single();
  if (item.error) return fail(friendly(item.error.message));
  const { buildProposal } = await import("@/lib/intake/proposal");
  const { classify } = await import("@/lib/intake/classify");
  const { findMatches } = await import("@/lib/intake/apply");
  const c = classify(item.data.raw_text ?? item.data.file_name ?? "");
  const forced = { ...c, type: type as typeof c.type, confidence: 1 };
  const matches = await findMatches(sb, forced.type, c.extracted);
  const { error } = await sb.from("intake_items").update({ detected_type: type, proposal: buildProposal(forced, matches, item.data.file_name ?? undefined), matches })
    .eq("id", id).select("id").single();
  if (error) return fail(friendly(error.message));
  revalidatePath(`/inbox/${id}`);
  return { ok: true };
}

export async function acceptIntake(id: string, fields: Record<string, string>, targetId?: string | null): Promise<Result<{ table: string; id: string }>> {
  const { sb } = await requireSession();
  const item = await sb.from("intake_items").select("id, ref, proposal, document_id, status").eq("id", uuid.parse(id)).single();
  if (item.error) return fail(friendly(item.error.message));
  if (item.data.status === "accepted") return fail("اعتُمد هذا الوارد من قبل.");
  const p = item.data.proposal as Proposal;
  const proposal: Proposal = { ...p, targetId: targetId === undefined ? p.targetId : targetId ?? undefined, action: targetId === null ? "create" : p.action };
  const clean = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, String(v ?? "").trim()]).filter(([k]) => k in p.fields));
  const missing = p.missing.filter((k) => !clean[k] && !(proposal.targetId && ["subject", "company_role"].includes(k)));
  if (missing.length) return fail("أكمل الحقول المطلوبة قبل الاعتماد.");
  try {
    const res = await applyProposal(sb, proposal, clean, item.data.document_id, item.data.ref);
    await sb.from("intake_items").update({ status: "accepted", decided_at: new Date().toISOString(), result_table: res.table, result_id: res.id }).eq("id", id);
    revalidatePath("/inbox");
    revalidatePath("/");
    return { ok: true, data: res };
  } catch (e) {
    return fail(friendly((e as Error).message));
  }
}

export async function rejectIntake(id: string): Promise<Result> {
  const { sb } = await requireSession();
  const { error } = await sb.from("intake_items").update({ status: "rejected", decided_at: new Date().toISOString() }).eq("id", uuid.parse(id)).select("id").single();
  if (error) return fail(friendly(error.message));
  revalidatePath("/inbox");
  return { ok: true };
}

// ───────── الفريق الإلكتروني ─────────
export async function runAssistants(key?: string): Promise<Result<Record<string, string>>> {
  const { sb } = await requireSession();
  const { data, error } = await sb.rpc("run_assistants", { p_key: key ?? null });
  if (error) return fail(friendly(error.message));
  revalidatePath("/assistants");
  revalidatePath("/");
  return { ok: true, data: data as Record<string, string> };
}

export async function dismissFinding(id: string): Promise<Result> {
  const { sb, user } = await requireSession();
  const { error } = await sb.from("assistant_findings").update({ dismissed_at: new Date().toISOString(), dismissed_by: user.id }).eq("id", uuid.parse(id));
  if (error) return fail(friendly(error.message));
  revalidatePath("/assistants");
  return { ok: true };
}

// ───────── مركز الأوامر ─────────
export type CommandResult = {
  title: string;
  answer?: string;
  columns?: string[];
  rows?: { cells: string[]; href?: string }[];
  href?: string;
  hrefLabel?: string;
  note?: string;
};

const money = (v: unknown) => `${Number(v ?? 0).toLocaleString("en-US", { maximumFractionDigits: 2 })} ريال`;
const dt = (v: string) => new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { timeZone: "Asia/Riyadh", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(v));
const d = (v: string) => new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { timeZone: "Asia/Riyadh", day: "numeric", month: "long", year: "numeric" }).format(new Date(`${v}T12:00:00+03:00`));

export async function runCommand(input: string): Promise<Result<CommandResult>> {
  const text = z.string().trim().min(1).max(300).safeParse(input);
  if (!text.success) return fail("اكتب أمرًا أو كلمة للبحث.");
  const { sb } = await requireSession();
  const intent = parseCommand(text.data);
  const err = (e: { message: string } | null) => (e ? fail(friendly(e.message)) : null);
  switch (intent.kind) {
    case "hearings": {
      const { data, error } = await sb.from("calendar_events").select("title, starts_at, source_table, source_id, record_ref, kind")
        .in("kind", ["hearing", "settlement_session"]).gte("starts_at", `${intent.range.from}T00:00:00+03:00`).lte("starts_at", `${intent.range.to}T23:59:59+03:00`).order("starts_at");
      if (error) return err(error)!;
      return { ok: true, data: { title: `الجلسات · ${intent.range.label}`, columns: ["الموعد", "الجلسة", "المرجع"],
        rows: (data ?? []).map((r) => ({ cells: [dt(r.starts_at), r.title, r.record_ref ?? ""], href: `/r/${r.source_table === "hearings" ? "cases" : r.source_table}/${r.source_id}` })),
        answer: data?.length ? undefined : "لا توجد جلسات في هذه الفترة." } };
    }
    case "remaining_collection":
    case "finance_summary": {
      const { data, error } = await sb.rpc("finance_summary");
      if (error) return err(error)!;
      const c = (data as { categories: Record<string, { amount: number }>; remaining_for: number; remaining_against: number });
      const g = (k: string) => c.categories[k]?.amount ?? 0;
      return { ok: true, data: { title: intent.kind === "remaining_collection" ? "المتبقي للتحصيل" : "الوضع المالي",
        answer: intent.kind === "remaining_collection" ? `المتبقي للتحصيل لصالح الشركة: ${money(c.remaining_for)}` : undefined,
        columns: ["البند", "المبلغ"],
        rows: [["المطالبات لصالح الشركة", g("claims_for")], ["المحكوم به", g("awarded_for")], ["المحصّل", g("collected")],
          ["المتبقي للتحصيل", c.remaining_for], ["المطالبات ضد الشركة", g("claims_against")], ["المتبقي على الشركة", c.remaining_against]]
          .map(([l, v]) => ({ cells: [String(l), money(v)], href: "/finance" })),
        href: "/finance", hrefLabel: "تفاصيل كل مبلغ ومصدره" } };
    }
    case "violations_need_objection": {
      const { data, error } = await sb.from("violations").select("id, ref, issuer, violation_no, amount, objection_deadline")
        .eq("objection_status", "none").neq("payment_status", "paid").is("deleted_at", null).gte("objection_deadline", riyadhToday().toISOString().slice(0, 10)).order("objection_deadline");
      if (error) return err(error)!;
      return { ok: true, data: { title: "مخالفات تحتاج اعتراضًا", columns: ["آخر موعد", "المخالفة", "القيمة"],
        rows: (data ?? []).map((r) => ({ cells: [d(r.objection_deadline), `${r.issuer} · ${r.violation_no}`, money(r.amount)], href: `/r/violations/${r.id}` })),
        answer: data?.length ? undefined : "لا توجد مخالفات قابلة للاعتراض بموعد قادم." } };
    }
    case "wholesale_incomplete": {
      const { data, error } = await sb.from("assistant_findings").select("title, detail, suggestion, source_id").eq("code", "incomplete").is("resolved_at", null).is("dismissed_at", null);
      if (error) return err(error)!;
      return { ok: true, data: { title: "ملفات عملاء الجملة غير المكتملة", columns: ["العميل", "الاكتمال", "الناقص"],
        rows: (data ?? []).map((r) => ({ cells: [r.detail ?? "", r.title.replace(/\D+/g, "") + "%", r.suggestion ?? ""], href: `/r/wholesale_profiles/${r.source_id}` })),
        note: "من آخر تشغيل لموظف عملاء الجملة.", answer: data?.length ? undefined : "كل الملفات مكتملة حسب آخر فحص." } };
    }
    case "contracts_expiring": {
      const { data, error } = await sb.from("contracts").select("id, ref, title, end_date, value").eq("status", "active").is("deleted_at", null)
        .gte("end_date", intent.range.from).lte("end_date", intent.range.to).order("end_date");
      if (error) return err(error)!;
      return { ok: true, data: { title: `عقود تنتهي · ${intent.range.label}`, columns: ["تاريخ الانتهاء", "العقد", "القيمة"],
        rows: (data ?? []).map((r) => ({ cells: [d(r.end_date), r.title, r.value ? money(r.value) : "—"], href: `/r/contracts/${r.id}` })),
        answer: data?.length ? undefined : "لا توجد عقود تنتهي في هذه الفترة." } };
    }
    case "executions_list": {
      const { data, error } = await sb.from("executions").select("id, ref, request_no, court, status, instrument_value").is("deleted_at", null).order("created_at", { ascending: false }).limit(200);
      if (error) return err(error)!;
      return { ok: true, data: { title: "طلبات التنفيذ", columns: ["المرجع", "رقم الطلب", "المحكمة", "قيمة السند"],
        rows: (data ?? []).map((r) => ({ cells: [r.ref, r.request_no ?? "—", r.court ?? "—", r.instrument_value ? money(r.instrument_value) : "—"], href: `/r/executions/${r.id}` })),
        href: "/reports", hrefLabel: "التقرير الكامل (PDF / Excel)" } };
    }
    case "report":
      return { ok: true, data: { title: `تقرير ${intent.range.label}`, answer: "التقرير جاهز من البيانات الحالية.",
        href: `/reports?from=${intent.range.from}&to=${intent.range.to}`, hrefLabel: "فتح التقرير" } };
    case "today": {
      const { data, error } = await sb.rpc("today", { p_limit: 10 });
      if (error) return err(error)!;
      return { ok: true, data: { title: "أهم ما يحتاج اهتمامك اليوم", columns: ["البند", "التفاصيل"],
        rows: ((data ?? []) as { title: string; detail: string | null; source_table: string; source_id: string }[])
          .map((r) => ({ cells: [r.title, r.detail ?? ""], href: r.source_table ? `/r/${r.source_table}/${r.source_id}` : undefined })), href: "/", hrefLabel: "شاشة اليوم" } };
    }
    case "open_investigations": {
      const { data, error } = await sb.from("investigations").select("id, ref, violation_type, status, created_at").neq("status", "closed").is("deleted_at", null);
      if (error) return err(error)!;
      return { ok: true, data: { title: "التحقيقات المفتوحة", columns: ["المرجع", "نوع المخالفة"],
        rows: (data ?? []).map((r) => ({ cells: [r.ref, r.violation_type], href: `/r/investigations/${r.id}` })) } };
    }
    case "attach_document":
      return { ok: true, data: { title: "إرفاق مستند", answer: "أضف المستند من زر «إضافة» أو اسحبه إلى الصفحة. سأبحث عن المعاملة المرتبطة وأقترح الإرفاق، ولا يُحفظ شيء قبل موافقتك.", href: "/inbox", hrefLabel: "فتح الوارد" } };
    case "law_search": {
      const { data, error } = await sb.rpc("law_search", { p_q: intent.query, p_limit: 8 });
      if (error) return err(error)!;
      const rows = (data ?? []) as { law_title: string; article_title: string; body: string; source_url: string }[];
      return { ok: true, data: { title: `مكتبة الأنظمة: ${intent.query}`, columns: ["النظام والمادة", "النص"],
        rows: rows.map((r) => ({ cells: [`${r.law_title} · ${r.article_title}`, r.body.slice(0, 280)], href: r.source_url })),
        note: "نصوص حرفية من المكتبة المحفوظة مع رابط المصدر الرسمي (هيئة الخبراء). تحقق من سريان النص قبل الاعتماد عليه.",
        answer: rows.length ? undefined : "لم أجد مادة مطابقة في المكتبة المحفوظة." } };
    }
    default: {
      const { data, error } = await sb.rpc("search", { p_q: intent.query, p_limit: 30 });
      if (error) return err(error)!;
      const rows = (data ?? []) as { entity_table: string; entity_id: string; ref: string; title: string; subtitle: string | null }[];
      return { ok: true, data: { title: `نتائج البحث: ${intent.query}`, columns: ["القسم", "المرجع", "البيان"],
        rows: rows.map((r) => ({ cells: [isTable(r.entity_table) ? TABLES[r.entity_table].label : r.entity_table, r.ref, [r.title, r.subtitle].filter(Boolean).join(" · ")], href: `/r/${r.entity_table}/${r.entity_id}` })),
        answer: rows.length ? undefined : "لا توجد نتائج. جرّب رقمًا أو اسمًا آخر." } };
    }
  }
}
