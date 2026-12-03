# Supabase Setup

Project URL and publishable key are configured in config.js. Publishable keys are public; never put service_role, secret keys, passwords or OpenAI API keys in frontend/GitHub.

Create the first user in Authentication → Users. The trigger creates a Viewer profile. To promote only the intended user, run this in SQL Editor after replacing the email:

    update public.profiles p
    set role = 'Admin'
    from auth.users u
    where p.id = u.id and lower(u.email) = lower('YOUR_ADMIN_EMAIL');

Run supabase/verify.sql to inspect RLS, profile roles, policies, bucket and triggers.

Authentication → URL Configuration: set Site URL to https://storyorange.github.io/CMS/ and add it to Redirect URLs. In Authentication → Sign In / Providers → Email, disable Allow new users to sign up if this is an internal CMS.

Bucket cms-media is public: files can be read publicly. Only Admin/Editor should upload/update/delete. Keep public only for images intended for public viewing. If switching to private, frontend must be changed to signed URLs first.

Create Auth users in Supabase Dashboard. CMS can change roles for existing profiles. Fake API tokens have been removed; there is no API server in GitHub Pages.

GitHub Pages: Settings → Pages → Build and deployment → Source: GitHub Actions. Verify https://storyorange.github.io/CMS/.

Source code integration is in place, but test real Auth, role, RLS, CRUD, upload and XSS before production.
