-- إشعارات الجوال لطلبات رابط الجملة (Web Push).
-- المفاتيح والسر في Vault فقط: wh_push_secret يتولد هنا، ومفاتيح vapid تولدها الدالة السحابية أول مرة. ما يمر أي مفتاح خارج السحابة.
create table if not exists public.push_subs (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  email text default lower(coalesce(auth.jwt()->>'email','')),
  ua text,
  created_at timestamptz not null default now(),
  last_ok timestamptz
);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon, authenticated;

-- حفظ اشتراك هذا الجهاز (المالك فقط)
create or replace function public.tl_push_save(p_sub jsonb, p_ua text default '') returns void
language plpgsql security definer set search_path = public as $$
declare v_ep text := coalesce(p_sub->>'endpoint', ''); v_p text := coalesce(p_sub#>>'{keys,p256dh}', ''); v_a text := coalesce(p_sub#>>'{keys,auth}', '');
begin
  if public.my_role() is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  if v_ep !~ '^https://[^\s]{10,900}$' or v_p !~ '^[A-Za-z0-9_-]{40,120}$' or v_a !~ '^[A-Za-z0-9_-]{10,60}$' then raise exception 'bad_sub'; end if;
  if (select count(*) from public.push_subs) >= 10 and not exists (select 1 from public.push_subs where endpoint = v_ep) then raise exception 'too_many'; end if;
  insert into public.push_subs (endpoint, p256dh, auth, ua) values (v_ep, v_p, v_a, left(coalesce(p_ua, ''), 200))
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, ua = excluded.ua;
end $$;

create or replace function public.tl_push_delete(p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  delete from public.push_subs where endpoint = p_endpoint;
end $$;

create or replace function public.tl_push_public_key() returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  return (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public' limit 1);
end $$;

-- للدالة السحابية فقط (service_role)
create or replace function public.tl_push_check(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(length(p) >= 32 and p = (select decrypted_secret from vault.decrypted_secrets where name = 'wh_push_secret' limit 1), false);
$$;
create or replace function public.tl_push_cfg() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('pub', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public' limit 1),
                            'priv', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private' limit 1));
$$;

create or replace function public.tl_push_store_keys(p_pub text, p_priv text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from vault.secrets where name = 'vapid_public') then return false; end if;
  if p_pub !~ '^[A-Za-z0-9_-]{80,100}$' or p_priv !~ '^[A-Za-z0-9_-]{40,50}$' then raise exception 'bad_keys'; end if;
  perform vault.create_secret(p_priv, 'vapid_private');
  perform vault.create_secret(p_pub, 'vapid_public');
  return true;
end $$;

do $$ begin
  if not exists (select 1 from vault.secrets where name = 'wh_push_secret') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'wh_push_secret');
  end if;
end $$;

-- يطلب من الدالة السحابية إرسال الإشعار (لا يوقف حفظ الطلب أبدًا)
create or replace function public.tl_push_send(p_title text, p_body text, p_url text, p_init boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  select decrypted_secret into s from vault.decrypted_secrets where name = 'wh_push_secret' limit 1;
  if s is null or (not p_init and not exists (select 1 from public.push_subs)) then return; end if;
  perform net.http_post(url := 'https://qimtlfvgpvpualtqimam.supabase.co/functions/v1/wh-notify',
    body := jsonb_build_object('title', left(p_title, 80), 'body', left(p_body, 180), 'url', p_url, 'init', p_init),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-wh-secret', s), timeout_milliseconds := 8000);
exception when others then null;
end $$;

create or replace function public.tl_wh_notify_trg() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'link' then
    perform public.tl_push_send(
      case new.kind when 'bond_update' then 'تحديث سند من قسم الجملة' when 'attest_doc' then 'ورقة تصديق من قسم الجملة' else 'طلب جديد من قسم الجملة' end,
      coalesce(new.party, new.subject, ''), './#requests');
  end if;
  return new;
end $$;
drop trigger if exists tl_wh_notify on public.inbox_tasks;
create trigger tl_wh_notify after insert on public.inbox_tasks for each row execute function public.tl_wh_notify_trg();

-- إشعار تجربة يطلبه المالك من البرنامج
create or replace function public.tl_push_test() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() is distinct from 'owner' then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public.tl_push_send('تجربة الإشعارات ✓', 'هكذا توصلك طلبات قسم الجملة', './#requests');
end $$;

revoke all on function public.tl_push_save(jsonb, text), public.tl_push_delete(text), public.tl_push_public_key(), public.tl_push_test() from public, anon;
grant execute on function public.tl_push_save(jsonb, text), public.tl_push_delete(text), public.tl_push_public_key(), public.tl_push_test() to authenticated;
revoke all on function public.tl_push_check(text), public.tl_push_cfg(), public.tl_push_store_keys(text, text), public.tl_push_send(text, text, text, boolean), public.tl_wh_notify_trg() from public, anon, authenticated;
grant execute on function public.tl_push_check(text), public.tl_push_cfg(), public.tl_push_store_keys(text, text) to service_role;

-- تجهيز مفاتيح الإشعار أول مرة
select public.tl_push_send('init', '', './#requests', true);
