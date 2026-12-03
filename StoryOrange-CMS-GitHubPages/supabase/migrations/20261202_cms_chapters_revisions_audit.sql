-- Applied to Supabase project lwrvjzaichaowsfhdnma on 2026-12-02.
-- Additive migration: no existing post data is deleted.
alter table public.posts
  add column if not exists intro_content text,
  add column if not exists audio_youtube_url text,
  add column if not exists skip_intro boolean not null default false,
  add column if not exists scheduled_at timestamptz,
  add column if not exists featured boolean not null default false;

create table if not exists public.post_chapters (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  chapter_number integer not null check (chapter_number > 0),
  title text not null,
  slug text,
  content text not null default '',
  status text not null default 'draft' check (status in ('draft','published','trash')),
  image_url text,
  views bigint not null default 0 check (views >= 0),
  sort_order integer not null default 0,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  unique(post_id, chapter_number),
  unique(post_id, slug)
);
create index if not exists post_chapters_post_sort_idx on public.post_chapters(post_id, sort_order, chapter_number);
create index if not exists post_chapters_status_idx on public.post_chapters(status);
create index if not exists posts_scheduled_at_idx on public.posts(scheduled_at) where scheduled_at is not null;

create table if not exists public.post_revisions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  chapter_id uuid references public.post_chapters(id) on delete cascade,
  revision_type text not null default 'manual' check (revision_type in ('manual','autosave','restore','system')),
  snapshot jsonb not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists post_revisions_post_created_idx on public.post_revisions(post_id, created_at desc);
create index if not exists post_revisions_chapter_created_idx on public.post_revisions(chapter_id, created_at desc);
alter table public.post_chapters enable row level security;
alter table public.post_revisions enable row level security;

drop policy if exists "Chapters readable by public or staff" on public.post_chapters;
create policy "Chapters readable by public or staff" on public.post_chapters for select to anon, authenticated
using (
  (status = 'published' and exists (select 1 from public.posts p where p.id = post_id and p.status = 'published'))
  or (select public.current_user_role()) in ('Admin','Editor')
  or ((select public.current_user_role()) = 'Author' and exists (select 1 from public.posts p where p.id = post_id and p.created_by = (select auth.uid())))
);
drop policy if exists "Staff insert chapters" on public.post_chapters;
create policy "Staff insert chapters" on public.post_chapters for insert to authenticated
with check (
  (select public.current_user_role()) in ('Admin','Editor')
  or ((select public.current_user_role()) = 'Author' and created_by = (select auth.uid()) and status = 'draft'
      and exists (select 1 from public.posts p where p.id = post_id and p.created_by = (select auth.uid()) and p.status = 'draft'))
);
drop policy if exists "Staff update chapters" on public.post_chapters;
create policy "Staff update chapters" on public.post_chapters for update to authenticated
using (
  (select public.current_user_role()) in ('Admin','Editor')
  or ((select public.current_user_role()) = 'Author' and exists (select 1 from public.posts p where p.id = post_id and p.created_by = (select auth.uid()) and p.status = 'draft'))
)
with check (
  (select public.current_user_role()) in ('Admin','Editor')
  or ((select public.current_user_role()) = 'Author' and created_by = (select auth.uid()) and status = 'draft'
      and exists (select 1 from public.posts p where p.id = post_id and p.created_by = (select auth.uid()) and p.status = 'draft'))
);
drop policy if exists "Editors delete chapters" on public.post_chapters;
create policy "Editors delete chapters" on public.post_chapters for delete to authenticated
using ((select public.current_user_role()) in ('Admin','Editor'));

drop policy if exists "Revision owners read revisions" on public.post_revisions;
create policy "Revision owners read revisions" on public.post_revisions for select to authenticated
using ((select public.current_user_role()) in ('Admin','Editor') or created_by = (select auth.uid()));
drop policy if exists "Authenticated create revisions" on public.post_revisions;
create policy "Authenticated create revisions" on public.post_revisions for insert to authenticated
with check ((select public.current_user_role()) in ('Admin','Editor') or created_by = (select auth.uid()));

create or replace function public.guard_chapter_write()
returns trigger language plpgsql set search_path = '' as $$
declare v_role text; v_owner uuid; v_parent_status text;
begin
  select p.created_by,p.status into v_owner,v_parent_status from public.posts p where p.id=new.post_id;
  if not found then raise exception 'Parent post not found'; end if;
  v_role := public.current_user_role();
  if v_role='Author' then
    if v_owner is distinct from (select auth.uid()) or v_parent_status<>'draft' or new.status<>'draft'
       or new.created_by is distinct from (select auth.uid()) then
      raise exception 'Authors can only manage chapters of their own draft posts';
    end if;
    if tg_op='UPDATE' and old.post_id is distinct from new.post_id then raise exception 'Moving chapters between posts is not allowed'; end if;
  elsif v_role not in ('Admin','Editor') then raise exception 'Insufficient role to manage chapters';
  end if;
  if new.status='published' then new.published_at:=coalesce(new.published_at,now()); else new.published_at:=null; end if;
  new.updated_at:=now();
  return new;
end; $$;
drop trigger if exists post_chapters_guard_write on public.post_chapters;
create trigger post_chapters_guard_write before insert or update on public.post_chapters for each row execute function public.guard_chapter_write();
revoke all on function public.guard_chapter_write() from public,anon,authenticated;

create or replace function public.capture_post_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.post_revisions(post_id,revision_type,snapshot,created_by)
 values(old.id,'system',to_jsonb(old),(select auth.uid()));
 return new;
end; $$;
drop trigger if exists posts_capture_revision on public.posts;
create trigger posts_capture_revision before update on public.posts for each row
when (old.title is distinct from new.title or old.content is distinct from new.content or old.slug is distinct from new.slug
 or old.status is distinct from new.status or old.seo_title is distinct from new.seo_title or old.seo_description is distinct from new.seo_description)
execute function public.capture_post_revision();
revoke all on function public.capture_post_revision() from public,anon,authenticated;

create or replace function public.capture_chapter_revision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
 insert into public.post_revisions(post_id,chapter_id,revision_type,snapshot,created_by)
 values(old.post_id,old.id,'system',to_jsonb(old),(select auth.uid()));
 return new;
end; $$;
drop trigger if exists chapters_capture_revision on public.post_chapters;
create trigger chapters_capture_revision before update on public.post_chapters for each row
when (old.title is distinct from new.title or old.content is distinct from new.content or old.slug is distinct from new.slug or old.status is distinct from new.status)
execute function public.capture_chapter_revision();
revoke all on function public.capture_chapter_revision() from public,anon,authenticated;

create table if not exists public.cms_audit_logs (
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 action text not null, entity_type text not null, entity_id text,
 details jsonb not null default '{}'::jsonb, created_at timestamptz not null default now()
);
create index if not exists cms_audit_logs_created_idx on public.cms_audit_logs(created_at desc);
create index if not exists cms_audit_logs_entity_idx on public.cms_audit_logs(entity_type,entity_id);
alter table public.cms_audit_logs enable row level security;
drop policy if exists "Admins read audit logs" on public.cms_audit_logs;
create policy "Admins read audit logs" on public.cms_audit_logs for select to authenticated using ((select public.current_user_role())='Admin');
drop policy if exists "Admins insert audit logs" on public.cms_audit_logs;
create policy "Admins insert audit logs" on public.cms_audit_logs for insert to authenticated with check ((select public.current_user_role())='Admin');

create or replace function public.write_cms_audit_log()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id text; v_action text;
begin
 v_id:=case when tg_op='DELETE' then old.id::text else new.id::text end;
 v_action:=lower(tg_op);
 insert into public.cms_audit_logs(actor_id,action,entity_type,entity_id,details)
 values((select auth.uid()),v_action,tg_table_name,v_id,jsonb_build_object('changed_at',now()));
 if tg_op='DELETE' then return old; end if;
 return new;
end; $$;
drop trigger if exists posts_audit_log on public.posts;
create trigger posts_audit_log after insert or update or delete on public.posts for each row execute function public.write_cms_audit_log();
drop trigger if exists post_chapters_audit_log on public.post_chapters;
create trigger post_chapters_audit_log after insert or update or delete on public.post_chapters for each row execute function public.write_cms_audit_log();
drop trigger if exists categories_audit_log on public.categories;
create trigger categories_audit_log after insert or update or delete on public.categories for each row execute function public.write_cms_audit_log();
revoke all on function public.write_cms_audit_log() from public,anon,authenticated;
