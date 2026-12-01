-- الصلاحيات على مستوى قاعدة البيانات + سجل التدقيق المتسلسل + تسجيل الوصول

-- ───────── فحص الصلاحية ─────────
create or replace function app.action_allowed(rp app.role_permissions, p_action text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_action
    when 'view' then rp.can_view when 'create' then rp.can_create when 'edit' then rp.can_edit
    when 'delete' then rp.can_delete when 'approve' then rp.can_approve when 'export' then rp.can_export
  end
$$;

create or replace function app.override_allowed(o app.user_permission_overrides, p_action text) returns boolean
language sql immutable set search_path = '' as $$
  select case p_action
    when 'view' then o.can_view when 'create' then o.can_create when 'edit' then o.can_edit
    when 'delete' then o.can_delete when 'approve' then o.can_approve when 'export' then o.can_export
  end
$$;

-- المستخدم الحالي فعّال، واجتاز المصادقة الثنائية إن كانت مطلوبة له
create or replace function app.current_profile() returns app.profiles
language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles;
begin
  select * into p from app.profiles where id = auth.uid() and is_active;
  if not found then return null; end if;
  if p.mfa_required and coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' then return null; end if;
  return p;
end $$;

-- صلاحية على سجل محدد: الوحدة + الإجراء + فرع السجل + درجة سريته + المسند إليه + المنشئ
create or replace function app.can_on(p_module text, p_action text, p_branch uuid,
  p_conf smallint, p_assigned uuid, p_creator uuid) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles; v_override boolean;
begin
  p := app.current_profile();
  if p.id is null then return false; end if;
  if coalesce(p_conf, 1) > p.max_confidentiality then return false; end if;
  if not exists (select 1 from app.modules m where m.key = p_module and m.is_enabled) then return false; end if;

  select app.override_allowed(o, p_action) into v_override
    from app.user_permission_overrides o where o.user_id = p.id and o.module = p_module;
  if v_override is false then return false; end if;

  return exists (
    select 1 from app.user_roles ur
    left join app.role_permissions rp on rp.role_key = ur.role_key and rp.module = p_module
    where ur.user_id = p.id
      and (ur.branch_id is null or ur.branch_id = p_branch)
      and coalesce(v_override, app.action_allowed(rp, p_action), false)
      and (coalesce(rp.scope, 'assigned') = 'all' or p_assigned = p.id or p_creator = p.id)
  );
end $$;

-- صلاحية عامة على الوحدة (للقوائم والأزرار وفحوص الخادم)
create or replace function app.can(p_module text, p_action text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare p app.profiles; v_override boolean;
begin
  p := app.current_profile();
  if p.id is null then return false; end if;
  if not exists (select 1 from app.modules m where m.key = p_module and m.is_enabled) then return false; end if;
  select app.override_allowed(o, p_action) into v_override
    from app.user_permission_overrides o where o.user_id = p.id and o.module = p_module;
  if v_override is not null then return v_override; end if;
  return exists (select 1 from app.user_roles ur join app.role_permissions rp
    on rp.role_key = ur.role_key and rp.module = p_module
    where ur.user_id = p.id and app.action_allowed(rp, p_action));
end $$;

-- كل صلاحيات المستخدم الحالي دفعة واحدة (للواجهة)
create or replace function app.my_permissions() returns table(module text, action text)
language sql stable security definer set search_path = '' as $$
  select m.key, a.action from app.modules m
  cross join (values ('view'),('create'),('edit'),('delete'),('approve'),('export')) a(action)
  where app.can(m.key, a.action)
$$;

revoke execute on all functions in schema app from public;
grant execute on function app.can_on(text,text,uuid,smallint,uuid,uuid), app.can(text,text),
  app.my_permissions(), app.current_profile() to authenticated;

-- ───────── سجل التدقيق: إضافة فقط، كل صف يحمل تجزئة السابق ─────────
create table app.audit_log (
  id bigint primary key,
  at timestamptz not null,
  actor uuid,
  actor_email text,
  action text not null check (action in ('INSERT','UPDATE','DELETE','SOFT_DELETE','RESTORE')),
  table_name text not null,
  row_id uuid,
  row_ref text,
  old_data jsonb,
  new_data jsonb,
  prev_hash text,
  hash text not null
);
create sequence app.audit_log_id_seq owned by app.audit_log.id;
create index audit_log_row_idx on app.audit_log (table_name, row_id, id desc);
create index audit_log_at_idx on app.audit_log (at desc);

-- أعمدة لا تُنسخ إلى السجل
create or replace function app.audit_strip(j jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select j - 'national_id_enc' - 'national_id_hash'
$$;

create or replace function app.audit_hash(p_prev text, p_id bigint, p_at timestamptz, p_actor uuid,
  p_action text, p_table text, p_row uuid, p_old jsonb, p_new jsonb) returns text
language sql immutable set search_path = '' as $$
  select encode(extensions.digest(concat_ws('|', coalesce(p_prev, ''), p_id::text,
    to_char(p_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), coalesce(p_actor::text, ''),
    p_action, p_table, coalesce(p_row::text, ''), coalesce(p_old::text, ''), coalesce(p_new::text, '')), 'sha256'), 'hex')
$$;

create or replace function app.audit_write(p_action text, p_table text, p_row uuid, p_ref text,
  p_old jsonb, p_new jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_at timestamptz := clock_timestamp(); v_prev text; v_actor uuid := auth.uid();
begin
  perform pg_advisory_xact_lock(hashtext('app.audit_log'));
  select hash into v_prev from app.audit_log order by id desc limit 1;
  v_id := nextval('app.audit_log_id_seq');
  insert into app.audit_log (id, at, actor, actor_email, action, table_name, row_id, row_ref, old_data, new_data, prev_hash, hash)
  values (v_id, v_at, v_actor, auth.jwt() ->> 'email', p_action, p_table, p_row, p_ref,
          app.audit_strip(p_old), app.audit_strip(p_new), v_prev,
          app.audit_hash(v_prev, v_id, v_at, v_actor, p_action, p_table, p_row, app.audit_strip(p_old), app.audit_strip(p_new)));
end $$;

create or replace function app.tg_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_action text := tg_op; o jsonb; n jsonb;
begin
  if tg_op in ('UPDATE','DELETE') then o := to_jsonb(old); end if;
  if tg_op in ('INSERT','UPDATE') then n := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then
    if o = n then return null; end if;
    if (o ->> 'deleted_at') is null and (n ->> 'deleted_at') is not null then v_action := 'SOFT_DELETE';
    elsif (o ->> 'deleted_at') is not null and (n ->> 'deleted_at') is null then v_action := 'RESTORE'; end if;
  end if;
  perform app.audit_write(v_action, tg_table_name,
                          coalesce(n ->> 'id', o ->> 'id', n ->> 'user_id', o ->> 'user_id')::uuid,
                          coalesce(n ->> 'ref', o ->> 'ref'), o, n);
  return null;
end $$;

create or replace function app.tg_append_only() returns trigger
language plpgsql set search_path = '' as $$
begin raise exception 'append_only: % cannot be modified or deleted', tg_table_name; end $$;

create trigger audit_log_append_only before update or delete on app.audit_log
  for each row execute function app.tg_append_only();
create trigger audit_log_no_truncate before truncate on app.audit_log
  for each statement execute function app.tg_append_only();

-- التحقق من سلامة السلسلة: يرجع أول صف مكسور إن وجد
create or replace function app.verify_audit_chain() returns table(ok boolean, checked bigint, first_broken_id bigint)
language plpgsql stable security definer set search_path = '' as $$
declare r record; v_prev text; v_n bigint := 0;
begin
  if not app.can('audit', 'view') and auth.uid() is not null then raise exception 'not_allowed'; end if;
  for r in select * from app.audit_log order by id loop
    v_n := v_n + 1;
    if r.prev_hash is distinct from v_prev or r.hash <> app.audit_hash(r.prev_hash, r.id, r.at, r.actor,
         r.action, r.table_name, r.row_id, r.old_data, r.new_data) then
      return query select false, v_n, r.id; return;
    end if;
    v_prev := r.hash;
  end loop;
  return query select true, v_n, null::bigint;
end $$;

-- ───────── سجل الوصول: العرض والتنزيل والتصدير والدخول ─────────
create table app.access_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,
  action text not null check (action in ('login','logout','view','download','export','print','share','mfa_enroll','failed_mfa')),
  entity_table text, entity_id uuid,
  details jsonb not null default '{}',
  user_agent text
);
create index access_log_user_idx on app.access_log (user_id, at desc);
create trigger access_log_append_only before update or delete on app.access_log
  for each row execute function app.tg_append_only();

-- يُسجَّل باسم المستخدم الحالي فقط، فلا يمكن تزوير هوية غيره
create or replace function app.log_access(p_action text, p_table text default null, p_id uuid default null,
  p_details jsonb default '{}', p_user_agent text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  insert into app.access_log (user_id, action, entity_table, entity_id, details, user_agent)
  values (auth.uid(), p_action, p_table, p_id, coalesce(p_details, '{}'), left(p_user_agent, 300));
end $$;

grant execute on function app.log_access(text,text,uuid,jsonb,text), app.verify_audit_chain() to authenticated;

-- ───────── تسجيل جداول السجلات: أعمدة موحدة + مرجع + تدقيق + RLS ─────────
create table app.record_tables (
  table_name text primary key,
  ref_code text,
  module text not null references app.modules(key)
);

create or replace function app.tg_guard_soft_delete() returns trigger
language plpgsql set search_path = '' as $$
declare v_module text;
begin
  if (old.deleted_at is null) <> (new.deleted_at is null) then
    select module into v_module from app.record_tables where table_name = tg_table_name;
    if not app.can_on(v_module, 'delete', old.branch_id, old.confidentiality, old.assigned_to, old.created_by) then
      raise exception 'not_allowed: delete on %', tg_table_name using errcode = '42501';
    end if;
    new.deleted_by := case when new.deleted_at is null then null else auth.uid() end;
  end if;
  return new;
end $$;

create or replace function app.register_record_table(p_table text, p_code text, p_module text,
  p_default_conf smallint default 1) returns void
language plpgsql set search_path = '' as $$
declare t text := format('app.%I', p_table);
begin
  execute format($f$
    alter table %1$s
      add column if not exists ref text unique,
      add column if not exists company_id uuid references app.companies(id),
      add column if not exists branch_id uuid references app.branches(id),
      add column if not exists confidentiality smallint not null default %2$s check (confidentiality between 1 and 3),
      add column if not exists assigned_to uuid references app.profiles(id),
      add column if not exists status text not null default 'open',
      add column if not exists stage text not null default 'draft'
        check (stage in ('draft','review','approval','execution','follow_up','closed','archived')),
      add column if not exists extra jsonb not null default '{}',
      add column if not exists created_at timestamptz not null default now(),
      add column if not exists created_by uuid,
      add column if not exists updated_at timestamptz not null default now(),
      add column if not exists updated_by uuid,
      add column if not exists deleted_at timestamptz,
      add column if not exists deleted_by uuid
  $f$, t, p_default_conf);

  insert into app.record_tables values (p_table, p_code, p_module)
  on conflict (table_name) do update set ref_code = excluded.ref_code, module = excluded.module;

  if p_code is not null then
    execute format('create trigger set_ref before insert on %s for each row execute function app.tg_set_ref(%L)', t, p_code);
  end if;
  execute format('create trigger touch before insert or update on %s for each row execute function app.tg_touch()', t);
  execute format('create trigger guard_soft_delete before update on %s for each row execute function app.tg_guard_soft_delete()', t);
  execute format('create trigger audit after insert or update or delete on %s for each row execute function app.tg_audit()', t);
  execute format('create index on %s (branch_id) where deleted_at is null', t);
  execute format('create index on %s (assigned_to) where deleted_at is null', t);

  execute format('alter table %s enable row level security', t);
  execute format('alter table %s force row level security', t);
  execute format($p$create policy rec_select on %1$s for select to authenticated using (
      (deleted_at is null and app.can_on(%2$L, 'view', branch_id, confidentiality, assigned_to, created_by))
      or (deleted_at is not null and app.can_on('trash', 'view', branch_id, confidentiality, assigned_to, created_by)
          and app.can_on(%2$L, 'view', branch_id, confidentiality, assigned_to, created_by)))$p$, t, p_module);
  execute format($p$create policy rec_insert on %1$s for insert to authenticated with check (
      deleted_at is null and app.can_on(%2$L, 'create', branch_id, confidentiality, assigned_to, created_by))$p$, t, p_module);
  execute format($p$create policy rec_update on %1$s for update to authenticated
      using (app.can_on(%2$L, 'edit', branch_id, confidentiality, assigned_to, created_by)
             or (deleted_at is not null and app.can_on(%2$L, 'delete', branch_id, confidentiality, assigned_to, created_by)))
      with check (app.can_on(%2$L, 'edit', branch_id, confidentiality, assigned_to, created_by)
             or app.can_on(%2$L, 'delete', branch_id, confidentiality, assigned_to, created_by))$p$, t, p_module);
  -- لا توجد سياسة DELETE: الحذف النهائي غير متاح للمستخدمين، والحذف يكون ناعمًا إلى سلة المحذوفات
  execute format('grant select, insert, update on %s to authenticated', t);
end $$;

-- جداول تابعة (بنود عقد، دفعات، أقوال شهود...): ترث صلاحية السجل الأب
create or replace function app.register_child_table(p_table text, p_fk text, p_parent text) returns void
language plpgsql set search_path = '' as $$
declare t text := format('app.%I', p_table); v_module text;
begin
  select module into strict v_module from app.record_tables where table_name = p_parent;
  execute format('alter table %s enable row level security', t);
  execute format('alter table %s force row level security', t);
  execute format('create trigger audit after insert or update or delete on %s for each row execute function app.tg_audit()', t);
  execute format($p$create policy child_select on %1$s for select to authenticated using (
      exists (select 1 from app.%2$I p where p.id = %3$I))$p$, t, p_parent, p_fk);
  execute format($p$create policy child_write on %1$s for all to authenticated
      using (exists (select 1 from app.%2$I p where p.id = %3$I and p.deleted_at is null
             and app.can_on(%4$L, 'edit', p.branch_id, p.confidentiality, p.assigned_to, p.created_by)))
      with check (exists (select 1 from app.%2$I p where p.id = %3$I and p.deleted_at is null
             and app.can_on(%4$L, 'edit', p.branch_id, p.confidentiality, p.assigned_to, p.created_by)))$p$,
      t, p_parent, p_fk, v_module);
  execute format('grant select, insert, update on %s to authenticated', t);
end $$;
