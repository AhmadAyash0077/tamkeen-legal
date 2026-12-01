"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { acceptIntake, reclassify, rejectIntake } from "../../actions";
import { TYPE_LABEL, type IntakeType } from "@/lib/intake/classify";
import { PROPOSAL_FIELD_LABEL, type Match, type Proposal } from "@/lib/intake/proposal";

const DATE_KEYS = new Set(["date", "objection_deadline", "end_date"]);

export function Review({ id, status, type, confidence, proposal: p, matches, result }: {
  id: string; status: string; type: IntakeType; confidence: number; proposal: Proposal; matches: Match[];
  result: { table: string; id: string } | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState("");
  const [target, setTarget] = useState<string | null>(p.targetId ?? null);

  if (status === "accepted" && result) {
    return (
      <section className="card p-4 grid gap-3">
        <p className="text-ok font-semibold">اعتُمد هذا الوارد وحُفظ.</p>
        <Link href={`/r/${result.table}/${result.id}`} className="btn btn-primary w-fit">فتح الملف</Link>
      </section>
    );
  }

  function submit(form: FormData) {
    const fields = Object.fromEntries([...form.entries()].filter(([k]) => k.startsWith("f_")).map(([k, v]) => [k.slice(2), String(v)]));
    start(async () => {
      const r = await acceptIntake(id, fields, p.targetId !== undefined || matches.length ? target : undefined);
      if (!r.ok) { setErr(r.message); return; }
      router.push(`/r/${r.data!.table}/${r.data!.id}`);
    });
  }

  return (
    <section className="card p-4 grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold flex-1">الاقتراح</h2>
        <span className="text-xs text-muted num">ثقة التصنيف {Math.round(confidence * 100)}%</span>
        <select aria-label="تغيير النوع" className="field py-1 w-auto text-[13px]" value={type} disabled={pending}
          onChange={(e) => start(async () => { const r = await reclassify(id, e.target.value); if (!r.ok) setErr(r.message); else router.refresh(); })}>
          {(Object.keys(TYPE_LABEL) as IntakeType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
        </select>
      </div>

      {p.warnings.length > 0 && <ul className="text-[13px] bg-warn-soft text-warn rounded-lg p-3 grid gap-1">{p.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}

      {matches.length > 0 && (
        <fieldset className="grid gap-1.5">
          <legend className="text-[13px] font-semibold mb-1">سجلات مرتبطة وجدتها</legend>
          {matches.map((m) => (
            <label key={m.id} className="flex items-center gap-2 text-[13px] rounded-lg border border-line p-2">
              <input type="radio" name="target" checked={target === m.id} onChange={() => setTarget(m.id)} />
              <span className="flex-1">{m.title} <span className="text-muted">· {m.ref} · {m.by}</span></span>
              <Link href={`/r/${m.table}/${m.id}`} target="_blank" className="text-accent text-xs">فتح</Link>
            </label>
          ))}
          <label className="flex items-center gap-2 text-[13px] rounded-lg border border-line p-2">
            <input type="radio" name="target" checked={target === null} onChange={() => setTarget(null)} /> ليس أيًا منها: إنشاء سجل جديد
          </label>
        </fieldset>
      )}

      <form action={submit} className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(p.fields).map(([k, v]) => (
            <label key={k} className="grid gap-1 text-[13px]">
              <span>{PROPOSAL_FIELD_LABEL[k] ?? k}{p.missing.includes(k) ? <b className="text-bad"> *</b> : ""}</span>
              {k === "company_role" ? (
                <select id={`f-${k}`} name={`f_${k}`} defaultValue={v} className="field">
                  <option value="">اختر</option><option value="plaintiff">الشركة مدعية</option><option value="defendant">الشركة مدعى عليها</option><option value="other">أخرى</option>
                </select>
              ) : k === "time" ? (
                <input id={`f-${k}`} name={`f_${k}`} type="time" defaultValue={v} dir="ltr" className="field" />
              ) : DATE_KEYS.has(k) ? (
                <input id={`f-${k}`} name={`f_${k}`} type="date" defaultValue={v} dir="ltr" className="field" />
              ) : (
                <input id={`f-${k}`} name={`f_${k}`} defaultValue={v} className="field" dir={/url|number|_no$/.test(k) ? "ltr" : undefined} />
              )}
            </label>
          ))}
        </div>
        <div className="bg-surface-2 rounded-lg p-3 text-[13px]">
          <b>عند الاعتماد:</b>
          <ul className="list-disc ps-5 mt-1 grid gap-0.5">{p.steps.map((s) => <li key={s}>{s}</li>)}</ul>
        </div>
        {err && <p role="alert" className="text-sm text-bad bg-bad-soft rounded-lg px-3 py-2">{err}</p>}
        <div className="flex gap-2">
          <button className="btn btn-primary" disabled={pending || status === "accepted"}>{pending ? "جارٍ الحفظ…" : "اعتماد وحفظ"}</button>
          <button type="button" className="btn" disabled={pending} onClick={() => start(async () => { await rejectIntake(id); router.push("/inbox"); })}>رفض</button>
        </div>
      </form>
    </section>
  );
}
