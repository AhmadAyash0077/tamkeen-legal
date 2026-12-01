import type { Client } from "pg";

// كل البيانات هنا اصطناعية للاختبار فقط.
export const ids = {
  company: "00000000-0000-4000-8000-000000000001",
  branchA: "00000000-0000-4000-8000-0000000000a1",
  branchB: "00000000-0000-4000-8000-0000000000b1",
};

export const users = {
  admin: { id: "10000000-0000-4000-8000-000000000001", email: "sysadmin@example.test", role: "system_admin", conf: 1, branch: null },
  manager: { id: "10000000-0000-4000-8000-000000000002", email: "manager@example.test", role: "legal_manager", conf: 3, branch: null },
  counselA: { id: "10000000-0000-4000-8000-000000000003", email: "counsel.a@example.test", role: "legal_counsel", conf: 1, branch: "A" },
  officer1: { id: "10000000-0000-4000-8000-000000000004", email: "officer1@example.test", role: "cases_officer", conf: 1, branch: null },
  officer2: { id: "10000000-0000-4000-8000-000000000005", email: "officer2@example.test", role: "cases_officer", conf: 1, branch: null },
  investigator: { id: "10000000-0000-4000-8000-000000000006", email: "investigator@example.test", role: "investigations_officer", conf: 3, branch: null },
  viewer: { id: "10000000-0000-4000-8000-000000000007", email: "viewer@example.test", role: "viewer", conf: 1, branch: null },
  executive: { id: "10000000-0000-4000-8000-000000000008", email: "exec@example.test", role: "executive", conf: 1, branch: null },
} as const;

export type UserKey = keyof typeof users;

export async function seed(db: Client) {
  await db.query(`insert into app.companies (id, name_ar) values ($1, 'شركة اختبار اصطناعية')`, [ids.company]);
  await db.query(`insert into app.branches (id, company_id, code, name_ar) values ($1,$3,'A','فرع أ'), ($2,$3,'B','فرع ب')`,
    [ids.branchA, ids.branchB, ids.company]);
  for (const u of Object.values(users)) {
    const branch = u.branch === "A" ? ids.branchA : u.branch === "B" ? ids.branchB : null;
    await db.query(
      `insert into app.invitations (email, full_name, role_key, branch_id, max_confidentiality) values ($1,$2,$3,$4,$5)`,
      [u.email, `مستخدم ${u.role}`, u.role, branch, u.conf],
    );
    await db.query(`insert into auth.users (id, email) values ($1, $2)`, [u.id, u.email]);
  }
}

export const claimsOf = (k: UserKey, aal: "aal1" | "aal2" = "aal2") => ({ sub: users[k].id, email: users[k].email, aal });
