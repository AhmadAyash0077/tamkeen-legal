"use client";
import { useState, useTransition } from "react";
import { createToken, revokeToken, setPrivacy } from "./actions";

type Row = { id: string; name: string; privacy_mode: boolean; revoked_at: string | null; created: string; expires: string; seen: string };

export function DisplayTokens({ rows, canCreate }: { rows: Row[]; canCreate: boolean }) {
  const [pending, start] = useTransition();
  const [link, setLink] = useState("");
  const [err, setErr] = useState("");

  return (
    <>
      {canCreate && (
        <form className="card p-4 flex flex-wrap gap-3 items-end" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          start(async () => {
            const r = await createToken(String(f.get("name")), f.get("privacy") === "on");
            if (r.ok) { setLink(`${location.origin}/tv#${r.token}`); setErr(""); } else setErr(r.message);
          });
        }}>
          <label className="grid gap-1 text-[13px] flex-1 min-w-[200px]"><span>اسم الشاشة</span><input id="tv-name" name="name" required className="field" placeholder="شاشة مكتب الإدارة التنفيذية" /></label>
          <label className="flex items-center gap-2 text-[13px] pb-2.5"><input id="tv-privacy" name="privacy" type="checkbox" defaultChecked /> وضع الخصوصية</label>
          <button className="btn btn-primary" disabled={pending}>إنشاء رابط</button>
        </form>
      )}
      {link && (
        <div className="card p-4 border-accent bg-accent-soft grid gap-2">
          <p className="text-sm font-semibold">انسخ الرابط الآن. لن يظهر مرة أخرى.</p>
          <code dir="ltr" className="text-xs break-all select-all bg-surface rounded-lg p-2">{link}</code>
          <button className="btn w-fit" onClick={() => navigator.clipboard.writeText(link).catch(() => undefined)}>نسخ</button>
        </div>
      )}
      {err && <p className="text-sm text-bad">{err}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full text-[13.5px] min-w-[680px]">
          <thead className="bg-surface-2 text-muted text-xs"><tr>
            {["الشاشة", "الخصوصية", "آخر فتح", "تنتهي", ""].map((h, i) => <th key={i} className="text-start font-semibold px-3 py-2.5">{h}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-line">
            {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-muted">لا توجد شاشات بعد.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className={r.revoked_at ? "opacity-50" : ""}>
                <td className="px-3 py-2.5">{r.name}<div className="text-xs text-muted">{r.created}</div></td>
                <td className="px-3 py-2.5">
                  <button className="btn py-1 text-[12.5px]" disabled={pending || !!r.revoked_at}
                    onClick={() => start(async () => { await setPrivacy(r.id, !r.privacy_mode); })}>
                    {r.privacy_mode ? "مفعّل" : "متوقف"}
                  </button>
                </td>
                <td className="px-3 py-2.5 text-muted">{r.seen}</td>
                <td className="px-3 py-2.5 text-muted">{r.expires}</td>
                <td className="px-3 py-2.5">{r.revoked_at ? <span className="text-xs">ملغاة</span> :
                  <button className="btn py-1 text-[12.5px] text-bad" disabled={pending} onClick={() => start(async () => { await revokeToken(r.id); })}>إلغاء</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
