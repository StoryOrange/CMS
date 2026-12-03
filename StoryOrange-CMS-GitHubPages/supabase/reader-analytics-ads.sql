-- StoryOrange public reader analytics and advertising slots.
-- Prerequisite: public.posts and public.post_chapters must already exist.
-- This file documents the production SQL already applied to Supabase.

create table if not exists public.ad_slots (
  id uuid primary key default gen_random_uuid(),
  slot_key text not null unique,
  label text not null,
  ad_code text not null default '',
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ad_slots_key_format check (slot_key ~ '^[a-z0-9_-]+$')
);
alter table public.ad_slots add column if not exists height_px integer not null default 120;
alter table public.ad_slots drop constraint if exists ad_slots_height_px_check;
alter table public.ad_slots add constraint ad_slots_height_px_check check (height_px between 50 and 1200);
alter table public.ad_slots enable row level security;

drop policy if exists "Enabled ad slots are public" on public.ad_slots;
drop policy if exists "Staff read enabled or all admin ad slots" on public.ad_slots;
drop policy if exists "Admins insert ad slots" on public.ad_slots;
drop policy if exists "Admins update ad slots" on public.ad_slots;
drop policy if exists "Admins delete ad slots" on public.ad_slots;
create policy "Enabled ad slots are public" on public.ad_slots
for select to anon using (enabled = true);
create policy "Staff read enabled or all admin ad slots" on public.ad_slots
for select to authenticated using (enabled = true or (select private.current_user_role()) = 'Admin');
create policy "Admins insert ad slots" on public.ad_slots
for insert to authenticated with check ((select private.current_user_role()) = 'Admin');
create policy "Admins update ad slots" on public.ad_slots
for update to authenticated using ((select private.current_user_role()) = 'Admin')
with check ((select private.current_user_role()) = 'Admin');
create policy "Admins delete ad slots" on public.ad_slots
for delete to authenticated using ((select private.current_user_role()) = 'Admin');
grant select on public.ad_slots to anon, authenticated;
grant insert, update, delete on public.ad_slots to authenticated;

insert into public.ad_slots(slot_key,label,enabled)
values
 ('home_top','Trang chủ — đầu trang',false),
 ('home_inline','Trang chủ — giữa danh sách',false),
 ('home_bottom','Trang chủ — cuối trang',false),
 ('story_top','Đầu bài viết',false),
 ('story_inline','Giữa nội dung truyện',false),
 ('story_bottom','Cuối nội dung truyện',false)
on conflict (slot_key) do nothing;

create table if not exists public.story_view_events (
  id bigint generated always as identity primary key,
  post_id uuid not null references public.posts(id) on delete cascade,
  chapter_id uuid references public.post_chapters(id) on delete cascade,
  event_type text not null check (event_type in ('post','chapter')),
  session_id uuid not null,
  created_at timestamptz not null default now(),
  constraint story_view_event_shape check (
    (event_type = 'post' and chapter_id is null) or
    (event_type = 'chapter' and chapter_id is not null)
  )
);
create unique index if not exists story_view_post_session_uidx
on public.story_view_events(post_id,session_id) where event_type='post';
create unique index if not exists story_view_chapter_session_uidx
on public.story_view_events(chapter_id,session_id) where event_type='chapter';
create index if not exists story_view_events_created_at_idx
on public.story_view_events(created_at desc);
alter table public.story_view_events enable row level security;
drop policy if exists "Public can record published story views" on public.story_view_events;
create policy "Public can record published story views"
on public.story_view_events for insert to anon, authenticated
with check (
  exists(select 1 from public.posts p where p.id=post_id and p.status='published')
  and (
    (event_type='post' and chapter_id is null)
    or exists(select 1 from public.post_chapters c
      where c.id=chapter_id and c.post_id=post_id and c.status='published')
  )
);
revoke all on public.story_view_events from public, anon, authenticated;
grant insert on public.story_view_events to anon, authenticated;
grant usage, select on sequence public.story_view_events_id_seq to anon, authenticated;

create or replace function public.apply_story_view_event()
returns trigger language plpgsql security definer set search_path = pg_catalog, public
as $$
begin
  if new.event_type='post' then
    update public.posts set views=views+1 where id=new.post_id and status='published';
    if not found then raise exception 'Published story not found'; end if;
  else
    update public.post_chapters set views=views+1, updated_at=now()
    where id=new.chapter_id and post_id=new.post_id and status='published';
    if not found then raise exception 'Published chapter not found'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.apply_story_view_event() from public, anon, authenticated;
drop trigger if exists apply_story_view_event_after_insert on public.story_view_events;
create trigger apply_story_view_event_after_insert
after insert on public.story_view_events for each row execute function public.apply_story_view_event();
