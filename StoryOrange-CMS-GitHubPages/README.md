StoryOrange CMS

Frontend đã tích hợp Supabase JS v2: Auth, session restore, password reset, posts/categories CRUD, profiles role, cms_settings và Storage. Dữ liệu nghiệp vụ không lưu LocalStorage.

Đã kiểm tra trực tiếp Supabase: RLS 4 bảng bật, tài khoản Auth hiện có profile Admin, policy đã rà soát, bucket cms-media giới hạn 5MB và MIME ảnh, trigger Author draft-only và function ACL đã harden. Vẫn cần kiểm tra Auth signup/redirect trong Dashboard, đăng nhập và CRUD trên trình duyệt, kiểm thử từng role, backup/restore.

Files: index.html, app.js, style.css, config.js, supabase/schema.sql, supabase/hardening.sql, supabase/verify.sql, docs/SUPABASE_SETUP.md, SECURITY_AUDIT.md.

`supabase/hardening.sql` ghi lại các biện pháp hardening đã áp dụng trực tiếp vào project. `supabase/verify.sql` dùng để kiểm tra trạng thái; mỗi SELECT nên chạy riêng để xem từng kết quả.

Bảo mật: chỉ dùng publishable key ở frontend. Không commit service_role, secret, password hoặc OpenAI key. User Auth được tạo trong Supabase Dashboard. API Tokens giả lập đã được bỏ; muốn API token thật cần backend.

GitHub Pages: Repository Settings → Pages → Build and deployment → Source: GitHub Actions. Sau đó kiểm tra Actions và https://storyorange.github.io/CMS/.


Lưu ý: thư mục `CMS/StoryOrange_CMS_BaiVietMoi/` là bản lưu giao diện cũ để tham khảo, còn dùng LocalStorage và KHÔNG được chọn làm thư mục deploy. Chỉ deploy frontend ở thư mục gốc repository.


## Chapter management expansion (2026-12-02)
- Additive Supabase migration: `supabase/migrations/20261202_cms_chapters_revisions_audit.sql`.
- Added `post_chapters` for individual chapter content/order/status/views, `post_revisions` for post/chapter revision snapshots, and `cms_audit_logs` for insert/update/delete events.
- Added story metadata columns: intro content, YouTube audio URL, skip-intro flag, scheduled_at and featured.
- Existing `posts` rows are preserved. Chapter manager UI is available for records with `post_type = 'chapter'`.
- Scheduled publishing is not yet automated; `scheduled_at` is a schema field only until a trusted scheduler/cron workflow is configured.


## AI chapter extraction and drag ordering (2026-12-02)
- The `chapter-analyzer` Edge Function is deployed as version 2. It requires a valid signed-in user with Admin, Editor, or Author role.
- Set `OPENAI_API_KEY` in Supabase Dashboard → Edge Functions → Secrets. Never put this key in GitHub or browser config.
- The AI returns structured chapter title/content data; the editor previews and allows edits before bulk-saving chapters as drafts. Existing chapters are retained.
- Drag a chapter card by its handle to reorder. The app calls `public.reorder_post_chapters(uuid, uuid[])`; its SQL migration is `supabase/migrations/20261202_reorder_post_chapters.sql`.
- AI input is limited to 60,000 characters per request. Review AI output before publishing.


## StoryCore video parity update (2026-12-02)
See `docs/STORYCORE_PARITY.md` for observed workflow comparison, source updates, and backend-dependent limitations.


## StoryOrange package notes

The repository root is the canonical CMS deployment. The duplicate legacy `CMS/` snapshot has been removed to prevent deploying an older second application by mistake. Review `docs/PRODUCT_ROADMAP.md` for retained strengths, recommended additions and items intentionally not faked in the browser.
