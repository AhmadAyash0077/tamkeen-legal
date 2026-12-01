"use client";
import { useState, useTransition } from "react";
import { changeRole, revokeSessions, setActive } from "./actions";

type Opt = { value: string; label: string };
type U = { id: string; full_name: string; email: string; is_active: boolean; role: string | null; branch: string; conf: number; self: boolean };

export function UserRow({ u, roles }: { u: U; roles: Opt[] }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) => start(async () => setMsg((await fn()).message));
  return (
    <tr className={u.is_active ? "" : "opacity-60"}>
      <td className="px-3 py-2.5">{u.full_name}<div className="text-xs text-muted" dir="ltr" style={{ textAlign: "start" }}>{u.email}</div></td>
      <td className="px-3 py-2.5">
        <select aria-label="الدور" className="field py-1.5" defaultValue={u.role ?? ""} disabled={pending || u.self}
          onChange={(e) => run(() => changeRole(u.id, e.target.value))}>
          {roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </td>
      <td className="px-3 py-2.5">{u.branch}</td>
      <td className="px-3 py-2.5">{["", "داخلي", "سري", "سري للغاية"][u.conf]}</td>
      <td className="px-3 py-2.5">
        <div className="flex flex-wrap gap-1">
          {u.self ? <span className="text-xs text-muted self-center">حسابك</span> : (
            <button className="btn py-1.5 text-[13px]" disabled={pending} onClick={() => run(() => setActive(u.id, !u.is_active))}>
              {u.is_active ? "إيقاف" : "تفعيل"}
            </button>
          )}
          <button className="btn py-1.5 text-[13px]" disabled={pending} onClick={() => run(() => revokeSessions(u.self ? undefined : u.id))} title="إنهاء كل الجلسات المفتوحة على كل الأجهزة">
            خروج من كل الأجهزة
          </button>
        </div>
        {msg && <div className="text-xs text-muted mt-1">{msg}</div>}
      </td>
    </tr>
  );
}
