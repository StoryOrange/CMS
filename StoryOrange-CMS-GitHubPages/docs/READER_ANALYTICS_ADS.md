# StoryOrange — lượt xem và quảng cáo

## Lượt xem

Website người đọc ghi lượt xem qua bảng `public.story_view_events`. Trigger phía database tăng `posts.views` cho một lượt mở truyện và `post_chapters.views` cho từng chương. Một truyện/chương chỉ được tính một lần trong cùng tab phiên trình duyệt; mở tab mới hoặc phiên mới có thể tạo lượt xem mới.

Bảng sự kiện chỉ cho phép gửi sự kiện cho bài viết/chương đang xuất bản. Người đọc công khai không được đọc hoặc sửa bảng sự kiện hay cập nhật trực tiếp bộ đếm. CMS tiếp tục đọc số liệu từ `posts.views` và `post_chapters.views`.

## Quản lý quảng cáo

1. Đăng nhập CMS bằng tài khoản Admin.
2. Mở **Quản lý quảng cáo**.
3. Chọn vị trí, bật công tắc, nhập mã nhúng quảng cáo và đặt chiều cao.
4. Nhấn **Lưu vị trí quảng cáo**. Website người đọc lấy cấu hình đã bật từ `public.ad_slots`.

Các vị trí hiện có:
- `home_top`: đầu trang chủ.
- `home_inline`: giữa phần danh sách truyện.
- `home_bottom`: cuối danh sách trang chủ.
- `story_top`: đầu trang truyện.
- `story_inline`: sau nội dung chương.
- `story_bottom`: cuối trang truyện.

Mã quảng cáo được hiển thị trong iframe có sandbox để cô lập mã bên thứ ba. Một số mạng quảng cáo yêu cầu quyền hoặc cách tích hợp riêng (đặc biệt các mã cần truy cập trang cha); nếu nhà cung cấp không hỗ trợ iframe sandbox, cần dùng cách tích hợp chính thức của nhà cung cấp thay vì nới lỏng sandbox một cách tùy tiện.

## SQL

File `supabase/reader-analytics-ads.sql` ghi lại cấu trúc SQL của hai tính năng. Nó giả định các bảng `public.posts`, `public.post_chapters` và hàm `private.current_user_role()` đã được cài đặt trước.
