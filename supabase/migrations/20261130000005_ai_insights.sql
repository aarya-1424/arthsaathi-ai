-- Milestone 7 (part 1): AI-written insights.
-- 1. Permission: AI is OFF until the user turns it on.
-- 2. A daily limit per user that the user cannot reset (protects our AI bill).
-- 3. Saved AI insights, so the same numbers are not sent to the AI again and again.

alter table public.profiles
  add column ai_insights_enabled boolean not null default false,
  add column ai_insights_decided_at timestamptz;


-- How many AI requests a user made each day. Users can read their own count, but cannot change it:
-- there are no insert/update/delete rights. Only the function below writes here.
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  kind text not null check (kind in ('insights', 'chat')),
  count integer not null default 0 check (count >= 0),
  primary key (user_id, day, kind)
);

alter table public.ai_usage enable row level security;

create policy "Users can read their own AI usage"
  on public.ai_usage for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;

-- Counts one AI request for the signed-in user, if they are still under today's limit.
-- Returns true when the request may go ahead. The count can only ever go up.
create function public.claim_ai_use(p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_day date := (now() at time zone 'Asia/Kolkata')::date;
  v_count integer;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('insights', 'chat') or p_limit is null or p_limit < 1 or p_limit > 1000 then
    raise exception 'bad request' using errcode = '22023';
  end if;

  insert into public.ai_usage as u (user_id, day, kind, count)
  values (v_user, v_day, p_kind, 1)
  on conflict (user_id, day, kind) do update set count = u.count + 1 where u.count < p_limit
  returning u.count into v_count;

  return v_count is not null;
end;
$$;

revoke execute on function public.claim_ai_use(text, integer) from public, anon;
grant execute on function public.claim_ai_use(text, integer) to authenticated;


-- The latest AI insights for each user and month. The server re-checks them against the user's
-- current numbers before showing them, so a changed or tampered row is simply ignored.
create table public.ai_insights (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  facts_hash text not null check (char_length(facts_hash) = 64),
  payload jsonb not null check (pg_column_size(payload) < 20000),
  model text check (char_length(model) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, month)
);

alter table public.ai_insights enable row level security;

create policy "Users can read their own AI insights"
  on public.ai_insights for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own AI insights"
  on public.ai_insights for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can change their own AI insights"
  on public.ai_insights for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own AI insights"
  on public.ai_insights for delete to authenticated using ((select auth.uid()) = user_id);

create trigger ai_insights_set_updated_at
  before update on public.ai_insights
  for each row execute function public.set_updated_at();

revoke all on public.ai_insights from anon;
