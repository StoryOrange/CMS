# AI phân tích chương

Hàm Edge Function `chapter-analyzer` phân tích nội dung bài/chương bằng OpenAI. Chỉ tài khoản có role Admin hoặc Editor mới gọi được; yêu cầu JWT hợp lệ.

## Bật AI

1. Mở Supabase Dashboard → Project Settings → Edge Functions → Secrets.
2. Thêm secret có tên `OPENAI_API_KEY` với API key OpenAI của bạn.
3. Không đặt API key trong `config.js`, `app.js`, HTML hoặc GitHub Pages.
4. Mở CMS → Bài viết → sửa bài → nhấn **Phân tích sâu bằng AI**.

Nếu chưa có secret, chức năng sẽ trả về thông báo AI chưa được cấu hình. Nút phân tích cấu trúc tại trình duyệt vẫn hoạt động để nhận diện các dòng như `Chapter 1: THE TITLE`.

## Giới hạn

- Nội dung gửi tới AI tối đa 80.000 ký tự mỗi lần.
- AI trả về phân tích văn bản, không tự sửa hoặc lưu nội dung bài viết.
- Nội dung bài viết được gửi tới OpenAI khi người dùng chủ động nhấn nút phân tích AI.
