-- روابط إجابة الموظف: رابط سري لمرة واحدة، يحفظ في القاعدة مشفراً (بصمة SHA-256 فقط)
create table if not exists public.inv_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  case_id text not null,
  minute_id text not null,
  emp_name text not null default '',
  case_no text not null default '',
  questions jsonb not null,
  answers jsonb,
  expires_at timestamptz not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  opened_at timestamptz,
  submitted_at timestamptz,
  revoked boolean not null default false
);
create index if not exists inv_links_minute on public.inv_links (minute_id, created_at desc);
alter table public.inv_links enable row level security;
revoke all on public.inv_links from anon, authenticated;
grant select on public.inv_links to authenticated;
drop policy if exists inv_links_read on public.inv_links;
create policy inv_links_read on public.inv_links for select to authenticated
  using (public.inv_role() in ('admin', 'investigator', 'approver'));

create or replace function public.inv_link_hash(p_token text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;

-- إنشاء رابط (المحقق أو المدير فقط)
create or replace function public.inv_link_create(p_case text, p_minute text, p_emp text, p_case_no text, p_questions jsonb, p_days int)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare t text; n int; q jsonb; clean jsonb := '[]'::jsonb; lid uuid; exp timestamptz;
begin
  if coalesce(public.inv_role(), '') not in ('admin', 'investigator') then raise exception 'not_allowed' using errcode = '42501'; end if;
  if jsonb_typeof(p_questions) <> 'array' then raise exception 'bad_questions'; end if;
  n := jsonb_array_length(p_questions);
  if n < 1 or n > 60 then raise exception 'bad_questions'; end if;
  for q in select * from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q) <> 'string' or length(q #>> '{}') < 1 or length(q #>> '{}') > 2000 then raise exception 'bad_questions'; end if;
    clean := clean || jsonb_build_array(q #>> '{}');
  end loop;
  if length(coalesce(p_case, '')) not between 1 and 100 or length(coalesce(p_minute, '')) not between 1 and 100 then raise exception 'bad_input'; end if;
  exp := now() + make_interval(days => greatest(1, least(coalesce(p_days, 3), 14)));
  update public.inv_links set revoked = true where minute_id = p_minute and submitted_at is null and not revoked;
  t := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.inv_links (token_hash, case_id, minute_id, emp_name, case_no, questions, expires_at)
  values (public.inv_link_hash(t), p_case, p_minute, left(coalesce(p_emp, ''), 200), left(coalesce(p_case_no, ''), 60), clean, exp)
  returning id into lid;
  return jsonb_build_object('id', lid, 'token', t, 'expires_at', exp);
end $$;

-- إلغاء رابط
create or replace function public.inv_link_revoke(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(public.inv_role(), '') not in ('admin', 'investigator') then raise exception 'not_allowed' using errcode = '42501'; end if;
  update public.inv_links set revoked = true where id = p_id and submitted_at is null;
end $$;

-- فتح الرابط من الموظف (بدون حساب): يرجع الأسئلة فقط
create or replace function public.inv_link_get(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.inv_links;
begin
  if length(coalesce(p_token, '')) <> 48 then return jsonb_build_object('status', 'invalid'); end if;
  select * into l from public.inv_links where token_hash = public.inv_link_hash(p_token);
  if not found or l.revoked then return jsonb_build_object('status', 'invalid'); end if;
  if l.submitted_at is not null then return jsonb_build_object('status', 'used'); end if;
  if l.expires_at < now() then return jsonb_build_object('status', 'expired'); end if;
  if l.opened_at is null then update public.inv_links set opened_at = now() where id = l.id; end if;
  return jsonb_build_object('status', 'ok', 'emp', l.emp_name, 'case_no', l.case_no, 'questions', l.questions, 'expires_at', l.expires_at);
end $$;

-- إرسال الإجابات (مرة واحدة)
create or replace function public.inv_link_submit(p_token text, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.inv_links; a jsonb; clean jsonb := '[]'::jsonb;
begin
  if length(coalesce(p_token, '')) <> 48 then return jsonb_build_object('status', 'invalid'); end if;
  select * into l from public.inv_links where token_hash = public.inv_link_hash(p_token) for update;
  if not found or l.revoked then return jsonb_build_object('status', 'invalid'); end if;
  if l.submitted_at is not null then return jsonb_build_object('status', 'used'); end if;
  if l.expires_at < now() then return jsonb_build_object('status', 'expired'); end if;
  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) <> jsonb_array_length(l.questions) then raise exception 'bad_answers'; end if;
  for a in select * from jsonb_array_elements(p_answers) loop
    if jsonb_typeof(a) <> 'string' or length(a #>> '{}') > 10000 then raise exception 'bad_answers'; end if;
    clean := clean || jsonb_build_array(a #>> '{}');
  end loop;
  update public.inv_links set answers = clean, submitted_at = now() where id = l.id;
  return jsonb_build_object('status', 'ok');
end $$;

revoke all on function public.inv_link_create(text, text, text, text, jsonb, int) from public, anon;
revoke all on function public.inv_link_revoke(uuid) from public, anon;
revoke all on function public.inv_link_hash(text) from public, anon, authenticated;
grant execute on function public.inv_link_create(text, text, text, text, jsonb, int) to authenticated;
grant execute on function public.inv_link_revoke(uuid) to authenticated;
grant execute on function public.inv_link_get(text) to anon, authenticated;
grant execute on function public.inv_link_submit(text, jsonb) to anon, authenticated;

-- قائمة روابط محضر (لفريق التحقيق)
create or replace function public.inv_link_list(p_minute text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.inv_role(), '') not in ('admin', 'investigator', 'approver') then raise exception 'not_allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'created_at', created_at, 'expires_at', expires_at, 'opened_at', opened_at,
    'submitted_at', submitted_at, 'revoked', revoked, 'questions', questions, 'answers', answers) order by created_at desc)
    from (select * from public.inv_links where minute_id = p_minute order by created_at desc limit 5) x), '[]'::jsonb);
end $$;
revoke all on function public.inv_link_list(text) from public, anon;
grant execute on function public.inv_link_list(text) to authenticated;
