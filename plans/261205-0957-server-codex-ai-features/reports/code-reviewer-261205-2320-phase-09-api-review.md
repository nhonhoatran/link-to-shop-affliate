# Review phase 9 — nửa API + hợp đồng shared (nhập poster AI trên web)

## Phạm vi
- File: `packages/shared/src/{ai-poster-import-contract,index,api-contract}.ts`; `apps/api/src/models/{ai-poster-review,ai-attachment,import-session}-model.ts`; `apps/api/src/services/ai/{ai-input-poster,ai-poster-review-service,ai-poster-apply-service,ai-poster-query-service,poster-crop-service,ai-attachment-service,ai-job-cleanup,ai-feature-registry}.ts`; `apps/api/src/services/{import-auth-service,import-session-service}.ts`; `apps/api/src/routes/admin-ai-poster-routes.ts`; `apps/api/src/create-app.ts`; `apps/api/test/ai-poster-import.test.ts`.
- Đọc thêm để đối chiếu: `import-media-service.ts`, `import-operation-service.ts`, `import-content-service.ts`, `import-operation-reconcile.ts`, `import-receipt-mapper.ts`, `require-admin-middleware.ts`, `admin-ai-routes.ts`, `poster-draft-helpers.ts` (`pixelCrop`, `draftFromAnalysis`).
- Không chạy lại được test: tool Bash báo lỗi môi trường (setup hook quá dài), không có tool PowerShell trong phiên review. Kết quả 793/793 là theo báo cáo của implementer, chưa kiểm chứng lại.

## Đánh giá chung
Thiết kế bám sát importer desktop, tận dụng đúng chống trùng theo operation ID, lease, kiểm slug trước khi ghi, ép `draft/featured=false`. Thay đổi `tokenId` nullable an toàn cho luồng desktop. Auth đủ (`requireAdmin` + origin check toàn cục). Các lỗ hổng chính nằm ở phần đồng bộ receipt của review khi có lỗi/đua, đường retry phụ thuộc ảnh gốc, và chi phí bộ nhớ/CPU khi crop.

## Đã kiểm, không có vấn đề
- **Desktop không bị ảnh hưởng**: `authenticateImporter` luôn trả `tokenId` ObjectId (`import-auth-service.ts:83`); filter phiên `{tokenId, ownerAdminId, clientSessionId}` (`import-session-service.ts:15`) nên token desktop không với tới phiên `tokenId=null` và ngược lại. Unique `{tokenId, clientSessionId}` với `null` hoạt động như một giá trị thường → mỗi `web-<jobId>` đúng 1 phiên; desktop dùng cùng chuỗi `web-...` cũng không đụng vì `tokenId` khác. Bản ghi cũ đều có `tokenId` (trước đây `required`). Không còn chỗ nào khác đọc `tokenId` (grep `apps/api/src`).
- `tokenId=null` chỉ bỏ hạn mức `sessionCount`; giới hạn `IMPORT_SESSION_MAX_MEDIA` (1000) / `MAX_OPERATIONS` (100) theo phiên vẫn áp.
- Auth: router mount dưới `admin` có `requireAdmin` (kiểm admin còn tồn tại) và `createOriginCheck` toàn cục (`create-app.ts:46,53,71`). `jobId` không phải ObjectId → 404 (`ai-poster-review-service.ts:64`, `ai-poster-query-service.ts:112`).
- Outfit/collection luôn `draft`, `featured=false`, `showArrows=false` (`import-content-service.ts:25-28`); không route nào publish. Test kiểm `status/featured` (`ai-poster-import.test.ts:149,152`).
- Lỗi slug: kiểm cả 2 slug trước `markWriteStarted` → receipt `failed` không `retryOnly`, không id → mở khoá đúng (`import-content-service.ts:59-66`, `import-receipt-mapper.ts:19-21`). Map `outfit.slug`→`slug` đúng.
- PUT draft: CAS theo `revision` + điều kiện receipt khớp `isReceiptFrozen` (`ai-poster-review-service.ts:74-79`) → hai lần lưu đồng thời chỉ một thắng.
- Crop: `.rotate()` xoay EXIF một lần, kích thước lấy sau xoay; `pixelCrop` floor/ceil + kẹp biên, luôn ≥1px; PNG trung gian không mang EXIF nên không xoay lần hai. Kích thước `source` trong GET dùng swap theo orientation ≥5 (`ai-attachment-service.ts:41-43`) → cùng hệ toạ độ.
- Tên tệp: key S3 theo `_id`, không dùng tên tệp → không path traversal; không có `Content-Disposition` nào dùng tên tệp; tên tệp không vào prompt (`ai-input-poster.ts:17`). Hiển thị qua React nên tự escape.
- File code đều < 200 dòng; comment ít, tiếng Anh, giải thích lý do.

## Medium

### M1. Receipt `complete` có thể bị ghi đè bằng `processing` khi bấm tạo 2 lần cùng lúc
`ai-poster-review-service.ts:86` (`lockPosterReview`) chỉ chặn `complete`, không chặn `processing`; `ai-poster-review-service.ts:91` (`storePosterReceipt`) chỉ lọc `{_id, revision}`.
- Kịch bản: tab A và B (hoặc double-click) apply cùng revision. A khoá, giữ lease importer. B cũng khoá được (receipt đang `processing` ≠ `complete`), `commitImportOperation` trả receipt `processing` (`import-operation-service.ts:61`). A ghi `complete` xong; B ghi tiếp `processing` (`ai-poster-apply-service.ts:135`) → đè.
- Hậu quả: review hiện "đang tạo", khoá, mất link; danh sách hiện `review` thay vì `created`. Muốn sửa phải bấm tạo lại — mà đường này đọc lại ảnh gốc (xem M3) → sau `attachmentRetentionDays` (mặc định 7 ngày) thì 410 mãi.
- Sửa: `storePosterReceipt` thêm điều kiện `'receipt.status': { $ne: 'complete' }` (không bao giờ hạ cấp `complete`); nhánh lỗi cũng vậy. Có thể thêm `'receipt.operationId'` vào filter để chỉ ghi receipt của đúng thao tác.

### M2. Lỗi khi đọc lại receipt bị coi là "chưa ghi gì" → mở khoá → có thể tạo trùng outfit/collection
`ai-poster-apply-service.ts:132`: `operationReceipt(...).catch(() => null)` rồi `storePosterReceipt(..., null)`.
- Kịch bản: commit lỗi sau `markWriteStarted` (vd mất lease, revalidate lỗi), rồi lần đọc op/`reconcileImportOperations` cũng lỗi (Mongo chập chờn, hoặc reconcile ném "Danh tính kết quả nhập không khớp"). Receipt thành `null` → editor mở khoá → người dùng sửa, lưu (revision+1) → apply với operationId mới → tạo collection/outfit thứ hai, bản đầu thành mồ côi.
- Thêm trường hợp: B lỗi trước khi A kịp tạo op record → B ghi `null` trong khi A đang chạy → mở khoá giữa chừng, kết quả `complete` của A sau đó bị lọc mất vì revision đã đổi.
- Sửa: chỉ ghi `null` khi chắc chắn không có op record (đọc thành công và trả `null`) **và** receipt hiện tại vẫn là lock của chính request này; đọc lỗi thì giữ nguyên lock `processing` (người dùng bấm tạo lại để đối soát). Ví dụ:
  ```ts
  const found = await operationReceipt(session, operationId).then((r) => ({ r }), () => undefined);
  if (found) await storePosterReceipt(review._id, revision, found.r);
  ```

### M3. Tạo lại để đối soát (`retryOnly`/`processing`) vẫn bắt buộc ảnh gốc
`ai-poster-apply-service.ts:111,117`: mọi lần apply chưa `complete` đều `readSource` + crop lại.
- Kịch bản: lần tạo đầu ghi dở (receipt `retryOnly`, đã có collection). Admin quay lại sau 7 ngày (`attachmentRetentionDays` mặc định 7, `jobRetentionDays` 180) → 410 "Ảnh gốc đã hết hạn" → review khoá vĩnh viễn, không đối soát được, dù media đã `ready` trong phiên `web-<jobId>` và chỉ cần commit lại.
- Sửa: nếu `review.receipt` khác `null` (đang khoá) thì bỏ qua đọc ảnh/crop, dựng `content` từ id media tất định (`model-r<rev>`, `item-...-r<rev>`) và commit thẳng; `buildImportEntityInputs` sẽ tự báo nếu thiếu media. Hoặc tối thiểu: cleanup không xoá attachment của review đang khoá.

### M4. Bộ nhớ/CPU khi crop poster lớn trên server 2.9 GB
`poster-crop-service.ts:8-15`, `ai-poster-apply-service.ts:81-93`.
- `.rotate()` buộc libvips giải mã toàn ảnh vào RAM (40 MP mặc định ≈ 120–160 MB; `maxImageMegapixels` cho phép tới 100 MP ≈ 300–400 MB), sau đó nén lại thành PNG mức nén mặc định (vài giây CPU trên 2 vCPU), rồi mỗi món giải mã lại PNG đó từ đầu. 8 món = 9 lần giải mã PNG khổ lớn + 9 lần `processImage`. Không có giới hạn số apply chạy song song, không dùng `minFreeMemoryMb` như worker AI.
- Kịch bản: 2 admin bấm tạo cùng lúc với poster 100 MP trong lúc Codex worker đang chạy → đỉnh bộ nhớ vài trăm MB/request, nguy cơ OOM; request có thể kéo dài 10–20 s.
- Sửa: giữ bản đã xoay ở dạng raw một lần (`.rotate().raw().toBuffer({ resolveWithObject: true })`) rồi crop từ raw (`sharp(data, { raw: { width, height, channels } }).extract(...).png()`) — bỏ được bước nén/giải nén PNG khổ lớn; thêm semaphore trong process (1 apply crop tại một thời điểm) và/hoặc kiểm `minFreeMemoryMb` trước khi crop, trả 503/409 "máy chủ đang bận" nếu thiếu.

### M5. Thiếu test cho các đường nguy hiểm nhất
`ai-poster-import.test.ts` chưa có: apply đồng thời cùng revision (M1), lỗi sau khi đã ghi dở → `retryOnly` → tạo lại cùng revision (M2/M3), crop ảnh có EXIF orientation 6/8 (so toạ độ pixel), route mới trả 401 khi không đăng nhập / 403 khi sai origin. Đề nghị bổ sung trước khi commit.

## Low

- **L1.** Apply/PUT không kiểm job đã `done` (`ai-poster-apply-service.ts:104-106`, `ai-poster-review-service.ts:69`). Review được tạo trong `postProcess` *trước* khi job thành `done` (`ai-input-poster.ts:23-24`); nếu job sau đó bị huỷ/lỗi/timeout thì vẫn còn review apply được, và "Chạy lại" tạo job + review mới cho cùng poster → có thể ra 2 outfit trùng. Sửa: `findPosterJob` + yêu cầu `status === 'done'` trong save/apply.
- **L2.** Thumbnail tải nguyên ảnh gốc từ S3 và giải mã mỗi lần (`ai-poster-query-service.ts:133-138`). Trang 20 dòng qua HTTP/2 = 20 request song song, mỗi request giữ cả tệp gốc trong RAM. Cache trình duyệt 5 phút giảm lặp nhưng lần đầu vẫn nặng. Đề xuất: sinh thumbnail một lần (lúc `postProcess` hoặc lần đọc đầu) lưu S3 private, hoặc giới hạn song song.
- **L3.** `Cache-Control: private, max-age=300` cho thumbnail (`admin-ai-poster-routes.ts:22`): mọi admin vốn thấy chung danh sách nên không rò rỉ giữa admin; `private` chặn proxy/Caddy lưu. Rủi ro còn lại: máy dùng chung, sau đăng xuất ảnh vẫn nằm trong cache đĩa tối đa 5 phút, và poster đã bị dọn vẫn hiện ≤5 phút. Chấp nhận được; nếu muốn đồng nhất với ảnh gốc (`no-store`) thì đổi hằng này.
- **L4.** Giá trị cứng: `limitInputPixels: 100_000_000` ở thumbnail (`ai-poster-query-service.ts:136`) nên dùng `settings.limits.maxImageMegapixels` như apply; `max-age=300`, cạnh 240 px, chất lượng 70 là tham số trình bày — chấp nhận để cứng nhưng nếu theo đúng luật `/settings` thì `max-age` là tham số vận hành. `contentPath` ghép chuỗi tay (`ai-poster-query-service.ts:128`) thay vì lấy từ hằng đường dẫn chung trong shared (DRY).
- **L5.** Tắt `features.posterImport` trên Settings chỉ chặn tạo job mới (`ai-job-service.ts:26`); list/PUT/apply vẫn chạy. Kế hoạch ghi "Rollback: tắt Nhập poster trên Settings" — cần chốt có muốn chặn apply khi tắt hay không.
- **L6.** Cleanup (`ai-job-cleanup.ts:43-45`): tìm job hết hạn rồi `deleteMany(expiredJobs)` bằng cùng điều kiện → job vừa hết hạn giữa 2 lệnh bị xoá mà review còn lại (mồ côi, vô hại). Sửa: xoá job theo đúng danh sách `_id` đã lấy cho feature `posterImport`.
- **L7.** `cleanFilename` (`ai-attachment-service.ts:23-29`) chỉ bỏ C0 + DEL; còn C1 (U+0080–U+009F) và ký tự đảo chiều (U+202A–U+202E, U+2066–U+2069) có thể làm tên hiển thị lừa mắt. Thêm vào regex loại bỏ.
- **L8.** Lỗi ghi dở để lại media `public/import/...` cho mỗi revision thử (crop upload trước khi khoá, `ai-poster-apply-service.ts:117,122`). Cùng hành vi desktop, URL khó đoán; chỉ là rác lưu trữ.
- **L9.** Danh sách lọc `{feature, status}` + sort `createdAt` không có index phù hợp (`ai-job-model.ts:59-61`); dữ liệu nhỏ nên chưa đáng lo, nếu cần thêm `{ feature: 1, createdAt: -1 }`.
- **L10.** Phiên importer lấy owner là người tạo job (`ai-poster-apply-service.ts:113`), không phải người bấm tạo, và không kiểm admin đó còn tồn tại (desktop có `adminExists`). Chỉ ảnh hưởng truy vết.
- **L11.** `ai-poster-import.test.ts` 249 dòng (> 200). Có thể tách phần apply sang file riêng.
- **L12.** Lưu nháp đua với apply trả thông báo "đã thay đổi ở nơi khác" thay vì "đã khoá" (pre-check đọc trước khi lock, CAS sau đó trượt) — chỉ là câu chữ.

## Ghi chú cho phần web
- Receipt `processing` (crash giữa chừng) hoặc `retryOnly` làm `locked=true` nhưng không có link: trang duyệt cần nút "Tạo lại để đối soát" gửi cùng revision, không chỉ ẩn nút.
- Nút tạo phải disable trong lúc chờ (giảm M1), nhưng không thay được việc sửa phía server.

## Hành động đề xuất (theo thứ tự)
1. M1 + M2: ràng buộc ghi receipt (không hạ cấp `complete`, không ghi `null` khi chưa chắc).
2. M3: đường đối soát không cần ảnh gốc.
3. M4: crop từ raw + semaphore/kiểm bộ nhớ.
4. M5: thêm test đua, ghi dở, EXIF, 401/403.
5. L1, L4, L5 (chốt hành vi khi tắt feature).

## Câu hỏi mở
- Khi tắt `features.posterImport`, có chặn luôn PUT/apply của review đã có không?
- Có muốn giữ attachment của review đang khoá quá `attachmentRetentionDays` (thay cho M3) không?
- Test chưa được chạy lại trong phiên review này (môi trường Bash lỗi); cần chạy lại `npx vitest run --pool=forks test/ai-poster-import.test.ts` sau khi sửa.

**Status:** DONE_WITH_CONCERNS
**Summary:** Thay đổi importer an toàn cho desktop, auth đủ, outfit luôn nháp; còn 5 vấn đề Medium về đồng bộ receipt khi đua/lỗi, retry phụ thuộc ảnh gốc, bộ nhớ crop và thiếu test.
**Concerns/Blockers:** Chưa chạy lại test (Bash lỗi môi trường, không có PowerShell tool).
