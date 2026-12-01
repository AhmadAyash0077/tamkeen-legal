"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/session";

type R = { ok: boolean; message: string };
const uuid = z.string().uuid();
const money = z.string().trim().transform((v) => v.replace(/[,٬\s]/g, "")).pipe(z.string().regex(/^\d+(\.\d{1,2})?$/));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function friendly(m: string) {
  return /row-level security|42501/.test(m) ? "لا تملك صلاحية هذا الإجراء." : /check constraint/.test(m) ? "قيمة غير مقبولة." : m;
}

// إضافة بنود تابعة من داخل الملف نفسه، دون الانتقال لقسم آخر
export async function addChild(kind: string, parentTable: string, parentId: string, form: Record<string, string>): Promise<R> {
  const { sb } = await requireSession();
  const pid = uuid.parse(parentId);
  try {
    switch (kind) {
      case "hearing": {
        const at = new Date(`${date.parse(form.date)}T${form.time || "09:00"}:00+03:00`).toISOString();
        const r = await sb.from("hearings").insert({ case_id: pid, starts_at: at, location: form.location || null, meeting_url: form.meeting_url || null });
        if (r.error) throw r.error;
        break;
      }
      case "judgment": {
        const r = await sb.from("judgments").insert({ case_id: pid, judgment_date: date.parse(form.date), summary: form.summary || null,
          amount_awarded: form.amount ? money.parse(form.amount) : null, objection_deadline: form.objection_deadline || null });
        if (r.error) throw r.error;
        if (form.amount) {
          const c = await sb.from("cases").select("claim_id").eq("id", pid).single();
          if (c.data?.claim_id) await sb.from("financial_claims").update({ awarded_amount: money.parse(form.amount) }).eq("id", c.data.claim_id);
          else {
            const cl = await sb.from("financial_claims").insert({ company_side: "creditor", claimed_amount: money.parse(form.amount), awarded_amount: money.parse(form.amount) }).select("id").single();
            if (cl.error) throw cl.error;
            await sb.from("cases").update({ claim_id: cl.data.id }).eq("id", pid);
          }
        }
        break;
      }
      case "event": {
        const r = await sb.from("case_events").insert({ case_id: pid, event_type: "note", title: z.string().min(2).max(200).parse(form.title), details: form.details || null });
        if (r.error) throw r.error;
        break;
      }
      case "payment": {
        // الدفعة تُسجل على المطالبة المرتبطة بالملف، وتُنشأ المطالبة إن لم توجد
        let claimId = parentTable === "financial_claims" ? pid : null;
        if (!claimId) {
          const row = await sb.from(parentTable).select("claim_id").eq("id", pid).single();
          if (row.error) throw row.error;
          claimId = row.data.claim_id;
        }
        if (!claimId) return { ok: false, message: "اربط الملف بمطالبة مالية أولًا (أدخل مبلغ المطالبة)." };
        const r = await sb.from("payments").insert({ claim_id: claimId, amount: money.parse(form.amount), paid_on: date.parse(form.date),
          method: form.method || null, reference_no: form.reference_no || null,
          via_table: ["cases", "executions", "settlements", "contracts"].includes(parentTable) ? parentTable : null,
          via_id: ["cases", "executions", "settlements", "contracts"].includes(parentTable) ? pid : null });
        if (r.error) throw r.error;
        break;
      }
      case "claim": {
        const cl = await sb.from("financial_claims").insert({ company_side: form.company_side === "debtor" ? "debtor" : "creditor", claimed_amount: money.parse(form.amount) }).select("id").single();
        if (cl.error) throw cl.error;
        const r = await sb.from(parentTable).update({ claim_id: cl.data.id }).eq("id", pid);
        if (r.error) throw r.error;
        break;
      }
      case "statement": {
        const r = await sb.from("investigation_statements").insert({ investigation_id: pid, witness_name: z.string().min(2).parse(form.witness_name), statement: z.string().min(2).parse(form.statement) });
        if (r.error) throw r.error;
        break;
      }
      case "obligation": {
        const r = await sb.from("contract_obligations").insert({ contract_id: pid, description: z.string().min(2).parse(form.description),
          kind: ["payment", "milestone", "handover"].includes(form.kind) ? form.kind : "obligation",
          due_date: form.due_date || null, amount: form.amount ? money.parse(form.amount) : null });
        if (r.error) throw r.error;
        break;
      }
      case "task": {
        const r = await sb.from("tasks").insert({ title: z.string().min(2).parse(form.title), due_at: form.due ? new Date(`${form.due}T09:00:00+03:00`).toISOString() : null,
          entity_table: parentTable, entity_id: pid });
        if (r.error) throw r.error;
        break;
      }
      default:
        return { ok: false, message: "إجراء غير معروف" };
    }
  } catch (e) {
    const m = e instanceof z.ZodError ? "تحقق من الحقول (التاريخ والمبلغ)." : friendly((e as Error).message);
    return { ok: false, message: m };
  }
  revalidatePath(`/r/${parentTable}/${parentId}`);
  return { ok: true, message: "أُضيف." };
}
