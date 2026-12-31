-- قسم «عقود الموردين»: سجل العقود المفحوصة. القراءة والكتابة لحساب المالك فقط، والتحقق في الخادم.
create table if not exists public.sup_contracts (
  kind text not null check (kind in ('review','text','setting')),
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,80}$'),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid default auth.uid(),
  primary key (kind, id)
);
alter table public.sup_contracts enable row level security;
revoke all on public.sup_contracts from anon, authenticated;
grant select, insert, update, delete on public.sup_contracts to authenticated;

create or replace function public.sup_contracts_touch() returns trigger
language plpgsql set search_path to 'public' as $$ begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
revoke all on function public.sup_contracts_touch() from public, anon, authenticated;
drop trigger if exists sup_contracts_touch on public.sup_contracts;
create trigger sup_contracts_touch before insert or update on public.sup_contracts for each row execute function public.sup_contracts_touch();

drop policy if exists sup_sel on public.sup_contracts;
drop policy if exists sup_ins on public.sup_contracts;
drop policy if exists sup_upd on public.sup_contracts;
drop policy if exists sup_del on public.sup_contracts;
create policy sup_sel on public.sup_contracts for select to authenticated using ((select public.my_role()) = 'owner');
create policy sup_ins on public.sup_contracts for insert to authenticated with check ((select public.my_role()) = 'owner');
create policy sup_upd on public.sup_contracts for update to authenticated using ((select public.my_role()) = 'owner') with check ((select public.my_role()) = 'owner');
create policy sup_del on public.sup_contracts for delete to authenticated using ((select public.my_role()) = 'owner');
