-- أسامي الموقّعين في نموذج طلب التنفيذ: تنحفظ في إعدادات البرنامج (meta/settings.execSigners) بدل كود الصفحة المكشوف،
-- ورابط الجملة يجيبها مع «طلباتي» (بالرمز بس). الأسامي نفسها تنحط من البرنامج أو بأمر منفصل، مو في هالملف.
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.wh_link_mine(text)'::regprocedure);
  if position('''signers''' in d) = 0 then
    d := replace(d, $r$return jsonb_build_object('status', 'ok', 'items', res);$r$,
      $r$return jsonb_strip_nulls(jsonb_build_object('status', 'ok', 'items', res, 'signers', (select case when jsonb_typeof(s.data->'execSigners') = 'array' and jsonb_array_length(s.data->'execSigners') <= 4 then s.data->'execSigners' end from public.records s where s.path = 'meta/settings')));$r$);
    if position('''signers''' in d) = 0 then raise exception 'wh_link_mine: return line not found'; end if;
    execute d;
  end if;
end $do$;
