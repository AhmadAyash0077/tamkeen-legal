// إشعار الجوال لطلبات رابط قسم الجملة — يستدعيه تريغر القاعدة فقط.
// التحقق: ترويسة x-wh-secret تُقارن بسر في Vault عبر public.tl_push_check.
// المحتوى: عنوان ونوع الطلب واسم المنشأة فقط.
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const APP = "https://ahmadayash0077.github.io/tamkeen-legal/";

Deno.serve(async (req) => {
  try {
    const { data: ok, error: e1 } = await sb.rpc("tl_push_check", { p: req.headers.get("x-wh-secret") || "" });
    if (e1 || ok !== true) return new Response(JSON.stringify({ error: "forbidden" }), { status: 403 });
    const b = await req.json().catch(() => ({}));
    let { data: cfg, error: e2 } = await sb.rpc("tl_push_cfg");
    if (e2) return Response.json({ error: "cfg" }, { status: 500 });
    if (!cfg?.pub || !cfg?.priv) {
      const k = webpush.generateVAPIDKeys();
      await sb.rpc("tl_push_store_keys", { p_pub: k.publicKey, p_priv: k.privateKey });
      ({ data: cfg } = await sb.rpc("tl_push_cfg"));
      if (!cfg?.pub || !cfg?.priv) return Response.json({ error: "no_keys" }, { status: 500 });
    }
    if (b.init === true) return Response.json({ ready: true });
    webpush.setVapidDetails(APP, cfg.pub, cfg.priv);
    const { data: subs } = await sb.from("push_subs").select("endpoint,p256dh,auth");
    const payload = JSON.stringify({ title: String(b.title || "طلب جديد من قسم الجملة").slice(0, 80), body: String(b.body || "").slice(0, 180), url: String(b.url || "./#requests").slice(0, 60) });
    let sent = 0, gone = 0;
    for (const s of subs || []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400, urgency: "high" });
        sent++; await sb.from("push_subs").update({ last_ok: new Date().toISOString() }).eq("endpoint", s.endpoint);
      } catch (e) {
        const code = (e as any)?.statusCode;
        if (code === 404 || code === 410) { gone++; await sb.from("push_subs").delete().eq("endpoint", s.endpoint); }
      }
    }
    return Response.json({ sent, gone });
  } catch (_e) {
    return Response.json({ error: "failed" }, { status: 500 });
  }
});
