-- Feature: repeating entries (salary, rent, EMIs, bills that come every month).
-- A repeating entry is a rule. When its date comes, the rule adds a normal entry to My Money.
-- Each user can only see and change their own rules.

create table public.recurring_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('income', 'expense')),
  amount bigint not null check (amount > 0 and amount <= 100000000),
  category text not null,
  description text check (char_length(description) <= 120),
  day_of_month smallint not null check (day_of_month between 1 and 31), -- 31 means "last day" in short months
  next_on date not null check (next_on >= date '2000-01-01'),           -- the next date an entry will be added
  active boolean not null default true,                                  -- false = paused
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint recurring_category_matches_kind check (
    (kind = 'income' and category in ('salary', 'allowance', 'freelance', 'business', 'other'))
    or (kind = 'expense' and category in (
      'rent', 'food', 'groceries', 'transport', 'education', 'medical', 'utilities',
      'shopping', 'family', 'entertainment', 'emi', 'other'
    ))
  )
);

create index recurring_entries_user_idx on public.recurring_entries (user_id, next_on);

alter table public.recurring_entries enable row level security;

create policy "Users can read their own repeating entries"
  on public.recurring_entries for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own repeating entries"
  on public.recurring_entries for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can change their own repeating entries"
  on public.recurring_entries for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own repeating entries"
  on public.recurring_entries for delete to authenticated using ((select auth.uid()) = user_id);

create trigger recurring_entries_set_updated_at
  before update on public.recurring_entries
  for each row execute function public.set_updated_at();

revoke all on public.recurring_entries from anon;


-- Entries added by a rule remember which rule. Deleting the rule keeps the past entries
-- (only the link is cleared). The rule must belong to the same person as the entry.
alter table public.transactions add column recurring_id uuid;
alter table public.transactions
  add constraint transactions_recurring_fk foreign key (recurring_id, user_id)
  references public.recurring_entries (id, user_id) on delete set null (recurring_id);
create index transactions_recurring_idx on public.transactions (recurring_id) where recurring_id is not null;


-- The date in a month for a given day: day 31 in February becomes the 28th (or 29th).
create function public.recurring_date(p_day int, p_month date)
returns date
language sql
immutable
set search_path = ''
as $$
  select (date_trunc('month', p_month)::date
          + (least(p_day, extract(day from (date_trunc('month', p_month) + interval '1 month - 1 day'))::int) - 1))::date;
$$;


-- Adds every entry that is due, up to today (India time), and returns what was added.
-- Safe to call many times, even at the same moment: each rule is locked while it is used,
-- and its next date moves forward, so nothing is ever added twice.
-- If someone was away for more than 12 months, only the latest 12 are added.
-- "security invoker": runs as the signed-in user, so the privacy rules above still apply.
create function public.apply_recurring()
returns setof public.transactions
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  today date := (now() at time zone 'Asia/Kolkata')::date;
  r record;
  d date;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  for r in
    select * from public.recurring_entries
    where user_id = uid and active and next_on <= today
    order by next_on, created_at
    for update
  loop
    d := r.next_on;
    -- Skip months older than the last 12.
    while d <= (today - interval '12 months')::date loop
      d := public.recurring_date(r.day_of_month, (date_trunc('month', d) + interval '1 month')::date);
    end loop;
    while d <= today loop
      return query
        insert into public.transactions (user_id, kind, amount, occurred_on, category, description, recurring_id)
        values (uid, r.kind, r.amount, d, r.category, r.description, r.id)
        returning *;
      d := public.recurring_date(r.day_of_month, (date_trunc('month', d) + interval '1 month')::date);
    end loop;
    update public.recurring_entries set next_on = d where id = r.id;
  end loop;
end;
$$;

revoke execute on function public.apply_recurring() from public, anon;
grant execute on function public.apply_recurring() to authenticated;
revoke execute on function public.recurring_date(int, date) from public, anon;
grant execute on function public.recurring_date(int, date) to authenticated;
