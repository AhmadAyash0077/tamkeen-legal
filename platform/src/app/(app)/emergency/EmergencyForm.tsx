"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { activateEmergency, endEmergency } from "./actions";

export function EmergencyForm({ activeId, expires }: { activeId: string | null; expires: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  if (activeId) {
    return (
      <div className="grid gap-2">
        <p className="text-bad font-semibold">الصلاحية مفعّلة حتى {new Date(expires!).toLocaleString("ar-SA-u-nu-latn", { timeZone: "Asia/Riyadh" })}.</p>
        <button className="btn w-fit" disabled={pending} onClick={() => start(async () => { await endEmergency(activeId); router.refresh(); })}>إنهاء الصلاحية الآن</button>
      </div>
    );
  }
  return (
    <form className="grid gap-2" action={(fd) => start(async () => {
      const r = await activateEmergency(String(fd.get("reason")), Number(fd.get("hours")));
      setMsg(r.message); if (r.ok) router.push("/");
    })}>
      <label className="grid gap-1 text-[13px]"><span>سبب التفعيل (يصل للمسؤول ويُحفظ في سجل التدقيق)</span>
        <textarea id="em-reason" name="reason" required minLength={10} rows={3} className="field" /></label>
      <label className="grid gap-1 text-[13px] w-40"><span>المدة</span>
        <select id="em-hours" name="hours" className="field" defaultValue="8">
          <option value="2">ساعتان</option><option value="8">8 ساعات</option><option value="24">24 ساعة</option>
        </select></label>
      <button className="btn btn-primary w-fit" disabled={pending}>تفعيل</button>
      {msg && <p className="text-sm text-bad">{msg}</p>}
    </form>
  );
}
