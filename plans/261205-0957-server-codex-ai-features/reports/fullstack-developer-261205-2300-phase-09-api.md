# Phase 9 (nửa API + hợp đồng shared): nhập poster bằng AI trên web

## Kết quả
- Hoàn tất phần API + shared. Chưa làm trang web.
- tsc API sạch. Test API `793/793` (782 cũ + 11 mới, gồm toàn bộ test importer/desktop giữ nguyên). Test shared `350/350`.
- Chạy test bằng `vitest --pool=forks` trực tiếp trên Windows (chạy được, không cần Docker). WSL đang lỗi `E_UNEXPECTED` nên không dùng được Docker.

## File tạo
- `packages/shared/src/ai-poster-import-contract.ts` (DTO, query, đường dẫn)
- `apps/api/src/models/ai-poster-review-model.ts`
- `apps/api/src/services/ai/ai-input-poster.ts` (handler `posterImport`)
- `apps/api/src/services/ai/ai-poster-review-service.ts` (tạo review, lưu nháp, khoá)
- `apps/api/src/services/ai/ai-poster-apply-service.ts` (crop + importer + receipt)
- `apps/api/src/services/ai/ai-poster-query-service.ts` (danh sách, chi tiết, thumbnail)
- `apps/api/src/services/ai/poster-crop-service.ts`
- `apps/api/src/routes/admin-ai-poster-routes.ts`
- `apps/api/test/ai-poster-import.test.ts`

## File sửa
- `packages/shared/src/index.ts` (export), `api-contract.ts` (thêm mã lỗi `GONE`)
- `apps/api/src/models/import-session-model.ts`, `services/import-auth-service.ts`, `services/import-session-service.ts`: `tokenId` nullable; null thì bỏ hạn mức phiên theo token. Không đổi index, không migration.
- `apps/api/src/models/ai-attachment-model.ts`, `services/ai/ai-attachment-service.ts`: lưu thêm `filename` (tuỳ chọn, tự sửa lỗi mã hoá latin1 -> UTF-8, cắt 200 ký tự).
- `apps/api/src/services/ai/ai-feature-registry.ts` (đăng ký), `ai-job-cleanup.ts` (xoá review cùng job hết hạn), `apps/api/src/create-app.ts` (mount `/api/admin/ai/poster-imports`).

## Hợp đồng cho trang web (import từ `@under30ss/shared`)
Đường dẫn (`POSTER_IMPORT_API_PATHS`): `list`, `byJob(id)`, `draft(id)`, `apply(id)`, `thumbnail(id)`. Tải lên + tạo job dùng sẵn `AI_API_PATHS.attachments` và `AI_API_PATHS.jobs` với `{ feature: 'posterImport', attachmentIds: [id] }` (đúng 1 ảnh mỗi job, 2 ảnh -> 400). Chạy lại/Hủy dùng sẵn `/jobs/:id/retry|cancel`. Tên tệp lấy từ multipart `originalname`, web không cần gửi thêm.

| Route | Query/Body | Trả về |
|---|---|---|
| `GET list` | `posterImportListQuerySchema`: `status?` (`pending running review created failed cancelled`), `page`, `pageSize?` (mặc định `limits.jobsPageSize`) | `posterImportListSchema`: `{items, total, page, pageSize, activeCount}` |
| `GET byJob` | | `posterImportDetailSchema`: `{job (AiJobDto), status, review \| null, source \| null}` |
| `GET thumbnail` | | webp 240px, `private, max-age=300` |
| `PUT draft` | `savePosterDraftSchema`: `{revision, draft: DesktopDraft}` | `{review}`; 409 lệch revision hoặc đã khoá; 400 kèm `fields` dạng `draft.title`... |
| `POST apply` | `applyPosterImportSchema`: `{revision}` | `{outfitId, collectionId, adminOutfitPath, adminCollectionPath, review}` |

- Dòng danh sách: `{jobId, status, filename, thumbnailPath, itemCount, reviewReasonCount, warnings, error, createdAt, finishedAt, adminOutfitPath, adminCollectionPath}`. `status` là trạng thái hiển thị: `pending`=Chờ, `running`=Đang phân tích, `review`=Cần duyệt, `created`=Đã tạo nháp, `failed`/`cancelled`=Lỗi/Đã hủy. Việt hoá để web làm. `activeCount` = số job poster còn chờ/đang chạy (kể cả trang khác): `> 0` thì `router.refresh()`.
- `review`: `{jobId, attachmentId, filename, draft, revision, locked, receipt \| null, updatedAt}`. `locked=true` khi đã tạo nháp hoặc đang tạo -> khoá sửa, hiện link `receipt.adminOutfitPath` / `adminCollectionPath`.
- `source`: `{attachmentId, width, height, contentPath}`, kích thước là của ảnh đã xoay EXIF (cùng hệ toạ độ với phần trăm crop). `contentPath` stream ảnh gốc (route attachments có sẵn). `null` khi ảnh đã bị dọn: web báo "tải lại poster", không cho tạo nháp.
- Lỗi `apply`: 409 lệch revision; 400 "Bản nháp chưa hợp lệ..." với `error.fields` theo đường dẫn nháp (`modelCrop`, `items.0.name`, `items.0.crop`, `collection.slug`, `slug`...); 409 slug trùng với `fields` là `slug` (outfit) hoặc `collection.slug`; 410 `code: 'GONE'` "Ảnh gốc đã hết hạn lưu, tải lại poster"; 409 nếu đang tạo ở yêu cầu khác.
- Bấm Tạo nháp lỗi slug thì nháp KHÔNG bị khoá: sửa, lưu (revision +1), tạo lại. Lỗi sau khi đã ghi dở (`retryOnly`/có id) thì khoá, bấm tạo lại cùng revision để đối soát.
- ID tất định: media `model-r<rev>`, `item-<itemId>-r<rev>` (hash 32 ký tự nếu dài quá 96), operation `<jobId>-r<rev>`, phiên importer `web-<jobId>` với owner = admin tạo job.
- Outfit luôn `draft`, `featured=false` (importer ép). Không route nào publish.

## Cài đặt mới
Không thêm. Dùng `limits.jobsPageSize`, `maxQueued`, `maxImageMegapixels`, `attachmentRetentionDays`, `jobRetentionDays`, `features.posterImport` có sẵn. Hằng kỹ thuật không đưa lên Settings: cạnh thumbnail 240px (trình bày), `max-age=300` của thumbnail.

## Test mới (11, `ai-poster-import.test.ts`)
Review tạo khi job done; danh sách lọc trạng thái + phân trang + thumbnail; tên tệp UTF-8 + job lỗi; 1 ảnh/job + cảnh báo `unsupported`; lưu nháp + 409 lệch revision + 400 path; apply tạo 1 outfit + 1 collection, lặp lại cùng receipt (đếm document, session `tokenId=null`), sau đó khoá; lệch revision + nháp sai (400 đúng path); slug trùng collection rồi outfit (409 đúng field) rồi sửa tạo được; 410 khi nguồn bị dọn nhưng receipt cũ vẫn trả; dọn review cùng job; id media dài.

## Sửa sau review
Kết quả: tsc api + shared sạch; API `800/800` (96 file); shared `350/350`. Lần chạy full đầu bị worker Windows crash (3221226505) ở `ai-jobs.test.ts`, file đó chạy riêng 21/21 và chạy full lại 800/800 (lỗi môi trường Windows đã biết).
- M1: ghi receipt chỉ khi đang giữ khoá (`receipt.lockId`), nên không bao giờ hạ cấp `complete`. Khoá lấy được khi receipt rỗng, `failed`, hoặc `processing` đã quá `IMPORT_LEASE_MS`; khoá còn hạn thì 409 "đang được tạo". Toàn bộ apply chạy trong hàng đợi 1 luồng nên các lần bấm đồng thời cùng revision trả cùng một receipt.
- M2: chỉ ghi receipt (kể cả `null`) sau khi đọc operation thành công; đọc lỗi thì giữ khoá `processing`.
- M3: review đã có receipt khoá (`processing`/`retryOnly`/có id) thì bỏ qua ảnh gốc và crop, dùng lại id media tất định trong phiên `web-<jobId>` rồi commit lại. Chỉ lần tạo mới thật sự mới cần ảnh gốc (410).
- M4: xoay EXIF một lần, giữ pixel raw, crop từ raw (không mã hoá/giải mã PNG khổ lớn); `poster-work-queue.ts` chạy tuần tự apply và thumbnail trong process.
- M5: thêm test: apply đồng thời, khoá còn hạn, ghi dở -> `retryOnly` -> tạo lại không cần ảnh gốc và không trùng, crop EXIF 6 và 8 (so màu pixel), 401 trên cả 5 route. Test tách thành `ai-poster-import.test.ts`, `ai-poster-apply.test.ts`, `ai-poster-apply-recovery.test.ts`, `poster-crop-service.test.ts` + `test/helpers/poster-import-kit.ts`.
- L1: lưu nháp và apply yêu cầu job `done` (409 `POSTER_NOT_DONE_MESSAGE`). L4: thumbnail dùng `limits.maxImageMegapixels`; `contentPath` lấy từ `AI_API_PATHS.attachmentContent`. L7: bỏ ký tự điều khiển C0/C1 và ký tự đảo chiều khỏi tên tệp. L12: lưu nháp thua cuộc đua với khoá trả thông báo "đã khoá". L2: thumbnail đi qua hàng đợi 1 luồng (chưa lưu thumbnail sẵn).
- Giữ nguyên: L3 (cache 5 phút private chấp nhận được, đổi 1 hằng nếu cần); L5 (tắt `posterImport` chỉ chặn chạy AI mới, hoàn tất review có sẵn không gọi AI); L6 (review mồ côi vô hại, cleanup chạy mỗi giờ); L8 (media rác giống desktop, URL khó đoán); L9 (dữ liệu nhỏ, chưa cần index); L10 (owner là người tạo job, chỉ ảnh hưởng truy vết).
- Hợp đồng shared: không đổi, không thêm trường. Chỉ thêm 1 mã lỗi `GONE` (đã có từ trước).

## Điểm cần lưu ý / câu hỏi mở
- Dòng job lỗi được "Chạy lại" vẫn nằm trong danh sách cùng job mới (bản ghi cũ giữ nguyên). Muốn ẩn dòng cũ cần thêm trường `retriedBy`; chưa làm.
- Review tạo trong `postProcess` (trước khi job thành `done`); review chỉ giữ theo `jobRetentionDays`.
- Thumbnail dùng cache 5 phút (khác `no-store` của ảnh gốc) để danh sách tự refresh không resize lại liên tục. Nếu muốn `no-store` thì sửa 1 hằng trong `admin-ai-poster-routes.ts`.
- Chưa chạy nghiệm thu thật với worker AI (chờ P5).

**Status:** DONE
**Summary:** API + hợp đồng shared cho nhập poster đã xong; importer nhận danh tính web `tokenId: null`; 793/793 test API, 350/350 shared, tsc sạch.
**Concerns/Blockers:** Không có. WSL/Docker lỗi nên chạy vitest `--pool=forks` trực tiếp trên Windows (pass). Chưa commit theo yêu cầu.
