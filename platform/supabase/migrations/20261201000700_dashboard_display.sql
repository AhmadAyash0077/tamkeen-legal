-- مؤشرات لوحة التحكم (تُحسب من قاعدة البيانات مباشرة وتحترم صلاحيات المستخدم)
-- وشاشة العرض التنفيذية برمز مستقل للقراءة فقط

create or replace function app.dashboard_stats() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'generated_at', now(),
    'cases', (select jsonb_build_object(
        'total', count(*),
        'open', count(*) filter (where status not in ('closed','archived')),
        'closed', count(*) filter (where status in ('closed','archived')),
        'as_plaintiff', count(*) filter (where company_role = 'plaintiff'),
        'as_defendant', count(*) filter (where company_role = 'defendant'),
        'high_risk', count(*) filter (where risk_level = 'high' and status not in ('closed','archived')),
        'medium_risk', count(*) filter (where risk_level = 'medium' and status not in ('closed','archived')),
        'low_risk', count(*) filter (where risk_level = 'low' and status not in ('closed','archived')))
      from app.cases where deleted_at is null),
    -- المبالغ من المطالبات فقط: القضية وطلب التنفيذ المرتبطان بمطالبة واحدة يُحتسبان مرة واحدة
    'money', (select jsonb_build_object(
        'claimed', coalesce(sum(claimed_amount) filter (where company_side = 'creditor'), 0),
        'awarded', coalesce(sum(awarded_amount) filter (where company_side = 'creditor'), 0),
        'collected', coalesce(sum(collected_amount) filter (where company_side = 'creditor'), 0),
        'remaining', coalesce(sum(remaining_amount) filter (where company_side = 'creditor'), 0),
        'claims_against_company', coalesce(sum(claimed_amount) filter (where company_side = 'debtor'), 0))
      from app.claim_balances),
    'executions', (select jsonb_build_object('total', count(*),
        'active', count(*) filter (where status in ('open','in_progress','partially_collected')))
      from app.executions where deleted_at is null),
    'settlements', (select jsonb_build_object('total', count(*),
        'upcoming', count(*) filter (where session_at >= now() and status in ('open','scheduled')))
      from app.settlements where deleted_at is null),
    'violations', (select jsonb_build_object('total', count(*),
        'amount', coalesce(sum(amount), 0),
        'objected', count(*) filter (where objection_status <> 'none'),
        'objection_due_7d', count(*) filter (where objection_status = 'none' and payment_status <> 'paid'
            and objection_deadline between current_date and current_date + 7),
        'savings', coalesce(sum(amount - coalesce(amount_after_reduction, amount))
            filter (where objection_status in ('accepted','partially_accepted')), 0))
      from app.violations where deleted_at is null),
    'investigations', (select jsonb_build_object('open', count(*) filter (where status <> 'closed'),
        'closed', count(*) filter (where status = 'closed'))
      from app.investigations where deleted_at is null),
    'contracts', (select jsonb_build_object(
        'active', count(*) filter (where status = 'active' and (end_date is null or end_date >= current_date)),
        'expired', count(*) filter (where status = 'expired' or (end_date < current_date and status not in ('renewed','terminated'))),
        'expiring_30d', count(*) filter (where status = 'active' and end_date between current_date and current_date + 30))
      from app.contracts where deleted_at is null),
    'attestations', (select count(*) from app.attestations where deleted_at is null),
    'wholesale', (select count(*) from app.wholesale_profiles where deleted_at is null),
    'tasks', (select jsonb_build_object('open', count(*) filter (where status in ('open','in_progress')),
        'overdue', count(*) filter (where status in ('open','in_progress') and due_at < now()))
      from app.tasks where deleted_at is null),
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'title', title, 'starts_at', starts_at,
        'all_day', all_day, 'ref', record_ref) order by starts_at), '[]')
      from (select * from app.calendar_events where starts_at >= date_trunc('day', now()) order by starts_at limit 8) e)
  )
$$;
grant execute on function app.dashboard_stats() to authenticated;

-- ───────── شاشة العرض التنفيذية ─────────
create table app.display_tokens (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  token_hash text not null unique,          -- sha256 للرمز، والرمز نفسه لا يُخزن
  privacy_mode boolean not null default true,
  created_by uuid references app.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '180 days',
  revoked_at timestamptz,
  last_seen_at timestamptz
);
alter table app.display_tokens enable row level security;
create policy display_admin on app.display_tokens for all to authenticated
  using (app.can('display','edit')) with check (app.can('display','edit'));
grant select, insert, update on app.display_tokens to authenticated;
create trigger audit after insert or update or delete on app.display_tokens for each row execute function app.tg_audit();

-- ينشئ رمزًا ويعيده مرة واحدة فقط
create or replace function app.create_display_token(p_name text, p_privacy boolean default true, p_days int default 180)
returns text language plpgsql security definer set search_path = '' as $$
declare v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if not app.can('display', 'create') then raise exception 'not_allowed' using errcode = '42501'; end if;
  insert into app.display_tokens (name, token_hash, privacy_mode, created_by, expires_at)
  values (p_name, encode(extensions.digest(v_token, 'sha256'), 'hex'), p_privacy, auth.uid(),
          now() + make_interval(days => least(greatest(p_days, 1), 365)));
  return v_token;
end $$;
grant execute on function app.create_display_token(text, boolean, int) to authenticated;

-- أرقام مجمعة فقط. في وضع الخصوصية لا تظهر أسماء أو أرقام قضايا أو مراجع.
create or replace function app.display_stats(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t app.display_tokens; s jsonb;
begin
  if p_token is null or length(p_token) <> 64 then raise exception 'invalid_token' using errcode = '28000'; end if;
  select * into t from app.display_tokens
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex') and revoked_at is null and expires_at > now();
  if not found then raise exception 'invalid_token' using errcode = '28000'; end if;
  update app.display_tokens set last_seen_at = now() where id = t.id;

  select jsonb_build_object(
    'generated_at', now(), 'privacy', t.privacy_mode,
    'cases', (select jsonb_build_object('total', count(*), 'open', count(*) filter (where status not in ('closed','archived')),
              'closed', count(*) filter (where status in ('closed','archived'))) from app.cases where deleted_at is null),
    'executions', (select count(*) from app.executions where deleted_at is null),
    'money', (select jsonb_build_object('claimed', coalesce(sum(c.claimed_amount), 0),
              'collected', coalesce(sum(p.total), 0),
              'remaining', coalesce(sum(greatest(coalesce(c.awarded_amount, c.claimed_amount) - coalesce(p.total, 0), 0)), 0))
              from app.financial_claims c
              left join (select claim_id, sum(amount) total from app.payments group by claim_id) p on p.claim_id = c.id
              where c.deleted_at is null and c.company_side = 'creditor'),
    'violations', (select jsonb_build_object('total', count(*), 'amount', coalesce(sum(amount), 0),
              'cancelled_by_objection', coalesce(sum(amount - coalesce(amount_after_reduction, amount))
                 filter (where objection_status in ('accepted','partially_accepted')), 0))
              from app.violations where deleted_at is null),
    'investigations', (select count(*) from app.investigations where deleted_at is null),
    'contracts', (select count(*) from app.contracts where deleted_at is null),
    'attestations', (select count(*) from app.attestations where deleted_at is null),
    'completion_rate', (select case when count(*) = 0 then null
              else round(100.0 * count(*) filter (where status = 'done') / count(*)) end
              from app.tasks where deleted_at is null and created_at > now() - interval '90 days'),
    'monthly', (select coalesce(jsonb_agg(jsonb_build_object('month', m, 'collected', coalesce(x.total, 0)) order by m), '[]')
              from generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m
              left join (select date_trunc('month', paid_on) mm, sum(amount) total from app.payments group by 1) x on x.mm = m),
    'upcoming', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'starts_at', starts_at,
              'title', case when t.privacy_mode then null else title end) order by starts_at), '[]')
              from (select * from app.calendar_events where starts_at >= now() and confidentiality = 1
                    and kind in ('hearing','settlement_session') order by starts_at limit 6) e)
  ) into s;
  return s;
end $$;
revoke execute on function app.display_stats(text) from public;
grant execute on function app.display_stats(text) to anon, authenticated;
