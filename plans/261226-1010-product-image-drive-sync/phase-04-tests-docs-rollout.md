# Phase 4: Test, tài liệu, đưa lên web

**Trạng thái:** đang làm, còn thử thật và triển khai. **Phụ thuộc:** phase 3.

- [x] Test API: đọc cột, mã trùng/sai, nguồn không được phép, WebP sang JPG, năm trạng thái, hai lượt cùng lúc, bị ngắt giữa chừng, không lộ mã bí mật
- [x] Test web: các trạng thái nút, bảng kết quả, biểu mẫu cài đặt
- [ ] Chạy thật với một thư mục Drive thử trước, sau đó mới dùng thư mục thật
- [x] Review code độc lập: [code-review](reports/code-review.md), 10 mục đều đã sửa
- [x] Tài liệu: `docs/sop-ops-workflow.md` (cách kết nối và dùng nút), `docs/system-architecture.md`, `docs/project-changelog.md`
- [x] Triển khai: sao lưu, build `api` và `web`, xác nhận trước khi chạy (2026-12-26, bản `f8b5ae9`)
- [ ] Trên web thật: chạy lần đầu phải ra 38 "Đã có"; thêm một sản phẩm mới rồi bấm lại phải ra 1 "Đã tải lên"

## Chưa kiểm chứng được

- Quyền `drive.file` có cho tạo file trong thư mục vừa chọn hay không: cần đăng nhập thật. Nếu Google từ chối thì đổi sang quyền `drive` trong cùng ứng dụng.
- Trang chia sẻ của thư mục có liệt kê đủ khi có hàng trăm file hay không: mới thử với 38 file. Nếu thiếu, file cũ có thể bị tải trùng.
- Thư mục trống có được nhận là trống hay không: chưa có thư mục trống nào để thử. Nếu không nhận ra, lượt chạy dừng và báo chưa chia sẻ, không tạo file sai.
