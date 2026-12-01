-- إدارة قانونية بشخص واحد: دور المشغّل الكامل، صلاحية الطوارئ، الصندوق الوارد، المصروفات القانونية،
-- المفضلة، الإشعارات، وسجل النسخ الاحتياطية.

-- ───────── الأدوار ─────────
insert into app.modules (key, name_ar, name_en, is_core, sort) values
  ('inbox',   'الوارد القانوني',   'Legal inbox',   true, 2),
  ('finance', 'المحرك المالي',     'Finance',       true, 24),
  ('assistants', 'الفريق الإلكتروني', 'Digital team', true, 25),
  ('health',  'سلامة النظام',      'System health', true, 95)
on conflict (key) do nothing;
update app.modules set is_enabled = true, is_core = true where key = 'legal_expenses';

insert into app.roles (key, name_ar, name_en) values
  ('operator',  'مسؤول الشؤون القانونية (الحساب الرئيسي)', 'Legal operator (primary account)'),
  ('emergency', 'صلاحية الطوارئ للشركة', 'Company emergency access')
on conflict (key) do nothing;

do $$
declare everything text[] := array(select key from app.modules);
begin
  -- المشغّل يملك كل شيء: الأعمال والإعدادات والمستخدمين وسجل التدقيق
  perform app._grant('operator', everything, 'vcedax');
  -- الطوارئ: اطلاع وتصدير فقط، ولا تعمل إلا بعد تفعيل مسبَّب ومحدود المدة
  perform app._grant('emergency', array(select key from app.modules where key not in ('users','settings','display')), 'vx');
end $$;

-- ───────── صلاحية الطوارئ (Break-glass) ─────────
create table app.emergency_activations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles(id),
  reason text not null check (length(trim(reason)) >= 10),
  activated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  ended_at timestamptz
);
alter table app.emergency_activations enable row level security;
create policy emergency_read on app.emergency_activations for select to authenticated
  using (user_id = auth.uid() or app.can('users', 'view'));
grant select on app.emergency_activations to authenticated;
create trigger audit after insert or update on app.emergency_activations for each row execute function app.tg_audit();

create table app.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.profiles(id) on delete cascade,
  kind text not null,
  title text not null,
  body text,
  link text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on app.notifications (user_id, created_at desc);
alter table app.notifications enable row level security;
create policy own_notifications on app.notifications for select to authenticated using (user_id = auth.uid());
create policy own_notifications_read on app.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, update (read_at) on app.notifications to authenticated;

-- إعادة تعريف فحص الصلاحية: دور الطوارئ لا يعمل إلا أثناء تفعيل ساري
create or replace function app.can_on(p_module text, p_action text, p_branch uuid,
  p_conf smallint, p_assigned uuid, p_creator uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles; v_override boolean; v_emergency_active boolean;
begin
  p := app.current_profile();
  if p.id is null then return false; end if;
  if coalesce(p_conf, 1) > p.max_confidentiality then return false; end if;
  if not exists (select 1 from app.modules m where m.key = p_module and m.is_enabled) then return false; end if;

  select app.override_allowed(o, p_action) into v_override
    from app.user_permission_overrides o where o.user_id = p.id and o.module = p_module;
  if v_override is false then return false; end if;

  v_emergency_active := exists (select 1 from app.emergency_activations e
    where e.user_id = p.id and e.ended_at is null and e.expires_at > now());

  return exists (
    select 1 from app.user_roles ur
    left join app.role_permissions rp on rp.role_key = ur.role_key and rp.module = p_module
    where ur.user_id = p.id
      and (ur.role_key <> 'emergency' or v_emergency_active)
      and (ur.branch_id is null or ur.branch_id = p_branch)
      and coalesce(v_override, app.action_allowed(rp, p_action), false)
      and (coalesce(rp.scope, 'assigned') = 'all' or p_assigned = p.id or p_creator = p.id)
  );
end $$;

create or replace function app.can(p_module text, p_action text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles; v_override boolean; v_emergency_active boolean;
begin
  p := app.current_profile();
  if p.id is null then return false; end if;
  if not exists (select 1 from app.modules m where m.key = p_module and m.is_enabled) then return false; end if;
  select app.override_allowed(o, p_action) into v_override
    from app.user_permission_overrides o where o.user_id = p.id and o.module = p_module;
  if v_override is not null then return v_override; end if;
  v_emergency_active := exists (select 1 from app.emergency_activations e
    where e.user_id = p.id and e.ended_at is null and e.expires_at > now());
  return exists (select 1 from app.user_roles ur join app.role_permissions rp
    on rp.role_key = ur.role_key and rp.module = p_module
    where ur.user_id = p.id and (ur.role_key <> 'emergency' or v_emergency_active)
      and app.action_allowed(rp, p_action));
end $$;

-- تفعيل الطوارئ: سبب مكتوب، 24 ساعة كحد أقصى، وإشعار فوري للمشغّل، ومسجل في سجل التدقيق
create or replace function app.activate_emergency(p_reason text, p_hours int default 24) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_name text;
begin
  if not exists (select 1 from app.user_roles ur join app.profiles p on p.id = ur.user_id
                 where ur.user_id = auth.uid() and ur.role_key = 'emergency' and p.is_active) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if (app.current_profile()).id is null then raise exception 'mfa_required' using errcode = '42501'; end if;
  insert into app.emergency_activations (user_id, reason, expires_at)
  values (auth.uid(), trim(p_reason), now() + make_interval(hours => least(greatest(p_hours, 1), 24)))
  returning id into v_id;
  select full_name into v_name from app.profiles where id = auth.uid();
  insert into app.notifications (user_id, kind, title, body, link)
  select ur.user_id, 'emergency', 'تفعيل صلاحية الطوارئ',
         v_name || ' فعّل صلاحية الطوارئ. السبب: ' || trim(p_reason), '/settings/users'
  from app.user_roles ur where ur.role_key = 'operator';
  return v_id;
end $$;

create or replace function app.end_emergency(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update app.emergency_activations set ended_at = now()
  where id = p_id and ended_at is null and (user_id = auth.uid() or app.can('users', 'edit'));
end $$;

-- ───────── إلغاء جلسات الدخول عن بعد ─────────
-- تسجيل خروج كل الأجهزة: يستدعيه المشغّل لنفسه أو لغيره عند فقدان جهاز.
-- في Supabase تُحذف جلسات auth.sessions فتسقط رموز التحديث فورًا.
create or replace function app.revoke_sessions(p_user uuid default null) returns int
language plpgsql security definer set search_path = '' as $$
declare v_target uuid := coalesce(p_user, auth.uid()); v_n int := 0;
begin
  if v_target <> auth.uid() and not app.can('users', 'edit') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if to_regclass('auth.sessions') is not null then
    execute 'delete from auth.sessions where user_id = $1' using v_target;
    get diagnostics v_n = row_count;
  end if;
  perform app.audit_write('UPDATE', 'auth.sessions', v_target, null, null, jsonb_build_object('revoked_sessions', v_n));
  return v_n;
end $$;

-- ───────── الصندوق الوارد القانوني ─────────
create table app.intake_items (
  id uuid primary key default gen_random_uuid(),
  source_kind text not null check (source_kind in ('text','file','email','whatsapp','sms','voice')),
  raw_text text,
  file_name text,
  file_mime text,
  document_id uuid references app.documents(id),
  detected_type text,
  confidence numeric(4,3) check (confidence between 0 and 1),
  extracted jsonb not null default '{}',
  proposal jsonb not null default '{}',
  matches jsonb not null default '[]',
  decided_at timestamptz,
  result_table text,
  result_id uuid
);
select app.register_record_table('intake_items', 'INB', 'inbox');
alter table app.intake_items add constraint intake_status_chk check (status in ('open','proposed','needs_info','accepted','rejected'));

-- ───────── المصروفات والأتعاب القانونية ─────────
create table app.legal_expenses (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('lawyer_fee','court_fee','expert_fee','attestation_fee','travel','other')),
  description text not null,
  amount numeric(15,2) not null check (amount >= 0),
  incurred_on date not null default current_date,
  paid_on date,
  payee_party_id uuid references app.parties(id),
  entity_table text references app.record_tables(table_name),
  entity_id uuid
);
select app.register_record_table('legal_expenses', 'EXP', 'legal_expenses');

-- ───────── المفضلة ─────────
create table app.favorites (
  user_id uuid not null default auth.uid() references app.profiles(id) on delete cascade,
  entity_table text not null references app.record_tables(table_name),
  entity_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, entity_table, entity_id)
);
alter table app.favorites enable row level security;
create policy own_favorites on app.favorites for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, delete on app.favorites to authenticated;

-- ───────── سجل النسخ الاحتياطية (يكتبه سكربت النسخ؛ لا يُعرض أي نسخ ما لم يُسجَّل فعليًا) ─────────
create table app.backup_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null,
  finished_at timestamptz,
  ok boolean not null,
  kind text not null check (kind in ('backup','restore_test')),
  size_bytes bigint,
  sha256 text,
  destination text,
  row_counts jsonb,
  error text
);
alter table app.backup_runs enable row level security;
create policy backup_read on app.backup_runs for select to authenticated using (app.can('health', 'view'));
grant select on app.backup_runs to authenticated;
