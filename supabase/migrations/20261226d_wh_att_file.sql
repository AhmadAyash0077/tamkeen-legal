-- ملف التصديق: الشؤون القانونية ترسل الملف لقسم الجملة من البرنامج بدل الواتس.
-- يظهر فقط للملف اللي أرسله المالك (attFile) وما دام ينتظر التصديق. التحميل برابط موقّع لمدة 5 دقائق من الدالة السحابية wh-file.
drop function if exists public.wh_link_att_list(text);
drop function if exists public.wh_att_waiting();
create function public.wh_att_waiting()
returns table(id text, name text, ref text, file_name text, file_blob text)
language sql stable security definer set search_path = public as $$
  select split_part(r.path, '/', 2), coalesce(nullif(trim(r.data->>'trade_name'), ''), nullif(trim(r.data->>'title'), ''), 'منشأة'),
         coalesce(nullif(trim(r.data->>'ref_no'), ''), ''),
         case when coalesce(r.data#>>'{attFile,blob}', '') ~ '^[0-9a-f]{32}$' then left(coalesce(r.data#>>'{attFile,name}', 'ملف.pdf'), 120) end,
         case when coalesce(r.data#>>'{attFile,blob}', '') ~ '^[0-9a-f]{32}$' then r.data#>>'{attFile,blob}' end
  from public.records r
  where r.path like 'contracts/%'
    and r.data->>'fileKind' = 'جملة'
    and coalesce(r.data->>'status', '') not in ('ساري', 'منتهٍ', 'ملغى', 'مرفوض')
    and coalesce(r.data#>>'{stages,chamberAt}', '') = ''
    and (jsonb_array_length(coalesce(r.data->'bondLog', '[]'::jsonb)) = 0 or coalesce(r.data#>>'{fullRenewal,at}', '') <> '')
    and (r.data->>'attWait' = 'true'
         or (r.data->>'attWait' is null and coalesce(r.data->>'createdAt', '') >= '2026-12-26' and coalesce(r.data->>'bond_type', '') <> ''))
  order by r.data->>'createdAt' desc nulls last
  limit 100
$$;
revoke all on function public.wh_att_waiting() from public, anon, authenticated;

create function public.wh_link_att_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' or not exists (select 1 from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active)
  then return jsonb_build_object('status', 'invalid'); end if;
  return jsonb_build_object('status', 'ok', 'items', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'ref', w.ref, 'file', w.file_name)) from public.wh_att_waiting() w), '[]'::jsonb));
end $$;
revoke all on function public.wh_link_att_list(text) from public;
grant execute on function public.wh_link_att_list(text) to anon, authenticated;

-- للدالة السحابية فقط: يتحقق من الرابط والملف ويرجع مكان الملف
create or replace function public.wh_link_att_file(p_token text, p_id text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare w record;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' or not exists (select 1 from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active)
  then return jsonb_build_object('status', 'invalid'); end if;
  select * into w from public.wh_att_waiting() a where a.id = p_id and a.file_blob is not null limit 1;
  if w.id is null then return jsonb_build_object('status', 'no_file'); end if;
  return jsonb_build_object('status', 'ok', 'blob', w.file_blob, 'name', w.file_name);
end $$;
revoke all on function public.wh_link_att_file(text, text) from public, anon, authenticated;
grant execute on function public.wh_link_att_file(text, text) to service_role;
