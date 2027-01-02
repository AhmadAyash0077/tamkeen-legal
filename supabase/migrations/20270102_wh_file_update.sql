-- رابط قسم الجملة: «تحديث ملف» داخل «طلب جديد» — كود العميل + أوراق جديدة تنضاف لملفه
do $do$
declare d text; n text;
begin
  -- 1) الإرسال: نوع جديد 'update' يصير مهمة 'file_update' مربوطة بملف العميل
  d := pg_get_functiondef('public.wh_link_submit'::regproc);
  n := replace(d, $a$if v_kind not in ('new', 'bond', 'attest', 'exec') then$a$, $a$if v_kind not in ('new', 'bond', 'attest', 'exec', 'update') then$a$);
  n := replace(n, $a$  elsif v_kind = 'exec' then
$a$, $a$  elsif v_kind = 'update' then
    v_code := left(upper(regexp_replace(trim(coalesce(p_payload->>'customer_code', '')), '[[:cntrl:][:space:]]', '', 'g')), 40);
    v_cpath := public.wh_exec_contract(v_code);
    if v_cpath is null then return jsonb_build_object('status', 'no_code'); end if;
    v_cid := split_part(v_cpath, '/', 2);
    select coalesce(nullif(trim(r.data->>'trade_name'), ''), 'منشأة') into v_party from public.records r where r.path = v_cpath;
    v_tkind := 'file_update'; v_subject := 'تحديث ملف: ' || v_party; v_ref := v_code;
  elsif v_kind = 'exec' then
$a$);
  if n = d or position('file_update' in n) = 0 then raise exception 'submit not patched'; end if;
  execute n;

  -- 2) «طلباتي»: الملف من المهمة، وخطوات التحديث
  d := pg_get_functiondef('public.wh_link_mine'::regproc);
  n := replace(d, $a$if t.kind in ('bond_update', 'attest_doc') then cid$a$, $a$if t.kind in ('bond_update', 'attest_doc', 'file_update') then cid$a$);
  n := replace(n, $a$    elsif t.kind = 'execution' then
$a$, $a$    elsif t.kind = 'file_update' then
      steps := jsonb_build_array(
        jsonb_build_object('t', 'وصل للشؤون القانونية', 'ok', true),
        jsonb_build_object('t', 'الأوراق انضافت لملف العميل', 'ok', coalesce(q #>> '{whInbox,linked}' like 'contracts/%', false) or t.status = 'done' or qst in ('معتمد', 'مغلق')));
    elsif t.kind = 'execution' then
$a$);
  if n = d or position('file_update' in n) = 0 or position('انضافت' in n) = 0 then raise exception 'mine not patched'; end if;
  execute n;

  -- 3) التنبيه
  d := pg_get_functiondef('public.tl_wh_notify_trg'::regproc);
  n := replace(d, $a$when 'attest_doc' then$a$, $a$when 'file_update' then 'تحديث ملف من قسم الجملة' when 'attest_doc' then$a$);
  if n = d then raise exception 'notify not patched'; end if;
  execute n;
end $do$;
