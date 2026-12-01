import Link from "next/link";
import { notFound } from "next/navigation";
import { fieldsOf, isTable, TABLES, type Field, type TableKey } from "@/lib/fields";
import { formatDual, formatHijri, formatMoney, formatTime } from "@/lib/format";
import { MODULE_BY_TABLE, STATUS_LABEL } from "@/lib/modules";
import { requireSession } from "@/lib/session";
import { ChildForm, EditableField, RecordActions } from "./RecordClient";

type Row = Record<string, unknown>;

function show(f: Field, v: unknown): string {
  if (v === null || v === undefined || v === "") return "";
  switch (f.type) {
    case "money": return formatMoney(String(v));
    case "date": return formatDual(String(v));
    case "datetime": return `${formatHijri(String(v))} · ${formatTime(String(v))}`;
    case "boolean": return v ? "نعم" : "لا";
    case "select": return f.options?.find(([k]) => k === v)?.[1] ?? String(v);
    default: return String(v);
  }
}

function Section({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="card p-4 grid gap-3 min-w-0">
      <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm font-semibold flex-1">{title}</h2>{actions}</div>
      {children}
    </section>
  );
}

function Rows({ rows, empty }: { rows: { key: string; cells: React.ReactNode[]; href?: string }[]; empty: string }) {
  if (!rows.length) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line text-[13px]">
      {rows.map((r) => (
        <li key={r.key} className="py-2 flex flex-wrap gap-x-3 gap-y-0.5 items-baseline">
          {r.cells.map((c, i) => <span key={i} className={i === 0 ? "font-semibold" : "text-muted"}>{i === 0 && r.href ? <Link href={r.href} className="text-accent">{c}</Link> : c}</span>)}
        </li>
      ))}
    </ul>
  );
}

export default async function RecordPage({ params }: { params: Promise<{ table: string; id: string }> }) {
  const { table, id } = await params;
  if (!isTable(table) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { sb, can } = await requireSession();
  const { data: row } = await sb.from(table).select("*").eq("id", id).maybeSingle();
  if (!row) notFound();
  const r = row as Row;
  const mod = MODULE_BY_TABLE[table] ?? table;
  await sb.rpc("log_access", { p_action: "view", p_table: table, p_id: id });

  const q = <T,>(p: PromiseLike<{ data: T | null }>) => Promise.resolve(p).then((x) => x.data ?? ([] as unknown as T));
  const [fav, docs, findings, tasks, history] = await Promise.all([
    q(sb.from("favorites").select("entity_id").eq("entity_table", table).eq("entity_id", id)),
    q(sb.from("document_links").select("document_id, documents(id, ref, title, created_at)").eq("entity_table", table).eq("entity_id", id)),
    q(sb.from("assistant_findings").select("id, title, suggestion, severity, assistant").eq("source_id", id).is("resolved_at", null).is("dismissed_at", null)),
    q(sb.from("tasks").select("id, ref, title, due_at, status").eq("entity_table", table).eq("entity_id", id).is("deleted_at", null)),
    can("audit") ? q(sb.from("audit_log").select("id, at, actor_email, action").eq("table_name", table).eq("row_id", id).order("id", { ascending: false }).limit(15)) : Promise.resolve([]),
  ]) as unknown as [unknown[], { document_id: string; documents: { id: string; ref: string; title: string; created_at: string } | null }[],
    { id: string; title: string; suggestion: string | null; severity: string; assistant: string }[],
    { id: string; ref: string; title: string; due_at: string | null; status: string }[], { id: number; at: string; actor_email: string | null; action: string }[]];

  // الأقسام المرتبطة حسب نوع الملف
  const claimId = (r.claim_id as string | null) ?? (table === "financial_claims" ? id : null);
  const [balance, payments] = claimId ? await Promise.all([
    sb.from("claim_balances").select("*").eq("claim_id", claimId).maybeSingle().then((x) => x.data),
    q(sb.from("payments").select("id, amount, paid_on, method, reference_no").eq("claim_id", claimId).order("paid_on", { ascending: false })),
  ]) as [Row | null, Row[]] : [null, [] as Row[]];

  const extra: Record<string, Row[]> = {};
  if (table === "cases") {
    const [parties, hearings, judgments, events, executions] = await Promise.all([
      q(sb.from("case_parties").select("role, parties(id, name_ar)").eq("case_id", id)),
      q(sb.from("hearings").select("id, starts_at, location, outcome, meeting_url").eq("case_id", id).order("starts_at", { ascending: false })),
      q(sb.from("judgments").select("id, judgment_date, level, amount_awarded, objection_deadline, summary").eq("case_id", id).order("judgment_date", { ascending: false })),
      q(sb.from("case_events").select("id, occurred_at, title, details, event_type").eq("case_id", id).order("occurred_at", { ascending: false })),
      q(sb.from("executions").select("id, ref, request_no, status").eq("case_id", id).is("deleted_at", null)),
    ]);
    Object.assign(extra, { parties, hearings, judgments, events, executions });
  }
  if (table === "executions" && r.case_id) extra.case = [await sb.from("cases").select("id, ref, subject").eq("id", r.case_id as string).maybeSingle().then((x) => x.data as Row)].filter(Boolean);
  if (table === "settlements") extra.converted = await q(sb.from("cases").select("id, ref, subject").eq("source_settlement_id", id));
  if (table === "contracts") extra.obligations = await q(sb.from("contract_obligations").select("id, description, due_date, amount, status, kind").eq("contract_id", id).order("due_date"));
  if (table === "investigations") extra.statements = await q(sb.from("investigation_statements").select("id, witness_name, statement, given_at").eq("investigation_id", id).order("given_at"));
  if (table === "wholesale_profiles") {
    const pid = r.party_id as string;
    const [party, instruments, cases] = await Promise.all([
      sb.from("parties").select("id, name_ar, cr_number").eq("id", pid).maybeSingle().then((x) => x.data),
      q(sb.from("instruments").select("id, ref, kind, instrument_no, amount, expiry_date").eq("party_id", pid).is("deleted_at", null)),
      q(sb.from("case_parties").select("cases(id, ref, subject, status)").eq("party_id", pid)),
    ]);
    Object.assign(extra, { party: party ? [party as Row] : [], instruments, partyCases: cases });
  }
  if (table === "parties") {
    const [cases, wholesale, instruments, contracts] = await Promise.all([
      q(sb.from("case_parties").select("role, cases(id, ref, subject, status)").eq("party_id", id)),
      q(sb.from("wholesale_profiles").select("id, ref, client_no").eq("party_id", id).is("deleted_at", null)),
      q(sb.from("instruments").select("id, ref, kind, instrument_no, amount").eq("party_id", id).is("deleted_at", null)),
      q(sb.from("contracts").select("id, ref, title, status").eq("counterparty_id", id).is("deleted_at", null)),
    ]);
    Object.assign(extra, { partyCases: cases, wholesale, instruments, contracts });
  }

  const t = TABLES[table as TableKey];
  const title = String(r[t.titleKey] ?? r.ref ?? "");
  const fields = fieldsOf(table as TableKey);
  const canEdit = can(mod, "edit");
  const convert = table === "settlements" && r.status !== "converted" ? "settlement_to_case" : table === "cases" && claimId ? "case_to_execution" : undefined;
  const pRows = (rows: Row[], f: (x: Row) => React.ReactNode[], href?: (x: Row) => string | undefined) =>
    rows.map((x, i) => ({ key: String(x.id ?? i), cells: f(x), href: href?.(x) }));

  return (
    <div className="grid gap-4 max-w-[1240px]">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <span>{t.label}</span><span dir="ltr" className="num">{String(r.ref ?? "")}</span>
          {r.status ? <span className="rounded-full bg-surface-2 px-2 py-0.5 text-fg">{STATUS_LABEL[String(r.status)] ?? String(r.status)}</span> : null}
          {Number(r.confidentiality) > 1 && <span className="rounded-full bg-bad-soft text-bad px-2 py-0.5">{Number(r.confidentiality) === 3 ? "سري للغاية" : "سري"}</span>}
          {r.deleted_at ? <span className="rounded-full bg-warn-soft text-warn px-2 py-0.5">في سلة المحذوفات</span> : null}
        </div>
        <h1 className="text-xl font-semibold">{title || t.label}</h1>
        <RecordActions table={table} id={id} favorite={fav.length > 0} deleted={!!r.deleted_at} canDelete={can(mod, "delete")} convert={canEdit ? convert : undefined} />
      </div>

      {findings.length > 0 && (
        <div className="card p-3 bg-warn-soft border-warn/30 grid gap-1 text-[13px]">
          {findings.map((f) => <p key={f.id}><b>{f.title}</b>{f.suggestion ? ` · ${f.suggestion}` : ""}</p>)}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr] items-start">
        <div className="grid gap-4 min-w-0">
          <Section title="البيانات الأساسية">
            <dl className="grid gap-x-6 gap-y-1 sm:grid-cols-2 text-[13.5px]">
              {fields.map((f) => (
                <div key={f.key} className="grid gap-0.5 py-1 border-b border-line/60">
                  <dt className="text-[12px] text-muted">{f.label}</dt>
                  <dd>{canEdit && !r.deleted_at
                    ? <EditableField table={table} id={id} field={f} value={r[f.key] === null || r[f.key] === undefined ? null : String(r[f.key])} display={show(f, r[f.key])} />
                    : show(f, r[f.key]) || "—"}</dd>
                </div>
              ))}
            </dl>
          </Section>

          {table === "cases" && (
            <>
              <Section title="الجلسات" actions={canEdit && <ChildForm kind="hearing" table={table} id={id} />}>
                <Rows empty="لا توجد جلسات." rows={pRows(extra.hearings, (h) => [`${formatHijri(String(h.starts_at))} · ${formatTime(String(h.starts_at))}`, String(h.location ?? ""), String(h.outcome ?? "")])} />
              </Section>
              <Section title="الأحكام" actions={canEdit && <ChildForm kind="judgment" table={table} id={id} />}>
                <Rows empty="لا توجد أحكام." rows={pRows(extra.judgments, (j) => [formatDual(String(j.judgment_date)), j.amount_awarded ? formatMoney(String(j.amount_awarded)) : "", j.objection_deadline ? `آخر موعد اعتراض ${formatDual(String(j.objection_deadline))}` : "", String(j.summary ?? "")])} />
              </Section>
              <Section title="الخط الزمني" actions={canEdit && <ChildForm kind="event" table={table} id={id} />}>
                <ol className="relative border-s border-line ms-2 grid gap-3 text-[13px]">
                  {extra.events.map((e) => (
                    <li key={String(e.id)} className="ms-4">
                      <span className="absolute -start-1.5 mt-1.5 size-3 rounded-full bg-accent" aria-hidden />
                      <div className="font-semibold">{String(e.title)}</div>
                      <div className="text-muted">{formatDual(String(e.occurred_at))}{e.details ? ` · ${String(e.details)}` : ""}</div>
                    </li>
                  ))}
                </ol>
              </Section>
            </>
          )}
          {table === "contracts" && (
            <Section title="الالتزامات والدفعات" actions={canEdit && <ChildForm kind="obligation" table={table} id={id} />}>
              <Rows empty="لا توجد التزامات مسجلة." rows={pRows(extra.obligations, (o) => [String(o.description), o.due_date ? formatDual(String(o.due_date)) : "", o.amount ? formatMoney(String(o.amount)) : "", String(o.status)])} />
            </Section>
          )}
          {table === "investigations" && (
            <Section title="أقوال الشهود" actions={canEdit && <ChildForm kind="statement" table={table} id={id} />}>
              <Rows empty="لا توجد أقوال." rows={pRows(extra.statements, (s) => [String(s.witness_name), String(s.statement)])} />
            </Section>
          )}
        </div>

        <div className="grid gap-4 min-w-0">
          {["cases", "executions", "settlements", "financial_claims"].includes(table) && (
            <Section title="المبالغ" actions={canEdit && (claimId ? <ChildForm kind="payment" table={table} id={id} /> : table !== "financial_claims" && <ChildForm kind="claim" table={table} id={id} />)}>
              {balance ? (
                <>
                  <dl className="grid grid-cols-2 gap-2 text-[13px]">
                    {[["المطالبة", balance.claimed_amount], ["المحكوم به", balance.awarded_amount], ["المحصّل", balance.collected_amount], ["المتبقي", balance.remaining_amount]].map(([l, v]) => (
                      <div key={String(l)} className="rounded-lg bg-surface-2 p-2"><dt className="text-muted text-xs">{String(l)}</dt><dd className="font-semibold num">{v === null ? "—" : formatMoney(String(v))}</dd></div>
                    ))}
                  </dl>
                  <p className="text-[12px] text-muted">مطالبة واحدة <Link className="text-accent" href={`/r/financial_claims/${claimId}`} dir="ltr">{String(balance.ref)}</Link> تشترك فيها كل المعاملات المرتبطة، فلا يتكرر المبلغ.</p>
                  <Rows empty="لا توجد دفعات." rows={pRows(payments, (p) => [formatMoney(String(p.amount)), formatDual(String(p.paid_on)), String(p.method ?? ""), String(p.reference_no ?? "")])} />
                </>
              ) : <p className="text-[13px] text-muted">لا توجد مطالبة مالية مرتبطة.</p>}
            </Section>
          )}

          {table === "cases" && (
            <Section title="المعاملات المرتبطة">
              <Rows empty="لا توجد أطراف أو طلبات تنفيذ مرتبطة." rows={[
                ...pRows(extra.parties, (p) => [String((p.parties as Row | null)?.name_ar ?? ""), String(p.role)], (p) => `/r/parties/${(p.parties as Row | null)?.id}`),
                ...pRows(extra.executions, (x) => [`طلب تنفيذ ${String(x.request_no ?? x.ref)}`, STATUS_LABEL[String(x.status)] ?? String(x.status)], (x) => `/r/executions/${x.id}`),
              ]} />
            </Section>
          )}
          {table === "executions" && extra.case?.length > 0 && (
            <Section title="القضية"><Rows empty="" rows={pRows(extra.case, (c) => [String(c.subject), String(c.ref)], (c) => `/r/cases/${c.id}`)} /></Section>
          )}
          {table === "settlements" && (
            <Section title="التحويل"><Rows empty="لم يُحوَّل إلى قضية." rows={pRows(extra.converted, (c) => [String(c.subject), String(c.ref)], (c) => `/r/cases/${c.id}`)} /></Section>
          )}
          {(table === "wholesale_profiles" || table === "parties") && (
            <Section title="الملف الموحد للطرف">
              <Rows empty="لا توجد معاملات مرتبطة." rows={[
                ...pRows(extra.party ?? [], (p) => [String(p.name_ar), String(p.cr_number ?? "")], (p) => `/r/parties/${p.id}`),
                ...pRows(extra.wholesale ?? [], (w) => [`ملف جملة ${String(w.client_no ?? w.ref)}`], (w) => `/r/wholesale_profiles/${w.id}`),
                ...pRows(extra.instruments ?? [], (i) => [`${String(i.kind)} ${String(i.instrument_no)}`, formatMoney(String(i.amount))], (i) => `/r/instruments/${i.id}`),
                ...pRows(extra.contracts ?? [], (c) => [`عقد: ${String(c.title)}`, STATUS_LABEL[String(c.status)] ?? ""], (c) => `/r/contracts/${c.id}`),
                ...pRows((extra.partyCases ?? []).map((x) => (x.cases as Row) ?? {}).filter((c) => c.id), (c) => [`قضية: ${String(c.subject)}`, String(c.ref)], (c) => `/r/cases/${c.id}`),
              ]} />
            </Section>
          )}

          <Section title="المستندات">
            <Rows empty="لا توجد مستندات مرفقة. اسحب ملفًا إلى الصفحة لإضافته." rows={docs.filter((d) => d.documents).map((d) => ({ key: d.document_id, cells: [d.documents!.title, formatDual(d.documents!.created_at)], href: `/r/documents/${d.document_id}` }))} />
          </Section>
          <Section title="المهام" actions={<ChildForm kind="task" table={table} id={id} />}>
            <Rows empty="لا توجد مهام." rows={tasks.map((x) => ({ key: x.id, cells: [x.title, x.due_at ? formatHijri(x.due_at) : "", STATUS_LABEL[x.status] ?? x.status], href: `/r/tasks/${x.id}` }))} />
          </Section>
          {history.length > 0 && (
            <Section title="سجل التعديلات">
              <Rows empty="" rows={history.map((h) => ({ key: String(h.id), cells: [({ INSERT: "إنشاء", UPDATE: "تعديل", SOFT_DELETE: "حذف", RESTORE: "استعادة", DELETE: "حذف" } as Record<string, string>)[h.action] ?? h.action, `${formatDual(h.at)} ${formatTime(h.at)}`, h.actor_email ?? "النظام"] }))} />
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
