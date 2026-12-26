// تحميل ملف التصديق لقسم الجملة من رابط الطلبات.
// يتحقق من الرابط عبر public.wh_link_att_file (رابط فعّال + ملف أرسله المالك وينتظر التصديق) ويرجع رابط تحميل موقّع لمدة 5 دقائق.
import { createClient } from "jsr:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const ORIGIN = "https://ahmadayash0077.github.io";
const cors = { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Vary": "Origin" };
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return out({ status: "bad" }, 405);
  try {
    const b = await req.json().catch(() => ({}));
    const t = String(b.t || ""), id = String(b.id || "");
    if (!/^[0-9a-f]{48}$/.test(t) || !/^[\w-]{1,80}$/.test(id)) return out({ status: "invalid" }, 400);
    const { data, error } = await sb.rpc("wh_link_att_file", { p_token: t, p_id: id });
    if (error) return out({ status: "failed" }, 500);
    if (data?.status !== "ok") return out({ status: data?.status || "invalid" }, data?.status === "no_file" ? 404 : 403);
    const name = String(data.name || "ملف.pdf").replace(/[\\/:*?"<>|]/g, "_");
    const { data: s, error: e2 } = await sb.storage.from("files").createSignedUrl("ws/" + data.blob, 300, { download: name });
    if (e2 || !s?.signedUrl) return out({ status: "failed" }, 500);
    return out({ status: "ok", url: s.signedUrl, name });
  } catch (_e) {
    return out({ status: "failed" }, 500);
  }
});
