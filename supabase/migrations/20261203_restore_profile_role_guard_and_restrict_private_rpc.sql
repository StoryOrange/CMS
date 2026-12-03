-- Restore role-change guard and ensure internal role lookup RPCs are not available to anon.
create or replace function public.guard_profile_role_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and not coalesce((select public.is_admin()), false)
     and session_user not in ('postgres','supabase_admin') then
    raise exception 'Only an Admin can change profile roles';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role before update on public.profiles
for each row execute function public.guard_profile_role_change();
revoke all on function public.guard_profile_role_change() from public, anon, authenticated;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on function private.current_user_role() from public, anon;
grant execute on function private.current_user_role() to authenticated;
revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;
revoke all on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
