-- منظومة الشؤون القانونية — الأساس: المنشآت، المستخدمون، الأدوار، القوائم، المراجع الموحدة
create extension if not exists pgcrypto;
create schema if not exists app;
grant usage on schema app to authenticated, anon, service_role;

-- ───────── المنشآت والفروع والإدارات ─────────
create table app.companies (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null, name_en text,
  cr_number text, vat_number text,
  logo_path text, brand_color text check (brand_color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz not null default now()
);

create table app.branches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id),
  code text not null, name_ar text not null, name_en text, city text,
  is_active boolean not null default true,
  unique (company_id, code)
);

create table app.departments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references app.companies(id),
  name_ar text not null, name_en text
);

-- ───────── المستخدمون ─────────
-- درجات السرية: 1 داخلي، 2 سري، 3 سري للغاية
create table app.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  full_name text not null,
  employee_no text,
  company_id uuid references app.companies(id),
  branch_id uuid references app.branches(id),
  department_id uuid references app.departments(id),
  max_confidentiality smallint not null default 1 check (max_confidentiality between 1 and 3),
  mfa_required boolean not null default true,
  is_active boolean not null default true,
  locale text not null default 'ar' check (locale in ('ar','en')),
  created_at timestamptz not null default now()
);

-- ───────── الأدوار والصلاحيات ─────────
create table app.roles (
  key text primary key,
  name_ar text not null, name_en text not null,
  is_system boolean not null default true
);

create table app.modules (
  key text primary key,
  name_ar text not null, name_en text not null,
  is_enabled boolean not null default true,
  is_core boolean not null default false,
  sort smallint not null default 100
);

-- scope: all = كل السجلات (ضمن فرع الدور إن حُدد)، assigned = المسند إليه أو المنشئ فقط
create table app.role_permissions (
  role_key text not null references app.roles(key) on delete cascade,
  module text not null references app.modules(key) on delete cascade,
  can_view boolean not null default false,
  can_create boolean not null default false,
  can_edit boolean not null default false,
  can_delete boolean not null default false,
  can_approve boolean not null default false,
  can_export boolean not null default false,
  scope text not null default 'assigned' check (scope in ('all','assigned')),
  primary key (role_key, module)
);

create table app.user_roles (
  user_id uuid not null references app.profiles(id) on delete cascade,
  role_key text not null references app.roles(key),
  branch_id uuid references app.branches(id),       -- null = كل الفروع
  granted_by uuid references app.profiles(id),
  granted_at timestamptz not null default now(),
  primary key (user_id, role_key)
);

-- تخصيص لكل مستخدم: null = يرث من الدور
create table app.user_permission_overrides (
  user_id uuid not null references app.profiles(id) on delete cascade,
  module text not null references app.modules(key) on delete cascade,
  can_view boolean, can_create boolean, can_edit boolean,
  can_delete boolean, can_approve boolean, can_export boolean,
  primary key (user_id, module)
);

-- ───────── الدعوات (لا تسجيل عام) ─────────
create table app.invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text not null,
  role_key text not null references app.roles(key),
  branch_id uuid references app.branches(id),
  max_confidentiality smallint not null default 1 check (max_confidentiality between 1 and 3),
  invited_by uuid references app.profiles(id),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index invitations_open_email on app.invitations (lower(email))
  where accepted_at is null and revoked_at is null;

-- ───────── القوائم القابلة للتخصيص والحقول الإضافية ─────────
create table app.lookups (
  id uuid primary key default gen_random_uuid(),
  list_key text not null,            -- case_type, court, violation_issuer, attestation_type ...
  value text not null,
  label_ar text not null, label_en text,
  sort smallint not null default 100,
  is_active boolean not null default true,
  unique (list_key, value)
);

create table app.custom_fields (
  id uuid primary key default gen_random_uuid(),
  module text not null references app.modules(key) on delete cascade,
  field_key text not null check (field_key ~ '^[a-z][a-z0-9_]{1,40}$'),
  label_ar text not null, label_en text,
  field_type text not null check (field_type in ('text','number','money','date','select','boolean','long_text')),
  lookup_list text,
  is_required boolean not null default false,
  sort smallint not null default 100,
  unique (module, field_key)
);

-- ───────── المرجع الداخلي الموحد: TL-CAS-2026-000123 ─────────
create table app.ref_counters (
  code text not null, year int not null, last_value int not null default 0,
  primary key (code, year)
);

create or replace function app.next_ref(p_code text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_year int := extract(year from now())::int; v_n int;
begin
  insert into app.ref_counters as c (code, year, last_value) values (p_code, v_year, 1)
  on conflict (code, year) do update set last_value = c.last_value + 1
  returning last_value into v_n;
  return format('TL-%s-%s-%s', p_code, v_year, lpad(v_n::text, 6, '0'));
end $$;

-- security definer: المستخدم لا يملك استدعاء next_ref مباشرة، والمشغّل وحده يولد المرجع
create or replace function app.tg_set_ref() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.ref is null or new.ref = '' then new.ref := app.next_ref(tg_argv[0]); end if;
  return new;
end $$;

create or replace function app.tg_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  else
    new.created_at := old.created_at;   -- لا يُعدَّل تاريخ الإنشاء
    new.created_by := old.created_by;
    new.ref := old.ref;                 -- المرجع ثابت
  end if;
  return new;
end $$;
