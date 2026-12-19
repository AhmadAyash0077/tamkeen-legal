-- توقيع الموظف في رابط الإجابة
alter table public.inv_links add column if not exists signature text;

drop function if exists public.inv_link_submit(text, jsonb);
create or replace function public.inv_link_submit(p_token text, p_answers jsonb, p_sig text) returns jsonb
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
  if p_sig is null or p_sig !~ '^data:image/(png|jpeg);base64,[A-Za-z0-9+/=]+$' or length(p_sig) > 300000 then raise exception 'bad_signature'; end if;
  update public.inv_links set answers = clean, signature = p_sig, submitted_at = now() where id = l.id;
  return jsonb_build_object('status', 'ok');
end $$;
revoke all on function public.inv_link_submit(text, jsonb, text) from public;
grant execute on function public.inv_link_submit(text, jsonb, text) to anon, authenticated;

create or replace function public.inv_link_list(p_minute text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.inv_role(), '') not in ('admin', 'investigator', 'approver') then raise exception 'not_allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'created_at', created_at, 'expires_at', expires_at, 'opened_at', opened_at,
    'submitted_at', submitted_at, 'revoked', revoked, 'questions', questions, 'answers', answers, 'signature', signature) order by created_at desc)
    from (select * from public.inv_links where minute_id = p_minute order by created_at desc limit 5) x), '[]'::jsonb);
end $$;
