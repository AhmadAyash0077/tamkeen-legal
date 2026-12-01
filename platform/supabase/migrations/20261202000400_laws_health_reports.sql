-- مكتبة الأنظمة (مصدر المستشار القانوني)، ملخص اليوم، مركز سلامة النظام، بيانات التقارير، الجدولة

-- ───────── مكتبة الأنظمة: نصوص رسمية برابط المصدر، تُحمَّل بسكربت scripts/load-laws.mjs ─────────
create table app.law_articles (
  id bigint generated always as identity primary key,
  law_id text not null,
  law_title text not null,
  law_status text not null,                 -- ساري / لاغي / ...
  law_kind text,
  article_no int,
  article_title text,
  body text not null,
  amended_note text,
  source_url text not null check (source_url ~ '^https://laws\.boe\.gov\.sa/'),
  library_version text not null,
  search tsvector generated always as (to_tsvector('simple', app.norm_ar(law_title || ' ' || coalesce(article_title, '') || ' ' || body))) stored,
  unique (law_id, article_no, article_title)
);
create index law_articles_search_idx on app.law_articles using gin (search);
alter table app.law_articles enable row level security;
create policy read_laws on app.law_articles for select to authenticated using ((app.current_profile()).id is not null);
grant select on app.law_articles to authenticated;

-- بحث في المواد. يعيد النص الحرفي ورابط المصدر الرسمي، ولا يولّد أي نص قانوني.
create or replace function app.law_search(p_q text, p_limit int default 10, p_include_repealed boolean default false)
returns table(law_title text, law_status text, article_title text, body text, source_url text, rank real)
language sql stable security invoker set search_path = '' as $$
  select a.law_title, a.law_status, a.article_title, a.body, a.source_url,
         ts_rank(a.search, q) as rank
  from app.law_articles a, websearch_to_tsquery('simple', app.norm_ar(p_q)) q
  where a.search @@ q and (p_include_repealed or a.law_status = 'ساري')
  order by rank desc, a.law_title, a.article_no
  limit least(p_limit, 50)
$$;

-- ───────── ملخص بداية اليوم ونهايته (يكتبه مدير المكتب) ─────────
create or replace function app.briefing_content() returns jsonb
language sql stable security definer set search_path = '' as $$
  with items as (select * from app.attention_items())
  select jsonb_build_object(
    'generated_at', now(),
    'total', (select count(*) from items),
    'by_kind', coalesce((select jsonb_object_agg(kind, n) from (select kind, count(*) n from items group by kind) k), '{}'),
    'top', coalesce((select jsonb_agg(jsonb_build_object('title', title, 'due_at', due_at, 'ref', ref, 'kind', kind))
                     from (select * from items order by priority desc, due_at nulls last limit 7) t), '[]'),
    'changes_today', (select count(*) from app.audit_log where at > date_trunc('day', now() at time zone 'Asia/Riyadh') at time zone 'Asia/Riyadh'),
    'hearings_tomorrow', (select count(*) from app.calendar_events where kind in ('hearing','settlement_session')
                          and (starts_at at time zone 'Asia/Riyadh')::date = (now() at time zone 'Asia/Riyadh')::date + 1)
  )
$$;

-- ───────── مركز سلامة النظام: كل حالة بدليلها، و«غير معروف» عند غياب الدليل ─────────
create or replace function app.system_health() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_cron jsonb := null; v_chain record;
begin
  if not app.can('health', 'view') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if to_regclass('cron.job') is not null then
    execute $q$select coalesce(jsonb_agg(jsonb_build_object('name', j.jobname, 'schedule', j.schedule, 'active', j.active,
        'last_status', d.status, 'last_run', d.end_time) order by j.jobname), '[]')
      from cron.job j left join lateral (select status, end_time from cron.job_run_details r where r.jobid = j.jobid
        order by r.runid desc limit 1) d on true where j.jobname like 'tl-%'$q$ into v_cron;
  end if;
  select * into v_chain from app.verify_audit_chain();
  return jsonb_build_object(
    'checked_at', now(),
    'database', jsonb_build_object('ok', true, 'size', pg_size_pretty(pg_database_size(current_database())),
       'version', split_part(version(), ' ', 2)),
    'audit_chain', jsonb_build_object('ok', v_chain.ok, 'checked', v_chain.checked, 'first_broken_id', v_chain.first_broken_id),
    'last_backup', (select to_jsonb(b) - 'row_counts' from app.backup_runs b where kind = 'backup' order by started_at desc limit 1),
    'last_restore_test', (select to_jsonb(b) - 'row_counts' from app.backup_runs b where kind = 'restore_test' order by started_at desc limit 1),
    'scheduler', case when v_cron is null then jsonb_build_object('available', false) else jsonb_build_object('available', true, 'jobs', v_cron) end,
    'assistants', (select coalesce(jsonb_agg(jsonb_build_object('key', key, 'name', name_ar, 'engine', engine, 'enabled', is_enabled,
        'last_run_at', last_run_at, 'ok', last_ok, 'error', last_error, 'open', open_findings) order by key), '[]') from app.assistants),
    'law_library', (select jsonb_build_object('articles', count(*), 'version', max(library_version)) from app.law_articles),
    'inbox_pending', (select count(*) from app.intake_items where deleted_at is null and status in ('open','proposed','needs_info')),
    'incomplete', jsonb_build_object(
       'cases_without_number', (select count(*) from app.cases where deleted_at is null and case_number is null),
       'executions_without_claim', (select count(*) from app.executions where deleted_at is null and claim_id is null),
       'drafts', (select count(*) from app.intake_items where deleted_at is null and status = 'needs_info')),
    'last_change', (select max(at) from app.audit_log),
    'active_emergency', (select count(*) from app.emergency_activations where ended_at is null and expires_at > now())
  );
end $$;

-- ───────── بيانات التقارير: كل رقم بمصدره، دون أي قيمة مقدّرة ─────────
create or replace function app.report_data(p_from date, p_to date) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'period', jsonb_build_object('from', p_from, 'to', p_to), 'generated_at', now(),
    'metrics', jsonb_build_array(
      jsonb_build_object('key', 'cases_new', 'label', 'قضايا جديدة', 'value',
        (select count(*) from app.cases where deleted_at is null and coalesce(filed_on, created_at::date) between p_from and p_to),
        'source', 'cases: تاريخ الرفع ضمن الفترة'),
      jsonb_build_object('key', 'cases_closed', 'label', 'قضايا أُغلقت', 'value',
        (select count(*) from app.cases where deleted_at is null and closed_on between p_from and p_to), 'source', 'cases: تاريخ الإغلاق ضمن الفترة'),
      jsonb_build_object('key', 'hearings', 'label', 'جلسات', 'value',
        (select count(*) from app.hearings h join app.cases c on c.id = h.case_id where c.deleted_at is null
           and (h.starts_at at time zone 'Asia/Riyadh')::date between p_from and p_to), 'source', 'hearings: موعد الجلسة ضمن الفترة'),
      jsonb_build_object('key', 'judgments', 'label', 'أحكام صادرة', 'value',
        (select count(*) from app.judgments j join app.cases c on c.id = j.case_id where c.deleted_at is null and j.judgment_date between p_from and p_to),
        'source', 'judgments: تاريخ الحكم ضمن الفترة'),
      jsonb_build_object('key', 'executions_new', 'label', 'طلبات تنفيذ جديدة', 'value',
        (select count(*) from app.executions where deleted_at is null and coalesce(submitted_on, created_at::date) between p_from and p_to),
        'source', 'executions: تاريخ التقديم ضمن الفترة'),
      jsonb_build_object('key', 'collected', 'label', 'المحصّل', 'money', true, 'value',
        (select coalesce(sum(p.amount), 0) from app.payments p join app.financial_claims c on c.id = p.claim_id
           where c.deleted_at is null and c.company_side = 'creditor' and p.paid_on between p_from and p_to), 'source', 'payments: تاريخ الدفع ضمن الفترة'),
      jsonb_build_object('key', 'settlements', 'label', 'جلسات تراضٍ', 'value',
        (select count(*) from app.settlements where deleted_at is null and (session_at at time zone 'Asia/Riyadh')::date between p_from and p_to),
        'source', 'settlements: موعد الجلسة ضمن الفترة'),
      jsonb_build_object('key', 'violations_new', 'label', 'مخالفات جديدة', 'value',
        (select count(*) from app.violations where deleted_at is null and coalesce(violation_date, created_at::date) between p_from and p_to),
        'source', 'violations: تاريخ المخالفة ضمن الفترة'),
      jsonb_build_object('key', 'violations_saved', 'label', 'التوفير من الاعتراضات', 'money', true, 'value',
        (select coalesce(sum(amount - coalesce(amount_after_reduction, amount)), 0) from app.violations where deleted_at is null
           and objection_status in ('accepted','partially_accepted') and updated_at::date between p_from and p_to),
        'source', 'violations: اعتراض مقبول، وآخر تحديث ضمن الفترة'),
      jsonb_build_object('key', 'investigations_closed', 'label', 'تحقيقات أُغلقت', 'value',
        (select count(*) from app.investigations where deleted_at is null and status = 'closed' and updated_at::date between p_from and p_to),
        'source', 'investigations: مغلقة وآخر تحديث ضمن الفترة'),
      jsonb_build_object('key', 'contracts_new', 'label', 'عقود جديدة', 'value',
        (select count(*) from app.contracts where deleted_at is null and coalesce(start_date, created_at::date) between p_from and p_to),
        'source', 'contracts: تاريخ البداية ضمن الفترة'),
      jsonb_build_object('key', 'attestations_done', 'label', 'تصديقات منجزة', 'value',
        (select count(*) from app.attestations where deleted_at is null and attested_on between p_from and p_to),
        'source', 'attestations: تاريخ التصديق ضمن الفترة'),
      jsonb_build_object('key', 'tasks_done', 'label', 'مهام منجزة', 'value',
        (select count(*) from app.tasks where deleted_at is null and status = 'done' and updated_at::date between p_from and p_to),
        'source', 'tasks: منجزة وآخر تحديث ضمن الفترة')
    ),
    'finance', app.finance_summary(null, null),
    'open_now', app.dashboard_stats()
  )
$$;

create table app.report_snapshots (
  id uuid primary key default gen_random_uuid(),
  period_kind text not null check (period_kind in ('daily','weekly','monthly','yearly')),
  period_from date not null, period_to date not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  unique (period_kind, period_from)
);
alter table app.report_snapshots enable row level security;
create policy read_snapshots on app.report_snapshots for select to authenticated using (app.can('reports', 'view'));
grant select on app.report_snapshots to authenticated;

-- يُستدعى من الجدولة. يعمل بمالك الدالة فيقرأ كل البيانات، والقراءة لاحقًا محصورة بصلاحية التقارير.
create or replace function app.snapshot_reports(p_today date default (now() at time zone 'Asia/Riyadh')::date) returns int
language plpgsql security definer set search_path = '' as $$
declare n int := 0; f date; t date;
begin
  -- يومي: أمس
  insert into app.report_snapshots (period_kind, period_from, period_to, data)
  values ('daily', p_today - 1, p_today - 1, app.report_data(p_today - 1, p_today - 1))
  on conflict (period_kind, period_from) do nothing; n := n + 1;
  if extract(isodow from p_today) = 7 then  -- الأحد: الأسبوع الماضي
    f := p_today - 7; t := p_today - 1;
    insert into app.report_snapshots values (default, 'weekly', f, t, app.report_data(f, t)) on conflict (period_kind, period_from) do nothing; n := n + 1;
  end if;
  if extract(day from p_today) = 1 then
    f := (p_today - interval '1 month')::date; t := p_today - 1;
    insert into app.report_snapshots values (default, 'monthly', f, t, app.report_data(f, t)) on conflict (period_kind, period_from) do nothing; n := n + 1;
    if extract(month from p_today) = 1 then
      f := (p_today - interval '1 year')::date;
      insert into app.report_snapshots values (default, 'yearly', f, t, app.report_data(f, t)) on conflict (period_kind, period_from) do nothing; n := n + 1;
    end if;
  end if;
  return n;
end $$;

-- ───────── شاشة العرض: وضع ثابت أو تنقل، ومؤشرات المخاطر والمقارنة السنوية ─────────
alter table app.display_tokens add column if not exists mode text not null default 'rotate' check (mode in ('static','rotate'));

create or replace function app.display_stats(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t app.display_tokens; y int := extract(year from now() at time zone 'Asia/Riyadh')::int;
begin
  if p_token is null or length(p_token) <> 64 then raise exception 'invalid_token' using errcode = '28000'; end if;
  select * into t from app.display_tokens
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null and expires_at > now();
  if not found then raise exception 'invalid_token' using errcode = '28000'; end if;
  update app.display_tokens set last_seen_at = now() where id = t.id;

  return jsonb_build_object(
    'generated_at', now(), 'privacy', true, 'mode', t.mode, 'name', t.name,
    'counts', jsonb_build_object(
      'cases_open', (select count(*) from app.cases where deleted_at is null and status not in ('closed','archived')),
      'cases_closed', (select count(*) from app.cases where deleted_at is null and status in ('closed','archived')),
      'executions', (select count(*) from app.executions where deleted_at is null and status not in ('closed')),
      'settlements', (select count(*) from app.settlements where deleted_at is null and status in ('open','scheduled')),
      'violations', (select count(*) from app.violations where deleted_at is null),
      'investigations', (select count(*) from app.investigations where deleted_at is null and status <> 'closed'),
      'contracts', (select count(*) from app.contracts where deleted_at is null and status = 'active'),
      'attestations', (select count(*) from app.attestations where deleted_at is null),
      'wholesale', (select count(*) from app.wholesale_profiles where deleted_at is null)),
    'money', (select jsonb_build_object('claimed', coalesce(sum(c.claimed_amount), 0),
              'awarded', coalesce(sum(c.awarded_amount), 0),
              'collected', coalesce(sum(p.total), 0),
              'remaining', coalesce(sum(greatest(coalesce(c.awarded_amount, c.claimed_amount) - coalesce(p.total, 0), 0)), 0))
              from app.financial_claims c
              left join (select claim_id, sum(amount) total from app.payments group by claim_id) p on p.claim_id = c.id
              where c.deleted_at is null and c.company_side = 'creditor'),
    'violations', (select jsonb_build_object('amount', coalesce(sum(amount), 0),
              'saved', coalesce(sum(amount - coalesce(amount_after_reduction, amount)) filter (where objection_status in ('accepted','partially_accepted')), 0))
              from app.violations where deleted_at is null),
    'risk', (select jsonb_build_object('high', count(*) filter (where risk_level = 'high'), 'medium', count(*) filter (where risk_level = 'medium'),
              'low', count(*) filter (where risk_level = 'low')) from app.cases where deleted_at is null and status not in ('closed','archived')),
    'achievements', jsonb_build_object(
      'closed_this_year', (select count(*) from app.cases where deleted_at is null and extract(year from closed_on) = y),
      'tasks_done_30d', (select count(*) from app.tasks where deleted_at is null and status = 'done' and updated_at > now() - interval '30 days'),
      'objections_won_year', (select count(*) from app.violations where deleted_at is null and objection_status in ('accepted','partially_accepted')
                              and extract(year from updated_at) = y)),
    'completion_rate', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where status = 'done') / count(*)) end
              from app.tasks where deleted_at is null and created_at > now() - interval '90 days'),
    'yearly', jsonb_build_object(
      'this_year', (select coalesce(sum(amount), 0) from app.payments where extract(year from paid_on) = y),
      'last_year', (select coalesce(sum(amount), 0) from app.payments where extract(year from paid_on) = y - 1)),
    'monthly', (select coalesce(jsonb_agg(jsonb_build_object('month', m, 'collected', coalesce(x.total, 0)) order by m), '[]')
              from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
              left join (select date_trunc('month', paid_on) mm, sum(amount) total from app.payments group by 1) x on x.mm = m),
    -- مواعيد قادمة دون أسماء أو أرقام أو أي تفاصيل تحقيق
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'starts_at', starts_at) order by starts_at), '[]')
              from (select kind, starts_at from app.calendar_events where starts_at >= now()
                    and kind in ('hearing','settlement_session','objection_deadline','contract_end') order by starts_at limit 8) e)
  );
end $$;

-- ───────── الجدولة (pg_cron متاح في Supabase) ─────────
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname like 'tl-%';
    perform cron.schedule('tl-assistants', '*/15 * * * *', 'select app.run_assistants()');
    perform cron.schedule('tl-briefing-morning', '0 3 * * *', $j$select app.run_assistants('office_manager')$j$);   -- 06:00 الرياض
    perform cron.schedule('tl-briefing-evening', '0 14 * * *', $j$select app.run_assistants('office_manager')$j$);  -- 17:00 الرياض
    perform cron.schedule('tl-report-snapshots', '30 21 * * *', 'select app.snapshot_reports()');                   -- 00:30 الرياض
  end if;
end $$;
