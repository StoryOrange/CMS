-- StoryOrange CMS production hardening
-- Idempotent. Apply after schema.sql.
-- This script applies application hardening after schema.sql.
-- It enforces Author draft-only rules, restricts helper RPC execution,
-- constrains Storage uploads, and keeps public client grants minimal.
-- It intentionally contains no administrator email or password.

-- Do not hard-code administrator email addresses in migrations.
-- Provision the first Admin through a trusted dashboard/database operation.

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

-- Public browser roles must not receive privileges that bypass RLS.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke all on all tables in schema public from anon;
grant select on table public.posts, public.post_chapters, public.categories, public.ad_slots to anon;
grant insert on table public.story_view_events to anon;

-- Prevent broad default grants for future application objects created by postgres.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

-- Correctly bind a chapter view event to the chapter's parent story.
drop policy if exists "Public can record published story views" on public.story_view_events;
create policy "Public can record published story views"
on public.story_view_events for insert to anon, authenticated
with check (
  exists (select 1 from public.posts p
          where p.id = story_view_events.post_id and p.status = 'published')
  and (
    (event_type = 'post' and chapter_id is null)
    or (event_type = 'chapter' and chapter_id is not null
        and exists (select 1 from public.post_chapters c
                    where c.id = story_view_events.chapter_id
                      and c.post_id = story_view_events.post_id
                      and c.status = 'published'))
  )
);

create index if not exists cms_audit_logs_actor_id_idx on public.cms_audit_logs(actor_id);
create index if not exists post_chapters_created_by_idx on public.post_chapters(created_by);
create index if not exists post_revisions_chapter_id_idx on public.post_revisions(chapter_id);
create index if not exists post_revisions_created_by_idx on public.post_revisions(created_by);
