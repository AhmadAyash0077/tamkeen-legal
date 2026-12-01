import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "pg";

// Local PostgreSQL only. Synthetic data only.
export const ADMIN_URL = process.env.TEST_DATABASE_ADMIN_URL ?? "postgresql://postgres@localhost:54329/postgres?host=/tmp";
export const DB_NAME = process.env.TEST_DATABASE_NAME ?? "legal_test";
export const DB_URL = ADMIN_URL.replace(/\/postgres(\?|$)/, `/${DB_NAME}$1`);

const root = join(__dirname, "..", "..", "supabase");

export async function rebuildDatabase() {
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`drop database if exists ${DB_NAME} with (force)`);
  await admin.query(`create database ${DB_NAME}`);
  await admin.end();
  const db = new Client({ connectionString: DB_URL });
  await db.connect();
  await db.query(readFileSync(join(root, "tests", "00_local_auth_stub.sql"), "utf8"));
  for (const f of readdirSync(join(root, "migrations")).filter((f) => f.endsWith(".sql")).sort()) {
    await db.query(readFileSync(join(root, "migrations", f), "utf8"));
  }
  await db.end();
}

export type Claims = { sub: string; email?: string; aal?: "aal1" | "aal2"; role?: string };

/** Runs fn as an authenticated (or anon) user inside a transaction that is rolled back. */
export async function asUser<T>(db: Client, claims: Claims | null, fn: () => Promise<T>, opts: { commit?: boolean } = {}) {
  await db.query("begin");
  try {
    await db.query(`set local role ${claims ? "authenticated" : "anon"}`);
    await db.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify(claims ? { role: "authenticated", aal: "aal2", ...claims } : { role: "anon" }),
    ]);
    const out = await fn();
    await db.query(opts.commit ? "commit" : "rollback");
    return out;
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

export async function connect() {
  const c = new Client({ connectionString: DB_URL });
  await c.connect();
  return c;
}
