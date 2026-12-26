-- رابط طلبات الجملة: قسم الجملة يرفع الطلب من رابط خاص (بدون حساب)، فيصل إلى «مهامي» للمالك.
-- الرابط يستقبل فقط ولا يعرض أي بيانات. يحفظ في القاعدة بصمة SHA-256 للرمز فقط.
create table if not exists public.wh_intake_links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  label text not null default '',
  active boolean not null default true,
  created_by text default lower(coalesce(auth.jwt()->>'email','')),
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.wh_intake_links enable row level security;
revoke all on public.wh_intake_links from anon, authenticated;

create or replace function public.wh_link_hash(p_token text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex')
$$;
revoke all on function public.wh_link_hash(text) from public, anon, authenticated;

-- إنشاء رابط جديد (المالك فقط). يرجع الرمز مرة واحدة.
create or replace function public.wh_link_create(p_label text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare t text; lid uuid;
begin
  if public.my_role() is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  if (select count(*) from public.wh_intake_links where active) >= 5 then raise exception 'too_many_links'; end if;
  t := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.wh_intake_links (token_hash, label) values (public.wh_link_hash(t), left(trim(coalesce(p_label, '')), 80))
  returning id into lid;
  return jsonb_build_object('id', lid, 'token', t);
end $$;

-- إيقاف رابط (المالك فقط)
create or replace function public.wh_link_revoke(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.wh_intake_links set active = false where id = p_id;
end $$;

-- قائمة الروابط (المالك فقط) بدون الرموز
create or replace function public.wh_link_list() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'label', l.label, 'active', l.active, 'created_at', l.created_at,
      'last_used_at', l.last_used_at) order by l.created_at desc) from public.wh_intake_links l), '[]'::jsonb);
end $$;

-- فتح الرابط من قسم الجملة: يرجع هل هو صالح فقط
create or replace function public.wh_link_get(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status', 'invalid'); end if;
  if exists (select 1 from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active)
  then return jsonb_build_object('status', 'ok'); end if;
  return jsonb_build_object('status', 'invalid');
end $$;

-- إرسال طلب جملة: يُحفظ في «مهامي» مع أوراقه
create or replace function public.wh_link_submit(p_token text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  l public.wh_intake_links;
  v_trade text; v_cr text; v_sender text; v_phone text; v_msg text;
  files jsonb; f jsonb; total bigint := 0; sz bigint; v_name text; v_mime text; v_b64 text;
  tid text; names text[] := '{}';
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status', 'invalid'); end if;
  select * into l from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active for update;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if (select count(*) from public.inbox_tasks t where t.source = 'link' and t.folder_id = l.id::text and t.created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.inbox_tasks t where t.source = 'link' and t.folder_id = l.id::text and t.created_at > now() - interval '1 day') >= 80
  then return jsonb_build_object('status', 'busy'); end if;
  if jsonb_typeof(p_payload) <> 'object' then raise exception 'bad_input'; end if;
  v_trade := regexp_replace(trim(coalesce(p_payload->>'trade_name', '')), '[[:cntrl:]]', '', 'g');
  v_cr := regexp_replace(translate(coalesce(p_payload->>'cr_no', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g');
  v_sender := regexp_replace(trim(coalesce(p_payload->>'sender', '')), '[[:cntrl:]]', '', 'g');
  v_phone := regexp_replace(translate(coalesce(p_payload->>'phone', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9+]', '', 'g');
  v_msg := trim(coalesce(p_payload->>'message', ''));
  files := coalesce(p_payload->'files', '[]'::jsonb);
  if length(v_trade) not between 2 and 200 or length(v_sender) not between 2 and 100 or length(v_phone) > 16
     or (v_cr <> '' and v_cr !~ '^[0-9]{10}$') or length(v_msg) > 4000
     or jsonb_typeof(files) <> 'array' or jsonb_array_length(files) not between 1 and 12
  then raise exception 'bad_input'; end if;
  for f in select * from jsonb_array_elements(files) loop
    v_name := regexp_replace(trim(coalesce(f->>'name', '')), '[[:cntrl:]/\\]', '', 'g');
    v_mime := lower(coalesce(f->>'mime', ''));
    v_b64 := coalesce(f->>'b64', '');
    if length(v_name) not between 1 and 150 or v_mime not in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
       or v_b64 !~ '^[A-Za-z0-9+/]+={0,2}$' then raise exception 'bad_file'; end if;
    sz := octet_length(decode(v_b64, 'base64'));
    if sz < 1 or sz > 5242880 then raise exception 'file_too_big'; end if;
    total := total + sz;
    if v_name = any(names) then raise exception 'bad_file'; end if;
    names := names || v_name;
  end loop;
  if total > 16777216 then raise exception 'files_too_big'; end if;
  tid := 'wh-' || replace(gen_random_uuid()::text, '-', '');
  insert into public.inbox_tasks (id, source, kind, subject, sender, summary, ref_no, received_at, status, party, folder_id)
  values (tid, 'link', 'wholesale', 'طلب جملة: ' || v_trade, v_sender || case when v_phone <> '' then ' — ' || v_phone else '' end,
    nullif(v_msg, ''), nullif(v_cr, ''), now(), 'new', v_trade, l.id::text);
  for f in select * from jsonb_array_elements(files) loop
    insert into public.inbox_files (task_id, name, mime, b64, size_bytes)
    values (tid, regexp_replace(trim(f->>'name'), '[[:cntrl:]/\\]', '', 'g'), lower(f->>'mime'), f->>'b64',
      octet_length(decode(f->>'b64', 'base64')));
  end loop;
  update public.wh_intake_links set last_used_at = now() where id = l.id;
  return jsonb_build_object('status', 'ok', 'ref', right(tid, 6));
end $$;

revoke all on function public.wh_link_create(text) from public, anon;
revoke all on function public.wh_link_revoke(uuid) from public, anon;
revoke all on function public.wh_link_list() from public, anon;
grant execute on function public.wh_link_create(text) to authenticated;
grant execute on function public.wh_link_revoke(uuid) to authenticated;
grant execute on function public.wh_link_list() to authenticated;
revoke all on function public.wh_link_get(text) from public;
revoke all on function public.wh_link_submit(text, jsonb) from public;
grant execute on function public.wh_link_get(text) to anon, authenticated;
grant execute on function public.wh_link_submit(text, jsonb) to anon, authenticated;
