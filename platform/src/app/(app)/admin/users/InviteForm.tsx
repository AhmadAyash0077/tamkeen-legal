"use client";
import { useActionState } from "react";
import { inviteUser, type ActionResult } from "./actions";

type Opt = { value: string; label: string };

export function InviteForm({ roles, branches }: { roles: Opt[]; branches: Opt[] }) {
  const [state, action, pending] = useActionState<ActionResult | null, FormData>(inviteUser, null);
  return (
    <form action={action} className="card p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.2fr_1.2fr_1fr_1fr_0.8fr_auto] items-end">
      <label className="grid gap-1 text-[13px]"><span>الاسم</span><input id="inv-name" name="full_name" required minLength={3} className="field" /></label>
      <label className="grid gap-1 text-[13px]"><span>البريد الإلكتروني</span><input id="inv-email" name="email" type="email" required dir="ltr" className="field" /></label>
      <label className="grid gap-1 text-[13px]"><span>الدور</span>
        <select id="inv-role" name="role_key" required className="field">{roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
      </label>
      <label className="grid gap-1 text-[13px]"><span>الفرع</span>
        <select id="inv-branch" name="branch_id" className="field"><option value="">كل الفروع</option>{branches.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}</select>
      </label>
      <label className="grid gap-1 text-[13px]"><span>أعلى درجة سرية</span>
        <select id="inv-conf" name="max_confidentiality" className="field" defaultValue="1">
          <option value="1">داخلي</option><option value="2">سري</option><option value="3">سري للغاية</option>
        </select>
      </label>
      <button className="btn btn-primary" disabled={pending}>{pending ? "جارٍ الإرسال…" : "إرسال دعوة"}</button>
      {state && <p role="status" className={`sm:col-span-2 lg:col-span-6 text-sm rounded-lg px-3 py-2 ${state.ok ? "bg-ok-soft text-ok" : "bg-bad-soft text-bad"}`}>{state.message}</p>}
    </form>
  );
}
