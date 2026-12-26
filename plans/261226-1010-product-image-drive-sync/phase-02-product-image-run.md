# Phase 2: Lượt chạy

**Ưu tiên:** cao. **Trạng thái:** xong code, chờ tải lên thử với tài khoản Google thật. **Phụ thuộc:** phase 1.

## Luồng xử lý

1. Đọc tab sản phẩm bằng `client.readRange(sheet.productRange)` có sẵn, lấy mã SP và link trong `=IMAGE("…")` (`extractImageUrl`).
2. Kiểm mã: `[A-Za-z0-9_-]+`, không trùng. Kiểm link: https, thuộc nguồn được phép.
3. Đọc danh sách file đã có một lần: gộp danh sách từ Drive API (file do web tạo) và trang chia sẻ công khai (file cũ). Trang công khai không đọc được thì dừng cả lượt, để không tạo file trùng.
4. Tải ảnh qua `fetchRemoteImage` (đã chặn địa chỉ nội bộ). JPEG giữ nguyên byte; định dạng khác đổi bằng `sharp` sang JPG, nền trong suốt thành trắng.
5. Phân loại:

| Trạng thái | Khi nào |
|---|---|
| Đã tải lên | Drive chưa có, tải xong và MD5 khớp |
| Đã có | Trùng tên, MD5 khớp hoặc cùng hình |
| Trùng tên, khác hình | Trùng tên nhưng hình khác; giữ nguyên file trên Drive |
| Cần kiểm tra | Vừa tải lên nhưng MD5 không khớp, có nhiều file cùng tên, hoặc không mở được file cũ để so |
| Lỗi | Thiếu link, nguồn chưa duyệt, tải hỏng, không phải ảnh, Drive từ chối |

6. "Cùng hình": cùng kích thước, thu cả hai về 16×16, điểm lệch nhiều nhất không quá 15 (đo thật: cùng hình ≤ 12, đổi màu nhẹ ≥ 19, thêm logo nhỏ ≥ 62).

## Lưu trạng thái

- Model mới `product-image-run-model.ts`: trạng thái, tổng, đã xong, kết quả từng mã, thời gian, người bấm. Giữ theo thời hạn dọn dẹp đang có (`retention-cleanup-service.ts`).
- Khoá riêng `product-image-drive` bằng `acquireHeldLease`, để không chặn đồng bộ Sheet 5 phút một lần. Đang chạy mà bấm nữa thì trả 409, trang tự chuyển sang theo dõi lượt đang chạy. Đang chạy thì không đổi hay ngắt kết nối được.
- Máy chủ khởi động lại giữa chừng: lượt cũ thành "bị ngắt", bấm lại chỉ làm phần còn thiếu.

## API (đăng nhập quản trị)

- `POST /api/admin/product-images/runs` → 202 `{ runId }`
- `GET /api/admin/product-images/runs/latest` → tiến độ và kết quả

## File

- Tạo: `apps/api/src/services/product-images/{product-image-run-service,product-image-rows,product-image-jpeg}.ts`, `apps/api/src/models/product-image-run-model.ts`, `apps/api/src/routes/admin-product-image-routes.ts`
- Sửa: nơi gắn route quản trị, `retention-cleanup-service.ts`, đường dẫn API trong `packages/shared`

## Rủi ro

- Cột trong Sheet tên "Hình ảnh từ link", cạnh đó có "File hình ảnh sản phẩm google driver" và "Hình ảnh bổ xung do AI tự tạo": test phải chứng minh lấy đúng cột đầu.
- Sheet trong Cài đặt của web phải là cùng Sheet với script; kiểm trước khi chạy thật.

## Hoàn thành khi

- [x] Chạy với dữ liệu hiện tại: 38 "Đã có", 0 file mới, 0 báo nhầm (chạy chỉ đọc, không qua đăng nhập Google)
- [x] Một mã lỗi không làm dừng các mã khác
