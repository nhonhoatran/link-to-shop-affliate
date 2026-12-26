# Phase 3: Nút và bảng kết quả

**Ưu tiên:** cao. **Trạng thái:** xong. **Phụ thuộc:** phase 2.

## Yêu cầu

- Nút **Lưu ảnh lên Drive** trong khối "Ảnh sản phẩm trên Google Drive" ở đầu trang `/admin/products`, để nút, tiến độ và kết quả nằm cùng chỗ.
- Trạng thái: sẵn sàng, đang chạy (đã xong/tổng), xong, xong nhưng có lỗi, thất bại, chưa cấu hình.
- Khối kết quả lượt gần nhất: thời gian, số lượng từng trạng thái, bảng mã SP / trạng thái / link Drive; mặc định chỉ mở các dòng cần xử lý.
- Thông báo lỗi nói cách sửa, ví dụ: "P40: ô ảnh trống. Thêm link ở cột Hình ảnh từ link rồi bấm lại."
- Lần tải đầu, server đưa sẵn lượt gần nhất; khi đang chạy, JS hỏi tiến độ 2 giây một lần.
- Dùng được trên điện thoại, bằng bàn phím; tiến độ được đọc bởi trình đọc màn hình (`role="status"`).

## File

- Tạo: `apps/web/src/components/admin/products/{product-image-drive-panel.tsx,product-image-results.tsx,product-image-copy.ts}`
- Sửa: `apps/web/src/app/admin/(protected)/products/page.tsx`, `products.module.css`, `_lib/admin-product-api.ts`

## Hoàn thành khi

- [x] Rời trang rồi quay lại vẫn thấy đúng tiến độ
- [x] Đủ sáu trạng thái (test); xem bằng mắt ở 1280 px và 390 px: chưa kết nối, đã kết nối, xong nhưng có lỗi
