-- رابط الجملة: ثلاث خانات (طلب جديد، تحديث سند، ورقة تصديق) + المبلغ والكفيل الضامن ونوع المنشأة.
alter table public.inbox_tasks add column if not exists meta jsonb;

-- الملفات اللي تنتظر ورقة تصديق الغرفة: اسم المنشأة ورقم الملف فقط
create or replace function public.wh_att_waiting() returns table(id text, name text, ref text)
language sql stable security definer set search_path = public as $$
  select split_part(r.path, '/', 2), coalesce(nullif(trim(r.data->>'trade_name'), ''), nullif(trim(r.data->>'title'), ''), 'منشأة'),
         coalesce(nullif(trim(r.data->>'ref_no'), ''), '')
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

create or replace function public.wh_link_att_list(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' or not exists (select 1 from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active)
  then return jsonb_build_object('status', 'invalid'); end if;
  return jsonb_build_object('status', 'ok', 'items', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'ref', w.ref)) from public.wh_att_waiting() w), '[]'::jsonb));
end $$;

create or replace function public.wh_link_submit(p_token text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  l public.wh_intake_links;
  v_kind text; v_trade text; v_cr text; v_sender text; v_phone text; v_msg text; v_entity text; v_code text; v_cid text;
  v_amt numeric; g jsonb; g_name text; g_nat text; g_id text; g_mob text; v_guar jsonb := null;
  files jsonb; f jsonb; total bigint := 0; sz bigint; v_name text; v_mime text; v_b64 text;
  tid text; names text[] := '{}'; v_subject text; v_tkind text; v_ref text; v_party text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status', 'invalid'); end if;
  select * into l from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active for update;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if (select count(*) from public.inbox_tasks t where t.source = 'link' and t.folder_id = l.id::text and t.created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.inbox_tasks t where t.source = 'link' and t.folder_id = l.id::text and t.created_at > now() - interval '1 day') >= 80
  then return jsonb_build_object('status', 'busy'); end if;
  if jsonb_typeof(p_payload) <> 'object' then raise exception 'bad_input'; end if;

  v_kind := coalesce(nullif(p_payload->>'kind', ''), 'new');
  if v_kind not in ('new', 'bond', 'attest') then raise exception 'bad_input'; end if;
  v_sender := regexp_replace(trim(coalesce(p_payload->>'sender', '')), '[[:cntrl:]]', '', 'g');
  v_phone := regexp_replace(translate(coalesce(p_payload->>'phone', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9+]', '', 'g');
  v_msg := trim(coalesce(p_payload->>'message', ''));
  files := coalesce(p_payload->'files', '[]'::jsonb);
  if length(v_sender) not between 2 and 100 or length(v_phone) > 16 or length(v_msg) > 4000
     or jsonb_typeof(files) <> 'array' or jsonb_array_length(files) not between 1 and 12
  then raise exception 'bad_input'; end if;

  -- المبلغ والكفيل الضامن (طلب جديد وتحديث سند)
  if v_kind in ('new', 'bond') then
    begin v_amt := nullif(regexp_replace(translate(coalesce(p_payload->>'amount', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9.]', '', 'g'), '')::numeric;
    exception when others then raise exception 'bad_input'; end;
    if v_amt is null or v_amt <= 0 or v_amt > 1000000000 then raise exception 'bad_amount'; end if;
    if v_amt >= 150000 then
      g := coalesce(p_payload->'guarantor', '{}'::jsonb);
      if jsonb_typeof(g) <> 'object' then raise exception 'bad_guarantor'; end if;
      g_name := left(regexp_replace(trim(coalesce(g->>'name', '')), '[[:cntrl:]]', '', 'g'), 120);
      g_nat := left(regexp_replace(trim(coalesce(g->>'nat', '')), '[[:cntrl:]]', '', 'g'), 40);
      g_id := regexp_replace(translate(coalesce(g->>'id', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g');
      g_mob := regexp_replace(translate(coalesce(g->>'mobile', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9+]', '', 'g');
      if length(g_name) < 3 or g_id !~ '^[0-9]{10}$' or length(g_mob) > 16 then raise exception 'bad_guarantor'; end if;
      v_guar := jsonb_build_object('name', g_name, 'nat', g_nat, 'id', g_id, 'mobile', g_mob);
    end if;
  end if;

  if v_kind = 'new' then
    v_trade := regexp_replace(trim(coalesce(p_payload->>'trade_name', '')), '[[:cntrl:]]', '', 'g');
    v_cr := regexp_replace(translate(coalesce(p_payload->>'cr_no', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '\D', '', 'g');
    v_entity := coalesce(p_payload->>'entity', '');
    if length(v_trade) not between 2 and 200 or (v_cr <> '' and v_cr !~ '^[0-9]{10}$') or v_entity not in ('', 'مؤسسة', 'شركة')
    then raise exception 'bad_input'; end if;
    v_tkind := 'wholesale'; v_subject := 'طلب جملة: ' || v_trade; v_ref := nullif(v_cr, ''); v_party := v_trade;
  elsif v_kind = 'bond' then
    v_code := left(trim(coalesce(p_payload->>'customer_code', '')), 40);
    if length(v_code) < 1 then raise exception 'bad_input'; end if;
    select split_part(r.path, '/', 2), coalesce(nullif(trim(r.data->>'trade_name'), ''), 'منشأة') into v_cid, v_party
      from public.records r where r.path like 'contracts/%' and r.data->>'fileKind' = 'جملة'
       and lower(trim(r.data->>'customer_code')) = lower(v_code) limit 1;
    if v_cid is null then return jsonb_build_object('status', 'no_code'); end if;
    v_tkind := 'bond_update'; v_subject := 'تحديث سند: ' || v_party; v_ref := v_code;
  else
    v_cid := trim(coalesce(p_payload->>'contract_id', ''));
    select w.name, nullif(w.ref, '') into v_party, v_ref from public.wh_att_waiting() w where w.id = v_cid;
    if v_party is null then return jsonb_build_object('status', 'not_waiting'); end if;
    v_tkind := 'attest_doc'; v_subject := 'ورقة تصديق: ' || v_party;
  end if;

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
  insert into public.inbox_tasks (id, source, kind, subject, sender, summary, ref_no, received_at, status, party, folder_id, meta)
  values (tid, 'link', v_tkind, v_subject, v_sender || case when v_phone <> '' then ' — ' || v_phone else '' end,
    nullif(v_msg, ''), v_ref, now(), 'new', v_party, l.id::text,
    jsonb_strip_nulls(jsonb_build_object('kind', v_kind, 'amount', v_amt, 'entity', nullif(v_entity, ''), 'guarantor', v_guar,
      'contract_id', v_cid, 'customer_code', v_code)));
  for f in select * from jsonb_array_elements(files) loop
    insert into public.inbox_files (task_id, name, mime, b64, size_bytes)
    values (tid, regexp_replace(trim(f->>'name'), '[[:cntrl:]/\\]', '', 'g'), lower(f->>'mime'), f->>'b64',
      octet_length(decode(f->>'b64', 'base64')));
  end loop;
  update public.wh_intake_links set last_used_at = now() where id = l.id;
  return jsonb_build_object('status', 'ok', 'ref', right(tid, 6));
end $$;

revoke all on function public.wh_link_att_list(text) from public;
grant execute on function public.wh_link_att_list(text) to anon, authenticated;
revoke all on function public.wh_link_submit(text, jsonb) from public;
grant execute on function public.wh_link_submit(text, jsonb) to anon, authenticated;
