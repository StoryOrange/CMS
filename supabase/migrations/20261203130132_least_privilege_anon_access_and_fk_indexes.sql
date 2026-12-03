REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON TABLE public.posts, public.post_chapters, public.categories, public.ad_slots TO anon;
GRANT INSERT ON TABLE public.story_view_events TO anon;
CREATE INDEX IF NOT EXISTS cms_audit_logs_actor_id_idx ON public.cms_audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS post_chapters_created_by_idx ON public.post_chapters(created_by);
CREATE INDEX IF NOT EXISTS post_revisions_chapter_id_idx ON public.post_revisions(chapter_id);
CREATE INDEX IF NOT EXISTS post_revisions_created_by_idx ON public.post_revisions(created_by);