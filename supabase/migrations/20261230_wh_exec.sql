-- طلب تنفيذ من رابط قسم الجملة بدل الإيميل: نفس بيانات النموذج الداخلي، ويوصل «مهامي»، ويبان في «طلباتي» مع نموذجه للطباعة والتوقيع.
-- وصول الطلب ما يعني إنه معتمد: التوقيعات على النموذج المطبوع.
create or replace function public.wh_link_submit(p_token text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  l public.wh_intake_links;
  v_kind text; v_trade text; v_cr text; v_sender text; v_phone text; v_msg text; v_entity text; v_code text; v_cid text;
  v_amt numeric; v_exc boolean := false; v_missing jsonb := '[]'::jsonb; g jsonb; g_name text; g_nat text; g_id text; g_mob text; v_guar jsonb := null;
  files jsonb; f jsonb; total bigint := 0; sz bigint; v_name text; v_mime text; v_b64 text;
  tid text; names text[] := '{}'; v_subject text; v_tkind text; v_ref text; v_party text;
  v_exec jsonb := null; v_branch text; v_unpaid numeric; v_bondv numeric; v_reason text; v_rep text; v_repm text; v_start text; v_last text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status', 'invalid'); end if;
  select * into l from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active for update;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if (select count(*) from public.inbox_tasks t where t.source = 'link' and t.folder_id = l.id::text and t.created_at > now() - interval '1 hour') >= 20
     or (select count(*) from public.inbox_tasks t where t.source = 'link' and t.folder_id = l.id::text and t.created_at > now() - interval '1 day') >= 80
  then return jsonb_build_object('status', 'busy'); end if;
  if jsonb_typeof(p_payload) <> 'object' then raise exception 'bad_input'; end if;

  v_kind := coalesce(nullif(p_payload->>'kind', ''), 'new');
  if v_kind not in ('new', 'bond', 'attest', 'exec') then raise exception 'bad_input'; end if;
  v_sender := regexp_replace(trim(coalesce(p_payload->>'sender', '')), '[[:cntrl:]]', '', 'g');
  v_phone := regexp_replace(translate(coalesce(p_payload->>'phone', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9+]', '', 'g');
  v_msg := trim(coalesce(p_payload->>'message', ''));
  files := coalesce(p_payload->'files', '[]'::jsonb);
  v_exc := v_kind in ('new', 'bond') and lower(coalesce(p_payload->>'exception', '')) = 'true';
  if jsonb_typeof(coalesce(p_payload->'missing', '[]'::jsonb)) = 'array' then
    select coalesce(jsonb_agg(left(regexp_replace(trim(x), '[[:cntrl:]]', '', 'g'), 60)), '[]'::jsonb) into v_missing
      from (select jsonb_array_elements_text(p_payload->'missing') x limit 12) q where trim(x) <> '';
  end if;
  if length(v_sender) not between 2 and 100 or length(v_phone) > 16 or length(v_msg) > 4000
     or jsonb_typeof(files) <> 'array' or jsonb_array_length(files) not between (case when v_exc then 0 else 1 end) and 12
  then raise exception 'bad_input'; end if;

  -- المبلغ والكفيل الضامن (طلب جديد وتحديث سند). «عليه استثناء» يخلي الكفيل اختياري، والشؤون القانونية تعتمد التعميد.
  if v_kind in ('new', 'bond') then
    begin v_amt := nullif(regexp_replace(translate(coalesce(p_payload->>'amount', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9.]', '', 'g'), '')::numeric;
    exception when others then raise exception 'bad_input'; end;
    if v_amt is null or v_amt <= 0 or v_amt > 1000000000 then raise exception 'bad_amount'; end if;
    g := coalesce(p_payload->'guarantor', '{}'::jsonb);
    if jsonb_typeof(g) not in ('object', 'null') then raise exception 'bad_guarantor'; end if;
    if jsonb_typeof(g) = 'null' then g := '{}'::jsonb; end if;
    if v_amt >= 150000 and (not v_exc or coalesce(trim(g->>'name'), '') <> '' or coalesce(trim(g->>'id'), '') <> '') then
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
    v_tkind := 'wholesale'; v_subject := 'طلب جملة: ' || v_trade || case when v_exc then ' (عليه استثناء)' else '' end; v_ref := nullif(v_cr, ''); v_party := v_trade;
  elsif v_kind = 'bond' then
    v_code := left(trim(coalesce(p_payload->>'customer_code', '')), 40);
    if length(v_code) < 1 then raise exception 'bad_input'; end if;
    select split_part(r.path, '/', 2), coalesce(nullif(trim(r.data->>'trade_name'), ''), 'منشأة') into v_cid, v_party
      from public.records r where r.path like 'contracts/%' and r.data->>'fileKind' = 'جملة'
       and lower(trim(r.data->>'customer_code')) = lower(v_code) limit 1;
    if v_cid is null then return jsonb_build_object('status', 'no_code'); end if;
    v_tkind := 'bond_update'; v_subject := 'تحديث سند: ' || v_party || case when v_exc then ' (عليه استثناء)' else '' end; v_ref := v_code;
  elsif v_kind = 'exec' then
    -- طلب تنفيذ من قسم الجملة: بيانات النموذج الداخلي. وصوله ما يعني إنه معتمد.
    v_trade := left(regexp_replace(trim(coalesce(p_payload->>'trade_name', '')), '[[:cntrl:]]', '', 'g'), 200);
    v_code := left(upper(regexp_replace(trim(coalesce(p_payload->>'customer_code', '')), '[[:cntrl:][:space:]]', '', 'g')), 40);
    v_branch := nullif(left(regexp_replace(trim(coalesce(p_payload->>'branch', '')), '[[:cntrl:]]', '', 'g'), 60), '');
    v_reason := left(regexp_replace(trim(coalesce(p_payload->>'reason', '')), '[[:cntrl:]]', ' ', 'g'), 2000);
    v_rep := nullif(left(regexp_replace(trim(coalesce(p_payload->>'rep', '')), '[[:cntrl:]]', '', 'g'), 100), '');
    v_repm := nullif(left(regexp_replace(translate(coalesce(p_payload->>'rep_mobile', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9+]', '', 'g'), 16), '');
    v_start := case when coalesce(p_payload->>'start', '') ~ '^\d{4}-\d{2}-\d{2}$' then p_payload->>'start' end;
    v_last := case when coalesce(p_payload->>'last', '') ~ '^\d{4}-\d{2}-\d{2}$' then p_payload->>'last' end;
    begin v_unpaid := nullif(regexp_replace(translate(coalesce(p_payload->>'unpaid', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9.]', '', 'g'), '')::numeric;
      v_bondv := nullif(regexp_replace(translate(coalesce(p_payload->>'bond_value', ''), '٠١٢٣٤٥٦٧٨٩', '0123456789'), '[^0-9.]', '', 'g'), '')::numeric;
    exception when others then raise exception 'bad_input'; end;
    if length(v_trade) < 2 or length(v_code) < 1 or length(v_reason) < 3 then raise exception 'bad_input'; end if;
    if v_unpaid is null or v_unpaid <= 0 or v_unpaid > 1000000000 or (v_bondv is not null and (v_bondv < 0 or v_bondv > 1000000000)) then raise exception 'bad_amount'; end if;
    select split_part(r.path, '/', 2) into v_cid from public.records r where r.path like 'contracts/%' and coalesce(r.data->>'deleted', '') <> 'true'
       and lower(trim(r.data->>'customer_code')) = lower(v_code) limit 1;
    v_tkind := 'execution'; v_subject := 'طلب تنفيذ: ' || v_trade; v_ref := v_code; v_party := v_trade; v_amt := v_unpaid;
    v_exec := jsonb_strip_nulls(jsonb_build_object('unpaid', v_unpaid, 'bond_value', v_bondv, 'reason', v_reason, 'rep', v_rep, 'rep_mobile', v_repm,
      'start', v_start, 'last', v_last, 'branch', v_branch));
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
  insert into public.inbox_tasks (id, source, kind, subject, sender, summary, ref_no, received_at, status, party, folder_id, branch, meta)
  values (tid, 'link', v_tkind, v_subject, v_sender || case when v_phone <> '' then ' — ' || v_phone else '' end,
    nullif(v_msg, ''), v_ref, now(), 'new', v_party, l.id::text, v_branch,
    jsonb_strip_nulls(jsonb_build_object('kind', v_kind, 'amount', v_amt, 'entity', nullif(v_entity, ''), 'guarantor', v_guar,
      'contract_id', v_cid, 'customer_code', v_code, 'exception', case when v_exc then true end, 'missing', case when (v_exc or v_kind = 'exec') and jsonb_array_length(v_missing) > 0 then v_missing end, 'exec', v_exec)));
  for f in select * from jsonb_array_elements(files) loop
    insert into public.inbox_files (task_id, name, mime, b64, size_bytes)
    values (tid, regexp_replace(trim(f->>'name'), '[[:cntrl:]/\\]', '', 'g'), lower(f->>'mime'), f->>'b64',
      octet_length(decode(f->>'b64', 'base64')));
  end loop;
  update public.wh_intake_links set last_used_at = now() where id = l.id;
  return jsonb_build_object('status', 'ok', 'ref', right(tid, 6));
end $$;
revoke all on function public.wh_link_submit(text, jsonb) from public;
grant execute on function public.wh_link_submit(text, jsonb) to anon, authenticated;

create or replace function public.tl_wh_notify_trg() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'link' then
    perform public.tl_push_send(
      (case new.kind when 'bond_update' then 'تحديث سند من قسم الجملة' when 'attest_doc' then 'ورقة تصديق من قسم الجملة' when 'execution' then 'طلب تنفيذ من قسم الجملة' else 'طلب جديد من قسم الجملة' end)
        || case when new.meta->>'exception' = 'true' then ' ⚠️ عليه استثناء' else '' end,
      coalesce(new.party, new.subject, ''), './#requests');
  end if;
  return new;
end $$;
revoke all on function public.tl_wh_notify_trg() from public, anon, authenticated;

create or replace function public.wh_link_mine(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l public.wh_intake_links; res jsonb := '[]'::jsonb; t record; c jsonb; q jsonb; cid text; steps jsonb; st jsonb;
  xr jsonb; frm jsonb; amt numeric; s_bond boolean; s_att boolean; s_sign boolean; live boolean; signed boolean; rdate text; cur text; tone text; exc text; files jsonb; qst text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status', 'invalid'); end if;
  select * into l from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  for t in select * from public.inbox_tasks x where x.source = 'link' and x.folder_id = l.id::text and x.created_at > now() - interval '120 days'
           order by x.received_at desc limit 80 loop
    c := null; q := null; cid := null; exc := null; xr := null; frm := null;
    select r.data into q from public.records r where r.path = 'requests/' || t.id;
    if t.kind in ('bond_update', 'attest_doc') then cid := nullif(t.meta->>'contract_id', '');
    elsif t.converted_to like 'contracts/%' then cid := split_part(t.converted_to, '/', 2);
    elsif q #>> '{whInbox,linked}' like 'contracts/%' then cid := split_part(q #>> '{whInbox,linked}', '/', 2);
    end if;
    if cid is not null then select r.data into c from public.records r where r.path = 'contracts/' || cid; end if;
    st := coalesce(c->'stages', '{}'::jsonb); rdate := to_char(t.received_at at time zone 'Asia/Riyadh', 'YYYY-MM-DD');
    qst := coalesce(q->>'status', '');
    begin amt := nullif(regexp_replace(coalesce(c->>'bond_amount', ''), '[^0-9.]', '', 'g'), '')::numeric; exception when others then amt := null; end;
    s_bond := c is not null and coalesce(c->>'bond_type', '') <> '' and coalesce(amt, 0) > 0
      and coalesce(c->>'bond_date', '') not in ('', 'null')
      and (amt < 150000 or (coalesce(trim(c#>>'{bondGuarantor,name}'), '') <> '' and coalesce(trim(c#>>'{bondGuarantor,id}'), '') <> '') or c#>>'{bondGuarantorWaiver,on}' = 'true');
    live := c is not null and c->>'status' = 'ساري';
    signed := c is not null and (coalesce(c#>>'{wf,signedAt}', '') <> '' or exists (select 1 from public.records d where d.path like 'docs/%'
      and d.data->'links' ? ('contracts:' || cid) and d.data->>'category' = 'العقد الموقّع' and coalesce(d.data->>'deleted', '') <> 'true'));
    if c ? 'whException' then exc := case when coalesce(c#>>'{whException,approvedAt}', '') <> '' then 'وصل تعميد الاستثناء' else 'عليه استثناء — بانتظار التعميد' end; end if;
    if t.kind = 'wholesale' then
      s_att := coalesce(st->>'chamberAt', '') <> '' and coalesce(st->>'bondSignedAt', '') <> '';
      steps := jsonb_build_array(
        jsonb_build_object('t', 'وصل للشؤون القانونية', 'ok', true),
        jsonb_build_object('t', 'انفتح ملف العميل', 'ok', c is not null and coalesce(c->>'deleted', '') <> 'true'),
        jsonb_build_object('t', 'بيانات السند', 'ok', live or s_bond),
        jsonb_build_object('t', 'تصديق الغرفة وتوقيع السند', 'ok', live or s_att),
        jsonb_build_object('t', 'العقد موقّع وكود العميل', 'ok', live or (signed and coalesce(trim(c->>'customer_code'), '') <> '')),
        jsonb_build_object('t', 'ساري ومحفوظ', 'ok', live));
    elsif t.kind = 'bond_update' then
      s_bond := c is not null and exists (select 1 from jsonb_array_elements(coalesce(c->'bondLog', '[]'::jsonb)) e where coalesce(e->>'at', '') >= rdate);
      s_sign := coalesce(st->>'bondSignedAt', '') >= rdate;
      steps := jsonb_build_array(
        jsonb_build_object('t', 'وصل للشؤون القانونية', 'ok', true),
        jsonb_build_object('t', 'السند الجديد انسجّل', 'ok', s_bond or qst in ('معتمد', 'مغلق')),
        jsonb_build_object('t', 'توقيع السند', 'ok', (s_bond and s_sign) or qst in ('معتمد', 'مغلق')),
        jsonb_build_object('t', 'تم التحديث', 'ok', (s_bond and s_sign and live) or qst in ('معتمد', 'مغلق')));
    elsif t.kind = 'execution' then
      if t.converted_to like 'executions/%' then select r.data into xr from public.records r where r.path = t.converted_to; end if;
      steps := jsonb_build_array(
        jsonb_build_object('t', 'وصل للشؤون القانونية', 'ok', true),
        jsonb_build_object('t', 'انفتح طلب التنفيذ', 'ok', xr is not null and coalesce(xr->>'deleted', '') <> 'true'),
        jsonb_build_object('t', 'انرفع الطلب في ناجز', 'ok', coalesce(trim(xr->>'reqNo'), '') <> ''),
        jsonb_build_object('t', 'انتهى الطلب', 'ok', coalesce(xr->>'status', '') = 'منتهي'));
      if xr is not null and (xr->>'status' = 'ملغى' or xr->>'deleted' = 'true') then qst := 'ملغى'; end if;
      frm := jsonb_strip_nulls(coalesce(t.meta->'exec', '{}'::jsonb) || jsonb_build_object('code', t.ref_no,
        'req_no', nullif(trim(coalesce(xr->>'reqNo', '')), ''), 'filed', coalesce(xr#>>'{filed,g}', case when jsonb_typeof(xr->'filed') = 'string' then xr->>'filed' end)));
    else
      steps := jsonb_build_array(
        jsonb_build_object('t', 'وصلت ورقة التصديق', 'ok', true),
        jsonb_build_object('t', 'انسجّل تصديق الغرفة', 'ok', coalesce(st->>'chamberAt', '') <> ''));
    end if;
    tone := 'wait';
    if qst in ('مرفوض', 'ملغى') or (t.kind = 'wholesale' and c is not null and c->>'deleted' = 'true') then
      cur := case when qst = 'مرفوض' then 'مرفوض' else 'انلغى' end; tone := 'bad';
    elsif not exists (select 1 from jsonb_array_elements(steps) e where e->>'ok' <> 'true') then cur := 'مكتمل ✓'; tone := 'ok';
    elsif qst = 'معاد للاستكمال' then cur := 'رجع لكم للاستكمال'; tone := 'bad';
    else select 'التالي: ' || (e->>'t') into cur from jsonb_array_elements(steps) e where e->>'ok' <> 'true' limit 1;
    end if;
    select coalesce(jsonb_agg(f.name order by f.name), '[]'::jsonb) into files from (select name from public.inbox_files where task_id = t.id limit 14) f;
    res := res || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object('ref', right(t.id, 6), 'kind', t.kind,
      'party', coalesce(nullif(t.party, ''), 'منشأة'), 'by', split_part(coalesce(t.sender, ''), ' — ', 1), 'at', t.received_at,
      'files', files, 'steps', steps, 'cur', cur, 'tone', tone, 'exc', exc, 'form', frm,
      'missing', case when jsonb_typeof(t.meta->'missing') = 'array' and jsonb_array_length(t.meta->'missing') > 0 then t.meta->'missing' end)));
  end loop;
  return jsonb_build_object('status', 'ok', 'items', res);
end $$;
revoke all on function public.wh_link_mine(text) from public;
grant execute on function public.wh_link_mine(text) to anon, authenticated;

-- بحث كود العميل في خانة «طلب تنفيذ»: الكود الكامل بالضبط فقط، بدون بحث أو قائمة، وبس الخانات اللي يحتاجها النموذج.
-- كل بحث ينسجّل، وفيه حد للمحاولات لكل رابط.
create table if not exists public.wh_lookup_log (
  id bigint generated always as identity primary key,
  link_id uuid not null,
  code text not null,
  found boolean not null,
  at timestamptz not null default now()
);
create index if not exists wh_lookup_log_link_at on public.wh_lookup_log (link_id, at);
alter table public.wh_lookup_log enable row level security;
revoke all on public.wh_lookup_log from public, anon, authenticated;

create or replace function public.wh_link_lookup(p_token text, p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  l public.wh_intake_links; v_code text; n_live int; n_cur int; c jsonb; cpath text; moved boolean := false;
  v_amt numeric; v_start text; v_branch text; v_open text := null; v_name text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status', 'invalid'); end if;
  select * into l from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  if (select count(*) from public.wh_lookup_log g where g.link_id = l.id and g.at > now() - interval '1 hour') >= 40
     or (select count(*) from public.wh_lookup_log g where g.link_id = l.id and g.at > now() - interval '1 day') >= 200
  then return jsonb_build_object('status', 'busy'); end if;
  -- الكود يقبل CW- أو بدونها، والأرقام العربية، ولازم يكون كامل
  v_code := regexp_replace(upper(translate(trim(coalesce(p_code, '')), '٠١٢٣٤٥٦٧٨٩', '0123456789')), '^CW\s*-?\s*', '');
  if v_code !~ '^[0-9]{4,10}$' then return jsonb_build_object('status', 'bad_code'); end if;

  select count(*), count(*) filter (where r.data->>'status' = 'ساري') into n_live, n_cur
    from public.records r where r.path like 'contracts/%' and r.data->>'fileKind' = 'جملة' and coalesce(r.data->>'deleted', '') <> 'true'
     and regexp_replace(upper(trim(coalesce(r.data->>'customer_code', ''))), '^CW\s*-?\s*', '') = v_code;
  if n_live = 1 or n_cur = 1 then
    select r.path, r.data into cpath, c from public.records r where r.path like 'contracts/%' and r.data->>'fileKind' = 'جملة' and coalesce(r.data->>'deleted', '') <> 'true'
       and regexp_replace(upper(trim(coalesce(r.data->>'customer_code', ''))), '^CW\s*-?\s*', '') = v_code
       and (n_live = 1 or r.data->>'status' = 'ساري') limit 1;
  elsif n_live > 1 then
    insert into public.wh_lookup_log (link_id, code, found) values (l.id, v_code, true);
    return jsonb_build_object('status', 'many');
  else
    -- ملف انتقل للتنفيذ (محذوف من العقود ومعلّم أنه انتقل)
    select r.path, r.data into cpath, c from public.records r where r.path like 'contracts/%' and r.data->>'fileKind' = 'جملة'
       and coalesce(r.data->>'movedToExec', '') <> ''
       and regexp_replace(upper(trim(coalesce(r.data->>'customer_code', ''))), '^CW\s*-?\s*', '') = v_code
     order by r.data->>'updatedAt' desc nulls last limit 1;
    moved := c is not null;
  end if;
  insert into public.wh_lookup_log (link_id, code, found) values (l.id, v_code, c is not null);
  if c is null then return jsonb_build_object('status', 'not_found'); end if;

  begin v_amt := nullif(regexp_replace(coalesce(c->>'bond_amount', ''), '[^0-9.]', '', 'g'), '')::numeric; exception when others then v_amt := null; end;
  v_start := case when coalesce(c#>>'{date,g}', '') ~ '^\d{4}-\d{2}-\d{2}' then left(c#>>'{date,g}', 10)
                  when jsonb_typeof(c->'date') = 'string' and c->>'date' ~ '^\d{4}-\d{2}-\d{2}' then left(c->>'date', 10) end;
  v_branch := nullif(trim(coalesce(nullif(c->>'branch', ''), c->>'region', '')), '');
  v_name := coalesce(nullif(trim(c->>'trade_name'), ''), '');

  -- طلب تنفيذ مفتوح لنفس العميل: الكود مكتوب في السجل، أو نفس الاسم بالضبط، أو طلب من الرابط ما انقفل
  if moved then v_open := 'ملف العميل محوّل للتنفيذ';
  elsif exists (select 1 from public.records e where e.path like 'executions/%' and coalesce(e.data->>'deleted', '') <> 'true'
        and coalesce(e.data->>'status', 'قيد التنفيذ') in ('قيد التنفيذ', 'تم الإمهال')
        and ((v_name <> '' and trim(coalesce(e.data->>'respondent', '')) = v_name) or coalesce(e.data->>'notes', '') ~ ('(^|[^0-9])' || v_code || '([^0-9]|$)')))
  then v_open := 'فيه طلب تنفيذ مفتوح لهذا العميل';
  elsif exists (select 1 from public.inbox_tasks t where t.kind = 'execution' and t.status = 'new'
        and regexp_replace(upper(trim(coalesce(t.ref_no, ''))), '^CW\s*-?\s*', '') = v_code)
  then v_open := 'فيه طلب تنفيذ لهذا العميل وصل وما انقفل';
  end if;

  return jsonb_strip_nulls(jsonb_build_object('status', 'ok', 'trade', nullif(v_name, ''), 'code', coalesce(nullif(upper(trim(c->>'customer_code')), ''), v_code),
    'start', v_start, 'bond_value', v_amt, 'branch', v_branch, 'open', v_open));
end $$;
revoke all on function public.wh_link_lookup(text, text) from public;
grant execute on function public.wh_link_lookup(text, text) to anon, authenticated;
