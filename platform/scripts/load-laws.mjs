// تحميل مكتبة الأنظمة (laws/all.json من البرنامج الحالي) إلى app.law_articles.
// الاستخدام: DATABASE_URL=postgresql://... node scripts/load-laws.mjs ../laws/all.json
// آمن لإعادة التشغيل: يستبدل نسخة المكتبة بالكامل داخل معاملة واحدة.
import { readFileSync } from "node:fs";
import pg from "pg";

const file = process.argv[2] ?? "../laws/all.json";
const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");

const lib = JSON.parse(readFileSync(file, "utf8"));
const rows = [];
for (const law of lib.laws) {
  if (!/^https:\/\/laws\.boe\.gov\.sa\//.test(law.u)) continue; // المصدر الرسمي فقط
  for (const a of law.a) {
    const [no, title, body, note] = a;
    if (!body || !String(body).trim()) continue;
    rows.push([law.id, law.t, law.st, law.k ?? null, Number.isInteger(no) ? no : null, title ?? null, String(body), note ?? null, law.u, lib.v]);
  }
}

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  await client.query("begin");
  await client.query("delete from app.law_articles");
  const cols = "law_id, law_title, law_status, law_kind, article_no, article_title, body, amended_note, source_url, library_version";
  for (let i = 0; i < rows.length; i += 500) {
    const chunk = rows.slice(i, i + 500);
    const values = chunk.map((_, r) => `(${Array.from({ length: 10 }, (_, c) => `$${r * 10 + c + 1}`).join(",")})`).join(",");
    await client.query(`insert into app.law_articles (${cols}) values ${values} on conflict do nothing`, chunk.flat());
  }
  await client.query("commit");
  const { rows: [n] } = await client.query("select count(*)::int n, count(distinct law_id)::int laws from app.law_articles");
  console.log(`loaded ${n.n} articles from ${n.laws} laws (library ${lib.v})`);
} catch (e) {
  await client.query("rollback");
  throw e;
} finally {
  await client.end();
}
