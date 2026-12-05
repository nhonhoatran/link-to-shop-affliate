# Review phase 9 (web): nhập poster bằng AI

## Phạm vi
- `apps/web/src/app/admin/_lib/admin-ai-poster-api.ts`, `app/admin/(protected)/ai-import/{page,[jobId]/page}.tsx`, `hooks/admin/use-poster-review.ts`, `components/admin/ai-import/*` (17 file), `lib/admin-paths.ts`, `components/admin/admin-nav.tsx`, `test/admin/ai-import/*`.
- Đối chiếu: `packages/shared/src/ai-poster-import-contract.ts`, `poster-draft-helpers.ts`, `desktop-session-schema.ts`, `ai-settings-schema.ts`; desktop `apps/desktop/src/renderer/{crop-preview,anchor-fields}.tsx`. Không review `apps/api` (chỉ đọc để kiểm hợp đồng).
- **Chưa chạy được** `vitest` / `tsc`: công cụ shell của phiên review báo lỗi môi trường trước khi chạy lệnh. Kết quả test dựa trên báo cáo implementer (162 file / 1198 test đạt), chưa kiểm chứng độc lập.

## Đánh giá chung
Luồng revision (lưu rồi tạo, 409 lệch revision, bấm đúp → 1 lần apply, khoá dở dang → tạo lại cùng revision), 410, `source = null`, ánh xạ lỗi `draft.*`, danh sách server-side đều đúng hợp đồng. Không thấy lỗ hổng bảo mật. Còn vài lỗi UX/độ chính xác ở mức Medium.

## Đã kiểm, đạt
- `posterBatchMax`: đọc trên server qua `resolveAiSettings(settings?.ai)`; hàm này chỉ chép các khoá có trong mặc định nên `apiKey` không lọt (`packages/shared/src/ai-settings-schema.ts:104-108`); chỉ số nguyên được truyền xuống client (`page.tsx:35,44`). Lỗi đọc settings → `catch(optional)` → giá trị mặc định, trang không vỡ.
- Revision: `persist` gửi `review.revision`, apply dùng `current.revision` sau khi lưu (`use-poster-review.ts:63-77,114-119`); ref `inFlight` chặn bấm đúp/Ctrl+S chồng (`:38,80`); khoá dở dang gửi lại cùng revision (test `poster-review-editor.test.tsx:154-169`).
- 409 không kèm field → `stale` + nút tải lại; 409 kèm field (slug) → lỗi đúng ô; `GONE` → khoá nút Tạo (`use-poster-review.ts:55-58`). API đổi `outfit.slug` → `slug` khớp với khoá client.
- Toán crop/anchor: `PosterCropPreview` giống hệt desktop `crop-preview.tsx:13-16`; anchor dùng `sourcePointToModel` của shared, điểm mặc định ở tâm vùng người mẫu như desktop `anchor-fields.tsx:15-16`.
- XSS: tên tệp, lý do AI, tên món đều render dạng text; không có `dangerouslySetInnerHTML`.
- Danh sách: Server Component + `searchParams`, form GET, phân trang server, tự refresh chỉ khi `activeCount > 0`.
- Guard rời trang tắt khi đã khoá; Ctrl+S dùng hook chung.

## Medium

**M1. Lỗi theo chỉ số món bị lệch sau khi đổi thứ tự / cột / xoá món**
- `poster-review-editor.tsx:66-69,152`, `poster-item-list.tsx:31`; nguyên nhân `patchDraftItem` sắp lại mảng (`packages/shared/src/poster-draft-helpers.ts:41-44`), `removeSelected` lọc mảng.
- Tình huống: bấm Tạo → lỗi `items.2.name`. Người dùng đổi cột của món 0 → mảng xếp lại, nhãn "Cần sửa" và thông báo "Cần tên món" hiện ở món khác cho tới lần lưu sau.
- Sửa: lúc `fail` đổi khoá `items.<index>.*` thành theo `item.id` (vd `items.<id>.name`) rồi map ngược khi render; hoặc xoá các lỗi `items.*` mỗi khi thêm/xoá/đổi cột/đổi thứ tự.

**M2. Tải nhiều poster: lỗi từng tệp không rõ, tệp hỏng vẫn tải attachment**
- `poster-upload-panel.tsx:23-30` + `media-dropzone.tsx:58-65`.
- Tình huống: chọn 10 ảnh, hàng đợi server (`maxQueued`) đầy từ ảnh thứ 6. Ảnh 6-10 vẫn tải attachment lên (rác, chờ dọn theo retention) rồi tạo job lỗi; chỉ còn một dòng lỗi cuối, không nêu tên tệp → không biết tệp nào cần chọn lại. Spec bước 6 yêu cầu "hiện tiến độ từng tệp".
- Sửa: trong `startPosterJob` bọc lỗi kèm tên tệp (`${file.name}: ${message}`); dừng vòng lặp khi gặp mã lỗi hàng đợi đầy / tính năng tắt; tốt hơn là hiện danh sách kết quả từng tệp (đạt / lỗi + lý do).

**M3. Xem trước crop có thể sai với ảnh có EXIF xoay (chưa kiểm chứng)**
- `poster-crop-preview.tsx:26-27` vẽ ảnh bằng SVG `<image>` từ `contentPath`. Attachment lưu nguyên byte gốc kèm EXIF (`apps/api/src/services/ai/ai-attachment-service.ts:52`), còn `width/height` là kích thước đã xoay (`:41-43`). `<img>` (overlay) theo EXIF mặc định; SVG `<image>` thì chưa kiểm chứng trên các trình duyệt. Desktop không gặp vì crop từ PNG đã xoay.
- Tình huống: ảnh chụp điện thoại (orientation 6) → ô xem trước bị kéo méo / cắt nhầm vùng, trong khi ảnh crop thật trên server đúng.
- Sửa: thử thật với JPEG orientation 6. Nếu sai, làm đúng như spec bước 7 ("CSS cắt ảnh"): khung `overflow:hidden` + `<img>` định vị theo %, hoặc dùng ảnh preview đã xoay từ API.

**M4. File vượt 200 dòng**
- `poster-review-editor.tsx` 228 dòng (quy tắc < 200).
- Sửa: tách mảng `panels` ra `poster-review-panels.tsx`, hoặc tách 2 effect focus lỗi thành hook `use-focus-first-error`.

## Low

- **L1** `use-poster-review.ts:79-84,94-96`: `run` xoá `message` và `stale` trước khi `save` kiểm `locked || !dirty`. Nhấn Ctrl+S khi không có thay đổi sẽ làm mất thông báo 409 và nút "Tải lại trang". Sửa: kiểm điều kiện trước khi gọi `run`.
- **L2** `poster-review-editor.tsx:115,148` + `use-poster-review.ts:114-121`: ô nhập không khoá khi đang tạo; chữ gõ trong lúc apply không nằm trong revision đã gửi và bị `setDraft(result.review.draft)` ghi đè. Sửa: `disabled={!editable || state.applying}`.
- **L3** `ai-import-copy.ts:113`: chú thích "khung nét liền … (hoặc vùng người mẫu khi chưa chọn món)" không khớp `poster-source-overlay.tsx:54-55` (không vẽ khung liền khi chưa chọn món). Sửa câu chữ.
- **L4** `poster-crop-fields.tsx:38`, `poster-anchor-fields.tsx:48`: chỉ ô đầu có `aria-describedby`; các ô sau báo `aria-invalid` mà trình đọc màn hình không đọc được lý do. Gắn cho mọi ô.
- **L5** `page.tsx:36`: `page` vượt số trang (vd sau auto-refresh khi lọc) → hiện "Chưa có poster nào" dù có dữ liệu. Sửa: `redirect` về trang cuối như `collections/[id]/page.tsx:31`.
- **L6** `poster-review-toolbar.tsx:84-86`: receipt `failed` mà không khoá → sau khi tải lại trang không còn thấy lỗi lần tạo trước. Hiện `receipt.error` dạng cảnh báo.
- **L7** `poster-review-editor.tsx:177-179`: outfit đã tạo xong mà ảnh gốc đã dọn → panel Poster hiện "Tải lại poster … rồi duyệt lại", gây hiểu lầm. Ẩn câu này khi `done`.
- **L8** Test còn thiếu: lỗi PUT 400 có tiền tố `draft.` (`stripDraftPrefix`), Ctrl+S, guard rời trang, `getAdminSettings` lỗi → mặc định, tải nhiều tệp có tệp lỗi.
- **L9** `maxLength` ở `poster-metadata-fields.tsx` / `poster-item-editor.tsx` lặp lại giới hạn của `desktopDraftSchema`. Là ràng buộc kỹ thuật (không phải giá trị nghiệp vụ) nên chấp nhận được; rủi ro lệch khi schema đổi.

## Ghi chú về cấu hình động
- `posterBatchMax` lấy từ Settings › AI, đúng quy tắc. Chu kỳ auto-refresh 5 giây là hằng số có sẵn trong `ai-jobs-auto-refresh.tsx:6` (không thuộc phần này).

## Việc nên làm (theo thứ tự)
1. M1, M2 (độ chính xác lỗi và tải nhiều tệp).
2. Thử M3 với ảnh EXIF xoay; nếu sai thì đổi sang CSS crop với `<img>`.
3. M4 tách file; L1, L2 (sửa 1-2 dòng).
4. Bổ sung test L8.

## Câu hỏi mở
- Mã lỗi API khi hàng đợi đầy là gì, để web dừng vòng tải (M2)?
- Có muốn xem trước crop dùng ảnh đã xoay từ API (thống nhất với crop server) thay vì ảnh gốc?
