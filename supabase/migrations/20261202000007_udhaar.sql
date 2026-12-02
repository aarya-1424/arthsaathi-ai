-- Udhaar: a person's own record of things bought on credit from a local shop, and what they paid back.
-- It is THEIR notebook, kept next to the shopkeeper's, so the two totals can be compared.

-- A monthly limit the person sets for themselves ("this month, at most ₹1,000 on credit"). Empty = no limit.
alter table public.profiles
  add column udhaar_monthly_limit bigint check (udhaar_monthly_limit between 1 and 10000000);


create table public.udhaar_shops (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)  -- lets entries prove their shop belongs to the same person
);

alter table public.udhaar_shops enable row level security;

create policy "Users can read their own udhaar shops"
  on public.udhaar_shops for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own udhaar shops"
  on public.udhaar_shops for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can change their own udhaar shops"
  on public.udhaar_shops for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own udhaar shops"
  on public.udhaar_shops for delete to authenticated using ((select auth.uid()) = user_id);

create trigger udhaar_shops_set_updated_at
  before update on public.udhaar_shops
  for each row execute function public.set_updated_at();

create index udhaar_shops_user on public.udhaar_shops (user_id);
revoke all on public.udhaar_shops from anon;


-- One line in the notebook: something bought on credit ("purchase") or money paid back ("payment").
create table public.udhaar_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  shop_id uuid not null,
  kind text not null check (kind in ('purchase', 'payment')),
  amount bigint not null check (amount > 0 and amount <= 10000000),
  item text check (char_length(item) <= 120),  -- what was bought
  occurred_on date not null check (occurred_on >= date '2000-01-01'),
  -- When a payment was also added to My Money, this points at that expense.
  transaction_id uuid references public.transactions (id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,  -- set by the database when the line is changed later
  -- The shop must belong to the same person as the line.
  foreign key (shop_id, user_id) references public.udhaar_shops (id, user_id) on delete cascade
);

alter table public.udhaar_entries enable row level security;

create policy "Users can read their own udhaar entries"
  on public.udhaar_entries for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own udhaar entries"
  on public.udhaar_entries for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can change their own udhaar entries"
  on public.udhaar_entries for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own udhaar entries"
  on public.udhaar_entries for delete to authenticated using ((select auth.uid()) = user_id);

create index udhaar_entries_shop on public.udhaar_entries (user_id, shop_id, occurred_on desc);
create index udhaar_entries_transaction on public.udhaar_entries (transaction_id) where transaction_id is not null;
revoke all on public.udhaar_entries from anon;

-- Keeps the record honest: the "added on" time can never be changed, and any later change to
-- what/how much/when is stamped with the time it was edited. The person cannot switch this off.
create function public.udhaar_entry_stamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at = old.created_at;
  new.user_id = old.user_id;
  new.kind = old.kind;
  if new.amount is distinct from old.amount or new.item is distinct from old.item
     or new.occurred_on is distinct from old.occurred_on or new.shop_id is distinct from old.shop_id then
    new.edited_at = now();
  else
    new.edited_at = old.edited_at;
  end if;
  return new;
end;
$$;

create trigger udhaar_entries_stamp
  before update on public.udhaar_entries
  for each row execute function public.udhaar_entry_stamp();

-- New lines always start un-edited, with the real time.
create function public.udhaar_entry_start()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at = now();
  new.edited_at = null;
  return new;
end;
$$;

create trigger udhaar_entries_start
  before insert on public.udhaar_entries
  for each row execute function public.udhaar_entry_start();

revoke execute on function public.udhaar_entry_stamp() from public, anon, authenticated;
revoke execute on function public.udhaar_entry_start() from public, anon, authenticated;


-- Records a payment to a shop and, if asked, the matching expense in My Money, in one step
-- (both are saved or neither is). Runs as the signed-in person, so the privacy rules above apply.
create function public.udhaar_pay(p_shop uuid, p_amount bigint, p_on date, p_category text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_shop text;
  v_transaction uuid;
  v_entry uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select name into v_shop from public.udhaar_shops where id = p_shop and user_id = v_user;
  if v_shop is null then
    raise exception 'shop not found' using errcode = '22023';
  end if;

  if p_category is not null then
    insert into public.transactions (user_id, kind, amount, occurred_on, category, description)
    values (v_user, 'expense', p_amount, p_on, p_category, left('Udhaar paid: ' || v_shop, 120))
    returning id into v_transaction;
  end if;

  insert into public.udhaar_entries (user_id, shop_id, kind, amount, occurred_on, transaction_id)
  values (v_user, p_shop, 'payment', p_amount, p_on, v_transaction)
  returning id into v_entry;
  return v_entry;
end;
$$;

revoke execute on function public.udhaar_pay(uuid, bigint, date, text) from public, anon;
grant execute on function public.udhaar_pay(uuid, bigint, date, text) to authenticated;


-- Removes one line. If it was a payment that was also added to My Money, that expense goes too.
create function public.udhaar_delete_entry(p_entry uuid)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_transaction uuid;
  v_found boolean := false;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  delete from public.udhaar_entries where id = p_entry and user_id = v_user
  returning transaction_id, true into v_transaction, v_found;
  if v_transaction is not null then
    delete from public.transactions where id = v_transaction and user_id = v_user;
  end if;
  return coalesce(v_found, false);
end;
$$;

revoke execute on function public.udhaar_delete_entry(uuid) from public, anon;
grant execute on function public.udhaar_delete_entry(uuid) to authenticated;
