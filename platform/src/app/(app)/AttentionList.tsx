"use client";
import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { attentionAct } from "./actions";
import { formatHijri, formatTime } from "@/lib/format";
import { nowMs } from "@/lib/clock";

export type Item = {
  item_key: string; kind: string; title: string; detail: string | null; due_at: string | null; priority: number; risk: string | null;
  source_table: string | null; source_id: string | null; ref: string | null;
};

const KIND: Record<string, [string, string]> = {
  hearing: ["جلسة", "bg-accent-soft text-accent"], settlement_session: ["صلح", "bg-ok-soft text-ok"],
  objection_deadline: ["اعتراض", "bg-warn-soft text-warn"], judgment_objection: ["اعتراض على حكم", "bg-warn-soft text-warn"],
  contract_end: ["عقد", "bg-surface-2 text-fg"], obligation_due: ["التزام مالي", "bg-warn-soft text-warn"],
  task: ["مهمة", "bg-surface-2 text-fg"], next_action: ["إجراء قادم", "bg-accent-soft text-accent"], stale: ["متابعة", "bg-surface-2 text-muted"],
  inbox: ["وارد", "bg-accent-soft text-accent"], finding: ["الفريق الإلكتروني", "bg-surface-2 text-muted"],
};

function when(due: string | null) {
  if (!due) return "";
  const d = new Date(due);
  const days = Math.floor((d.getTime() - nowMs()) / 86_400_000);
  const label = d.getTime() < nowMs() ? "متأخر" : days === 0 ? "اليوم" : days === 1 ? "غدًا" : `بعد ${days} يومًا`;
  const hasTime = d.getUTCHours() !== 21 || d.getUTCMinutes() !== 0; // بداية اليوم بتوقيت الرياض = 21:00 UTC
  return `${label} · ${formatHijri(d)}${hasTime ? ` · ${formatTime(d)}` : ""}`;
}

export function AttentionList({ items }: { items: Item[] }) {
  const [pending, start] = useTransition();
  const [list, remove] = useOptimistic(items, (cur, key: string) => cur.filter((i) => i.item_key !== key));
  const act = (key: string, action: "done" | "snoozed", hours?: number) =>
    start(async () => { remove(key); await attentionAct(key, action, hours); });

  if (list.length === 0) {
    return (
      <div className="card p-8 text-center grid gap-2">
        <p className="text-lg font-semibold text-ok">لا شيء يحتاج تدخلك الآن.</p>
        <p className="text-sm text-muted">يراقب الفريق الإلكتروني المواعيد والمبالغ والملفات، وسيظهر هنا أي بند يحتاج قرارك.</p>
      </div>
    );
  }
  return (
    <ul className="card divide-y divide-line" aria-busy={pending}>
      {list.map((i) => {
        const [label, cls] = KIND[i.kind] ?? [i.kind, "bg-surface-2"];
        const href = i.source_table && i.source_id ? `/r/${i.source_table === "intake_items" ? "inbox" : i.source_table}/${i.source_id}`.replace("/r/inbox/", "/inbox/") : null;
        const overdue = i.due_at && new Date(i.due_at).getTime() < nowMs();
        return (
          <li key={i.item_key} className="flex gap-3 p-3.5 items-start">
            <span className={`mt-1 size-2.5 shrink-0 rounded-full ${i.priority >= 70 ? "bg-bad" : i.priority >= 45 ? "bg-warn" : "bg-line"}`} aria-hidden />
            <div className="min-w-0 flex-1 grid gap-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${cls}`}>{label}</span>
                {href ? <Link href={href} className="font-semibold text-[14px] hover:text-accent">{i.title}</Link> : <span className="font-semibold text-[14px]">{i.title}</span>}
              </div>
              {(i.detail || i.ref) && <p className="text-[12.5px] text-muted truncate">{[i.detail, i.ref].filter(Boolean).join(" · ")}</p>}
              {i.due_at && <p className={`text-[12px] num ${overdue ? "text-bad font-semibold" : "text-muted"}`}>{when(i.due_at)}</p>}
            </div>
            <div className="flex gap-1 shrink-0">
              {href && <Link href={href} className="btn py-1 px-2.5 text-[12.5px]">فتح</Link>}
              <button className="btn py-1 px-2.5 text-[12.5px]" onClick={() => act(i.item_key, "snoozed", 24)} title="تأجيل يومًا">تأجيل</button>
              <button className="btn py-1 px-2.5 text-[12.5px] text-ok" onClick={() => act(i.item_key, "done")} title="لن يظهر مجددًا ما لم يتغير الملف">تم</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
