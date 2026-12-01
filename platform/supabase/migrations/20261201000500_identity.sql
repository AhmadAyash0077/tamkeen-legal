-- الهوية: لا حساب دون دعوة، وصلاحيات جداول الأساس، ودوال الإدارة

-- إنشاء الملف الشخصي من الدعوة. أي مستخدم يُنشأ في auth.users دون دعوة مفتوحة يُرفض،
-- حتى لو فُعِّل التسجيل العام في إعدادات Supabase بالخطأ.
create or replace function app.tg_user_from_invitation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare inv app.invitations;
begin
  select * into inv from app.invitations
   where lower(email) = lower(new.email) and accepted_at is null and revoked_at is null and expires_at > now()
   order by created_at desc limit 1;
  if not found then
    raise exception 'invitation_required' using errcode = '42501';
  end if;
  insert into app.profiles (id, email, full_name, company_id, branch_id, max_confidentiality)
  values (new.id, lower(new.email), inv.full_name,
          (select company_id from app.branches where id = inv.branch_id), inv.branch_id, inv.max_confidentiality);
  insert into app.user_roles (user_id, role_key, branch_id, granted_by) values (new.id, inv.role_key, inv.branch_id, inv.invited_by);
  update app.invitations set accepted_at = now() where id = inv.id;
  return new;
end $$;

drop trigger if exists app_user_from_invitation on auth.users;
create trigger app_user_from_invitation after insert on auth.users
  for each row execute function app.tg_user_from_invitation();

-- ───────── RLS لجداول الأساس ─────────
alter table app.companies enable row level security;
alter table app.branches enable row level security;
alter table app.departments enable row level security;
alter table app.profiles enable row level security;
alter table app.roles enable row level security;
alter table app.modules enable row level security;
alter table app.role_permissions enable row level security;
alter table app.user_roles enable row level security;
alter table app.user_permission_overrides enable row level security;
alter table app.invitations enable row level security;
alter table app.lookups enable row level security;
alter table app.custom_fields enable row level security;
alter table app.ref_counters enable row level security;
alter table app.record_tables enable row level security;
alter table app.audit_log enable row level security;
alter table app.access_log enable row level security;

-- القراءة لكل مستخدم فعّال
create policy read_active on app.companies for select to authenticated using ((app.current_profile()).id is not null);
create policy read_active on app.branches for select to authenticated using ((app.current_profile()).id is not null);
create policy read_active on app.departments for select to authenticated using ((app.current_profile()).id is not null);
create policy read_active on app.roles for select to authenticated using ((app.current_profile()).id is not null);
create policy read_active on app.modules for select to authenticated using ((app.current_profile()).id is not null);
create policy read_active on app.lookups for select to authenticated using ((app.current_profile()).id is not null);
create policy read_active on app.custom_fields for select to authenticated using ((app.current_profile()).id is not null);
create policy read_active on app.record_tables for select to authenticated using ((app.current_profile()).id is not null);

-- الكتابة لمن يملك صلاحية الإعدادات
create policy settings_write on app.companies for all to authenticated using (app.can('settings','edit')) with check (app.can('settings','edit'));
create policy settings_write on app.branches for all to authenticated using (app.can('settings','edit')) with check (app.can('settings','edit'));
create policy settings_write on app.departments for all to authenticated using (app.can('settings','edit')) with check (app.can('settings','edit'));
create policy settings_write on app.modules for update to authenticated using (app.can('settings','edit')) with check (app.can('settings','edit'));
create policy settings_write on app.lookups for all to authenticated using (app.can('settings','edit')) with check (app.can('settings','edit'));
create policy settings_write on app.custom_fields for all to authenticated using (app.can('settings','edit')) with check (app.can('settings','edit'));

-- الملفات الشخصية: كل مستخدم يرى ملفه، ومدير المستخدمين يرى الجميع. أسماء الزملاء متاحة للإسناد.
create policy own_or_admin on app.profiles for select to authenticated
  using (id = auth.uid() or (app.current_profile()).id is not null);
create policy admin_update on app.profiles for update to authenticated
  using (app.can('users','edit')) with check (app.can('users','edit'));

-- الصلاحيات: الاطلاع للمستخدم على أدواره، والإدارة لمدير المستخدمين
create policy read_perm on app.role_permissions for select to authenticated using ((app.current_profile()).id is not null);
create policy admin_perm on app.role_permissions for all to authenticated using (app.can('users','edit')) with check (app.can('users','edit'));
create policy read_roles on app.user_roles for select to authenticated using (user_id = auth.uid() or app.can('users','view'));
create policy admin_roles on app.user_roles for all to authenticated using (app.can('users','edit')) with check (app.can('users','edit'));
create policy read_ovr on app.user_permission_overrides for select to authenticated using (user_id = auth.uid() or app.can('users','view'));
create policy admin_ovr on app.user_permission_overrides for all to authenticated using (app.can('users','edit')) with check (app.can('users','edit'));
create policy admin_inv on app.invitations for all to authenticated using (app.can('users','create')) with check (app.can('users','create'));

-- السجلات الرقابية: قراءة فقط لمن يملك صلاحية سجل التدقيق
create policy audit_read on app.audit_log for select to authenticated using (app.can('audit','view'));
create policy access_read on app.access_log for select to authenticated using (app.can('audit','view') or user_id = auth.uid());

grant select on app.companies, app.branches, app.departments, app.roles, app.modules, app.lookups,
  app.custom_fields, app.record_tables, app.profiles, app.role_permissions, app.user_roles,
  app.user_permission_overrides, app.invitations, app.audit_log, app.access_log to authenticated;
grant insert, update, delete on app.companies, app.branches, app.departments, app.lookups, app.custom_fields,
  app.role_permissions, app.user_roles, app.user_permission_overrides, app.invitations to authenticated;
grant update on app.modules, app.profiles to authenticated;

-- منع المستخدم من رفع صلاحياته بتعديل ملفه أو أدواره بنفسه
create or replace function app.tg_no_self_escalation() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and coalesce(new.user_id, old.user_id) = auth.uid() then
    raise exception 'cannot_change_own_permissions' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger no_self_escalation before insert or update or delete on app.user_roles
  for each row execute function app.tg_no_self_escalation();
create trigger no_self_escalation before insert or update or delete on app.user_permission_overrides
  for each row execute function app.tg_no_self_escalation();

create or replace function app.tg_profile_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null and new.id = auth.uid() and (
       new.max_confidentiality <> old.max_confidentiality or new.is_active <> old.is_active
       or new.mfa_required <> old.mfa_required or new.email <> old.email) then
    raise exception 'cannot_change_own_permissions' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger profile_guard before update on app.profiles for each row execute function app.tg_profile_guard();

-- تدقيق تغييرات الصلاحيات
do $$ declare t text; begin
  foreach t in array array['profiles','user_roles','user_permission_overrides','role_permissions','invitations','modules','branches','companies'] loop
    execute format('create trigger audit after insert or update or delete on app.%I for each row execute function app.tg_audit()', t);
  end loop;
end $$;
