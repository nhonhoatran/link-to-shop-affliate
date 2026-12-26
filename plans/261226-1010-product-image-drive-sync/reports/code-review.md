# Review code: nút "Lưu ảnh lên Drive"

Ngày 2026-12-26. Chỉ đọc code, không sửa. Phạm vi: toàn bộ thay đổi chưa commit của tính năng ở `apps/api`, `apps/web`, `packages/shared`, đối chiếu với `get-image.py` và plan.

**Kết luận:** không có lỗi mức nghiêm trọng (Critical). Nên sửa mục 1 đến 5 trước khi đưa lên web.

Đã chạy: `tsc --noEmit` cho api, web, shared (sạch); eslint trên các file thay đổi (sạch); 4 file test của tính năng (24 test api và 15 test web đều đạt). Chưa chạy toàn bộ test. Chưa thử với tài khoản Google thật.

## Mức cao

### 1. Hai hình khác nhau có thể bị báo "Đã có"

`apps/api/src/services/product-images/product-image-jpeg.ts:7,28-33`

Hàm so hình lấy **trung bình** độ lệch của ảnh 32×32, ngưỡng 4. Khác biệt nằm gọn trong một vùng, hoặc lệch màu nhẹ, bị nền trắng làm loãng. Đã gọi thẳng `isSamePicture` với ảnh dựng 800×800, nền trắng, áo màu đen:

| So với áo đen trơn | Lệch trung bình | Kết quả |
|---|---|---|
| Cùng áo, màu xanh navy | 3,24 | "cùng hình" (sai) |
| Thêm logo trắng 100×100 ở ngực | 3,63 | "cùng hình" (sai) |
| Thêm logo đỏ 150×150 | không đo | "cùng hình" (sai) |

Tình huống: link trong Sheet đổi từ áo đen sang áo navy. Drive vẫn giữ hình cũ, bảng báo "Đã có", lượt chạy "ok", không ai biết để xoá file cũ.

Con số "khác hình lệch ít nhất 32" trong plan đo giữa các sản phẩm khác nhau, chưa đo hai phiên bản của cùng một sản phẩm.

Đề xuất: hạ ngưỡng xuống khoảng 1 đến 1,5 (cùng hình thật đo được tối đa 0,44), đo lại trên 38 ảnh, thêm test cho cặp khác màu và cặp thêm logo. Báo nhầm "khác hình" thì người dùng còn thấy để kiểm; báo nhầm "Đã có" thì không.

## Mức trung bình

### 2. Không kiểm MD5 sau khi tải lên

`apps/api/src/services/product-images/product-image-save.ts:59`

`createJpeg` trả về `md5`, nhưng code bỏ qua và luôn ghi `uploaded`. Script gốc có so (`Đã tải lên` hoặc `Cần kiểm tra ảnh vừa tải`), bảng trạng thái ở phase 2 cũng yêu cầu. File trên Drive khác với file đã gửi thì vẫn báo "Đã tải lên".

Đề xuất: so `file.md5` với `md5(image)`, lệch hoặc thiếu thì trả `check` kèm link; thêm test cho nhánh này.

### 3. Bị báo "đang có lượt khác" thì màn hình không theo lượt đó

`apps/web/src/components/admin/products/product-image-drive-panel.tsx:75-87`

- Hai tab cùng mở, tab A bấm chạy, tab B bấm sau: B nhận 409, chỉ hiện lỗi, không tải lượt đang chạy và không hỏi tiến độ.
- `POST` thành công nhưng lần `loadLatest()` ngay sau đó rớt mạng: màn hình vẫn hiện kết quả cũ và nút bật lại; bấm nữa thì nhận 409.

Cả hai chỉ thoát được khi tải lại trang. Lỗi 409 còn che `run.error` (dòng 103) cho tới lần bấm sau.

Đề xuất: trong `catch`, nếu không phải 401 thì thử gọi lại `loadLatest()` và `setRun`; nếu có lượt đang chạy thì `useEffect` sẽ tự hỏi tiến độ.

### 4. Bấm "Lưu" báo đã lưu nhưng Client ID và Client secret không được lưu

`apps/web/src/components/admin/settings-form.tsx:71-82,160`; `settings/settings-drive-connection-panel.tsx:124-145`

Hai ô này nằm trong form cài đặt, ngay dưới ô API key (ô đó lưu bằng nút "Lưu"). Người dùng dán Client secret, bấm "Lưu", thấy "Đã lưu cài đặt" rồi rời trang: cả hai giá trị mất, không có cảnh báo. Gợi ý của ô còn ghi "Google chỉ hiện một lần lúc tạo, web lưu lại", nên phải tạo secret mới. Câu `UNSAVED_MESSAGE` cũng hướng người dùng tới nút "Lưu".

Đề xuất: ghi rõ ở gợi ý rằng hai ô này chỉ được lưu khi bấm "Kết nối Google Drive"; khi bấm "Lưu" mà hai ô đang có giá trị chưa gửi thì báo tại chỗ.

### 5. Đổi ứng dụng Google thất bại thì mất secret vừa dán và ô nhập bị ẩn

`apps/api/src/services/product-images/product-image-drive-connection.ts:48`; `settings-drive-connection-panel.tsx:57,158-162`

Đang nối ứng dụng A, đổi sang B, Google trả về `api-disabled` (dễ gặp vì API mới bật cần chờ). Khi quay lại:

- API trả Client ID của A vì `stored.clientId` được ưu tiên, dù B vẫn nằm trong `pending`.
- Nhập lại ID của B thì giao diện vẫn bắt nhập secret, vì `secretSaved` chỉ so với `connection.clientId`. API thì chấp nhận dùng lại secret trong `pending` (dòng 62).
- Bấm "Đổi thư mục" theo lời nhắc "kết nối lại" sẽ nối lại A, không phải B.

Cùng gốc: với `bad-client`, thông báo bảo sao chép lại cả hai giá trị, nhưng hai ô nằm trong mục "Đổi ứng dụng Google" đang đóng.

Đề xuất: trả thêm Client ID đang chờ trong DTO để điền sẵn và nhận secret đã lưu; mở sẵn mục này khi kết quả là `bad-client` hoặc khi có ứng dụng đang chờ.

### 6. Google từ chối kết nối giữa lượt chạy, trang Sản phẩm vẫn hiện như đang kết nối

`product-image-drive-panel.tsx:37,55-56,90-98`

API đã đánh dấu `needsReconnect`, nhưng `connection` là prop lấy lúc tải trang và không có `router.refresh()`. Thông báo bảo vào Cài đặt để kết nối lại, còn nút vẫn là "Lưu ảnh lên Drive"; bấm nữa thì nhận 409 "Chưa kết nối". Link "Kết nối lại Google Drive" chỉ hiện sau khi tải lại trang.

Đề xuất: gọi `router.refresh()` khi lượt chạy chuyển sang kết thúc.

## Mức thấp

### 7. Lỗi mạng bị báo thành "chưa chia sẻ thư mục"

`product-image-run-service.ts:37-39`

`catch` gom mọi lỗi của `listDriveFolder`, kể cả hết thời gian chờ và lỗi DNS, thành hướng dẫn mở quyền thư mục, và không ghi log. Người dùng đi sửa quyền trong khi thư mục đã mở. Đề xuất: `GuardedHttpError` thì báo lỗi kết nối, còn lại mới báo quyền.

### 8. Callback lỗi thì hiện JSON thô, và mã OAuth có thể vào log

`apps/api/src/routes/admin-product-image-routes.ts:37-43`; `middleware/error-handler-middleware.ts:48`

- Phiên admin hết hạn trong lúc ở trang Google: `requireAdmin` trả 401 dạng JSON ngay trên trình duyệt, không về trang đăng nhập.
- MongoDB lỗi trong `loadStored()` (nằm ngoài `try`): trả 500 và ghi `req.originalUrl` vào log, gồm cả `code` và `state`. Mã này dùng một lần, hết hạn nhanh và cần Client secret nên rủi ro nhỏ, nhưng không nên có trong log.

Đề xuất: callback luôn chuyển hướng về một trang; không ghi query string cho đường dẫn này.

### 9. Đổi thư mục xong vẫn hiện kết quả của thư mục cũ

`product-image-drive-panel.tsx:104-125`; `models/product-image-run-model.ts`

Bản ghi lượt chạy không lưu thư mục đích. Sau khi đổi từ X sang Y, trang ghi "lưu vào thư mục Y" kèm "38 ảnh đã ổn" của X. API chặn ngắt kết nối khi đang chạy nhưng không chặn đổi thư mục, nên lượt đang chạy vẫn ghi vào X. Đề xuất: lưu tên và ID thư mục vào lượt chạy rồi hiện cùng kết quả.

### 10. Lỗi nhập liệu ở phần kết nối không được trình đọc màn hình đọc

`settings-drive-connection-panel.tsx:69-74`

Khi thiếu ô, code chỉ gọi `setErrors`: không có thông báo `role="alert"`, không chuyển focus tới ô sai. Form cài đặt chính thì có chuyển focus (`use-settings-tabs.ts:31-34`). Đề xuất: focus vào ô lỗi đầu tiên.

## Đã kiểm và không thấy lỗi

- **OAuth và phiên:** `state` 256 bit, nằm trong phiên, xoá trước khi xử lý, so sánh thời gian cố định. Cookie `SameSite=Lax` hợp với chuyển hướng từ Google. Mọi route đều qua `requireAdmin`. Tên tham số chọn thư mục khớp tài liệu Google.
- **Bí mật:** không DTO nào trả Client secret hay refresh token; `errorTag` không ghi nội dung lỗi.
- **SSRF:** host kiểm đúng ranh giới tên miền con, không theo redirect, vẫn qua lớp chặn địa chỉ nội bộ.
- **Khoá và tắt máy chủ:** một lượt mỗi lúc, gia hạn theo từng ảnh, lượt mồ côi được đóng; lệnh tạo file không tự thử lại.
- **Lưu cài đặt:** không đụng `productImageDrive`; thiếu `productImages` thì giữ giá trị cũ.

## Chưa kiểm chứng được

1. Trang `embeddedfolderview` có trả đủ khi thư mục có nhiều file không? Mới thử với 38. Nếu Google cắt bớt danh sách, file cũ bị thiếu sẽ bị tải trùng. Nên thử với thư mục trên 100 file.
2. Trang của thư mục **trống** có chứa chuỗi `flip-entries` không (`sheet-drive-folder.ts:51`)? Test chỉ dùng HTML giả. Nếu không có, thư mục mới tinh sẽ bị báo chưa chia sẻ, và đồng bộ ảnh đại diện outfit (`sheet-outfit-posters.ts:46-47`) sẽ có thêm cảnh báo ở các thư mục trống mà trước đây bỏ qua.
3. Quyền `drive.file` trên thư mục được chọn có đủ để tạo file trong đó không? Plan đã ghi đây là rủi ro, cần thử với tài khoản thật trước khi triển khai.

`plan.md` và các file phase vẫn ghi "Chưa làm" hoặc "đang làm" và chưa đánh dấu mục nào; cần cập nhật.
