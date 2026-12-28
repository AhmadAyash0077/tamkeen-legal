-- «طلباتي» في رابط قسم الجملة: كل طلب انرسل من الرابط، بأسماء أوراقه، ووين وصل في الشؤون القانونية.
-- يرجع أسماء الملفات والمراحل فقط، بدون محتوى الأوراق ولا جوال المرسل.
create or replace function public.wh_link_mine(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare l public.wh_intake_links; res jsonb := '[]'::jsonb; t record; c jsonb; q jsonb; cid text; steps jsonb; st jsonb;
  amt numeric; s_bond boolean; s_att boolean; s_sign boolean; live boolean; signed boolean; rdate text; cur text; tone text; exc text; files jsonb; qst text;
begin
  if coalesce(p_token, '') !~ '^[0-9a-f]{48}$' then return jsonb_build_object('status', 'invalid'); end if;
  select * into l from public.wh_intake_links where token_hash = public.wh_link_hash(p_token) and active;
  if not found then return jsonb_build_object('status', 'invalid'); end if;
  for t in select * from public.inbox_tasks x where x.source = 'link' and x.folder_id = l.id::text and x.created_at > now() - interval '120 days'
           order by x.received_at desc limit 80 loop
    c := null; q := null; cid := null; exc := null;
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
      'files', files, 'steps', steps, 'cur', cur, 'tone', tone, 'exc', exc,
      'missing', case when jsonb_typeof(t.meta->'missing') = 'array' and jsonb_array_length(t.meta->'missing') > 0 then t.meta->'missing' end)));
  end loop;
  return jsonb_build_object('status', 'ok', 'items', res);
end $$;
revoke all on function public.wh_link_mine(text) from public;
grant execute on function public.wh_link_mine(text) to anon, authenticated;
