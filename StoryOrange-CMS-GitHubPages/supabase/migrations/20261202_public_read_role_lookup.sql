-- Applied 2026-12-02. Allow anon policy evaluation to call role lookup safely.
-- current_user_role() resolves to NULL when auth.uid() is NULL.
grant usage on schema private to anon;
grant execute on function private.current_user_role() to anon;
grant execute on function public.current_user_role() to anon;
create index if not exists post_chapters_created_by_idx on public.post_chapters(created_by);
create index if not exists post_revisions_created_by_idx on public.post_revisions(created_by);
create index if not exists cms_audit_logs_actor_idx on public.cms_audit_logs(actor_id);
