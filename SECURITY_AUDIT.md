# StoryOrange — Security and Deployment Audit

**Last verified:** 2026-12-03  
**Scope:** GitHub Pages Web + CMS, Supabase database, Storage, RLS, and deployment configuration.

## Deployment status

- Web: https://storyorange.github.io/Web/ — GitHub Pages deployment completed successfully.
- CMS: https://storyorange.github.io/CMS/ — GitHub Pages deployment completed successfully.
- Repositories: https://github.com/StoryOrange/Web and https://github.com/StoryOrange/CMS.
- Both Pages workflows validate JavaScript syntax, verify required files and public Supabase configuration, upload a Pages artifact, and deploy successfully.
- No custom domain/CNAME is configured in either repository. The sites currently use the default `storyorange.github.io` hostnames.
- Supabase API continues to use the project's default `sxgztvdgxjaimkxyratf.supabase.co` endpoint.

## Supabase database

- Project status: `ACTIVE_HEALTHY`; PostgreSQL 17.
- Nine application tables exist in `public`; RLS is enabled on all nine.
- Current data: 1 profile (Admin), 0 posts, 0 chapters, 0 categories, 0 view events, 1 settings row, 6 ad-slot rows, and 0 audit-log rows.
- The `profiles_guard_role` trigger is present. Role lookup helpers are in the non-exposed `private` schema; client execution of trigger-only/privileged functions is revoked.
- Public roles no longer have `TRUNCATE`, `REFERENCES`, or `TRIGGER` on public tables.
- The `anon` role now has only SELECT on posts, chapters, categories, and ad slots, plus INSERT on story view events. It has no SELECT access to profiles, settings, revisions, audit logs, or raw view-event rows.
- Default privileges for objects created by `postgres` in `public` were tightened. The managed `supabase_admin` default ACL could not be changed from the current database role; create future application objects as `postgres`, then explicitly grant only required privileges and verify RLS.
- The chapter-view policy now requires the chapter's `post_id` to match the submitted story ID.
- Four missing foreign-key indexes were added for audit actor, chapter creator, and revision chapter/creator references.
- Existing unused-index notices are expected on a new database with no published stories or workload; do not remove indexes solely from this initial sample.

## Storage

- `cms-media` is public-read so reader pages can display images through public URLs.
- Uploads are restricted to Admin/Editor, 5 MB maximum, and JPEG/PNG/WEBP/GIF MIME types.
- Public read access means uploaded media URLs are not private; do not store confidential files in this bucket.

## Frontend and application safeguards

- Web and CMS use only the Supabase publishable key. No `service_role` or secret key is present in the browser configuration.
- CMS rich text is sanitized with DOMPurify.
- Reader image URLs are restricted to HTTPS; audio links are restricted to HTTPS YouTube hosts.
- CMS image URLs are restricted to HTTPS; audio URLs must use supported YouTube hosts.
- CMS login page is marked noindex/nofollow; authentication and RLS remain the actual access controls.
- CMS API Tokens remains disabled until a server-side issuance/revocation service is implemented.
- The AI chapter analyzer exists in the repository but is not deployed as a Supabase Edge Function; the connected project currently has zero deployed Edge Functions.
- Ad-slot code is stored in Supabase but is not executed by the reader. The CMS UI now states this explicitly.

## Remaining security work

1. Supabase Security Advisor still reports **Leaked Password Protection Disabled**. Enable it in Supabase Dashboard → Authentication → password security.
2. Confirm public signups are disabled for this private CMS. This Auth setting could not be read or changed through the available database tools.
3. Set Supabase Auth Site URL to the CMS Pages URL and add the exact CMS URL (including password recovery redirect path) to allowed Redirect URLs. Then test password reset in a real browser.
4. Public view-event inserts can still be fabricated with random session IDs. Unique indexes stop duplicate events for the same supplied session/story, but they are not bot protection. Add server-side rate limiting or route events through a rate-limited Edge Function before relying on analytics for payments or advertising.
5. Run browser tests for Admin login, CRUD, role boundaries, media upload/delete, password recovery, and logout. Database checks do not substitute for an end-to-end browser test.
6. Configure and test Supabase backups/restore. A JSON export from the CMS is not a full database or Storage backup.
7. GitHub Pages does not provide full control of HTTP response headers. For strict CSP/HSTS/security-header requirements, use a host that supports custom response headers.

## Current Security Advisor result

- One warning: leaked-password protection is disabled.
- No current Supabase health lints.
- Performance lints remaining are informational unused-index observations from the initial empty workload; missing foreign-key indexes have been added.

## Domain note

No custom domain was supplied or configured during this audit. If a branded domain is required, choose the exact domain and DNS provider first; configure the domain in GitHub Pages before adding DNS records. Do not point DNS at a Pages site until the domain is added and verified in GitHub.
