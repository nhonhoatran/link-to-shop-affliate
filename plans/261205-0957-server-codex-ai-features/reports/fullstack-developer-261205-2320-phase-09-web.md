# Phase 9 (nửa web): nhập poster bằng AI trên admin

## Kết quả
- Trang danh sách `/admin/ai-import` và trang duyệt `/admin/ai-import/[jobId]` xong. Không đụng `apps/api` và hợp đồng shared.
- tsc web sạch. Test web đầy đủ 162 file / 1198 test đạt (trước đó 160 / 1181; thêm 2 file, 17 test). eslint `apps/web`: 0 lỗi (còn 2 cảnh báo cũ ở `outfit-editor.test.tsx`, không thuộc phần này).
- Luồng bấm: chọn tệp (1) → Duyệt (1) → sửa → Tạo nháp trên website (1, tự lưu nháp đang sửa rồi mới tạo) → Mở outfit nháp (1).
- Hai điều bổ sung từ điều phối: nháp khoá nhưng chưa xong (`processing` / `retryOnly`) có nút "Tạo lại để hoàn tất" gửi lại cùng revision; nút Tạo bị khoá khi đang gửi và có cờ chặn gọi đôi (test bấm đúp chỉ ra 1 lần apply).

## File tạo (apps/web)
- `src/app/admin/_lib/admin-ai-poster-api.ts`
- `src/app/admin/(protected)/ai-import/page.tsx`, `.../[jobId]/page.tsx`
- `src/components/admin/ai-import/`: `ai-import-copy.ts`, `poster-import-query.ts`, `poster-import-filters.tsx`, `poster-job-table.tsx`, `poster-upload-panel.tsx`, `poster-review-editor.tsx`, `poster-review-toolbar.tsx`, `poster-review-errors.ts`, `poster-metadata-fields.tsx`, `poster-crop-fields.tsx`, `poster-anchor-fields.tsx`, `poster-item-list.tsx`, `poster-item-editor.tsx`, `poster-crop-preview.tsx`, `poster-source-overlay.tsx`, `poster-review.module.css`
- `src/hooks/admin/use-poster-review.ts`
- Test: `test/admin/ai-import/{poster-import-list.test.tsx, poster-review-editor.test.tsx, poster-review-fixture.ts}`

## File sửa
- `src/lib/admin-paths.ts` (`aiImport`, `aiImportReview`), `src/components/admin/admin-nav.tsx` (mục "Nhập poster (AI)", icon `ScanLine`)
- `plans/.../reports/ui-patterns-checklist.md` (thêm mục (e))

## Quyết định chính
- Danh sách: Server Component + `searchParams` (lọc trạng thái, `CollectionPagination`); `activeCount > 0` thì mount `AiJobsAutoRefresh` (5 giây). Tái dùng `AiJobRowActions` (Huỷ/Chạy lại, có `ConfirmDialog`).
- Tải lên: `MediaDropzone` với `upload` = tải attachment rồi tạo job `posterImport` (mỗi tệp một job, tuần tự). Lỗi tải/tạo job hiện ngay trong dropzone. Chọn quá giới hạn: giữ N ảnh đầu, báo "Chỉ nhận thêm N ảnh, đã bỏ qua M ảnh" tại chỗ.
- `posterBatchMax`: DTO status không có trường này. Đọc từ `resolveAiSettings(getAdminSettings().ai).limits.posterBatchMax` (cài đặt admin, có mặc định của shared), không hard-code. Không cần đổi hợp đồng.
- Trang duyệt dùng cùng khung với editor outfit (xem mục (e) trong checklist). Poster ở panel xem trước: khung nét đứt = vùng người mẫu, nét liền = vùng món đang chọn, chấm = điểm nối; bấm lên poster để đặt điểm nối cho món đang chọn.
- Lỗi trường: khoá bỏ tiền tố `draft.` (PUT trả `draft.title`, apply trả `title`). Lỗi 409 không kèm trường = lệch revision/đang tạo → thông báo + nút "Tải lại trang". 410 `GONE` → khoá nút Tạo.
- `source = null` → nút Tạo khoá, mô tả gắn `aria-describedby`; vẫn sửa và lưu nháp được.
- Hạn chế đã chấp nhận: crop chỉnh bằng ô số (như desktop), chưa kéo thả khung; nút Tải lại dùng `window.location.reload()`.

## Mục checklist (e)
Khung/bố cục/lưu/lỗi/danh sách món/xoá món theo editor outfit (mức 3, được chỉ định); điểm nối và trạng thái khoá sau khi tạo là phần chưa có tiền lệ, đã ghi lý do. CSS mới chỉ dùng token sẵn có.

## Chuỗi giao diện mới (để duyệt)
Toàn bộ nằm ở `ai-import-copy.ts`. Chính:
- Tiêu đề/nav: "Nhập poster (AI)", "Duyệt poster", "Về danh sách poster", "Tải poster lên", "Chọn poster", "Kéo nhiều poster vào đây hoặc bấm để chọn. Mỗi ảnh được phân tích riêng.", "Mỗi lần chọn tối đa N poster."
- Trạng thái: Chờ / Đang phân tích / Cần duyệt / Đã tạo nháp / Lỗi / Đã huỷ (dùng "huỷ" cho khớp `AI_JOB_STATUS_LABEL` hiện có, không phải "hủy").
- Bảng: "Tên tệp", "Kết quả" ("N món · M điểm cần kiểm tra"), "Ghi chú", "Duyệt", "Ảnh đã hết hạn lưu", "Poster chưa có tên tệp", "Chưa có poster nào. Chọn ảnh poster ở trên để bắt đầu.", "Không có poster nào khớp bộ lọc."
- Hành động: "Lưu bản nháp", "Tạo nháp trên website", "Đang tạo…", "Mở outfit nháp", "Mở bộ sưu tập nháp", "Tạo lại để hoàn tất", "Tải lại trang".
- Thông báo: "Đã lưu bản nháp poster", "Đã tạo outfit và bộ sưu tập nháp", "Đã tạo nháp trên website. Tiếp tục chỉnh và đăng bằng trang quản trị.", "Lần tạo nháp trước chưa xong nên bản nháp bị khoá. Bấm tạo lại để đối soát với website.", "Ảnh gốc đã hết hạn lưu. Tải lại poster ở trang danh sách rồi duyệt lại.", "Chưa lưu được: kiểm tra các mục báo lỗi", "Chưa tạo được: kiểm tra các mục báo lỗi".
- Panel/tab: "Thông tin / Món đồ / Poster", "Thông tin outfit", "Bộ sưu tập", "Vùng người mẫu trên poster", "Món trong outfit (N)", "Chi tiết món", "Poster gốc", "Điểm AI yêu cầu kiểm tra", "AI yêu cầu kiểm tra món này".
- Trường/gợi ý: nhãn tiêu đề, slug, mô tả SEO, bộ sưu tập, món (đúng từ desktop); "Tạo slug từ tiêu đề", "Tạo slug từ tên bộ sưu tập", "Giữ toàn bộ ảnh", "Bỏ vùng crop", "Điểm nối trên poster", "Đặt điểm ở giữa người mẫu", "Bỏ điểm nối", "Bấm lên poster để đặt điểm nối cho món đang chọn.", "Cần sửa", "Thêm món", "Xoá món", "Xoá món này?".
- Cảnh báo crop: "Crop chỉ cắt vùng hình chữ nhật. Mũi tên hoặc chữ đè lên quần áo vẫn còn trong ảnh, cần kiểm tra trước khi đăng."

## Kiểm chứng
- Skill `ui-consistency:*` không gọi được trong phiên này (không có công cụ Skill); đã làm theo checklist có sẵn và đọc trực tiếp code tham chiếu. Cần người chạy lại `ui-consistency:values` nếu muốn kiểm CSS mới theo skill.
- Test mới (17): lọc/query, bảng (trạng thái + hành động từng dòng, ô trống), upload quá giới hạn bị chặn tại chỗ + một job mỗi poster, tắt tính năng, trang đọc `posterBatchMax` từ cài đặt + tự refresh/không refresh; editor: hiển thị, lưu với revision rồi revision mới, 409 + nút tải lại, lưu-rồi-tạo một lần (bấm đúp) + khoá + link, lỗi cục bộ focus đúng ô, lỗi `collection.slug` từ server, `source` null chặn, 410, khoá dở dang → "Tạo lại để hoàn tất" cùng revision.
- Chưa chạy trên trình duyệt thật và chưa nghiệm thu với worker AI (chờ P5).

## Câu hỏi mở
- Dòng job lỗi sau "Chạy lại" vẫn còn cạnh job mới (từ phía API); chưa ẩn.
- Có cần kéo thả khung crop trên poster thay vì ô số?

**Status:** DONE
**Summary:** Web phase 9 xong: danh sách + tải lên nhiều poster + trang duyệt/tạo nháp, nav, test; tsc sạch, 162 file / 1198 test web đạt, eslint 0 lỗi.
**Concerns/Blockers:** Không chạy được skill ui-consistency (không có công cụ Skill). Chưa thử trình duyệt thật. Chưa commit theo yêu cầu.

## Sửa sau review (2026-12-05)

Chỉ sửa `apps/web` + checklist. Không đụng `apps/api`, không đổi `packages/shared/src/ai-poster-import-contract.ts`.

### Review code
| Mục | Cách sửa |
|---|---|
| M1 | Lỗi `items.<chỉ số>.*` từ API/validate được đổi khoá thành `items.<id món>.*` ngay lúc lỗi đến (`keyItemErrorsById` trong `poster-review-errors.ts`, gọi ở `fail` của `use-poster-review.ts`). Danh sách, panel món và focus dùng id (`invalidItemIds`). Món bị xoá để lại một khoá lỗi mồ côi, chỉ ảnh hưởng chấm đỏ của tab tới lần lưu sau (chấp nhận, dọn đi sẽ làm effect focus chạy lại). |
| M2 | `poster-upload-panel.tsx` tự bọc `upload`: không ném lỗi, gom lỗi theo tên tệp ("a.png: lý do"). API từ chối cả lô bằng 429 `RATE_LIMITED` (hàng chờ đầy, `ai-job-service.ts:32-34`) hoặc 409 `CONFLICT` kèm `fields.reason` (tính năng tắt / thiếu key / thiếu worker, `:15-27`) và 401: vòng lặp dừng, các tệp còn lại không tải attachment, hiện "Đã dừng tải. Chưa gửi: …". `MediaDropzone` dùng chung không đổi. Tệp chạm giới hạn vẫn đã tải 1 attachment (kiểm tra hàng chờ nằm ở bước tạo job); dọn theo retention. |
| M3 | Xem trước crop đổi từ SVG `<image>` sang khung `overflow:hidden` + `<img>` (next/image) dịch/phóng theo %, đúng như spec. Lý do: `<img>` tuân theo EXIF y hệt ảnh poster bên cạnh, còn `width/height` từ API là kích thước đã xoay (`ai-attachment-service.ts:41-43`) và server crop cũng `.rotate()` trước khi cắt (`poster-crop-service.ts:10`) nên cùng hướng. Không dùng thumbnail API (webp nhỏ, chất lượng thấp cho preview). Chưa thử bằng JPEG orientation 6 trên trình duyệt thật. |
| M4 | `poster-review-editor.tsx` còn ~150 dòng; ba panel tách sang `poster-review-panes.tsx` (`PosterInfoPane/ItemsPane/PreviewPane`). |
| L1 | `save` kiểm `locked/!dirty` trước khi vào `run`, nên Ctrl+S không làm mất thông báo 409 và nút tải lại. |
| L2 | Ô nhập khoá khi `locked` hoặc đang tạo (`applying`). |
| L3 | `SOURCE_LEGEND` chỉ nói khung liền là vùng của món đang chọn. |
| L4 | Mọi ô crop/anchor có lỗi đều có `aria-describedby`. |
| L5 | Trang vượt số trang cuối → `redirect` về trang cuối (`buildPosterImportHref`). |
| L6 | Receipt `failed` mà chưa khoá → hiện `receipt.error` bằng `FormError` ở toolbar. |
| L7 | Đã tạo xong mà ảnh gốc đã dọn → panel Poster hiện "Ảnh gốc đã được dọn sau khi tạo nháp." thay vì câu tải lại poster. |
| L8 | Test mới trong `poster-review-editor-errors.test.tsx` và `poster-import-list.test.tsx` (liệt kê dưới). |
| L9 | Giữ nguyên (ràng buộc kỹ thuật theo schema). |

### Kiểm UI
- Nút lọc "Tìm" (bỏ "Lọc"); `/admin/ai-jobs` không đổi.
- Nhãn pending/running lấy từ `AI_JOB_STATUS_LABEL` (`ai/ai-copy.ts`): "Đang chờ" / "Đang chạy" (không còn "Chờ" / "Đang phân tích").
- Nút "Duyệt" dùng `btnSecondary`; tên tệp là `titleLink` tới trang duyệt (chỉ với trạng thái "Cần duyệt" và "Đã tạo nháp", các dòng khác là chữ thường); bỏ `btnGroup` bọc ngoài `AiJobRowActions` (dòng pending/running/failed/cancelled trả thẳng component, dòng review/created giữ nhóm nút link).
- Nút Lưu chỉ khoá khi đang bận.
- Khoảng cách panel: cả tab Thông tin nằm trong `editorStyles.pane` (16px). `.fieldRow` tự định nghĩa đã xoá; ô crop/anchor dùng `.fieldRow` của `products.module.css`.
- `.pin` 16px (`--space-4`).
- Panel "Vùng người mẫu trên poster": giữ tiêu đề panel, `<legend>` chỉ còn cho trình đọc màn hình (`hideLegend`).
- Slug: bỏ 2 nút "Tạo slug…"; slug theo tên cho tới khi sửa tay (`slugifyVietnamese`, như `collection-form.tsx`). Nếu slug AI điền khác `slugify(tên)` ngay từ đầu thì coi là đã sửa, không bị ghi đè.
- Lỗi job ở trang chưa có bản duyệt: `FormError` (trạng thái vẫn là dòng chữ xám).
- Checklist (d) dòng 51, (e) dòng 67, 70 đã sửa; thêm ghi chú nhãn trường vào dòng "Trường".

### Chuỗi giao diện mới / đổi
- Đổi: "Tiêu đề outfit" → "Tên outfit"; "Slug outfit" → "Đường dẫn (slug)"; "Mô tả SEO outfit" → "Mô tả SEO"; "Slug bộ sưu tập" → "Đường dẫn bộ sưu tập (slug)" (giữ chữ "bộ sưu tập" để hai ô slug trong cùng tab không trùng nhãn); "Phụ đề món" → "Dòng phụ"; "Link mua hàng" → "Link affiliate"; "Lọc" → "Tìm"; "Chờ" → "Đang chờ"; "Đang phân tích" → "Đang chạy".
- `SLUG_HINT`: "Tự tạo từ tên, có thể sửa. Đổi slug nếu website báo trùng."
- `SOURCE_LEGEND`: "Khung nét liền là vùng của món đang chọn. Khung nét đứt là vùng người mẫu."
- Mới: "Ảnh gốc đã được dọn sau khi tạo nháp."; "<tên tệp>: <lý do>"; "Đã dừng tải. Chưa gửi: <danh sách tên tệp>".
- Xoá: "Tạo slug từ tiêu đề", "Tạo slug từ tên bộ sưu tập".

### Test thêm / sửa
- Mới (`poster-review-editor-errors.test.tsx`, 10 test): PUT 400 tiền tố `draft.*`; lỗi món giữ đúng món sau khi đổi cột; Ctrl+S lưu và không làm gì khi không đổi; Ctrl+S không xoá cảnh báo 409; guard rời trang (Ở lại / Rời trang); khoá ô khi đang tạo; receipt failed hiện lỗi; câu "đã dọn" khi đã tạo; xem trước crop dịch/phóng theo %; slug theo tên rồi dừng sau khi sửa tay.
- Mới (`poster-import-list.test.tsx`): nút "Tìm"; nhãn trạng thái bằng `AI_JOB_STATUS_LABEL`; link tên tệp; đọc settings lỗi → giới hạn mặc định (từ `resolveAiSettings`); trang quá cuối → redirect; tải nhiều tệp có một tệp lỗi; hàng chờ đầy dừng vòng và liệt kê tệp chưa gửi.
- Sửa test cũ: nhãn mới, nút Lưu không còn khoá, mock `next/navigation` có `redirect` và `unstable_rethrow` không ném.

### Kiểm chứng (TRUNG THỰC)
- Công cụ shell của phiên này lỗi ngay từ lệnh `echo` ("set-up trước mỗi lệnh chiếm gần hết giới hạn shell Windows"), không có PowerShell tool. Vì vậy `vitest`, `tsc --noEmit`, `eslint` CHƯA chạy được sau các sửa này. Đã tự rà import/kiểu bằng đọc code và grep các tên đã xoá (`firstInvalidItemIndex`, `invalidIndexes`, `SLUG_FROM_*`, `cropSvg`, `reviewStyles.fieldRow`: không còn chỗ dùng). Cần chạy lại ba lệnh trước khi chốt.
- Ngoài phạm vi: `draftIssueLabel` trong `packages/shared/src/poster-draft-helpers.ts` còn các nhãn cũ ("Tiêu đề outfit", "Link mua hàng"); không đụng vì thuộc `shared`.
