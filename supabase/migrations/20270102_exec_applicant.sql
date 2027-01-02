-- طلب التنفيذ: «اسم مقدم الطلب» خانة لحالها في الرابط، لأن اللي يرفع الطلب ممكن يكون غير مقدم الطلب.
-- ينحفظ في meta.exec.applicant ويطلع في النموذج جنب توقيع مقدم الطلب.
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.wh_link_submit(text,jsonb)'::regprocedure);
  if position('''applicant''' in d) = 0 then
    d := replace(d, $r$'start', v_start, 'last', v_last, 'branch', v_branch));$r$,
      $r$'start', v_start, 'last', v_last, 'branch', v_branch,
      'applicant', nullif(left(regexp_replace(trim(coalesce(p_payload->>'applicant', '')), '[[:cntrl:]]', '', 'g'), 100), '')));$r$);
    if position('''applicant''' in d) = 0 then raise exception 'wh_link_submit: exec line not found'; end if;
    execute d;
  end if;
end $do$;
