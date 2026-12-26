-- إصلاح: نمط التحقق من رابط الاشتراك كان فيه تكرار أكبر من حد Postgres (255)، فكان يرفض كل اشتراك.
create or replace function public.tl_push_save(p_sub jsonb, p_ua text default '') returns void
language plpgsql security definer set search_path = public as $$
declare v_ep text := coalesce(p_sub->>'endpoint', ''); v_p text := coalesce(p_sub#>>'{keys,p256dh}', ''); v_a text := coalesce(p_sub#>>'{keys,auth}', '');
begin
  if public.my_role() is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_ep !~ '^https://\S+$' or length(v_ep) not between 20 and 900 or v_p !~ '^[A-Za-z0-9_-]{40,120}$' or v_a !~ '^[A-Za-z0-9_-]{10,60}$' then raise exception 'bad_sub'; end if;
  if (select count(*) from public.push_subs) >= 10 and not exists (select 1 from public.push_subs where endpoint = v_ep) then raise exception 'too_many'; end if;
  insert into public.push_subs (endpoint, p256dh, auth, ua) values (v_ep, v_p, v_a, left(coalesce(p_ua, ''), 200))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua;
end $$;
