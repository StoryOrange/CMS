REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
GRANT SELECT ON TABLE public.posts, public.post_chapters, public.categories, public.ad_slots TO anon;
GRANT INSERT ON TABLE public.story_view_events TO anon;