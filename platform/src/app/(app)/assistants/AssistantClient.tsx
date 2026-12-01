"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { dismissFinding, runAssistants } from "../actions";

export function RunButton({ keyName, label, small }: { keyName?: string; label: string; small?: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <span className="inline-flex items-center gap-2">
      <button className={`btn ${small ? "py-1 px-2.5 text-[12px]" : "btn-primary"}`} disabled={pending}
        onClick={() => start(async () => {
          const r = await runAssistants(keyName);
          if (!r.ok) setMsg(r.message);
          else { const fails = Object.values(r.data ?? {}).filter((v) => v !== "ok").length; setMsg(fails ? `${fails} محرك متعطل` : "تم"); router.refresh(); }
        })}>{pending ? "…" : label}</button>
      {msg && <span className="text-[12px] text-muted">{msg}</span>}
    </span>
  );
}

export function DismissButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button className="text-[11.5px] text-muted hover:text-fg" disabled={pending} title="تجاهل هذه الملاحظة"
      onClick={() => start(async () => { await dismissFinding(id); router.refresh(); })}>تجاهل</button>
  );
}
