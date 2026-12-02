-- Settings: a person can delete their own account, and everything stored with it.
--
-- Every table of ours points at auth.users with "on delete cascade", so removing the account row
-- removes the profile, entries, budgets, goals and AI data in the same step.
--
-- Safety: the function only works for a login made WITH THE PASSWORD in the last 10 minutes.
-- The website asks for the password again just before calling it. So a phone left unlocked, or a
-- copied login token, is not enough to delete an account. The check lives here, in the database,
-- so it cannot be skipped by calling the database directly.

create function public.delete_my_account()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_amr jsonb := (select auth.jwt()) -> 'amr';
  v_password_at bigint;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  if jsonb_typeof(v_amr) = 'array' then
    select max((e ->> 'timestamp')::bigint) into v_password_at
    from jsonb_array_elements(v_amr) e
    where e ->> 'method' = 'password' and (e ->> 'timestamp') ~ '^[0-9]{1,12}$';
  end if;

  if v_password_at is null or v_password_at < extract(epoch from now()) - 600 then
    return 'password_needed';
  end if;

  delete from auth.users where id = v_user;
  return 'deleted';
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
