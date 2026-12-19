-- نظام إدارة التحقيقات الإدارية — جداول مستقلة عن «المساعد القانوني»
-- مستخدمو التحقيقات لا يُضافون إلى members، فلا يرون سجلات المساعد القانوني ولا ملفاته.
-- مالك المساعد القانوني (tl_is_owner) هو مدير نظام التحقيقات، والبقية بأدوار في roles/{uid}.

create table if not exists public.inv_docs (
  path text primary key check (path ~ '^[A-Za-z0-9_-]+(/[A-Za-z0-9_.-]+)*$' and length(path) <= 300),
  parent text not null,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create index if not exists inv_docs_parent_idx on public.inv_docs (parent);
alter table public.inv_docs enable row level security;
alter table public.inv_docs replica identity full;

create table if not exists public.inv_locks (
  path text primary key, holder text not null, until timestamptz not null
);
alter table public.inv_locks enable row level security;
revoke all on public.inv_locks from anon, authenticated;

-- دور المستخدم الحالي في نظام التحقيقات
create or replace function public.inv_role() returns text
language sql stable security definer set search_path = public as $$
  select case
    when auth.uid() is null then null
    when public.tl_is_owner() then 'admin'
    else (select d.data->>'role' from public.inv_docs d
          where d.path = 'roles/' || auth.uid()::text
            and coalesce((d.data->>'revoked')::boolean, false) = false
            and d.data->>'role' in ('admin','investigator','approver','viewer'))
  end
$$;

-- صلاحية الكتابة على مسار معيّن
create or replace function public.inv_can_write(p_path text, p_delete boolean default false) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare r text := public.inv_role(); u text := coalesce(auth.uid()::text, '-');
begin
  if auth.uid() is null then return false; end if;
  if p_path ~ ('^(audit|errlog)/' || u || '(/.*)?$') then return true; end if;           -- سجل المستخدم نفسه
  if p_path = 'requests/' || u then return true; end if;                                -- طلب وصوله
  if r is null then return false; end if;
  if p_path ~ '^(roles|requests|audit|errlog)(/|$)' then return r = 'admin'; end if;
  if p_path = 'settings/main' then return r = 'admin'; end if;
  if p_delete and p_path ~ '^cases/[^/]+$' then return r = 'admin'; end if;            -- الحذف النهائي لمدير النظام فقط
  return r in ('admin','investigator','approver');
end $$;

drop policy if exists inv_sel on public.inv_docs;
create policy inv_sel on public.inv_docs for select to authenticated
  using (public.inv_role() is not null or path = 'requests/' || auth.uid()::text);
drop policy if exists inv_ins on public.inv_docs;
create policy inv_ins on public.inv_docs for insert to authenticated with check (public.inv_can_write(path));
drop policy if exists inv_upd on public.inv_docs;
create policy inv_upd on public.inv_docs for update to authenticated
  using (public.inv_can_write(path)) with check (public.inv_can_write(path));
drop policy if exists inv_del on public.inv_docs;
create policy inv_del on public.inv_docs for delete to authenticated using (public.inv_can_write(path, true));

-- تعبئة parent/id والإصدار والوقت تلقائياً
create or replace function public.inv_docs_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.parent := case when position('/' in new.path) = 0 then '' else regexp_replace(new.path, '/[^/]+$', '') end;
  new.id := regexp_replace(new.path, '^.*/', '');
  new.updated_at := now();
  new.updated_by := auth.uid();
  if tg_op = 'UPDATE' then new.version := old.version + 1; else new.version := 1; end if;
  return new;
end $$;
drop trigger if exists inv_docs_touch on public.inv_docs;
create trigger inv_docs_touch before insert or update on public.inv_docs
  for each row execute function public.inv_docs_touch();

-- دمج عميق لحقول التحديث (مثل إضافة قيد في سجل اليوم دون مسح البقية)
create or replace function public.inv_merge(a jsonb, b jsonb) returns jsonb
language sql immutable as $$
  select case when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then
    (select coalesce(jsonb_object_agg(k, case
        when b ? k and a ? k then public.inv_merge(a->k, b->k)
        when b ? k then b->k else a->k end), '{}'::jsonb)
     from (select jsonb_object_keys(a) k union select jsonb_object_keys(b)) ks)
  else b end
$$;

create or replace function public.inv_update(p_path text, p_patch jsonb) returns integer
language plpgsql security invoker set search_path = public as $$
declare v integer;
begin
  update public.inv_docs set data = public.inv_merge(data, p_patch) where path = p_path returning version into v;
  if v is null then raise exception 'not_found' using errcode = 'P0002'; end if;
  return v;
end $$;

-- قفل قصير لترقيم التحقيقات بلا تكرار
create or replace function public.inv_acquire(p_path text, p_holder text, p_ttl_ms integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare ok boolean;
begin
  if coalesce(public.inv_role(), '') not in ('admin','investigator','approver') then return false; end if;
  insert into public.inv_locks as l (path, holder, until)
  values (p_path, p_holder, now() + make_interval(secs => least(greatest(p_ttl_ms, 500), 30000) / 1000.0))
  on conflict (path) do update set holder = excluded.holder, until = excluded.until
    where l.until < now() or l.holder = excluded.holder
  returning true into ok;
  return coalesce(ok, false);
end $$;

-- من أنا، وأسماء المستخدمين
create or replace function public.inv_whoami() returns jsonb
language sql stable security definer set search_path = public, auth as $$
  select jsonb_build_object('id', u.id, 'name', coalesce(nullif(u.raw_user_meta_data->>'name',''), split_part(u.email,'@',1)),
    'username', split_part(u.email,'@',1), 'isOwner', public.tl_is_owner(), 'role', public.inv_role())
  from auth.users u where u.id = auth.uid()
$$;

create or replace function public.inv_profiles(p_ids text[]) returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if public.inv_role() is null then return '{}'::jsonb; end if;
  return coalesce((select jsonb_object_agg(u.id::text, jsonb_build_object('name',
      coalesce(nullif(u.raw_user_meta_data->>'name',''), split_part(u.email,'@',1)), 'username', split_part(u.email,'@',1)))
    from auth.users u where u.id::text = any(p_ids)), '{}'::jsonb);
end $$;

-- إضافة مستخدم تحقيقات بكلمة مرور جاهزة — لمدير نظام التحقيقات فقط
create or replace function public.inv_admin_create_user(p_username text, p_password text, p_name text) returns uuid
language plpgsql security definer set search_path = public, auth, extensions as $$
declare v_email text := public.tl_user_email(p_username); v_id uuid;
begin
  if public.inv_role() is distinct from 'admin' then raise exception 'not_allowed'; end if;
  if length(coalesce(p_password,'')) < 8 then raise exception 'weak_password'; end if;
  if v_email !~ '^[a-z0-9._+-]+@[a-z0-9.-]+$' then raise exception 'bad_username'; end if;
  select id into v_id from auth.users where lower(email) = v_email;
  if v_id is not null then raise exception 'user_exists'; end if;
  v_id := gen_random_uuid();
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    crypt(p_password, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('name', trim(p_name), 'app', 'inv'), now(), now(),
    '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());
  return v_id;
end $$;

-- تعيين كلمة مرور لمستخدم تحقيقات — لمدير النظام فقط، ولا يمس حسابات المساعد القانوني
create or replace function public.inv_admin_set_password(p_uid uuid, p_password text) returns void
language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  if public.inv_role() is distinct from 'admin' then raise exception 'not_allowed'; end if;
  if length(coalesce(p_password,'')) < 8 then raise exception 'weak_password'; end if;
  if exists (select 1 from auth.users u join public.members m on lower(m.email) = lower(u.email) where u.id = p_uid)
    then raise exception 'legal_member'; end if;
  update auth.users set encrypted_password = crypt(p_password, gen_salt('bf')), updated_at = now() where id = p_uid;
  if not found then raise exception 'user_not_found'; end if;
end $$;

-- حذف مستخدم تحقيقات: يلغي دوره، ويحذف حسابه إن لم يكن من مستخدمي المساعد القانوني
create or replace function public.inv_admin_delete_user(p_uid uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if public.inv_role() is distinct from 'admin' then raise exception 'not_allowed'; end if;
  if p_uid = auth.uid() then raise exception 'cannot_delete_self'; end if;
  delete from public.inv_docs where path = 'roles/' || p_uid::text;
  if not exists (select 1 from auth.users u join public.members m on lower(m.email) = lower(u.email) where u.id = p_uid) then
    delete from auth.users where id = p_uid;
  end if;
end $$;

revoke all on function public.inv_admin_create_user(text,text,text), public.inv_admin_set_password(uuid,text),
  public.inv_admin_delete_user(uuid), public.inv_profiles(text[]), public.inv_whoami(), public.inv_acquire(text,text,integer),
  public.inv_update(text,jsonb), public.inv_can_write(text,boolean), public.inv_role() from public, anon;
grant execute on function public.inv_admin_create_user(text,text,text), public.inv_admin_set_password(uuid,text),
  public.inv_admin_delete_user(uuid), public.inv_profiles(text[]), public.inv_whoami(), public.inv_acquire(text,text,integer),
  public.inv_update(text,jsonb), public.inv_can_write(text,boolean), public.inv_role() to authenticated;
revoke execute on function public.inv_docs_touch() from public, anon, authenticated;
grant select, insert, update, delete on public.inv_docs to authenticated;
revoke all on public.inv_docs from anon;

-- الملفات والأدلة: مخزن خاص لا يُفتح إلا بدور في نظام التحقيقات
insert into storage.buckets (id, name, public, file_size_limit)
values ('inv-files', 'inv-files', false, 33554432) on conflict (id) do nothing;
drop policy if exists inv_files_sel on storage.objects;
create policy inv_files_sel on storage.objects for select to authenticated
  using (bucket_id = 'inv-files' and public.inv_role() is not null);
drop policy if exists inv_files_ins on storage.objects;
create policy inv_files_ins on storage.objects for insert to authenticated
  with check (bucket_id = 'inv-files' and public.inv_role() in ('admin','investigator','approver'));
drop policy if exists inv_files_del on storage.objects;
create policy inv_files_del on storage.objects for delete to authenticated
  using (bucket_id = 'inv-files' and public.inv_role() = 'admin');

-- التحديث المباشر
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'inv_docs') then
    execute 'alter publication supabase_realtime add table public.inv_docs';
  end if;
end $$;

alter function public.inv_merge(jsonb, jsonb) set search_path = public;

-- إضافة مستخدم للتحقيقات: ينشئ حساباً جديداً، أو يستخدم حساباً موجوداً (مثل حساب في المساعد القانوني) دون تغيير كلمة مروره
create or replace function public.inv_admin_add_user(p_username text, p_password text, p_name text) returns jsonb
language plpgsql security definer set search_path = public, auth, extensions as $$
declare v_email text := public.tl_user_email(p_username); v_id uuid; v_name text;
begin
  if public.inv_role() is distinct from 'admin' then raise exception 'not_allowed'; end if;
  if v_email !~ '^[a-z0-9._+-]+@[a-z0-9.-]+$' then raise exception 'bad_username'; end if;
  select id, coalesce(nullif(raw_user_meta_data->>'name',''), split_part(email,'@',1)) into v_id, v_name from auth.users where lower(email) = v_email;
  if v_id is not null then
    if v_id = auth.uid() then raise exception 'is_self'; end if;
    if exists (select 1 from public.members m where lower(m.email) = v_email and m.role = 'owner') then raise exception 'is_owner'; end if;
    return jsonb_build_object('id', v_id, 'existing', true, 'name', v_name);
  end if;
  v_id := public.inv_admin_create_user(p_username, p_password, p_name);
  return jsonb_build_object('id', v_id, 'existing', false, 'name', trim(p_name));
end $$;
revoke all on function public.inv_admin_add_user(text,text,text) from public, anon;
grant execute on function public.inv_admin_add_user(text,text,text) to authenticated;
