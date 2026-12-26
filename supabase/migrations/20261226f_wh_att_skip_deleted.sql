-- الملف المحذوف (deleted=true) ما يطلع لقسم الجملة في «بانتظار التصديق».
create or replace function public.wh_att_waiting()
returns table(id text, name text, ref text, file_name text, file_blob text)
language sql stable security definer set search_path = public as $$
  select split_part(r.path, '/', 2), coalesce(nullif(trim(r.data->>'trade_name'), ''), nullif(trim(r.data->>'title'), ''), 'منشأة'),
         coalesce(nullif(trim(r.data->>'ref_no'), ''), ''),
         case when coalesce(r.data#>>'{attFile,blob}', '') ~ '^[0-9a-f]{32}$' then left(coalesce(r.data#>>'{attFile,name}', 'ملف.pdf'), 120) end,
         case when coalesce(r.data#>>'{attFile,blob}', '') ~ '^[0-9a-f]{32}$' then r.data#>>'{attFile,blob}' end
  from public.records r
  where r.path like 'contracts/%'
    and r.data->>'fileKind' = 'جملة'
    and coalesce(r.data->>'deleted', '') <> 'true'
    and coalesce(r.data->>'status', '') not in ('ساري', 'منتهٍ', 'ملغى', 'مرفوض')
    and coalesce(r.data#>>'{stages,chamberAt}', '') = ''
    and (jsonb_array_length(coalesce(r.data->'bondLog', '[]'::jsonb)) = 0 or coalesce(r.data#>>'{fullRenewal,at}', '') <> '')
    and (r.data->>'attWait' = 'true'
         or (r.data->>'attWait' is null and coalesce(r.data->>'createdAt', '') >= '2026-12-26' and coalesce(r.data->>'bond_type', '') <> ''))
  order by r.data->>'createdAt' desc nulls last
  limit 100
$$;
revoke all on function public.wh_att_waiting() from public, anon, authenticated;
