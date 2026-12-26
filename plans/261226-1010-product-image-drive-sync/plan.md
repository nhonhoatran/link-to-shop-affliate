# Nút "Lưu ảnh lên Drive" cho sản phẩm

- **Trạng thái:** code, test và tài liệu xong (2026-12-26). Còn lại: kết nối bằng tài khoản Google thật, tải lên thử, đưa lên web
- **Nguồn yêu cầu:** script `get-image.py` (đọc tab `0. product`, tải ảnh, đổi sang JPG tên theo mã SP, tải file còn thiếu lên Drive)
- **Mục tiêu:** làm toàn bộ việc của script bằng một nút trong trang quản trị, không cần máy cá nhân

## Người dùng thấy gì

1. Vào **Sản phẩm**, bấm **Lưu ảnh lên Drive** (1 lần bấm).
2. Nút đổi thành "Đang xử lý 12/38". Rời trang hoặc tải lại vẫn chạy tiếp và vẫn thấy tiến độ.
3. Xong thì hiện bảng kết quả: mã SP, trạng thái, link mở file trên Drive. Dòng lỗi xếp lên đầu, có nói cách sửa.
4. Chưa kết nối Drive thì bấm nút sẽ hiện hướng dẫn và link sang Cài đặt.

## Số liệu đã kiểm (2026-12-26)

| Việc | Kết quả |
|---|---|
| Sản phẩm có mã trong Sheet | 38, không trùng, không mã sai |
| Ảnh tải được | 38/38, lớn nhất 120 KB |
| Định dạng gốc | 21 JPEG, 17 WebP |
| File đã có trên Drive | 38/38 |

## Các bước

| # | File | Nội dung | Trạng thái |
|---|---|---|---|
| 1 | [phase-01](phase-01-drive-connection-and-settings.md) | Kết nối Drive, cài đặt | Xong code, chờ thử tài khoản thật |
| 2 | [phase-02](phase-02-product-image-run.md) | Lượt chạy: đọc Sheet, tải, đổi JPG, đẩy lên Drive | Xong code, chờ thử tài khoản thật |
| 3 | [phase-03](phase-03-products-page-button-and-results.md) | Nút, tiến độ, bảng kết quả | Xong |
| 4 | [phase-04](phase-04-tests-docs-rollout.md) | Test, tài liệu, đưa lên web | Còn thử thật và triển khai |

Thứ tự bắt buộc: 1 → 2 → 3 → 4.

## Quyết định đã chốt (2026-12-26)

Ghi lên Drive bằng **đăng nhập Google (OAuth)**, ứng dụng ở Personal mode, quyền `drive.file` trên đúng thư mục được chọn. Chi tiết ở phase 1.

Loại bỏ: Google Apps Script (không chọn), service account (Google ghi rõ không có dung lượng và không sở hữu file).

## Khác với script gốc

- Không lưu ảnh vào ổ đĩa máy cá nhân; ảnh nằm trong bộ nhớ khi chạy.
- Một mã SP sai hoặc trùng chỉ báo lỗi dòng đó; script gốc dừng toàn bộ.
- Ảnh WebP đổi sang JPG trên web cho ra file khác từng byte với bản Python, nên so thêm bằng nội dung hình (phase 2). Cách so và số đo ở phase 2. Nếu chỉ so MD5, 17 ảnh đang có sẽ bị báo nhầm "khác nội dung".
