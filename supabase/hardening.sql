-- StoryOrange CMS production hardening
-- Idempotent. Apply after schema.sql.
-- This migration repairs the initial Admin profile only when the known account exists,
-- enforces Author draft-only rules in PostgreSQL, restricts helper RPC execution,
-- and constrains Storage uploads.

insert into public.profiles (id, display_name, role)
select id, coalesce(split_part(email, '@', 1), ''), 'Admin'
from auth.users
where email = 'toan030901@gmail.com'
on conflict (id) do nothing;

create or replace function public.guard_post_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_role text;
begin
  v_role := public.current_user_role();

  if v_role = 'Author' then
    if tg_op = 'INSERT' then
      if new.created_by is distinct from (select auth.uid()) then
        raise exception 'Authors can only create posts for themselves';
      end if;
      if new.status <> 'draft' then
        raise exception 'Authors can only create draft posts';
      end if;
    else
      if old.created_by is distinct from (select auth.uid())
         or new.created_by is distinct from old.created_by
         or old.status <> 'draft'
         or new.status <> 'draft' then
        raise exception 'Authors can only edit their own draft posts';
      end if;
    end if;
  end if;

  if new.status = 'published' then
    if tg_op = 'INSERT' then
      new.published_at := coalesce(new.published_at, now());
    else
      new.published_at := coalesce(new.published_at, old.published_at, now());
    end if;
  else
    new.published_at := null;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists posts_guard_write on public.posts;
create trigger posts_guard_write
before insert or update on public.posts
for each row execute function public.guard_post_write();

revoke execute on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

revoke execute on function public.guard_profile_role_change() from public, anon, authenticated;
revoke execute on function public.handle_new_auth_user() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
revoke execute on function public.guard_post_write() from public, anon, authenticated;

alter default privileges for role postgres in schema public
revoke execute on functions from public, anon, authenticated;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif']
where id = 'cms-media';


-- Keep SECURITY DEFINER role lookups outside the exposed public API schema.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.current_user_role()
returns text language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(private.current_user_role() = 'Admin', false)
$$;

revoke all on function private.current_user_role() from public, anon, authenticated;
grant execute on function private.current_user_role() to authenticated;
revoke all on function private.is_admin() from public, anon, authenticated;
grant execute on function private.is_admin() to authenticated;

create or replace function public.current_user_role()
returns text language sql stable security invoker set search_path = ''
as $$ select private.current_user_role() $$;

create or replace function public.is_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select private.is_admin() $$;

revoke all on function public.current_user_role() from public, anon;
grant execute on function public.current_user_role() to authenticated;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;
