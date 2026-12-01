-- التقويم الموحد المتولد آليًا، والخط الزمني للقضية، وأرصدة المطالبات، وتحويل المعاملات دون إعادة إدخال

-- ───────── أرصدة المطالبات (المحصل والمتبقي يُحسبان ولا يُخزنان) ─────────
create view app.claim_balances with (security_invoker = true) as
select c.id as claim_id, c.ref, c.company_side, c.claimed_amount, c.awarded_amount,
       coalesce(sum(p.amount), 0)::numeric(15,2) as collected_amount,
       greatest(coalesce(c.awarded_amount, c.claimed_amount) - coalesce(sum(p.amount), 0), 0)::numeric(15,2) as remaining_amount
from app.financial_claims c
left join app.payments p on p.claim_id = c.id
where c.deleted_at is null
group by c.id;
grant select on app.claim_balances to authenticated;

-- ───────── التقويم ─────────
create table app.calendar_events (
  id uuid primary key default gen_random_uuid(),
  source_table text not null,
  source_id uuid not null,
  kind text not null,   -- hearing, settlement_session, objection_deadline, contract_end, contract_due, investigation, task, judgment_objection
  title text not null,
  starts_at timestamptz not null,
  all_day boolean not null default false,
  module text not null references app.modules(key),
  branch_id uuid, confidentiality smallint not null default 1, assigned_to uuid, created_by uuid,
  record_ref text,
  updated_at timestamptz not null default now(),
  unique (source_table, source_id, kind)
);
create index calendar_events_starts_idx on app.calendar_events (starts_at);
alter table app.calendar_events enable row level security;
alter table app.calendar_events force row level security;
create policy cal_select on app.calendar_events for select to authenticated
  using (app.can_on(module, 'view', branch_id, confidentiality, assigned_to, created_by)
         and app.can_on('calendar', 'view', branch_id, confidentiality, assigned_to, created_by));
grant select on app.calendar_events to authenticated;

create or replace function app.cal_upsert(p_table text, p_id uuid, p_kind text, p_title text, p_at timestamptz,
  p_all_day boolean, p_module text, p_branch uuid, p_conf smallint, p_assigned uuid, p_creator uuid, p_ref text,
  p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_at is null or not p_active then
    delete from app.calendar_events where source_table = p_table and source_id = p_id and kind = p_kind;
    return;
  end if;
  insert into app.calendar_events (source_table, source_id, kind, title, starts_at, all_day, module, branch_id,
    confidentiality, assigned_to, created_by, record_ref)
  values (p_table, p_id, p_kind, p_title, p_at, p_all_day, p_module, p_branch, p_conf, p_assigned, p_creator, p_ref)
  on conflict (source_table, source_id, kind) do update set title = excluded.title, starts_at = excluded.starts_at,
    all_day = excluded.all_day, branch_id = excluded.branch_id, confidentiality = excluded.confidentiality,
    assigned_to = excluded.assigned_to, record_ref = excluded.record_ref, updated_at = now();
end $$;

create or replace function app.day_start(d date) returns timestamptz
language sql immutable set search_path = '' as $$ select (d::timestamp at time zone 'Asia/Riyadh') $$;

-- جداول السجلات الرئيسية
create or replace function app.tg_calendar_record() returns trigger
language plpgsql security definer set search_path = '' as $$
declare live boolean := new.deleted_at is null;
begin
  case tg_table_name
  when 'settlements' then
    perform app.cal_upsert('settlements', new.id, 'settlement_session', 'جلسة تراضٍ: ' || new.subject, new.session_at, false,
      'settlements', new.branch_id, new.confidentiality, new.assigned_to, new.created_by, new.ref, live);
  when 'violations' then
    perform app.cal_upsert('violations', new.id, 'objection_deadline', 'آخر موعد اعتراض: مخالفة ' || new.violation_no,
      app.day_start(new.objection_deadline), true, 'violations', new.branch_id, new.confidentiality, new.assigned_to,
      new.created_by, new.ref, live and new.objection_status = 'none' and new.payment_status <> 'paid');
  when 'contracts' then
    perform app.cal_upsert('contracts', new.id, 'contract_end', 'انتهاء عقد: ' || new.title, app.day_start(new.end_date), true,
      'contracts', new.branch_id, new.confidentiality, new.assigned_to, new.created_by, new.ref,
      live and new.status not in ('terminated','renewed'));
  when 'investigations' then
    perform app.cal_upsert('investigations', new.id, 'investigation', 'جلسة تحقيق', app.day_start(new.investigation_date), true,
      'investigations', new.branch_id, new.confidentiality, new.assigned_to, new.created_by, new.ref, live and new.status <> 'closed');
  when 'tasks' then
    perform app.cal_upsert('tasks', new.id, 'task', new.title, new.due_at, false,
      'tasks', new.branch_id, new.confidentiality, new.assigned_to, new.created_by, new.ref, live and new.status in ('open','in_progress'));
  when 'cases' then
    -- تحديث نسخة الفرع والسرية في مواعيد القضية عند تعديلها
    update app.calendar_events e set branch_id = new.branch_id, confidentiality = new.confidentiality,
      assigned_to = new.assigned_to, record_ref = new.ref
    where e.module = 'cases' and e.source_id in (select id from app.hearings where case_id = new.id
                                                   union select id from app.judgments where case_id = new.id);
    if not live then
      delete from app.calendar_events e where e.module = 'cases' and e.source_id in
        (select id from app.hearings where case_id = new.id union select id from app.judgments where case_id = new.id);
    end if;
  else null;
  end case;
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['settlements','violations','contracts','investigations','tasks','cases'] loop
    execute format('create trigger calendar after insert or update on app.%I for each row execute function app.tg_calendar_record()', t);
  end loop;
end $$;

-- الجلسات والأحكام (جداول تابعة للقضية): تقويم + خط زمني
create or replace function app.tg_case_children() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c app.cases;
begin
  select * into c from app.cases where id = new.case_id;
  if tg_table_name = 'hearings' then
    perform app.cal_upsert('hearings', new.id, 'hearing', 'جلسة قضية ' || coalesce(c.case_number, c.ref), new.starts_at, false,
      'cases', c.branch_id, c.confidentiality, c.assigned_to, c.created_by, c.ref, c.deleted_at is null);
    insert into app.case_events (case_id, occurred_at, event_type, title, details, source_table, source_id)
    values (new.case_id, now(), case when tg_op = 'INSERT' then 'hearing_scheduled' else 'hearing_updated' end,
            case when tg_op = 'INSERT' then 'جدولة جلسة' else 'تحديث جلسة' end,
            to_char(new.starts_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD HH24:MI') || coalesce(' · ' || new.outcome, ''),
            'hearings', new.id);
  elsif tg_table_name = 'judgments' then
    perform app.cal_upsert('judgments', new.id, 'judgment_objection', 'آخر موعد اعتراض على حكم ' || coalesce(c.case_number, c.ref),
      app.day_start(new.objection_deadline), true, 'cases', c.branch_id, c.confidentiality, c.assigned_to, c.created_by, c.ref,
      c.deleted_at is null and not new.is_final);
    if tg_op = 'INSERT' then
      insert into app.case_events (case_id, occurred_at, event_type, title, details, source_table, source_id)
      values (new.case_id, app.day_start(new.judgment_date), 'judgment', 'صدور حكم', new.summary, 'judgments', new.id);
    end if;
  end if;
  return null;
end $$;
create trigger case_children after insert or update on app.hearings for each row execute function app.tg_case_children();
create trigger case_children after insert or update on app.judgments for each row execute function app.tg_case_children();

-- بداية الخط الزمني عند فتح القضية
create or replace function app.tg_case_opened() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into app.case_events (case_id, occurred_at, event_type, title, details)
  values (new.id, coalesce(app.day_start(new.filed_on), now()), 'opened', 'فتح ملف القضية', new.subject);
  return null;
end $$;
create trigger case_opened after insert on app.cases for each row execute function app.tg_case_opened();

-- ───────── التحويلات (تعمل بصلاحيات المستخدم نفسه، فتطبق RLS) ─────────
-- طلب تراضٍ ← قضية: تنقل البيانات المشتركة وتحتفظ بالمطالبة نفسها، ويبقى طلب التراضي في سجله
create or replace function app.convert_settlement_to_case(p_settlement uuid, p_company_role text, p_court text default null)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare s app.settlements; v_case uuid;
begin
  select * into s from app.settlements where id = p_settlement and deleted_at is null;
  if not found then raise exception 'not_found'; end if;
  insert into app.cases (company_role, subject, court, claim_id, branch_id, company_id, confidentiality, assigned_to,
                         source_settlement_id, status)
  values (p_company_role, s.subject, p_court, s.claim_id, s.branch_id, s.company_id, s.confidentiality, s.assigned_to,
          s.id, 'open')
  returning id into v_case;
  if s.first_party_id is not null then
    insert into app.case_parties (case_id, party_id, role) values (v_case, s.first_party_id, 'plaintiff') on conflict do nothing;
  end if;
  if s.second_party_id is not null then
    insert into app.case_parties (case_id, party_id, role) values (v_case, s.second_party_id, 'defendant') on conflict do nothing;
  end if;
  insert into app.case_events (case_id, event_type, title, details, source_table, source_id)
  values (v_case, 'converted', 'تحويل من طلب تراضٍ', s.ref, 'settlements', s.id);
  update app.settlements set status = 'converted' where id = s.id;
  return v_case;
end $$;

-- قضية ← طلب تنفيذ: المطالبة نفسها تنتقل، فلا يُحتسب المبلغ مرتين
create or replace function app.convert_case_to_execution(p_case uuid, p_instrument_type text default 'حكم قضائي',
  p_instrument_no text default null) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare c app.cases; v_exec uuid; v_amount numeric(15,2); v_app uuid; v_resp uuid;
begin
  select * into c from app.cases where id = p_case and deleted_at is null;
  if not found then raise exception 'not_found'; end if;
  select coalesce(awarded_amount, claimed_amount) into v_amount from app.financial_claims where id = c.claim_id;
  select party_id into v_app from app.case_parties where case_id = c.id and role = 'plaintiff' limit 1;
  select party_id into v_resp from app.case_parties where case_id = c.id and role = 'defendant' limit 1;
  insert into app.executions (case_id, claim_id, instrument_type, instrument_no, instrument_value, applicant_party_id,
    respondent_party_id, branch_id, company_id, confidentiality, assigned_to, status)
  values (c.id, c.claim_id, p_instrument_type, coalesce(p_instrument_no, c.case_number), v_amount, v_app, v_resp,
          c.branch_id, c.company_id, c.confidentiality, c.assigned_to, 'open')
  returning id into v_exec;
  insert into app.case_events (case_id, event_type, title, details, source_table, source_id)
  values (c.id, 'execution_requested', 'تحويل إلى طلب تنفيذ', (select ref from app.executions where id = v_exec), 'executions', v_exec);
  return v_exec;
end $$;

grant execute on function app.convert_settlement_to_case(uuid,text,text), app.convert_case_to_execution(uuid,text,text) to authenticated;
