# StoryOrange CMS — cập nhật theo video StoryCore (02/12/2026)

## Đã đối chiếu trong video
- Dashboard tenant: KPI tổng quảng cáo, quảng cáo đang hoạt động, thay đổi 7 ngày, thay đổi của tôi; tổng quan lượt xem bài viết; bài viết xem nhiều.
- Bài viết: tìm kiếm theo tiêu đề/slug, bộ lọc, chuyển giữa đang hoạt động/thùng rác/tất cả, tùy chỉnh cột.
- Trình soạn thảo: ngôn ngữ EN/VI/ZH/KO, slug và alias, chế độ bài thường/chương, bỏ qua giới thiệu, ảnh đại diện, xuất bản, SEO, phân tích/tách chương.
- Thư viện phương tiện: chọn ảnh từ thư viện hoặc URL, tải ảnh lên.
- Quản lý người dùng và phân quyền tài khoản.
- Cài đặt chung, đổi mật khẩu, API Tokens, xóa cache.

## Thay đổi đã làm trong source StoryOrange
- Dashboard mới: KPI dữ liệu thật từ Supabase, lượt xem truyện/chương, trung bình lượt xem/bài, bài hẹn lịch, top bài có lượt xem cao.
- Biểu đồ 14 ngày đếm số bài được xuất bản theo ngày. Không giả lập biểu đồ view theo ngày vì schema hiện tại chỉ lưu tổng `views`, không lưu sự kiện theo ngày.
- Trình soạn thảo: lưu đúng `post_type` khi chọn chế độ Chương (trước đây payload luôn ghi `post`).
- Bổ sung lưu `scheduled_at` và `featured` theo các cột đã có trong migration.
- Thêm nút chọn ảnh trực tiếp từ Supabase Storage trong trình soạn thảo.
- Thêm CSS responsive cho dashboard và thư viện ảnh.
- Cập nhật cache-busting version trong index.html.

## Những phần cần backend hoặc dữ liệu bổ sung
- Lịch xuất bản tự động: `scheduled_at` được lưu, nhưng GitHub Pages/frontend không thể tự chạy tác vụ nền đáng tin cậy. Cần Supabase Cron/Edge Function hoặc scheduler server-side để tự chuyển bài sang published.
- Biểu đồ lượt xem theo ngày: cần bảng sự kiện analytics và ghi nhận view từ website đọc truyện.
- Tạo tài khoản Auth mới/invite, quản lý tenant và chỉnh quyền chi tiết theo từng permission: cần Edge Function/service-role backend. Không được đưa service_role vào frontend.
- API Tokens: chưa cấp token thật trong trình duyệt; cần backend tạo token, chỉ lưu hash và thu hồi.
- Dashboard StoryCore có thống kê quảng cáo và thay đổi 7 ngày; StoryOrange chưa có bảng dữ liệu tương đương nên không hiển thị số giả.

## Kiểm thử
- `node --check app.js` chạy thành công.
- Chưa thể thực hiện đăng nhập và thao tác CRUD trên trình duyệt thật trong phiên đóng gói này. Sau khi deploy cần kiểm tra Auth, quyền RLS, upload Storage, CRUD truyện/chương và lịch xuất bản.
