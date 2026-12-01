-- «ماذا يحتاج اهتمامي اليوم؟»، المحرك المالي، البحث الشامل، التراجع عن آخر تعديل

-- ───────── نتائج الفريق الإلكتروني (تُعرَّف هنا لأن قائمة اليوم تقرأ منها) ─────────
create table app.assistants (
  key text primary key,
  name_ar text not null,
  description text not null,
  engine text not null check (engine in ('rules','retrieval','ai')),
  is_enabled boolean not null default true,
  last_run_at timestamptz,
  last_ok boolean,
  last_error text,
  last_duration_ms int,
  open_findings int not null default 0
);
alter table app.assistants enable row level security;
create policy read_assistants on app.assistants for select to authenticated using (app.can('assistants', 'view'));
create policy edit_assistants on app.assistants for update to authenticated using (app.can('assistants', 'edit')) with check (app.can('assistants', 'edit'));
grant select, update (is_enabled) on app.assistants to authenticated;

create table app.assistant_findings (
  id uuid primary key default gen_random_uuid(),
  assistant text not null references app.assistants(key),
  code text not null,
  fingerprint text not null unique,          -- يمنع تكرار التنبيه نفسه
  severity text not null check (severity in ('high','medium','low')),
  title text not null,
  detail text,
  suggestion text,
  source_table text, source_id uuid, record_ref text,
  module text not null references app.modules(key),
  branch_id uuid, confidentiality smallint not null default 1, assigned_to uuid, created_by uuid,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  resolved_at timestamptz,
  dismissed_at timestamptz,
  dismissed_by uuid
);
create index findings_open_idx on app.assistant_findings (severity) where resolved_at is null and dismissed_at is null;
alter table app.assistant_findings enable row level security;
create policy findings_select on app.assistant_findings for select to authenticated
  using (app.can('assistants', 'view') and app.can_on(module, 'view', branch_id, confidentiality, assigned_to, created_by));
create policy findings_dismiss on app.assistant_findings for update to authenticated
  using (app.can('assistants', 'edit')) with check (app.can('assistants', 'edit'));
grant select, update (dismissed_at, dismissed_by) on app.assistant_findings to authenticated;

-- ───────── قائمة اليوم ─────────
create table app.attention_state (
  user_id uuid not null default auth.uid() references app.profiles(id) on delete cascade,
  item_key text not null,
  state text not null check (state in ('done','snoozed')),
  until timestamptz,
  source_version timestamptz,
  note text,
  updated_at timestamptz not null default now(),
  primary key (user_id, item_key)
);
alter table app.attention_state enable row level security;
create policy own_attention on app.attention_state for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update, delete on app.attention_state to authenticated;

create or replace function app.urgency(p_due timestamptz) returns int
language sql stable set search_path = '' as $$
  select case
    when p_due is null then 0
    when p_due < now() then 40
    when p_due < now() + interval '1 day' then 35
    when p_due < now() + interval '3 days' then 25
    when p_due < now() + interval '7 days' then 15
    else 5 end
$$;

create or replace function app.risk_bonus(p_risk text) returns int
language sql immutable set search_path = '' as $$
  select case p_risk when 'high' then 15 when 'medium' then 5 else 0 end
$$;

-- كل ما قد يحتاج تدخل المسؤول، بمفتاح ثابت لكل بند. تعمل بصلاحيات المستخدم (RLS).
create or replace function app.attention_items() returns table(
  item_key text, kind text, title text, detail text, due_at timestamptz, priority int, risk text,
  source_table text, source_id uuid, ref text, source_version timestamptz)
language sql stable security invoker set search_path = '' as $$
  -- الجلسات خلال 7 أيام
  select 'cal:' || e.source_table || ':' || e.source_id || ':' || e.kind || ':' || e.starts_at::date,
         e.kind, e.title, null::text, e.starts_at, 60 + app.urgency(e.starts_at), null::text,
         e.source_table, e.source_id, e.record_ref, e.updated_at
  from app.calendar_events e
  where e.kind in ('hearing','settlement_session') and e.starts_at >= date_trunc('day', now()) and e.starts_at < now() + interval '7 days'
  union all
  -- مواعيد الاعتراض خلال 14 يومًا (والمتأخرة حتى 30 يومًا)
  select 'cal:' || e.source_table || ':' || e.source_id || ':' || e.kind,
         e.kind, e.title, null, e.starts_at, 70 + app.urgency(e.starts_at), 'high',
         e.source_table, e.source_id, e.record_ref, e.updated_at
  from app.calendar_events e
  where e.kind in ('objection_deadline','judgment_objection') and e.starts_at < now() + interval '14 days' and e.starts_at > now() - interval '30 days'
  union all
  -- العقود: يظهر البند عند كل عتبة تنبيه (90/60/30/7) مرة واحدة
  select 'contract_end:' || c.id || ':' || t.bucket, 'contract_end', 'اقتراب انتهاء عقد: ' || c.title,
         'متبقٍ ' || (c.end_date - current_date) || ' يومًا' || case when c.auto_renew then ' · تجديد تلقائي' else '' end,
         app.day_start(c.end_date), 40 + app.urgency(app.day_start(c.end_date)), null, 'contracts', c.id, c.ref, c.updated_at
  from app.contracts c
  cross join lateral (select min(d) bucket from unnest(c.alert_days) d where d >= c.end_date - current_date) t
  where c.deleted_at is null and c.status = 'active' and c.end_date >= current_date and t.bucket is not null
  union all
  -- الالتزامات والدفعات المستحقة في العقود
  select 'obligation:' || o.id, 'obligation_due', 'التزام مستحق: ' || o.description,
         coalesce('المبلغ ' || o.amount::text || ' ريال · ', '') || c.title,
         app.day_start(o.due_date), 45 + app.urgency(app.day_start(o.due_date)), null, 'contracts', c.id, c.ref, c.updated_at
  from app.contract_obligations o join app.contracts c on c.id = o.contract_id
  where o.status = 'pending' and o.due_date < current_date + 7 and c.deleted_at is null
  union all
  -- المهام المستحقة أو المتأخرة
  select 'task:' || t.id, 'task', t.title, t.description, t.due_at,
         35 + app.urgency(t.due_at) + case t.priority when 'urgent' then 20 when 'high' then 10 else 0 end, null,
         coalesce(t.entity_table, 'tasks'), coalesce(t.entity_id, t.id), t.ref, t.updated_at
  from app.tasks t
  where t.deleted_at is null and t.status in ('open','in_progress') and t.due_at < now() + interval '2 days'
  union all
  -- الإجراء القادم في القضايا وطلبات التنفيذ
  select 'next_action:cases:' || c.id || ':' || c.next_action_due, 'next_action', coalesce(c.next_action, 'إجراء قادم') ,
         c.subject, app.day_start(c.next_action_due), 45 + app.urgency(app.day_start(c.next_action_due)) + app.risk_bonus(c.risk_level),
         c.risk_level, 'cases', c.id, c.ref, c.updated_at
  from app.cases c
  where c.deleted_at is null and c.status not in ('closed','archived') and c.next_action_due < current_date + 3
  union all
  select 'next_action:executions:' || x.id || ':' || x.next_action_due, 'next_action', coalesce(x.next_action, 'متابعة طلب تنفيذ'),
         coalesce(x.request_no, x.ref), app.day_start(x.next_action_due), 45 + app.urgency(app.day_start(x.next_action_due)), null,
         'executions', x.id, x.ref, x.updated_at
  from app.executions x
  where x.deleted_at is null and x.status in ('open','in_progress','partially_collected') and x.next_action_due < current_date + 3
  union all
  -- طلب تنفيذ نشط دون أي تحديث منذ 30 يومًا
  select 'stale:executions:' || x.id, 'stale', 'طلب تنفيذ بلا متابعة منذ ' || (current_date - x.updated_at::date) || ' يومًا',
         coalesce(x.request_no, x.ref), null, 30, null, 'executions', x.id, x.ref, x.updated_at
  from app.executions x
  where x.deleted_at is null and x.status in ('open','in_progress','partially_collected')
    and x.updated_at < now() - interval '30 days' and x.next_action_due is null
  union all
  -- الوارد بانتظار المراجعة
  select 'inbox:' || i.id, 'inbox', 'وارد بانتظار المراجعة: ' || coalesce(i.detected_type, 'غير مصنف'),
         left(coalesce(i.file_name, i.raw_text, ''), 120), null, 50, null, 'intake_items', i.id, i.ref, i.updated_at
  from app.intake_items i
  where i.deleted_at is null and i.status in ('open','proposed','needs_info')
  union all
  -- ملاحظات الفريق الإلكتروني المفتوحة
  select 'finding:' || f.fingerprint, 'finding', f.title, f.suggestion, null,
         case f.severity when 'high' then 55 when 'medium' then 32 else 15 end, f.severity,
         f.source_table, f.source_id, f.record_ref, f.first_seen
  from app.assistant_findings f
  where f.resolved_at is null and f.dismissed_at is null
$$;

-- قائمة اليوم بعد استبعاد ما أنهاه المستخدم (ما لم يتغير السجل بعدها) وما أجّله
create or replace function app.today(p_limit int default 50) returns table(
  item_key text, kind text, title text, detail text, due_at timestamptz, priority int, risk text,
  source_table text, source_id uuid, ref text, source_version timestamptz)
language sql stable security invoker set search_path = '' as $$
  select i.* from app.attention_items() i
  where not exists (
    select 1 from app.attention_state s
    where s.user_id = auth.uid() and s.item_key = i.item_key
      and ((s.state = 'done' and (i.source_version is null or s.source_version >= i.source_version))
           or (s.state = 'snoozed' and s.until > now()))
  )
  order by i.priority desc, i.due_at asc nulls last
  limit p_limit
$$;

create or replace function app.attention_act(p_key text, p_action text, p_until timestamptz default null,
  p_version timestamptz default null) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_action = 'reopen' then
    delete from app.attention_state where user_id = auth.uid() and item_key = p_key;
  elsif p_action in ('done','snoozed') then
    -- نسخة السجل تُقرأ من الخادم بدقتها الكاملة (المتصفح يفقد أجزاء الميلي ثانية)
    insert into app.attention_state (item_key, state, until, source_version)
    values (p_key, p_action, case when p_action = 'snoozed' then coalesce(p_until, now() + interval '1 day') end,
            coalesce((select i.source_version from app.attention_items() i where i.item_key = p_key limit 1), p_version))
    on conflict (user_id, item_key) do update set state = excluded.state, until = excluded.until,
      source_version = excluded.source_version, updated_at = now();
  else
    raise exception 'bad_action';
  end if;
end $$;

-- ───────── المحرك المالي ─────────
-- كل مبلغ بمصدره. الفصل بين قيمة المطالبة والحكم والتحصيل: هي فئات منفصلة لا تُجمع معًا.
create view app.finance_ledger with (security_invoker = true) as
select 'claims_for'::text category, 'financial_claims'::text source_table, c.id source_id, c.ref,
       coalesce(c.description, 'مطالبة لصالح الشركة') label, c.claimed_amount amount, c.created_at::date on_date
  from app.financial_claims c where c.deleted_at is null and c.company_side = 'creditor'
union all
select 'claims_against', 'financial_claims', c.id, c.ref, coalesce(c.description, 'مطالبة ضد الشركة'), c.claimed_amount, c.created_at::date
  from app.financial_claims c where c.deleted_at is null and c.company_side = 'debtor'
union all
select 'awarded_for', 'financial_claims', c.id, c.ref, coalesce(c.description, 'مبلغ محكوم به'), c.awarded_amount, c.updated_at::date
  from app.financial_claims c where c.deleted_at is null and c.company_side = 'creditor' and c.awarded_amount is not null
union all
select 'awarded_against', 'financial_claims', c.id, c.ref, coalesce(c.description, 'مبلغ محكوم به ضد الشركة'), c.awarded_amount, c.updated_at::date
  from app.financial_claims c where c.deleted_at is null and c.company_side = 'debtor' and c.awarded_amount is not null
union all
select case c.company_side when 'creditor' then 'collected' else 'paid_out' end, 'financial_claims', c.id, c.ref,
       coalesce(p.reference_no, 'دفعة') || coalesce(' · ' || p.method, ''), p.amount, p.paid_on
  from app.payments p join app.financial_claims c on c.id = p.claim_id where c.deleted_at is null
union all
select 'violations_total', 'violations', v.id, v.ref, v.issuer || ' · ' || v.violation_no, v.amount, coalesce(v.violation_date, v.created_at::date)
  from app.violations v where v.deleted_at is null
union all
select 'violations_paid', 'violations', v.id, v.ref, v.issuer || ' · ' || v.violation_no, v.paid_amount, coalesce(v.violation_date, v.created_at::date)
  from app.violations v where v.deleted_at is null and v.paid_amount > 0
union all
select 'violations_saved', 'violations', v.id, v.ref, v.issuer || ' · ' || v.violation_no,
       v.amount - coalesce(v.amount_after_reduction, v.amount), v.updated_at::date
  from app.violations v where v.deleted_at is null and v.objection_status in ('accepted','partially_accepted')
   and v.amount > coalesce(v.amount_after_reduction, v.amount)
union all
select 'attestation_fees', 'attestations', a.id, a.ref, coalesce(a.document_type, a.attestation_type), a.fees, coalesce(a.attested_on, a.request_date, a.created_at::date)
  from app.attestations a where a.deleted_at is null and coalesce(a.fees, 0) > 0
union all
select case e.kind when 'lawyer_fee' then 'lawyer_fees' else 'legal_expenses' end, 'legal_expenses', e.id, e.ref, e.description, e.amount, e.incurred_on
  from app.legal_expenses e where e.deleted_at is null
union all
select 'contracts_value', 'contracts', c.id, c.ref, c.title, c.value, coalesce(c.start_date, c.created_at::date)
  from app.contracts c where c.deleted_at is null and c.status = 'active' and c.value is not null
union all
select 'obligations_due', 'contracts', c.id, c.ref, o.description, o.amount, o.due_date
  from app.contract_obligations o join app.contracts c on c.id = o.contract_id
  where c.deleted_at is null and o.status = 'pending' and o.amount is not null;
grant select on app.finance_ledger to authenticated;

create or replace function app.finance_summary(p_from date default null, p_to date default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'generated_at', now(),
    'categories', coalesce((select jsonb_object_agg(category, jsonb_build_object('amount', total, 'count', n))
       from (select category, sum(amount)::numeric(15,2) total, count(*) n from app.finance_ledger
             where (p_from is null or on_date >= p_from) and (p_to is null or on_date <= p_to)
             group by category) x), '{}'),
    -- المتبقي يُحسب لكل مطالبة على حدة ثم يُجمع، ولا يُطرح إجمالي من إجمالي
    'remaining_for', (select coalesce(sum(remaining_amount), 0) from app.claim_balances where company_side = 'creditor'),
    'remaining_against', (select coalesce(sum(remaining_amount), 0) from app.claim_balances where company_side = 'debtor')
  )
$$;

-- ───────── البحث الشامل ─────────
create or replace function app.norm_ar(p text) returns text
language sql immutable set search_path = '' as $$
  select lower(translate(regexp_replace(coalesce(p, ''), '[ً-ٟـ]', '', 'g'),
                         'أإآةى٠١٢٣٤٥٦٧٨٩', 'اااهي0123456789'))
$$;

create or replace function app.search(p_q text, p_limit int default 30) returns table(
  entity_table text, entity_id uuid, ref text, title text, subtitle text, status text)
language sql stable security invoker set search_path = '' as $$
  with q as (select '%' || app.norm_ar(trim(p_q)) || '%' as pat where length(trim(coalesce(p_q, ''))) >= 2)
  select * from (
    select 'cases', c.id, c.ref, c.subject, concat_ws(' · ', c.case_number, c.court), c.status from app.cases c, q
     where c.deleted_at is null and app.norm_ar(concat_ws(' ', c.ref, c.case_number, c.subject, c.court, c.lawyer_name)) like q.pat
    union all
    select 'executions', x.id, x.ref, coalesce(x.request_no, 'طلب تنفيذ'), concat_ws(' · ', x.instrument_type, x.instrument_no, x.court), x.status from app.executions x, q
     where x.deleted_at is null and app.norm_ar(concat_ws(' ', x.ref, x.request_no, x.instrument_no, x.court)) like q.pat
    union all
    select 'settlements', s.id, s.ref, s.subject, s.request_no, s.status from app.settlements s, q
     where s.deleted_at is null and app.norm_ar(concat_ws(' ', s.ref, s.request_no, s.subject)) like q.pat
    union all
    select 'violations', v.id, v.ref, v.issuer || ' · ' || v.violation_no, v.violation_type, v.status from app.violations v, q
     where v.deleted_at is null and app.norm_ar(concat_ws(' ', v.ref, v.violation_no, v.issuer, v.objection_no, v.description)) like q.pat
    union all
    select 'contracts', c.id, c.ref, c.title, concat_ws(' · ', c.contract_type, c.contract_no), c.status from app.contracts c, q
     where c.deleted_at is null and app.norm_ar(concat_ws(' ', c.ref, c.title, c.contract_no, c.project)) like q.pat
    union all
    select 'parties', p.id, p.ref, p.name_ar, concat_ws(' · ', p.cr_number, case when p.national_id_last4 is not null then '••••' || p.national_id_last4 end), p.status from app.parties p, q
     where p.deleted_at is null and app.norm_ar(concat_ws(' ', p.ref, p.name_ar, p.name_en, p.cr_number, p.phone)) like q.pat
    union all
    select 'wholesale_profiles', w.id, w.ref, p.name_ar, w.client_no, w.status from app.wholesale_profiles w join app.parties p on p.id = w.party_id, q
     where w.deleted_at is null and app.norm_ar(concat_ws(' ', w.ref, w.client_no, p.name_ar, p.cr_number)) like q.pat
    union all
    select 'attestations', a.id, a.ref, coalesce(a.document_type, a.attestation_type), a.request_no, a.status from app.attestations a, q
     where a.deleted_at is null and app.norm_ar(concat_ws(' ', a.ref, a.request_no, a.document_type, a.facility)) like q.pat
    union all
    select 'instruments', i.id, i.ref, i.instrument_no, i.kind, i.status from app.instruments i, q
     where i.deleted_at is null and app.norm_ar(concat_ws(' ', i.ref, i.instrument_no, i.bank)) like q.pat
    union all
    select 'investigations', v.id, v.ref, v.violation_type, v.employee_name, v.status from app.investigations v, q
     where v.deleted_at is null and app.norm_ar(concat_ws(' ', v.ref, v.employee_name, v.employee_no, v.violation_type)) like q.pat
    union all
    select 'documents', d.id, d.ref, d.title, d.category, d.status from app.documents d, q
     where d.deleted_at is null and app.norm_ar(concat_ws(' ', d.ref, d.title, d.folder, d.category)) like q.pat
    union all
    select 'tasks', t.id, t.ref, t.title, t.description, t.status from app.tasks t, q
     where t.deleted_at is null and app.norm_ar(concat_ws(' ', t.ref, t.title)) like q.pat
  ) r limit p_limit
$$;

-- ───────── التراجع عن آخر تعديل ─────────
-- يعيد السجل إلى حالته قبل آخر تعديل، بشرط أن يكون التعديل من المستخدم نفسه خلال 24 ساعة ولم يعدّله غيره بعده.
create or replace function app.undo_last_change(p_table text, p_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_module text; a app.audit_log; v_cols text; r record;
begin
  select module into v_module from app.record_tables where table_name = p_table;
  if v_module is null then raise exception 'unknown_table'; end if;
  execute format('select branch_id, confidentiality, assigned_to, created_by from app.%I where id = $1', p_table) into r using p_id;
  if r is null or not app.can_on(v_module, 'edit', r.branch_id, r.confidentiality, r.assigned_to, r.created_by) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into a from app.audit_log where table_name = p_table and row_id = p_id order by id desc limit 1;
  if a.id is null or a.action not in ('UPDATE','SOFT_DELETE','RESTORE') then raise exception 'nothing_to_undo'; end if;
  if a.actor is distinct from auth.uid() then raise exception 'changed_by_other'; end if;
  if a.at < now() - interval '24 hours' then raise exception 'too_old'; end if;
  select string_agg(format('%I', column_name), ', ') into v_cols
  from information_schema.columns
  where table_schema = 'app' and table_name = p_table
    and column_name not in ('id','ref','created_at','created_by','updated_at','updated_by','national_id_enc','national_id_hash');
  execute format('update app.%1$I set (%2$s) = (select %2$s from jsonb_populate_record(null::app.%1$I, $1)) where id = $2',
                 p_table, v_cols) using a.old_data, p_id;
  return a.action;
end $$;
