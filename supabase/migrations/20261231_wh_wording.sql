-- كلمات رابط قسم الجملة بصيغة «ات» بدل «ان» (طلبه: «اتسجل» و«اتسدد» مو «انسجل» و«انسدد»). يغيّر النص بس.
do $do$
declare d text;
begin
  d := pg_get_functiondef('public.wh_link_mine(text)'::regprocedure);
  d := replace(replace(replace(replace(d, 'انفتح', 'اتفتح'), 'انسجّل', 'اتسجّل'), 'انرفع', 'اترفع'), 'انلغى', 'اتلغى');
  execute d;
  d := pg_get_functiondef('public.wh_link_lookup(text,text)'::regprocedure);
  d := replace(d, 'وما انقفل', 'وما اتقفل');
  execute d;
end $do$;
