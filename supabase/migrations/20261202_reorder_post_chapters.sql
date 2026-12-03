-- Keep in sync with the live Supabase database. Applied 2026-12-02.
create or replace function public.reorder_post_chapters(p_post_id uuid, p_chapter_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare v_role text;
begin
  v_role := public.current_user_role();
  if v_role not in ('Admin','Editor','Author') then raise exception 'Insufficient role to reorder chapters'; end if;
  if p_chapter_ids is null or cardinality(p_chapter_ids)=0 then raise exception 'Chapter order is empty'; end if;
  if cardinality(p_chapter_ids) <> (select count(*) from public.post_chapters where post_id=p_post_id) then
    raise exception 'The supplied order must include every chapter exactly once';
  end if;
  if cardinality(p_chapter_ids) <> (select count(distinct x) from unnest(p_chapter_ids) x) then raise exception 'Duplicate chapter id'; end if;
  if exists (select 1 from unnest(p_chapter_ids) x where not exists
    (select 1 from public.post_chapters c where c.id=x and c.post_id=p_post_id)) then
    raise exception 'A chapter does not belong to this post';
  end if;
  update public.post_chapters c set chapter_number=1000000+x.ordinality::integer
    from unnest(p_chapter_ids) with ordinality as x(id,ordinality)
    where c.id=x.id and c.post_id=p_post_id;
  update public.post_chapters c set chapter_number=x.ordinality::integer,
    sort_order=x.ordinality::integer-1,updated_at=now()
    from unnest(p_chapter_ids) with ordinality as x(id,ordinality)
    where c.id=x.id and c.post_id=p_post_id;
end; $$;
revoke all on function public.reorder_post_chapters(uuid,uuid[]) from public,anon;
grant execute on function public.reorder_post_chapters(uuid,uuid[]) to authenticated;
