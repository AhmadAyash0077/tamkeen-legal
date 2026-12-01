import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, connect, rebuildDatabase } from "./helpers";

// سيناريو شخص واحد يدير القسم. كل البيانات اصطناعية.
let db: Client;
const OP = { id: "20000000-0000-4000-8000-000000000001", email: "operator@example.test" };
const EM = { id: "20000000-0000-4000-8000-000000000002", email: "emergency@example.test" };
const op = () => ({ sub: OP.id, email: OP.email });
const em = () => ({ sub: EM.id, email: EM.email });

const q = (sql: string, params: unknown[] = []) => db.query(sql, params);
const asOp = <T>(fn: () => Promise<T>, commit = true) => asUser(db, op(), fn, { commit });

beforeAll(async () => {
  await rebuildDatabase();
  db = await connect();
  await q(`insert into app.invitations (email, full_name, role_key, max_confidentiality) values ($1, 'المسؤول', 'operator', 3), ($2, 'الطوارئ', 'emergency', 3)`, [OP.email, EM.email]);
  await q(`insert into auth.users (id, email) values ($1, $2), ($3, $4)`, [OP.id, OP.email, EM.id, EM.email]);
}, 60_000);

afterAll(async () => { await db?.end(); });

describe("الحساب الرئيسي", () => {
  it("يملك كل الأقسام بما فيها المستخدمون والإعدادات وسجل التدقيق", async () => {
    const r = await asOp(() => q(`select count(*)::int n from app.my_permissions() where action = 'view'`), false);
    const modules = await q(`select count(*)::int n from app.modules where is_enabled`);
    expect(r.rows[0].n).toBe(modules.rows[0].n);
  });
});

describe("قائمة اليوم", () => {
  let caseId: string;
  beforeAll(async () => {
    caseId = await asOp(async () => {
      const c = (await q(`insert into app.cases (company_role, subject, case_number, court, risk_level, next_action, next_action_due)
        values ('plaintiff', 'مطالبة توريد اصطناعية', '4471111111', 'التجارية', 'high', 'تقديم مذكرة', current_date) returning id`)).rows[0].id;
      await q(`insert into app.hearings (case_id, starts_at) values ($1, now() + interval '2 days')`, [c]);
      await q(`insert into app.violations (violation_no, issuer, amount, objection_deadline) values ('V-9', 'بلدية', 5000, current_date + 2)`);
      await q(`insert into app.contracts (contract_type, title, status, end_date) values ('صيانة', 'عقد صيانة اصطناعي', 'active', current_date + 25)`);
      await q(`insert into app.tasks (title, due_at) values ('مهمة متأخرة', now() - interval '1 day')`);
      return c;
    });
  });

  it("تجمع البنود من الأقسام المختلفة مرتبة حسب الأولوية", async () => {
    const r = await asOp(() => q(`select kind, priority, title from app.today()`), false);
    const kinds = r.rows.map((x) => x.kind);
    expect(kinds).toEqual(expect.arrayContaining(["hearing", "objection_deadline", "contract_end", "task", "next_action"]));
    const pr = r.rows.map((x) => x.priority);
    expect([...pr].sort((a, b) => b - a)).toEqual(pr);
  });

  it("العقد يظهر عند عتبة 30 يومًا مرة واحدة", async () => {
    const r = await asOp(() => q(`select item_key from app.today() where kind = 'contract_end'`), false);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].item_key).toMatch(/:30$/);
  });

  it("الإنهاء يخفي البند، ويعود فقط إذا تغير السجل", async () => {
    const item = (await asOp(() => q(`select item_key, source_version from app.today() where kind = 'next_action'`), false)).rows[0];
    await asOp(() => q(`select app.attention_act($1, 'done', null, $2)`, [item.item_key, item.source_version]));
    let r = await asOp(() => q(`select 1 from app.today() where item_key = $1`, [item.item_key]), false);
    expect(r.rows).toHaveLength(0);
    // تعديل لا يغير موعد الإجراء: البند نفسه يعود لأن السجل تغير بعد الإنهاء
    await asOp(() => q(`update app.cases set next_action = 'تقديم مذكرة رد' where id = $1`, [caseId]));
    r = await asOp(() => q(`select 1 from app.today() where item_key = $1`, [item.item_key]), false);
    expect(r.rows).toHaveLength(1);
  });

  it("التأجيل يخفي البند حتى موعده", async () => {
    const item = (await asOp(() => q(`select item_key from app.today() where kind = 'task'`), false)).rows[0];
    await asOp(() => q(`select app.attention_act($1, 'snoozed', now() + interval '2 hours')`, [item.item_key]));
    const r = await asOp(() => q(`select 1 from app.today() where item_key = $1`, [item.item_key]), false);
    expect(r.rows).toHaveLength(0);
  });
});

describe("المحرك المالي", () => {
  it("يفصل المطالبة والحكم والتحصيل ويحسب المتبقي لكل مطالبة", async () => {
    const s = await asOp(async () => {
      const a = (await q(`insert into app.financial_claims (company_side, claimed_amount, awarded_amount) values ('creditor', 100000, 60000) returning id`)).rows[0].id;
      const b = (await q(`insert into app.financial_claims (company_side, claimed_amount) values ('creditor', 20000) returning id`)).rows[0].id;
      await q(`insert into app.financial_claims (company_side, claimed_amount) values ('debtor', 7000)`);
      await q(`insert into app.payments (claim_id, amount, paid_on) values ($1, 70000, current_date), ($2, 5000, current_date)`, [a, b]);
      await q(`update app.violations set objection_status = 'accepted', amount_after_reduction = 1000, paid_amount = 1000`);
      await q(`insert into app.attestations (authority, attestation_type, fees) values ('chamber', 'letter', 150.50)`);
      await q(`insert into app.legal_expenses (kind, description, amount) values ('lawyer_fee', 'أتعاب', 12000), ('court_fee', 'رسوم', 500)`);
      return (await q(`select app.finance_summary() s`)).rows[0].s;
    }, false);
    const c = s.categories;
    expect(Number(c.claims_for.amount)).toBe(120000);
    expect(Number(c.awarded_for.amount)).toBe(60000);
    expect(Number(c.collected.amount)).toBe(75000);
    expect(Number(c.claims_against.amount)).toBe(7000);
    // المطالبة الأولى محصلة بالكامل (والزائد لا يُخصم من غيرها)، والثانية متبقٍ منها 15000
    expect(Number(s.remaining_for)).toBe(15000);
    expect(Number(c.violations_saved.amount)).toBe(4000);
    expect(Number(c.attestation_fees.amount)).toBe(150.5);
    expect(Number(c.lawyer_fees.amount)).toBe(12000);
    expect(Number(c.legal_expenses.amount)).toBe(500);
  });

  it("كل مبلغ يمكن تتبعه إلى مصدره", async () => {
    const r = await asOp(async () => {
      await q(`insert into app.financial_claims (company_side, claimed_amount) values ('creditor', 999)`);
      return q(`select source_table, ref from app.finance_ledger where category = 'claims_for' and amount = 999`);
    }, false);
    expect(r.rows[0].source_table).toBe("financial_claims");
    expect(r.rows[0].ref).toMatch(/^TL-CLM-/);
  });
});

describe("الفريق الإلكتروني", () => {
  it("يشغل كل المحركات ويسجل الحالة، ولا يكرر الملاحظة", async () => {
    await asOp(async () => {
      const claim = (await q(`insert into app.financial_claims (company_side, claimed_amount) values ('creditor', 1000) returning id`)).rows[0].id;
      await q(`insert into app.payments (claim_id, amount, paid_on) values ($1, 1500, current_date)`, [claim]);
      await q(`insert into app.executions (request_no) values ('EX-1')`);
      await q(`insert into app.parties (kind, name_ar) values ('company', 'مؤسسة الأفق الاصطناعية'), ('company', 'مؤسسة الافق الاصطناعيه')`);
    });
    const res1 = await asOp(() => q(`select app.run_assistants() r`)).then((r) => r.rows[0].r);
    const res2 = await asOp(() => q(`select app.run_assistants() r`)).then((r) => r.rows[0].r);
    expect(res1.cases).toBe("ok");
    expect(res1.collections).toBe("ok");
    expect(res2.auditor).toBe("ok");
    const f = await asOp(() => q(`select code, count(*)::int n from app.assistant_findings where resolved_at is null group by code`), false);
    const by = Object.fromEntries(f.rows.map((x) => [x.code, x.n]));
    expect(by.overpaid).toBe(1);
    expect(by.execution_no_claim).toBe(1);
    expect(by.duplicate_party).toBe(2);
    expect(by.no_recent_backup).toBe(1);
  });

  it("المستشار يفشل بوضوح عند غياب مكتبة الأنظمة، ولا يدّعي العمل", async () => {
    const r = await asOp(() => q(`select last_ok, last_error from app.assistants where key = 'counsel'`), false);
    expect(r.rows[0]).toEqual({ last_ok: false, last_error: "law_library_empty" });
    const t = await asOp(() => q(`select 1 from app.assistant_findings where code = 'assistant_failing' and resolved_at is null`), false);
    expect(t.rows.length).toBeGreaterThan(0);
  });

  it("تُغلق الملاحظة تلقائيًا عند زوال سببها", async () => {
    await asOp(() => q(`update app.executions set claim_id = (select id from app.financial_claims limit 1) where request_no = 'EX-1'`));
    await asOp(() => q(`select app.run_assistants('collections')`));
    const r = await asOp(() => q(`select resolved_at is not null resolved from app.assistant_findings where code = 'execution_no_claim'`), false);
    expect(r.rows[0].resolved).toBe(true);
  });

  it("ملاحظات الفريق تظهر في قائمة اليوم", async () => {
    const r = await asOp(() => q(`select title from app.today(100) where kind = 'finding'`), false);
    expect(r.rows.map((x) => x.title)).toContain("التحصيل يتجاوز مبلغ المطالبة");
  });

  it("مدير المكتب يكتب ملخص اليوم", async () => {
    await asOp(() => q(`select app.run_assistants('office_manager')`));
    const r = await asOp(() => q(`select content from app.briefings order by created_at desc limit 1`), false);
    expect(r.rows[0].content.total).toBeGreaterThan(0);
    expect(r.rows[0].content.top.length).toBeGreaterThan(0);
  });
});

describe("البحث والتراجع", () => {
  it("يبحث بالأرقام العربية ودون همزات", async () => {
    const r = await asOp(() => q(`select entity_table, title from app.search('٤٤٧١١١١١١١')`), false);
    expect(r.rows[0]).toMatchObject({ entity_table: "cases" });
    const p = await asOp(() => q(`select count(*)::int n from app.search('الافق')`), false);
    expect(p.rows[0].n).toBe(2);
  });

  it("يتراجع عن آخر تعديل للمستخدم نفسه", async () => {
    const r = await asOp(async () => {
      const id = (await q(`select id from app.cases where case_number = '4471111111'`)).rows[0].id;
      await q(`update app.cases set subject = 'عنوان خاطئ' where id = $1`, [id]);
      await q(`select app.undo_last_change('cases', $1)`, [id]);
      return (await q(`select subject from app.cases where id = $1`, [id])).rows[0].subject;
    }, false);
    expect(r).toBe("مطالبة توريد اصطناعية");
  });

  it("يستعيد السجل المحذوف بالتراجع", async () => {
    const r = await asOp(async () => {
      const id = (await q(`select id from app.cases where case_number = '4471111111'`)).rows[0].id;
      await q(`update app.cases set deleted_at = now() where id = $1`, [id]);
      await q(`select app.undo_last_change('cases', $1)`, [id]);
      return (await q(`select deleted_at from app.cases where id = $1`, [id])).rows[0].deleted_at;
    }, false);
    expect(r).toBeNull();
  });
});

describe("صلاحية الطوارئ", () => {
  it("لا ترى شيئًا قبل التفعيل", async () => {
    const r = await asUser(db, em(), () => q(`select count(*)::int n from app.cases`));
    expect(r.rows[0].n).toBe(0);
  });

  it("ترفض التفعيل دون سبب كافٍ", async () => {
    await expect(asUser(db, em(), () => q(`select app.activate_emergency('قصير')`))).rejects.toThrow(/check constraint/);
  });

  it("بعد التفعيل: اطلاع فقط، وإشعار فوري للمسؤول", async () => {
    await asUser(db, em(), () => q(`select app.activate_emergency('غياب المسؤول لظرف طارئ ووجود جلسة غدًا')`), { commit: true });
    const r = await asUser(db, em(), async () => {
      const n = (await q(`select count(*)::int n from app.cases`)).rows[0].n;
      const ins = await q(`insert into app.cases (company_role, subject) values ('plaintiff', 'x')`).catch((e) => e);
      return { n, ins };
    });
    expect(r.n).toBeGreaterThan(0);
    expect(String(r.ins.message)).toMatch(/row-level security/);
    const notes = await asOp(() => q(`select kind, body from app.notifications`), false);
    expect(notes.rows[0].kind).toBe("emergency");
    expect(notes.rows[0].body).toMatch(/غياب المسؤول/);
  });

  it("المستخدم العادي لا يستطيع تفعيل الطوارئ", async () => {
    await expect(asOp(() => q(`select app.activate_emergency('محاولة من غير صاحب الصلاحية')`))).rejects.toThrow(/not_allowed/);
  });
});

describe("مكتبة الأنظمة والمستشار", () => {
  beforeAll(async () => {
    await q(`insert into app.law_articles (law_id, law_title, law_status, article_no, article_title, body, source_url, library_version)
      values ('x1', 'نظام اصطناعي للاختبار', 'ساري', 1, 'المادة الأولى', 'يحق للدائن طلب التنفيذ بموجب السند التنفيذي', 'https://laws.boe.gov.sa/test/1', 't'),
             ('x2', 'نظام ملغى للاختبار', 'لاغي', 1, 'المادة الأولى', 'نص ملغى عن السند التنفيذي', 'https://laws.boe.gov.sa/test/2', 't')`);
  });

  it("يعيد النص الحرفي ورابط المصدر، ويستبعد الملغى افتراضيًا", async () => {
    const r = await asOp(() => q(`select law_title, source_url from app.law_search('السند التنفيذي')`), false);
    expect(r.rows).toEqual([{ law_title: "نظام اصطناعي للاختبار", source_url: "https://laws.boe.gov.sa/test/1" }]);
  });

  it("يرفض أي مصدر غير الموقع الرسمي", async () => {
    await expect(q(`insert into app.law_articles (law_id, law_title, law_status, body, source_url, library_version) values ('y','x','ساري','x','https://example.com','t')`))
      .rejects.toThrow(/check constraint/);
  });

  it("بعد تحميل المكتبة يعمل المستشار", async () => {
    await asOp(() => q(`select app.run_assistants('counsel')`));
    const r = await asOp(() => q(`select last_ok from app.assistants where key = 'counsel'`), false);
    expect(r.rows[0].last_ok).toBe(true);
  });
});

describe("سلامة النظام والتقارير", () => {
  it("تعرض الحالة بدليلها، والنسخ الاحتياطي غير موجود بدل الادعاء", async () => {
    const h = await asOp(() => q(`select app.system_health() h`), false).then((r) => r.rows[0].h);
    expect(h.database.ok).toBe(true);
    expect(h.audit_chain.ok).toBe(true);
    expect(h.last_backup).toBeNull();
    expect(h.scheduler.available).toBe(false);
    expect(h.assistants.length).toBe(12);
  });

  it("بيانات التقرير لكل رقم مصدره", async () => {
    const d = await asOp(() => q(`select app.report_data(current_date - 30, current_date) d`), false).then((r) => r.rows[0].d);
    expect(d.metrics.every((m: { source: string }) => m.source.length > 0)).toBe(true);
    const collected = d.metrics.find((m: { key: string }) => m.key === "collected");
    expect(Number(collected.value)).toBeGreaterThan(0);
  });

  it("لقطات التقارير المجدولة تُحفظ مرة واحدة لكل فترة", async () => {
    await q(`select app.snapshot_reports('2026-12-01')`);
    await q(`select app.snapshot_reports('2026-12-01')`);
    const r = await q(`select period_kind, count(*)::int n from app.report_snapshots group by 1 order by 1`);
    expect(r.rows).toEqual([{ period_kind: "daily", n: 1 }, { period_kind: "monthly", n: 1 }]);
  });

  it("شاشة العرض لا تحتوي أي عنوان أو اسم", async () => {
    const token = await asOp(async () => (await q(`select app.create_display_token('شاشة') t`)).rows[0].t);
    const s = await asUser(db, null, () => q(`select app.display_stats($1) s`, [token])).then((r) => r.rows[0].s);
    expect(s.counts.cases_open).toBeGreaterThan(0);
    expect(s.upcoming.every((u: Record<string, unknown>) => Object.keys(u).sort().join() === "kind,starts_at")).toBe(true);
    expect(JSON.stringify(s)).not.toMatch(/اصطناعي|TL-|V-9/);
  });
});
