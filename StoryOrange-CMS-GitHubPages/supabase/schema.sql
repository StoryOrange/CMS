-- StoryOrange CMS: role-based schema and RLS.
-- Review/backup existing data before running in Supabase SQL Editor.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  role text not null default 'Viewer'
    check (role in ('Admin','Editor','Author','Viewer')),
  created_at timestamptz not null default now()
);

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  slug text not null unique,
  status text not null default 'draft'
    check (status in ('draft','published','trash')),
  category text,
  content text,
  lang text not null default 'EN',
  aliases jsonb not null default '[]'::jsonb,
  translations jsonb not null default '{}'::jsonb,
  post_type text not null default 'post'
    check (post_type in ('post','chapter')),
  image_url text,
  seo_title text,
  seo_description text,
  views bigint not null default 0 check (views >= 0),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  scope text not null default 'Global',
  created_at timestamptz not null default now()
);

create table if not exists public.cms_settings (
  id integer primary key default 1 check (id = 1),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create index if not exists posts_status_idx on public.posts(status);
create index if not exists posts_created_at_idx on public.posts(created_at desc);
create index if not exists posts_created_by_idx on public.posts(created_by);

create or replace function public.current_user_role()
returns text language sql stable security definer set search_path = ''
as $$
  select p.role from public.profiles p where p.id = (select auth.uid())
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_user_role() = 'Admin', false)
$$;

create or replace function public.guard_profile_role_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and not coalesce(public.is_admin(), false)
     and session_user not in ('postgres','supabase_admin') then
    raise exception 'Only an Admin can change profile roles';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_role on public.profiles;
create trigger profiles_guard_role before update on public.profiles
for each row execute function public.guard_profile_role_change();

create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles(id, display_name, role)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name',''), 'Viewer')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_auth_user();

alter table public.profiles enable row level security;
alter table public.posts enable row level security;
alter table public.categories enable row level security;
alter table public.cms_settings enable row level security;

-- Remove known permissive starter policies.
drop policy if exists "Authenticated users can manage posts" on public.posts;
drop policy if exists "Authenticated users can read categories" on public.categories;
drop policy if exists "Authenticated users can manage categories" on public.categories;
drop policy if exists "Authenticated users can manage settings" on public.cms_settings;
drop policy if exists "Users can read own profile" on public.profiles;
drop policy if exists "Users can update own profile" on public.profiles;

drop policy if exists "Profiles select own or admin" on public.profiles;
create policy "Profiles select own or admin" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Profiles update own or admin" on public.profiles;
create policy "Profiles update own or admin" on public.profiles
for update to authenticated
using (id = (select auth.uid()) or (select public.is_admin()))
with check (id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Profiles admin insert" on public.profiles;
create policy "Profiles admin insert" on public.profiles
for insert to authenticated with check ((select public.is_admin()));

drop policy if exists "Profiles admin delete" on public.profiles;
create policy "Profiles admin delete" on public.profiles
for delete to authenticated using ((select public.is_admin()));

drop policy if exists "Posts readable by public or staff" on public.posts;
create policy "Posts readable by public or staff" on public.posts
for select to anon, authenticated
using (
  status = 'published'
  or (select public.current_user_role()) in ('Admin','Editor')
  or (
    (select public.current_user_role()) = 'Author'
    and created_by = (select auth.uid())
  )
);

drop policy if exists "Staff create posts" on public.posts;
create policy "Staff create posts" on public.posts
for insert to authenticated
with check (
  (select public.current_user_role()) in ('Admin','Editor')
  or (
    (select public.current_user_role()) = 'Author'
    and created_by = (select auth.uid())
  )
);

drop policy if exists "Staff update posts" on public.posts;
create policy "Staff update posts" on public.posts
for update to authenticated
using (
  (select public.current_user_role()) in ('Admin','Editor')
  or (
    (select public.current_user_role()) = 'Author'
    and created_by = (select auth.uid())
  )
)
with check (
  (select public.current_user_role()) in ('Admin','Editor')
  or (
    (select public.current_user_role()) = 'Author'
    and created_by = (select auth.uid())
  )
);

drop policy if exists "Editors delete posts" on public.posts;
create policy "Editors delete posts" on public.posts
for delete to authenticated
using ((select public.current_user_role()) in ('Admin','Editor'));

drop policy if exists "Categories readable" on public.categories;
create policy "Categories readable" on public.categories
for select to anon, authenticated using (true);

drop policy if exists "Categories staff insert" on public.categories;
create policy "Categories staff insert" on public.categories
for insert to authenticated
with check ((select public.current_user_role()) in ('Admin','Editor'));

drop policy if exists "Categories staff update" on public.categories;
create policy "Categories staff update" on public.categories
for update to authenticated
using ((select public.current_user_role()) in ('Admin','Editor'))
with check ((select public.current_user_role()) in ('Admin','Editor'));

drop policy if exists "Categories admin delete" on public.categories;
create policy "Categories admin delete" on public.categories
for delete to authenticated
using ((select public.current_user_role()) = 'Admin');

drop policy if exists "Admin read settings" on public.cms_settings;
create policy "Admin read settings" on public.cms_settings
for select to authenticated using ((select public.current_user_role()) = 'Admin');

drop policy if exists "Admin insert settings" on public.cms_settings;
create policy "Admin insert settings" on public.cms_settings
for insert to authenticated with check ((select public.current_user_role()) = 'Admin');

drop policy if exists "Admin update settings" on public.cms_settings;
create policy "Admin update settings" on public.cms_settings
for update to authenticated
using ((select public.current_user_role()) = 'Admin')
with check ((select public.current_user_role()) = 'Admin');

drop policy if exists "Admin delete settings" on public.cms_settings;
create policy "Admin delete settings" on public.cms_settings
for delete to authenticated using ((select public.current_user_role()) = 'Admin');

insert into public.cms_settings(id, settings) values (1, '{}'::jsonb)
on conflict (id) do nothing;

insert into storage.buckets(id, name, public)
values ('cms-media','cms-media',true) on conflict (id) do nothing;

drop policy if exists "CMS media public read" on storage.objects;
create policy "CMS media public read" on storage.objects
for select to public using (bucket_id = 'cms-media');

drop policy if exists "CMS media staff upload" on storage.objects;
create policy "CMS media staff upload" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'cms-media'
  and (select public.current_user_role()) in ('Admin','Editor')
);

drop policy if exists "CMS media staff update" on storage.objects;
create policy "CMS media staff update" on storage.objects
for update to authenticated
using (
  bucket_id = 'cms-media'
  and (select public.current_user_role()) in ('Admin','Editor')
)
with check (
  bucket_id = 'cms-media'
  and (select public.current_user_role()) in ('Admin','Editor')
);

drop policy if exists "CMS media staff delete" on storage.objects;
create policy "CMS media staff delete" on storage.objects
for delete to authenticated
using (
  bucket_id = 'cms-media'
  and (select public.current_user_role()) in ('Admin','Editor')
);


-- Enforce Author draft-only access at the database layer.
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
      if new.created_by is distinct from (select auth.uid()) or new.status <> 'draft' then
        raise exception 'Authors can only create their own draft posts';
      end if;
    else
      if old.created_by is distinct from (select auth.uid())
         or new.created_by is distinct from old.created_by
         or old.status <> 'draft' or new.status <> 'draft' then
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
create trigger posts_guard_write before insert or update on public.posts
for each row execute function public.guard_post_write();

-- Restrict SECURITY DEFINER helper functions from direct anonymous RPC execution.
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

-- Public read is intentional for published media URLs; restrict upload types and size.
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif']
where id = 'cms-media';

-- Create the first Admin profile explicitly after creating the Auth user:
-- insert into public.profiles(id, display_name, role)
-- select id, coalesce(split_part(email,'@',1),''), 'Admin'
-- from auth.users where email = 'YOUR_ADMIN_EMAIL'
-- on conflict (id) do update set role = 'Admin';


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
