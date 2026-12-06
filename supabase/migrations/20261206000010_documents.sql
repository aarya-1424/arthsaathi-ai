-- Feature: reading documents (bills, bank/UPI statements, salary slips) with AI.
-- The document itself is never stored: no file, no text. Only the entries the person confirms
-- are saved, as normal My Money entries. So the only database change is the daily limit:
-- reading a document is counted per person per day, like AI insights.

alter table public.ai_usage drop constraint ai_usage_kind_check;
alter table public.ai_usage add constraint ai_usage_kind_check check (kind in ('insights', 'chat', 'documents'));

create or replace function public.claim_ai_use(p_kind text, p_limit integer)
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
  if p_kind is null or p_kind not in ('insights', 'chat', 'documents') or p_limit is null or p_limit < 1 or p_limit > 1000 then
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
