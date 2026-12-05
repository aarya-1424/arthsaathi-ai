-- Feature: memory. What ArthSaathi remembers about a person, so AI insights fit their life.
-- Two kinds of things are remembered:
--   'you'      notes the person typed or said ("I send 5,000 home every month")
--   'noticed'  things our code noticed in their entries ("You pay rent every month"), only after
--              the person said "Yes, remember". notice_key says which one, so it is never suggested twice.
-- A noticed thing the person said no to (or deleted) is kept as forgotten = true with no text,
-- only so that it is not suggested again. The person can see, change and delete everything here.

create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  source text not null check (source in ('you', 'noticed')),
  text text check (char_length(text) between 3 and 150),
  notice_key text check (char_length(notice_key) between 1 and 60),
  forgotten boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, notice_key),
  constraint memories_shape check (
    (source = 'you' and notice_key is null and not forgotten and text is not null)
    or (source = 'noticed' and notice_key is not null and (forgotten = (text is null)))
  )
);

create index memories_user_idx on public.memories (user_id, created_at);

alter table public.memories enable row level security;

create policy "Users can read their own memories"
  on public.memories for select to authenticated using ((select auth.uid()) = user_id);
create policy "Users can add their own memories"
  on public.memories for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users can change their own memories"
  on public.memories for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users can delete their own memories"
  on public.memories for delete to authenticated using ((select auth.uid()) = user_id);

create trigger memories_set_updated_at
  before update on public.memories
  for each row execute function public.set_updated_at();

revoke all on public.memories from anon;
