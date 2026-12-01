// تنزيل كل مرفقات حاوية documents إلى مجلد (يستدعيه backup.sh قبل التشفير).
// يحتاج SUPABASE_URL و SUPABASE_SERVICE_ROLE_KEY في بيئة النسخ فقط، ولا يُستخدم في التطبيق.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const out = process.argv[2];
if (!out) throw new Error("usage: node backup-storage.mjs <out-dir>");
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

async function walk(prefix = "") {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await sb.storage.from("documents").list(prefix, { limit: 1000, offset });
    if (error) throw error;
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      if (item.id === null) files.push(...(await walk(path))); // مجلد
      else files.push(path);
    }
    if (data.length < 1000) break;
  }
  return files;
}

const files = await walk();
let bytes = 0;
for (const path of files) {
  const { data, error } = await sb.storage.from("documents").download(path);
  if (error) throw new Error(`${path}: ${error.message}`);
  const buf = Buffer.from(await data.arrayBuffer());
  mkdirSync(dirname(join(out, path)), { recursive: true });
  writeFileSync(join(out, path), buf);
  bytes += buf.length;
}
console.log(`storage: ${files.length} files, ${bytes} bytes`);
