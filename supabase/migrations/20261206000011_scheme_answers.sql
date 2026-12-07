-- Feature: government schemes. A few OPTIONAL answers that help match schemes to the person.
-- The schemes list itself lives in the app's code (checked by hand against official websites).
-- Every answer can be left empty ("prefer not to say"), changed, or cleared at any time.
-- One row per person. Each person can only see and change their own row.

create table public.scheme_answers (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  gender text check (gender in ('female', 'male', 'other')),
  income_tax_payer boolean,
  area text check (area in ('rural', 'urban')),
  work text[] not null default '{}'
    check (
      cardinality(work) <= 5
      and work <@ array['farmer_with_land', 'street_vendor', 'artisan', 'unorganised_worker', 'small_business']::text[]
    ),
  pf_or_esic boolean,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.scheme_answers enable row level security;

create policy "Users can read their own scheme answers"
  on public.scheme_answers for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own scheme answers"
  on public.scheme_answers for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can change their own scheme answers"
  on public.scheme_answers for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own scheme answers"
  on public.scheme_answers for delete to authenticated using ((select auth.uid()) = user_id);

create trigger scheme_answers_set_updated_at
  before update on public.scheme_answers
  for each row execute function public.set_updated_at();

revoke all on public.scheme_answers from anon;
