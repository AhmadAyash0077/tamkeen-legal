"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { convertRecord, softDelete, toggleFavorite, undoChange, updateField } from "../../../actions";
import { addChild } from "./child-actions";
import { FieldInput } from "@/components/FieldInput";
import { Icon } from "@/components/Icon";
import type { Field } from "@/lib/fields";

export function EditableField({ table, id, field, value, display }: { table: string; id: string; field: Field; value: string | null; display: string }) {
  const [editing, setEditing] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} className="text-start w-full rounded-lg px-2 py-1 -mx-2 hover:bg-surface-2 group" title="انقر للتعديل">
        <span className={display ? "" : "text-muted"}>{display || "—"}</span>
        <span className="opacity-0 group-hover:opacity-100 text-[11px] text-accent ms-2">تعديل</span>
        {msg && <span className="text-[11px] text-ok ms-2">{msg}</span>}
      </button>
    );
  }
  return (
    <form className="flex gap-2 items-start" action={(fd) => start(async () => {
      const r = await updateField(table, id, field.key, String(fd.get(field.key) ?? ""));
      if (r.ok) { setEditing(false); setMsg("حُفظ"); } else setMsg(r.message);
    })}>
      <div className="flex-1"><FieldInput field={{ ...field, required: false }} name={field.key} value={field.type === "datetime" && value ? value.slice(0, 16) : value} id={`e-${field.key}`} /></div>
      <button className="btn btn-primary py-1.5" disabled={pending}>حفظ</button>
      <button type="button" className="btn py-1.5" onClick={() => setEditing(false)}>إلغاء</button>
      {msg && <span className="text-xs text-bad">{msg}</span>}
    </form>
  );
}

export function RecordActions({ table, id, favorite, deleted, canDelete, convert }: {
  table: string; id: string; favorite: boolean; deleted: boolean; canDelete: boolean; convert?: "settlement_to_case" | "case_to_execution";
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);
  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) => start(async () => { const r = await fn(); setMsg(r.message ?? (r.ok ? "تم" : "")); router.refresh(); });
  return (
    <div className="flex flex-wrap gap-2 items-center">
      <button className={`btn py-1.5 ${favorite ? "text-warn" : ""}`} disabled={pending} onClick={() => run(() => toggleFavorite(table, id, !favorite))} title="المفضلة">
        <Icon name="star" size={16} />{favorite ? "في المفضلة" : "تثبيت"}
      </button>
      <button className="btn py-1.5" disabled={pending} onClick={() => run(() => undoChange(table, id))} title="التراجع عن آخر تعديل لك خلال 24 ساعة">
        <Icon name="undo" size={16} />تراجع
      </button>
      {convert && (
        <button className="btn py-1.5" disabled={pending} onClick={() => start(async () => {
          const r = await convertRecord(convert, id, "plaintiff");
          if (r.ok) router.push(`/r/${r.data!.table}/${r.data!.id}`); else setMsg(r.message);
        })}>{convert === "case_to_execution" ? "تحويل إلى طلب تنفيذ" : "تحويل إلى قضية"}</button>
      )}
      {canDelete && (deleted
        ? <button className="btn py-1.5" disabled={pending} onClick={() => run(() => softDelete(table, id, true))}>استعادة</button>
        : confirmDel
          ? <><span className="text-[13px]">نقل إلى سلة المحذوفات؟</span>
              <button className="btn py-1.5 text-bad" disabled={pending} onClick={() => run(() => softDelete(table, id))}>نعم</button>
              <button className="btn py-1.5" onClick={() => setConfirmDel(false)}>لا</button></>
          : <button className="btn py-1.5 text-bad" onClick={() => setConfirmDel(true)}>حذف</button>)}
      {msg && <span className="text-[13px] text-muted">{msg}</span>}
    </div>
  );
}

const CHILD_FORMS: Record<string, { label: string; fields: [string, string, string?][] }> = {
  hearing: { label: "إضافة جلسة", fields: [["date", "التاريخ", "date"], ["time", "الوقت", "time"], ["location", "المكان أو الدائرة"], ["meeting_url", "رابط الحضور"]] },
  judgment: { label: "تسجيل حكم", fields: [["date", "تاريخ الحكم", "date"], ["amount", "المبلغ المحكوم به"], ["objection_deadline", "آخر موعد للاعتراض", "date"], ["summary", "الملخص"]] },
  event: { label: "إضافة إجراء للخط الزمني", fields: [["title", "الإجراء"], ["details", "التفاصيل"]] },
  payment: { label: "تسجيل دفعة", fields: [["amount", "المبلغ"], ["date", "تاريخ الدفع", "date"], ["method", "الطريقة"], ["reference_no", "المرجع"]] },
  claim: { label: "ربط بمطالبة مالية", fields: [["amount", "مبلغ المطالبة"]] },
  statement: { label: "إضافة أقوال", fields: [["witness_name", "الاسم"], ["statement", "الأقوال"]] },
  obligation: { label: "إضافة التزام أو دفعة", fields: [["description", "البيان"], ["due_date", "الموعد", "date"], ["amount", "المبلغ"]] },
  task: { label: "إضافة مهمة", fields: [["title", "المهمة"], ["due", "الموعد", "date"]] },
};

export function ChildForm({ kind, table, id }: { kind: keyof typeof CHILD_FORMS; table: string; id: string }) {
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();
  const cfg = CHILD_FORMS[kind];
  if (!open) return <button className="btn py-1 text-[12.5px]" onClick={() => setOpen(true)}>+ {cfg.label}</button>;
  return (
    <form className="grid gap-2 sm:grid-cols-2 bg-surface-2 rounded-xl p-3" action={(fd) => start(async () => {
      const r = await addChild(kind, table, id, Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)])));
      setMsg(r.message); if (r.ok) setOpen(false);
    })}>
      {cfg.fields.map(([k, l, t]) => (
        <label key={k} className="grid gap-1 text-[12.5px]"><span>{l}</span>
          <input id={`${kind}-${k}`} name={k} type={t ?? "text"} dir={t || /amount|url|no$/.test(k) ? "ltr" : undefined} className="field py-1.5" />
        </label>
      ))}
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn btn-primary py-1.5" disabled={pending}>حفظ</button>
        <button type="button" className="btn py-1.5" onClick={() => setOpen(false)}>إلغاء</button>
        {msg && <span className="text-xs text-bad self-center">{msg}</span>}
      </div>
    </form>
  );
}
