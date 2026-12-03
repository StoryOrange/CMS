# StoryOrange CMS — product decisions and roadmap

## Strengths retained from the reference CMS
- Supabase Auth login, role-based Admin/Editor/Author/Viewer access and RLS-backed data operations.
- Content editor, categories, media library, SEO fields, multilingual metadata and chapter management.
- Chapter ordering, revisions/audit support and browser-side chapter structure analysis.
- Dashboard with real stored counters, top-viewed content and publication summary.
- Ad-slot administration for the reader site and reader analytics event schema.
- Password recovery, role matrix, settings, cache tools and export support.

## Improvements in this package
- User-facing CMS branding changed to StoryOrange; existing Supabase project URL, publishable key, table names and auth roles are retained.
- Removed the duplicate legacy nested CMS snapshot. The repository root is the single deployable CMS app.
- Kept secrets out of frontend configuration. API token management remains explicitly unavailable until a secure server-side issuer exists.
- Added this roadmap to distinguish working frontend features from backend-dependent items.

## Add next (prioritized)
1. **P0 — server-side scheduled publishing:** run a Supabase Edge Function/Cron job that validates `scheduled_at`, publishes due content and writes an audit record. A static GitHub Pages client cannot run reliably in the background.
2. **P0 — secure chapter entitlement:** do not rely on localStorage or a browser-only unlock for paid/protected chapters. Gate content through server-side authorization.
3. **P1 — daily analytics:** store timestamped, deduplicated events and aggregate by day/device/referrer. Avoid deriving daily views from lifetime counters.
4. **P1 — editorial workflow:** review/approval states, comments, preview links and bulk operations with server-side permission checks.
5. **P1 — media optimization:** image resizing, WebP/AVIF variants, alt-text validation and orphan-media cleanup.
6. **P2 — audit and operations:** searchable audit log, backups/restore drills, health checks and error monitoring.
7. **P2 — localization and accessibility:** Vietnamese-first labels, keyboard navigation, contrast and mobile table/card review.

## Remove or avoid
- Do not expose service-role keys, OpenAI API keys or raw API tokens in `config.js`, localStorage or GitHub.
- Do not claim API token issuance, tenant isolation or background scheduling until the server-side service exists.
- Do not show invented ad revenue, daily-view or 7-day change metrics when the database has no corresponding events.
- Do not loosen RLS to make a frontend screen work; fix policies narrowly and test each role.

## Deployment and validation
- Deploy the repository root through GitHub Actions (Pages workflow included).
- Keep the Supabase publishable key public-only; review RLS and function grants using `supabase/verify.sql`.
- Follow `docs/SUPABASE_SETUP.md`, `docs/AI_CHAPTERS_SETUP.md` and `docs/READER_ANALYTICS_ADS.md`.
- Test Auth, each role, CRUD, chapter ordering/revisions, media upload, ad configuration and mobile navigation after deployment.
- Back up the database before applying schema or migration SQL. Existing SQL files may include objects already applied; inspect current state before rerunning.
