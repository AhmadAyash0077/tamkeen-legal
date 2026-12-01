import Link from "next/link";
import { notFound } from "next/navigation";
import { TYPE_LABEL, type IntakeType } from "@/lib/intake/classify";
import type { Match, Proposal } from "@/lib/intake/proposal";
import { requireSession } from "@/lib/session";
import { Review } from "./Review";

export const metadata = { title: "مراجعة الوارد" };

export default async function InboxItem({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb } = await requireSession();
  const { data: item } = await sb.from("intake_items").select("*").eq("id", id).maybeSingle();
  if (!item) notFound();
  let fileUrl: string | null = null;
  if (item.document_id) {
    const { data: v } = await sb.from("document_versions").select("storage_path").eq("document_id", item.document_id).order("version_no", { ascending: false }).limit(1).maybeSingle();
    if (v) {
      const signed = await sb.storage.from("documents").createSignedUrl(v.storage_path, 300); // رابط مؤقت 5 دقائق
      fileUrl = signed.data?.signedUrl ?? null;
      await sb.rpc("log_access", { p_action: "view", p_table: "documents", p_id: item.document_id });
    }
  }
  const p = item.proposal as Proposal;
  return (
    <div className="grid gap-4 max-w-[1180px]">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/inbox" className="text-sm text-muted">الوارد</Link><span className="text-muted">/</span>
        <h1 className="text-lg font-semibold">{TYPE_LABEL[(item.detected_type ?? "unknown") as IntakeType]}</h1>
        <span className="text-xs text-muted num" dir="ltr">{item.ref}</span>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr] items-start">
        <section className="card p-4 grid gap-3 min-w-0">
          <h2 className="text-sm font-semibold">المصدر</h2>
          {item.file_name && <p className="text-sm">{item.file_name} {fileUrl && <a href={fileUrl} target="_blank" rel="noreferrer" className="text-accent">· معاينة الأصل</a>}</p>}
          {item.raw_text
            ? <pre className="whitespace-pre-wrap text-[13px] leading-7 bg-surface-2 rounded-xl p-3 max-h-[60vh] overflow-auto font-sans">{item.raw_text}</pre>
            : <p className="text-sm text-warn">لم يُستخرج نص من الملف. أدخل البيانات يدويًا أو غيّر النوع.</p>}
        </section>
        <Review id={item.id} status={item.status} type={(item.detected_type ?? "unknown") as IntakeType} confidence={Number(item.confidence ?? 0)}
          proposal={p} matches={(item.matches ?? []) as Match[]} result={item.result_table ? { table: item.result_table, id: item.result_id } : null} />
      </div>
    </div>
  );
}
