# Phase 1: Kết nối Drive (OAuth) và cài đặt

**Ưu tiên:** cao. **Trạng thái:** xong code, chờ thử với tài khoản Google thật. Đã chốt đường B (đăng nhập Google) ngày 2026-12-26.

## Cách kết nối

- Ứng dụng Google ở **Personal mode**: chỉ tài khoản đã tạo ứng dụng đăng nhập được, không cần xét duyệt, không bị giới hạn 7 ngày. Chọn một lần, không đổi sang loại khác được. Nguồn: support.google.com/cloud/answer/15544987.
- Loại ứng dụng: Web application, redirect URI `<địa chỉ web>/api/admin/product-images/drive/callback`.
- Quyền `drive.file` kèm `trigger_onepick=true`, `allow_folder_selection=true`: người dùng chọn thư mục ngay trong lúc đăng nhập, web chỉ có quyền với thư mục đó và file do web tạo. Nguồn: developers.google.com/workspace/drive/picker/guides/desktop-mobile-picker.
- `access_type=offline`, `prompt=consent` để nhận refresh token.

## Người dùng làm gì (một lần)

1. Cài đặt → Google Sheet → "Lưu ảnh sản phẩm lên Drive": bấm link mở trang tạo ứng dụng Personal mode, dán redirect URI (có nút sao chép).
2. Bật Google Drive API và Google Picker API (có link).
3. Dán Client ID và Client secret, bấm **Kết nối Google Drive**, đăng nhập, chọn thư mục ảnh.

## Cài đặt

| Trường | Mặc định |
|---|---|
| Tên cột chứa ảnh | `Hình ảnh từ link` |
| Nguồn ảnh được phép | `*.ibyteimg.com`, `media.routine.vn` |
| Chất lượng JPG | 95 |
| Số ảnh xử lý cùng lúc | 5 |

## Bảo mật

- Client secret và refresh token mã hoá AES-256-GCM bằng khoá dẫn xuất từ `SESSION_SECRET`; API không trả lại. Đổi `SESSION_SECRET` thì phải kết nối lại.
- `state` ngẫu nhiên lưu trong phiên đăng nhập quản trị, dùng một lần.
- Ngắt kết nối sẽ thu hồi token ở Google rồi xoá khỏi web.

## Rủi ro

- Tài liệu Google không nói rõ `drive.file` có tạo được file trong thư mục vừa chọn và có thấy file cũ trong đó hay không. File cũ được đọc qua trang chia sẻ công khai của thư mục (cách ảnh đại diện outfit đang dùng). Phải thử với tài khoản thật trước khi triển khai; nếu Google từ chối thì đổi sang quyền `drive` trong cùng ứng dụng Personal mode.

## Hoàn thành khi

- [x] Kết nối, kết nối lại, ngắt kết nối chạy đúng (test với Google giả lập)
- [x] Mỗi lỗi có thông báo riêng: từ chối quyền, không chọn thư mục, sai secret, hết hạn
- [ ] Thêm được một file thật vào thư mục thử
