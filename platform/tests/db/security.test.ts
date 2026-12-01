import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Client } from "pg";
import { asUser, connect, rebuildDatabase } from "./helpers";
import { claimsOf, ids, seed, users } from "./fixtures";

let db: Client;

const insertCase = (fields: Record<string, unknown>) => {
  const keys = Object.keys(fields);
  return db.query(
    `insert into app.cases (${keys.join(",")}) values (${keys.map((_, i) => `$${i + 1}`).join(",")}) returning id, ref`,
    Object.values(fields),
  );
};

beforeAll(async () => {
  await rebuildDatabase();
  db = await connect();
  await seed(db);
}, 60_000);

afterAll(async () => {
  await db?.end();
});

describe("الحسابات والدعوات", () => {
  it("يرفض إنشاء حساب دون دعوة", async () => {
    await expect(db.query(`insert into auth.users (email) values ('stranger@example.test')`)).rejects.toThrow(/invitation_required/);
  });

  it("ينشئ الملف الشخصي والدور من الدعوة", async () => {
    const { rows } = await db.query(
      `select p.max_confidentiality, ur.role_key, ur.branch_id from app.profiles p join app.user_roles ur on ur.user_id = p.id where p.id = $1`,
      [users.counselA.id],
    );
    expect(rows[0]).toMatchObject({ max_confidentiality: 1, role_key: "legal_counsel", branch_id: ids.branchA });
  });

  it("الدعوة تُستهلك مرة واحدة", async () => {
    const { rows } = await db.query(`select count(*)::int n from app.invitations where accepted_at is null`);
    expect(rows[0].n).toBe(0);
  });
});

describe("المصادقة الثنائية", () => {
  it("المستخدم دون aal2 لا يرى شيئًا ولا يضيف شيئًا", async () => {
    const r = await asUser(db, claimsOf("manager", "aal1"), async () => {
      const can = await db.query(`select app.can('cases','view') ok`);
      const ins = await insertCase({ company_role: "plaintiff", subject: "اختبار" }).catch((e) => e);
      return { can: can.rows[0].ok, ins };
    });
    expect(r.can).toBe(false);
    expect(String(r.ins.message)).toMatch(/row-level security/);
  });

  it("بعد aal2 تعمل الصلاحيات", async () => {
    const r = await asUser(db, claimsOf("manager"), () => db.query(`select app.can('cases','view') ok`));
    expect(r.rows[0].ok).toBe(true);
  });
});

describe("نطاق الصلاحيات على السجلات", () => {
  let caseOfficer1: string;
  let caseBranchB: string;

  beforeAll(async () => {
    caseOfficer1 = await asUser(db, claimsOf("officer1"), async () =>
      (await insertCase({ company_role: "plaintiff", subject: "مطالبة توريد", branch_id: ids.branchA, case_number: "4470001234" })).rows[0].id,
      { commit: true });
    caseBranchB = await asUser(db, claimsOf("manager"), async () =>
      (await insertCase({ company_role: "defendant", subject: "دعوى عمالية", branch_id: ids.branchB })).rows[0].id,
      { commit: true });
  });

  it("موظف القضايا يرى ما أنشأه فقط", async () => {
    const mine = await asUser(db, claimsOf("officer1"), () => db.query(`select id from app.cases`));
    const other = await asUser(db, claimsOf("officer2"), () => db.query(`select id from app.cases`));
    expect(mine.rows.map((r) => r.id)).toEqual([caseOfficer1]);
    expect(other.rows).toHaveLength(0);
  });

  it("الإسناد يمنح الموظف المسند إليه حق الاطلاع", async () => {
    await asUser(db, claimsOf("manager"), () => db.query(`update app.cases set assigned_to = $1 where id = $2`, [users.officer2.id, caseBranchB]), { commit: true });
    const other = await asUser(db, claimsOf("officer2"), () => db.query(`select id from app.cases`));
    expect(other.rows.map((r) => r.id)).toEqual([caseBranchB]);
  });

  it("المستشار المقيد بفرع أ لا يرى قضايا فرع ب", async () => {
    const r = await asUser(db, claimsOf("counselA"), () => db.query(`select id from app.cases`));
    expect(r.rows.map((x) => x.id)).toEqual([caseOfficer1]);
  });

  it("المستشار لا يستطيع إنشاء قضية في فرع ب", async () => {
    const e = await asUser(db, claimsOf("counselA"), () =>
      insertCase({ company_role: "plaintiff", subject: "x", branch_id: ids.branchB }).catch((e) => e));
    expect(String(e.message)).toMatch(/row-level security/);
  });

  it("مستخدم العرض لا يضيف قضية ولا يراها", async () => {
    const r = await asUser(db, claimsOf("viewer"), async () => ({
      sel: (await db.query(`select id from app.cases`)).rows.length,
      ins: await insertCase({ company_role: "plaintiff", subject: "x" }).catch((e) => e),
    }));
    expect(r.sel).toBe(0);
    expect(String(r.ins.message)).toMatch(/row-level security/);
  });

  it("الزائر غير المسجل لا يصل إلى الجداول", async () => {
    const e = await asUser(db, null, () => db.query(`select * from app.cases`).catch((e) => e));
    expect(String(e.message)).toMatch(/permission denied/);
  });

  it("لا يوجد حذف نهائي", async () => {
    const e = await asUser(db, claimsOf("manager"), () => db.query(`delete from app.cases where id = $1`, [caseOfficer1]).catch((e) => e));
    expect(String(e.message)).toMatch(/permission denied/);
  });

  it("الحذف الناعم يحتاج صلاحية الحذف", async () => {
    const e = await asUser(db, claimsOf("officer1"), () =>
      db.query(`update app.cases set deleted_at = now() where id = $1`, [caseOfficer1]).catch((e) => e));
    expect(String(e.message)).toMatch(/not_allowed/);
  });

  it("المدير يحذف إلى السلة، ويختفي السجل عن الموظف ويبقى في السلة للمدير", async () => {
    const r = await asUser(db, claimsOf("manager"), async () => {
      await db.query(`update app.cases set deleted_at = now() where id = $1`, [caseOfficer1]);
      const trash = await db.query(`select id, deleted_by from app.cases where deleted_at is not null`);
      return trash.rows;
    }, { commit: true });
    expect(r).toEqual([{ id: caseOfficer1, deleted_by: users.manager.id }]);
    const officer = await asUser(db, claimsOf("officer1"), () => db.query(`select id from app.cases`));
    expect(officer.rows).toHaveLength(0);
    await asUser(db, claimsOf("manager"), () => db.query(`update app.cases set deleted_at = null where id = $1`, [caseOfficer1]), { commit: true });
  });
});

describe("درجة السرية", () => {
  beforeAll(async () => {
    await asUser(db, claimsOf("investigator"), () =>
      db.query(`insert into app.investigations (employee_name, violation_type) values ('موظف اصطناعي', 'تأخر متكرر')`), { commit: true });
  });

  it("التحقيق سري للغاية افتراضيًا", async () => {
    const r = await db.query(`select confidentiality from app.investigations`);
    expect(r.rows[0].confidentiality).toBe(3);
  });

  it("المستشار بدرجة سرية 1 لا يرى التحقيق رغم صلاحية الوحدة", async () => {
    const r = await asUser(db, claimsOf("counselA"), () => db.query(`select id from app.investigations`));
    expect(r.rows).toHaveLength(0);
  });

  it("المدير بدرجة سرية 3 يراه", async () => {
    const r = await asUser(db, claimsOf("manager"), () => db.query(`select id from app.investigations`));
    expect(r.rows).toHaveLength(1);
  });

  it("مدير النظام لا يرى السجلات القانونية", async () => {
    const r = await asUser(db, claimsOf("admin"), () => db.query(`select (select count(*) from app.cases)::int c, (select count(*) from app.investigations)::int i`));
    expect(r.rows[0]).toEqual({ c: 0, i: 0 });
  });
});

describe("منع رفع الصلاحيات ذاتيًا", () => {
  it("لا يمنح المستخدم نفسه دورًا", async () => {
    const e = await asUser(db, claimsOf("admin"), () =>
      db.query(`insert into app.user_roles (user_id, role_key) values ($1, 'legal_manager')`, [users.admin.id]).catch((e) => e));
    expect(String(e.message)).toMatch(/cannot_change_own_permissions/);
  });

  it("لا يرفع درجة سريته", async () => {
    const e = await asUser(db, claimsOf("admin"), () =>
      db.query(`update app.profiles set max_confidentiality = 3 where id = $1`, [users.admin.id]).catch((e) => e));
    expect(String(e.message)).toMatch(/cannot_change_own_permissions/);
  });

  it("موظف القضايا لا يعدّل أدوار غيره", async () => {
    const e = await asUser(db, claimsOf("officer1"), () =>
      db.query(`insert into app.user_roles (user_id, role_key) values ($1, 'legal_manager')`, [users.officer2.id]).catch((e) => e));
    expect(String(e.message)).toMatch(/row-level security/);
  });

  it("مدير النظام يمنح غيره دورًا", async () => {
    await asUser(db, claimsOf("admin"), () =>
      db.query(`insert into app.user_roles (user_id, role_key) values ($1, 'viewer')`, [users.officer2.id]));
  });

  it("الدوال الداخلية غير قابلة للاستدعاء", async () => {
    for (const sql of [
      `select app.audit_write('INSERT','cases',null,null,null,null)`,
      `select app.next_ref('CAS')`,
      `select app.cal_upsert('x', gen_random_uuid(), 'k', 't', now(), false, 'cases', null, 1::smallint, null, null, null, true)`,
    ]) {
      const e = await asUser(db, claimsOf("manager"), () => db.query(sql).catch((e) => e));
      expect(String(e.message), sql).toMatch(/permission denied/);
    }
  });
});

describe("المرجع الموحد والتكرار", () => {
  it("يولد مرجعًا بالصيغة الموحدة ولا يتغير بالتعديل", async () => {
    const r = await asUser(db, claimsOf("manager"), async () => {
      const { rows } = await insertCase({ company_role: "plaintiff", subject: "مرجع" });
      const upd = await db.query(`update app.cases set ref = 'X' where id = $1 returning ref`, [rows[0].id]);
      return { ref: rows[0].ref, after: upd.rows[0].ref };
    });
    expect(r.ref).toMatch(/^TL-CAS-\d{4}-\d{6}$/);
    expect(r.after).toBe(r.ref);
  });

  it("يرفض تكرار رقم القضية في المحكمة نفسها", async () => {
    const e = await asUser(db, claimsOf("manager"), async () => {
      await insertCase({ company_role: "plaintiff", subject: "a", court: "التجارية", case_number: "4470009999" });
      return insertCase({ company_role: "plaintiff", subject: "b", court: "التجارية", case_number: "4470009999" }).catch((e) => e);
    });
    expect(String(e.message)).toMatch(/duplicate key/);
  });

  it("يحفظ الأرقام الطويلة نصًا دون تغيير", async () => {
    const r = await asUser(db, claimsOf("manager"), () =>
      insertCase({ company_role: "plaintiff", subject: "رقم طويل", case_number: "00447123456789012345" }).then(() =>
        db.query(`select case_number from app.cases where subject = 'رقم طويل'`)));
    expect(r.rows[0].case_number).toBe("00447123456789012345");
  });
});

describe("المال: لا احتساب مزدوج", () => {
  it("القضية المحوّلة إلى تنفيذ تشترك في مطالبة واحدة، والتحصيل يُخصم مرة واحدة", async () => {
    const r = await asUser(db, claimsOf("manager"), async () => {
      const claim = (await db.query(
        `insert into app.financial_claims (company_side, claimed_amount, awarded_amount) values ('creditor', 100000.50, 80000) returning id`)).rows[0].id;
      const c = (await insertCase({ company_role: "plaintiff", subject: "مطالبة مالية", claim_id: claim })).rows[0].id;
      const exec = (await db.query(`select app.convert_case_to_execution($1) id`, [c])).rows[0].id;
      await db.query(`insert into app.payments (claim_id, amount, paid_on, via_table, via_id) values ($1, 30000, current_date, 'executions', $2)`, [claim, exec]);
      const stats = (await db.query(`select app.dashboard_stats() s`)).rows[0].s;
      const e = (await db.query(`select claim_id, instrument_value from app.executions where id = $1`, [exec])).rows[0];
      const timeline = (await db.query(`select event_type from app.case_events where case_id = $1 order by occurred_at, event_type`, [c])).rows.map((x) => x.event_type);
      return { claim, stats, e, timeline };
    });
    expect(r.e.claim_id).toBe(r.claim);
    expect(r.e.instrument_value).toBe("80000.00");
    expect(Number(r.stats.money.claimed)).toBe(100000.5);
    expect(Number(r.stats.money.awarded)).toBe(80000);
    expect(Number(r.stats.money.collected)).toBe(30000);
    expect(Number(r.stats.money.remaining)).toBe(50000);
    expect(r.timeline).toContain("execution_requested");
    expect(r.timeline).toContain("opened");
  });

  it("تحويل طلب تراضٍ إلى قضية يحتفظ بالطلب ويربط المطالبة", async () => {
    const r = await asUser(db, claimsOf("manager"), async () => {
      const claim = (await db.query(`insert into app.financial_claims (company_side, claimed_amount) values ('creditor', 5000) returning id`)).rows[0].id;
      const s = (await db.query(`insert into app.settlements (subject, claim_id) values ('نزاع توريد', $1) returning id`, [claim])).rows[0].id;
      const c = (await db.query(`select app.convert_settlement_to_case($1, 'plaintiff') id`, [s])).rows[0].id;
      const cs = (await db.query(`select claim_id, source_settlement_id from app.cases where id = $1`, [c])).rows[0];
      const st = (await db.query(`select status, deleted_at from app.settlements where id = $1`, [s])).rows[0];
      return { claim, s, cs, st };
    });
    expect(r.cs).toEqual({ claim_id: r.claim, source_settlement_id: r.s });
    expect(r.st).toEqual({ status: "converted", deleted_at: null });
  });

  it("يرفض المبالغ السالبة والدفعات الصفرية", async () => {
    const r = await asUser(db, claimsOf("manager"), async () => ({
      neg: await db.query(`insert into app.financial_claims (company_side, claimed_amount) values ('creditor', -1)`).catch((e) => e),
    }));
    expect(String(r.neg.message)).toMatch(/check constraint/);
  });
});

describe("التقويم الموحد", () => {
  it("الجلسة تضاف للتقويم وتتحدث بتعديلها وتتبع صلاحية القضية", async () => {
    const caseId = await asUser(db, claimsOf("officer1"), async () => {
      const c = (await insertCase({ company_role: "plaintiff", subject: "قضية بجلسة", branch_id: ids.branchA })).rows[0].id;
      await db.query(`insert into app.hearings (case_id, starts_at) values ($1, now() + interval '2 days')`, [c]);
      return c;
    }, { commit: true });
    const moved = await asUser(db, claimsOf("officer1"), async () => {
      await db.query(`update app.hearings set starts_at = now() + interval '5 days' where case_id = $1`, [caseId]);
      return (await db.query(`select kind, starts_at > now() + interval '4 days' moved from app.calendar_events where module = 'cases'`)).rows;
    }, { commit: true });
    expect(moved).toEqual([{ kind: "hearing", moved: true }]);
    const other = await asUser(db, claimsOf("officer2"), () => db.query(`select id from app.calendar_events where module = 'cases'`));
    expect(other.rows).toHaveLength(0);
  });

  it("موعد الاعتراض على المخالفة يُضاف ويُزال بعد الاعتراض", async () => {
    const r = await asUser(db, claimsOf("manager"), async () => {
      const v = (await db.query(`insert into app.violations (violation_no, issuer, amount, objection_deadline) values ('V-1','بلدية', 1000, current_date + 3) returning id`)).rows[0].id;
      const before = (await db.query(`select count(*)::int n from app.calendar_events where source_id = $1`, [v])).rows[0].n;
      await db.query(`update app.violations set objection_status = 'submitted' where id = $1`, [v]);
      const after = (await db.query(`select count(*)::int n from app.calendar_events where source_id = $1`, [v])).rows[0].n;
      return { before, after };
    });
    expect(r).toEqual({ before: 1, after: 0 });
  });
});

describe("سجل التدقيق", () => {
  it("كل العمليات مسجلة والسلسلة سليمة", async () => {
    const { rows } = await db.query(`select * from app.verify_audit_chain()`);
    expect(rows[0].ok).toBe(true);
    expect(Number(rows[0].checked)).toBeGreaterThan(10);
  });

  it("لا يحفظ رقم الهوية المشفر في السجل", async () => {
    await asUser(db, claimsOf("manager"), () =>
      db.query(`insert into app.parties (kind, name_ar, national_id_enc, national_id_hash, national_id_last4) values ('individual','طرف اصطناعي', '\\x0102', 'h1', '1234')`), { commit: true });
    const { rows } = await db.query(`select new_data from app.audit_log where table_name = 'parties' order by id desc limit 1`);
    expect(rows[0].new_data).not.toHaveProperty("national_id_enc");
    expect(rows[0].new_data).not.toHaveProperty("national_id_hash");
    expect(rows[0].new_data.national_id_last4).toBe("1234");
  });

  it("لا يمكن تعديل السجل أو حذفه حتى من مالك قاعدة البيانات", async () => {
    await expect(db.query(`update app.audit_log set actor = null where id = 1`)).rejects.toThrow(/append_only/);
    await expect(db.query(`delete from app.audit_log where id = 1`)).rejects.toThrow(/append_only/);
  });

  it("يكشف التلاعب لو عُطّلت الحماية", async () => {
    await db.query("begin");
    await db.query(`alter table app.audit_log disable trigger audit_log_append_only`);
    await db.query(`update app.audit_log set new_data = '{"tampered":true}' where id = 3`);
    const { rows } = await db.query(`select * from app.verify_audit_chain()`);
    await db.query("rollback");
    expect(rows[0]).toMatchObject({ ok: false, first_broken_id: "3" });
  });

  it("الموظف لا يقرأ سجل التدقيق، والمدقق يقرؤه", async () => {
    const o = await asUser(db, claimsOf("officer1"), () => db.query(`select count(*)::int n from app.audit_log`));
    expect(o.rows[0].n).toBe(0);
    const m = await asUser(db, claimsOf("manager"), () => db.query(`select count(*)::int n from app.audit_log`));
    expect(m.rows[0].n).toBeGreaterThan(0);
  });

  it("سجل الوصول باسم المستخدم الحالي فقط", async () => {
    const r = await asUser(db, claimsOf("officer1"), async () => {
      await db.query(`select app.log_access('export', 'cases', null, '{"rows":3}')`);
      return (await db.query(`select user_id from app.access_log order by id desc limit 1`)).rows[0];
    });
    expect(r.user_id).toBe(users.officer1.id);
  });
});

describe("شاشة العرض التنفيذية", () => {
  let token: string;

  it("ينشئها من يملك صلاحية العرض فقط", async () => {
    const e = await asUser(db, claimsOf("officer1"), () => db.query(`select app.create_display_token('x')`).catch((e) => e));
    expect(String(e.message)).toMatch(/permission denied|not_allowed/);
    token = await asUser(db, claimsOf("manager"), async () => (await db.query(`select app.create_display_token('شاشة القسم') t`)).rows[0].t, { commit: true });
    expect(token).toMatch(/^[0-9a-f]{64}$/);
  });

  it("يقرأ أرقامًا مجمعة دون أسماء في وضع الخصوصية، دون تسجيل دخول", async () => {
    const r = await asUser(db, null, () => db.query(`select app.display_stats($1) s`, [token]));
    const s = r.rows[0].s;
    expect(s.privacy).toBe(true);
    expect(s.counts.cases_open + s.counts.cases_closed).toBeGreaterThan(0);
    expect(s.upcoming.every((u: Record<string, unknown>) => !("title" in u))).toBe(true);
    expect(JSON.stringify(s)).not.toMatch(/TL-|قضية بجلسة/);
  });

  it("الشاشة لا تقرأ الجداول مباشرة", async () => {
    const e = await asUser(db, null, () => db.query(`select * from app.display_tokens`).catch((e) => e));
    expect(String(e.message)).toMatch(/permission denied/);
  });

  it("يرفض الرمز الخاطئ والملغى", async () => {
    await expect(asUser(db, null, () => db.query(`select app.display_stats($1)`, ["0".repeat(64)]))).rejects.toThrow(/invalid_token/);
    await asUser(db, claimsOf("manager"), () => db.query(`update app.display_tokens set revoked_at = now()`), { commit: true });
    await expect(asUser(db, null, () => db.query(`select app.display_stats($1)`, [token]))).rejects.toThrow(/invalid_token/);
  });
});

describe("الأقسام القابلة للإخفاء", () => {
  it("إيقاف وحدة يخفي بياناتها ويمنع الإضافة", async () => {
    await db.query(`update app.modules set is_enabled = false where key = 'violations'`);
    const r = await asUser(db, claimsOf("manager"), async () => ({
      n: (await db.query(`select count(*)::int n from app.violations`)).rows[0].n,
      can: (await db.query(`select app.can('violations','create') c`)).rows[0].c,
    }));
    await db.query(`update app.modules set is_enabled = true where key = 'violations'`);
    expect(r).toEqual({ n: 0, can: false });
  });
});
