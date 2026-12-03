REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS "Public can record published story views" ON public.story_view_events;
CREATE POLICY "Public can record published story views" ON public.story_view_events FOR INSERT TO anon, authenticated
WITH CHECK (
  EXISTS (SELECT 1 FROM public.posts p WHERE p.id=story_view_events.post_id AND p.status='published')
  AND (
    (event_type='post' AND chapter_id IS NULL)
    OR (event_type='chapter' AND chapter_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM public.post_chapters c
      WHERE c.id=story_view_events.chapter_id
        AND c.post_id=story_view_events.post_id
        AND c.status='published'
    ))
  )
);