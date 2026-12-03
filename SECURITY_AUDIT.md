# StoryOrange CMS Security Audit

## Verified and applied directly to the connected Supabase project
- Project is ACTIVE_HEALTHY (Postgres 17).
- RLS is enabled on all four application tables: profiles, posts, categories, cms_settings.
- The only Auth user found was the owner's existing account; its missing profile row was created with role Admin.
- Existing public/storage policies were inspected; no unexpected extra permissive policies were found in the current policy list.
- cms-media remains public-read because the frontend uses getPublicUrl; upload is restricted to JPG/PNG/WEBP/GIF and 5 MB; writes require Admin/Editor.
- A database trigger now enforces Author draft-only writes and maintains published_at/updated_at.
- SECURITY DEFINER role lookup functions are now implemented in the non-exposed private schema; public wrappers are SECURITY INVOKER. Trigger-only functions have client EXECUTE revoked.
- The Supabase security advisor no longer reports exposed SECURITY DEFINER RPCs.

## Frontend and repository safeguards
- Supabase JS v2 client and Auth sign-in/sign-out/session restore/password reset/password update.
- Posts/categories/profiles/settings use Supabase; media uses cms-media Storage.
- DOMPurify sanitizes rich text before saving.
- Upload MIME allowlist and max 5 MB validation are enforced in the frontend and Storage bucket.
- LocalStorage business data and fake API token feature removed from the root frontend.
- No service_role or secret key in frontend.
- Category management controls are limited to Admin/Editor; the Auth state listener avoids awaiting Supabase calls inside the auth callback.

## Remaining manual checks / limitations
- Auth Dashboard setting for public signups and leaked-password protection cannot be changed through the connected database tools. In Supabase Dashboard, Authentication → Settings, disable new signups for this private CMS and enable leaked password protection if available on the plan.
- Set Site URL and Redirect URLs to the eventual GitHub Pages URL before password reset flows are tested.
- Live browser sign-in and CRUD tests for all four roles have not been run from this session.
- AI Edge Function is not implemented; no OpenAI secret was provided or placed in frontend.
- Export is not a full Supabase backup. Configure project-level backups and test restore separately.
- GitHub Pages deployment is managed by the repository workflow; verify the latest Actions run and complete Pages setup in repository Settings.
- GitHub Pages cannot set all security response headers; use a host with header control if strict CSP/HSTS is required.

Do not treat the project as production-ready until browser login, CRUD, role-specific RLS, Storage, signup configuration and backup/restore tests pass.


## Login outage investigation (2026-12-01)
- Root cause found in root `app.js`: malformed escaping in the `categories()` HTML string caused a fatal JavaScript SyntaxError. This prevented the entire script from loading, so the login button handler was never registered.
- Fixed `categories()` using template literals and committed as `e0c2a7b80f660603a031c729a6e0b3edf75fceec`.
- GitHub Actions run #21 passed the JavaScript syntax check, uploaded the Pages artifact, and completed the Pages deployment successfully.
- Supabase confirms the existing account `toan030901@gmail.com` is email-confirmed and has role Admin. No password sign-in attempts were present in the Auth log window inspected before the fix, consistent with the frontend script not running.
- A real interactive password login could not be performed from the repository/database tools because the user's password and browser session are not accessible. After deployment, perform a hard refresh and test in the browser.
