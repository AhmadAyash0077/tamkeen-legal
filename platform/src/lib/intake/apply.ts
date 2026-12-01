import "server-only";
import type { supabaseServer } from "@/lib/supabase/server";
import { classify, type IntakeType } from "./classify";
import { buildProposal, type Match, type Proposal } from "./proposal";
import { normDigits } from "./text";

// كل العمليات هنا بصلاحية المستخدم (RLS)، ولا شيء يُحفظ إلا عند الاعتماد.
type SB = Awaited<ReturnType<typeof supabaseServer>>;
const digits = (s: string) => normDigits(s).replace(/\D/g, "");

export async function findMatches(sb: SB, type: IntakeType, e: ReturnType<typeof classify>["extracted"]): Promise<Match[]> {
  const out: Match[] = [];
  const caseNo = e.caseNumbers[0];
  const reqNo = e.requestNumbers[0];
  if (caseNo && ["hearing_notice", "judgment", "lawyer_memo", "execution", "payment"].includes(type)) {
    const { data } = await sb.from("cases").select("id, ref, subject, case_number").eq("case_number", caseNo).is("deleted_at", null).limit(3);
    data?.forEach((r) => out.push({ table: "cases", id: r.id, ref: r.ref, title: r.subject, by: `رقم القضية ${caseNo}` }));
  }
  if (reqNo && type === "settlement_notice") {
    const { data } = await sb.from("settlements").select("id, ref, subject, request_no").is("deleted_at", null).not("request_no", "is", null).limit(500);
    data?.filter((r) => digits(r.request_no) === digits(reqNo)).forEach((r) => out.push({ table: "settlements", id: r.id, ref: r.ref, title: r.subject, by: `رقم الطلب ${reqNo}` }));
  }
  if (reqNo && ["execution", "payment"].includes(type)) {
    const { data } = await sb.from("executions").select("id, ref, request_no").is("deleted_at", null).eq("request_no", reqNo).limit(3);
    data?.forEach((r) => out.unshift({ table: "executions", id: r.id, ref: r.ref, title: r.request_no, by: `رقم الطلب ${reqNo}` }));
  }
  if (type === "violation" && e.violationNumbers[0]) {
    const { data } = await sb.from("violations").select("id, ref, violation_no, issuer").is("deleted_at", null).eq("violation_no", e.violationNumbers[0]).limit(3);
    data?.forEach((r) => out.push({ table: "violations", id: r.id, ref: r.ref, title: `${r.issuer} · ${r.violation_no}`, by: `رقم المخالفة` }));
  }
  return out;
}

export async function analyze(sb: SB, text: string, fileName?: string) {
  const c = classify(text);
  const matches = await findMatches(sb, c.type, c.extracted);
  return { classification: c, matches, proposal: buildProposal(c, matches, fileName) };
}

const at = (date: string, time?: string) => new Date(`${date}T${time || "09:00"}:00+03:00`).toISOString();
const must = <T,>(r: { data: T | null; error: { message: string } | null }) => {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
};

async function ensureClaim(sb: SB, table: "cases" | "executions", id: string, amount: string, kind: "claimed" | "awarded") {
  const row = must(await sb.from(table).select("claim_id").eq("id", id).single()) as { claim_id: string | null };
  if (row.claim_id) {
    if (kind === "awarded") must(await sb.from("financial_claims").update({ awarded_amount: amount }).eq("id", row.claim_id).select("id"));
    return row.claim_id;
  }
  const claim = must(await sb.from("financial_claims").insert({ company_side: "creditor", claimed_amount: amount,
    ...(kind === "awarded" ? { awarded_amount: amount } : {}) }).select("id").single()) as { id: string };
  must(await sb.from(table).update({ claim_id: claim.id }).eq("id", id).select("id"));
  return claim.id;
}

async function linkDocument(sb: SB, documentId: string | null, table: string, id: string) {
  if (!documentId) return;
  must(await sb.from("document_links").insert({ document_id: documentId, entity_table: table, entity_id: id }).select("id"));
}

/** يطبق الاقتراح بعد تعديل المستخدم. يعيد السجل الناتج. */
export async function applyProposal(sb: SB, p: Proposal, f: Record<string, string>, documentId: string | null, sourceRef: string) {
  const note = `أضيف من الوارد ${sourceRef}`;
  switch (p.type) {
    case "hearing_notice": {
      let caseId = p.targetId;
      if (!caseId) {
        caseId = (must(await sb.from("cases").insert({ subject: f.subject, company_role: f.company_role, case_number: f.case_number || null,
          court: f.court || null }).select("id").single()) as { id: string }).id;
      }
      must(await sb.from("hearings").insert({ case_id: caseId, starts_at: at(f.date, f.time), meeting_url: f.meeting_url || null, location: f.court || null, purpose: note }).select("id"));
      await linkDocument(sb, documentId, "cases", caseId);
      return { table: "cases", id: caseId };
    }
    case "settlement_notice": {
      const values = { session_at: f.date ? at(f.date, f.time) : null, meeting_url: f.meeting_url || null, status: "scheduled" };
      const id = p.targetId
        ? (must(await sb.from("settlements").update(values).eq("id", p.targetId).select("id").single()) as { id: string }).id
        : (must(await sb.from("settlements").insert({ ...values, subject: f.subject, request_no: f.request_no || null }).select("id").single()) as { id: string }).id;
      await linkDocument(sb, documentId, "settlements", id);
      return { table: "settlements", id };
    }
    case "judgment": {
      let caseId = p.targetId;
      if (!caseId) caseId = (must(await sb.from("cases").insert({ subject: f.subject, company_role: f.company_role, case_number: f.case_number || null }).select("id").single()) as { id: string }).id;
      must(await sb.from("judgments").insert({ case_id: caseId, judgment_date: f.date, amount_awarded: f.amount || null, summary: f.summary || null,
        objection_deadline: f.objection_deadline || null }).select("id"));
      if (f.amount) await ensureClaim(sb, "cases", caseId, f.amount, "awarded");
      must(await sb.from("cases").update({ status: "judged" }).eq("id", caseId).select("id"));
      await linkDocument(sb, documentId, "cases", caseId);
      return { table: "cases", id: caseId };
    }
    case "execution": {
      if (p.targetId) {
        const cur = must(await sb.from("executions").select("decisions").eq("id", p.targetId).single()) as { decisions: string | null };
        must(await sb.from("executions").update({ decisions: [cur.decisions, f.summary || note].filter(Boolean).join("\n") }).eq("id", p.targetId).select("id"));
        await linkDocument(sb, documentId, "executions", p.targetId);
        return { table: "executions", id: p.targetId };
      }
      let caseId: string | null = null;
      if (f.case_number) {
        const { data } = await sb.from("cases").select("id, claim_id").eq("case_number", f.case_number).is("deleted_at", null).limit(1);
        caseId = data?.[0]?.id ?? null;
      }
      const id = (must(await sb.from("executions").insert({ request_no: f.request_no, court: f.court || null, instrument_type: f.instrument_type || null,
        instrument_value: f.amount || null, case_id: caseId }).select("id").single()) as { id: string }).id;
      if (caseId) {
        const c = must(await sb.from("cases").select("claim_id").eq("id", caseId).single()) as { claim_id: string | null };
        if (c.claim_id) must(await sb.from("executions").update({ claim_id: c.claim_id }).eq("id", id).select("id"));
        else if (f.amount) await ensureClaim(sb, "executions", id, f.amount, "claimed");
      } else if (f.amount) await ensureClaim(sb, "executions", id, f.amount, "claimed");
      await linkDocument(sb, documentId, "executions", id);
      return { table: "executions", id };
    }
    case "payment": {
      if (!p.targetId) throw new Error("اختر طلب التنفيذ أو القضية التي تخصها الدفعة.");
      const t = p.table === "cases" ? "cases" : "executions";
      const claimId = await ensureClaim(sb, t, p.targetId, f.amount, "claimed");
      must(await sb.from("payments").insert({ claim_id: claimId, amount: f.amount, paid_on: f.date, via_table: t, via_id: p.targetId, notes: note }).select("id"));
      await linkDocument(sb, documentId, t, p.targetId);
      return { table: t, id: p.targetId };
    }
    case "violation": {
      const values = { amount: f.amount || undefined, objection_deadline: f.objection_deadline || undefined, violation_date: f.date || undefined };
      const id = p.targetId
        ? (must(await sb.from("violations").update(values).eq("id", p.targetId).select("id").single()) as { id: string }).id
        : (must(await sb.from("violations").insert({ ...values, violation_no: f.violation_no, issuer: f.issuer }).select("id").single()) as { id: string }).id;
      await linkDocument(sb, documentId, "violations", id);
      return { table: "violations", id };
    }
    case "attestation": {
      const id = (must(await sb.from("attestations").insert({ authority: f.authority || "chamber", attestation_type: "other", request_no: f.request_no || null,
        fees: f.amount || null, document_type: f.title || null, request_date: new Date().toISOString().slice(0, 10) }).select("id").single()) as { id: string }).id;
      await linkDocument(sb, documentId, "attestations", id);
      return { table: "attestations", id };
    }
    case "contract": {
      const id = (must(await sb.from("contracts").insert({ title: f.title, contract_type: f.contract_type, value: f.value || null, start_date: f.date || null,
        end_date: f.end_date || null, status: "active" }).select("id").single()) as { id: string }).id;
      await linkDocument(sb, documentId, "contracts", id);
      return { table: "contracts", id };
    }
    case "investigation": {
      const id = (must(await sb.from("investigations").insert({ employee_name: f.employee_name, violation_type: f.violation_type,
        investigation_date: f.date || null }).select("id").single()) as { id: string }).id;
      await linkDocument(sb, documentId, "investigations", id);
      return { table: "investigations", id };
    }
    case "lawyer_memo":
      if (p.targetId) {
        await linkDocument(sb, documentId, "cases", p.targetId);
        must(await sb.from("case_events").insert({ case_id: p.targetId, event_type: "memo", title: "إرفاق مذكرة", details: f.document_title || null }).select("id"));
        return { table: "cases", id: p.targetId };
      }
    // falls through: تُحفظ في الأرشيف
    default: {
      if (documentId) return { table: "documents", id: documentId };
      const id = (must(await sb.from("documents").insert({ title: f.document_title || "وارد" }).select("id").single()) as { id: string }).id;
      return { table: "documents", id };
    }
  }
}
