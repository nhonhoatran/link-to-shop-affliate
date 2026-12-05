# Review lại phase 9 — phần sửa API (nhập poster AI)

## Phạm vi
- Chỉ `apps/api` (working tree chưa commit): `services/ai/{ai-poster-review-service,ai-poster-apply-service,ai-poster-query-service,poster-crop-service,poster-work-queue,ai-input-poster,ai-attachment-service,ai-job-cleanup}.ts`, `routes/admin-ai-poster-routes.ts`, `models/ai-poster-review-model.ts`, test `ai-poster-*.test.ts`, `poster-crop-service.test.ts`, `helpers/poster-import-kit.ts`.
- Đọc thêm để đối chiếu: `import-operation-service.ts`, `import-operation-reconcile.ts`, `import-receipt-mapper.ts`, `import-media-service.ts`, `import-session-service.ts`, `storage/s3-client.ts`, `@smithy/node-http-handler@4.14.2`.
- **Không chạy được test**: tool Bash báo lỗi môi trường (setup hook quá dài), phiên này không có tool PowerShell. Kết quả 800/800 là theo báo cáo implementer, chưa kiểm chứng lại.

## Đối chiếu từng mục

| Mục | Kết quả | Bằng chứng / ghi chú |
|---|---|---|
| M1 receipt `complete` bị ghi đè | **Đã sửa** (có lỗ mới, xem N1) | `storePosterReceipt` lọc `{_id, revision, 'receipt.lockId'}` (`ai-poster-review-service.ts:117`); receipt `complete`/`failed`/`null` ghi vào không mang `lockId` → không ai ghi đè được nữa. Khoá lấy khi `null`/`failed`/`processing` quá hạn (`:108`); khoá còn hạn → 409 `POSTER_BUSY_MESSAGE` (`ai-poster-apply-service.ts:138-142`). Bấm đồng thời cùng revision trong 1 process hội tụ nhờ hàng đợi (`:159-160`) + nhánh `complete` (`:128`). Test: `ai-poster-apply-recovery.test.ts:32,43`. |
| M2 `null` khi đọc lỗi | **Đã sửa** | `ai-poster-apply-service.ts:149-150`: chỉ ghi khi `operationReceipt` resolve (kể cả `null` = chắc chắn chưa có op); đọc/reconcile lỗi → giữ khoá `processing` có `lockedAt`, hết lease thì lấy lại được. |
| M3 tạo lại cần ảnh gốc | **Đã sửa** | `prepareImport` (`:112-122`): receipt khoá → `getImportSession` + `knownMedia` id tất định, không đọc S3. Nội dung commit chỉ chứa id media nên `payloadHash` trùng lần đầu. Phiên/ media importer không bị cleanup nào xoá (grep `Import(Session|Media|Operation)Model.delete` không có). Test `ai-poster-apply-recovery.test.ts:57-78` (dọn attachment rồi tạo lại, đếm 1 outfit/1 collection/1 op). |
| M4 bộ nhớ/CPU crop | **Sửa phần lớn** | Xoay EXIF 1 lần → raw (`poster-crop-service.ts:8-12`), crop từ raw (`:14-16`), hết vòng PNG khổ lớn. Hàng đợi 1 luồng (`poster-work-queue.ts`) giới hạn 1 poster giải mã/process. Thumbnail dùng `maxImageMegapixels` (`ai-poster-query-service.ts:140`). Chưa có kiểm `minFreeMemoryMb`; raw 100 MP RGBA ≈ 400 MB giữ suốt vòng crop — chấp nhận được khi chỉ 1 việc/lúc. Xem N2 về độ sống của hàng đợi. |
| M5 thiếu test | **Sửa phần lớn** | Có: đồng thời, khoá còn hạn, ghi dở → `retryOnly` → tạo lại không cần ảnh, EXIF 6/8 so màu pixel, 401 trên 5 route (`ai-poster-import.test.ts:113-121`). Còn thiếu: lấy lại khoá quá hạn, receipt `processing` không có `lockedAt` (N1), 403 sai origin. |
| L1 job chưa `done` | **Đã sửa** | `assertPosterJobDone` (`ai-poster-review-service.ts:91-95`) gọi ở save (`:73`) và apply (`ai-poster-apply-service.ts:126`). Test `ai-poster-import.test.ts:103`. |
| L2 thumbnail giải mã ảnh gốc | Một phần | Đi qua hàng đợi (bộ nhớ có trần) nhưng vẫn giải mã nguyên ảnh mỗi lần và chặn đầu hàng apply (N2). |
| L3, L5, L6, L8, L9, L10 | Giữ nguyên (có lý do) | Lý do trong báo cáo implementer hợp lý; L6 code cũ vẫn `deleteMany(expiredJobs)` theo điều kiện (`ai-job-cleanup.ts:43-45`). |
| L4 | **Đã sửa** | Thumbnail `maxImageMegapixels`; `contentPath` từ `AI_API_PATHS.attachmentContent` (`ai-poster-query-service.ts:130`). `ai-attachment-service.ts:40` vẫn cứng `100_000_000` cho `metadata()` (có từ trước, ngoài phạm vi L4). |
| L7 tên tệp | **Đã sửa** | Bỏ C0, DEL, C1, U+202A–202E, U+2066–2069 (`ai-attachment-service.ts:27`). Còn sót U+200E/200F/061C (dấu hướng, ít nguy hiểm). Xem N3. |
| L11 file test dài | **Đã sửa** | Tách 4 file + helper. |
| L12 câu chữ khi thua đua | **Đã sửa** | `ai-poster-review-service.ts:82-86` đọc lại, khoá thì trả `POSTER_LOCKED_MESSAGE`. |

## Phát hiện mới

### N1 (Medium). Receipt `processing` của importer được lưu mà mất `lockId`/`lockedAt` → khoá vĩnh viễn
- `ai-poster-review-service.ts:117` `$set: { receipt }` thay **toàn bộ** receipt bằng receipt importer (`import-receipt-mapper.ts:15-23`, không có `lockId`/`lockedAt`). Với `complete`/`failed`/`null` thì đúng ý. Nhưng khi receipt là `processing`, nhánh lấy lại khoá quá hạn `{'receipt.status':'processing','receipt.lockedAt':{$lt: …}}` (`:108`) không bao giờ khớp vì `lockedAt` không tồn tại → mọi lần apply sau trả 409 "đang được tạo", lưu nháp trả "đã khoá", không có đường gỡ trên UI (phải sửa DB tay).
- Khi nào importer trả `processing`:
  1. Restart/deploy giữa lúc commit. Khoá review hết hạn ở `lockedAt + IMPORT_LEASE_MS`, còn lease importer được gia hạn ở mỗi bước (`import-content-service.ts:37,45`) nên hết hạn muộn hơn. Bấm tạo lại rơi vào khoảng giữa → lấy được khoá review, `commitImportOperation` không claim được lease → `latestReceipt` `processing` (`import-operation-service.ts:61`) → lưu ở `ai-poster-apply-service.ts:153` → kẹt. Khoảng hở nhỏ (vài trăm ms) nhưng hậu quả vĩnh viễn.
  2. Commit ném lỗi và lệnh ghi `failed` (`import-operation-service.ts:73-76`) cũng lỗi (Mongo chập chờn) → op còn `processing` lease tương lai; `operationReceipt` sau đó đọc thành công → lưu `processing` ở `:150` → kẹt.
  3. Chạy >1 container api (hàng đợi không còn tuần tự hoá).
- Sửa (chọn 1):
  ```ts
  // storePosterReceipt: a non-final receipt keeps the lock so it can expire and be taken over
  const next = receipt?.status === 'processing' ? { ...receipt, lockId, lockedAt: new Date() } : receipt;
  await AiPosterReviewModel.updateOne({ _id: id, revision, 'receipt.lockId': lockId }, { $set: { receipt: next } });
  ```
  hoặc ở `lockPosterReview` coi thiếu `lockedAt` là quá hạn: `'receipt.lockedAt': { $not: { $gte: cutoff } }` (an toàn vì lease importer vẫn chặn ghi trùng).
- Test đề xuất: đặt receipt `{status:'processing', operationId, payloadHash}` không `lockedAt` → apply phải đối soát được, không 409 mãi.

### N2 (Low–Medium). Hàng đợi 1 luồng phụ thuộc mọi I/O bên trong không bao giờ treo; thumbnail chặn đầu hàng apply
- `poster-work-queue.ts:5-6`: không deadlock khi ném lỗi (`tail` luôn resolve, lỗi chỉ trả cho người gọi), không rò bộ nhớ (chỉ giữ promise cuối), không lồng `runPosterWork` → phần này đúng.
- Nhưng việc treo thì chặn cả process: S3 client không đặt `requestTimeout` (`storage/s3-client.ts:37-42`); `@smithy/node-http-handler@4.14.2` mặc định `timeoutInMs = 0` → không timeout (`dist-cjs/index.js:84-85`). Mongo chỉ có `serverSelectionTimeoutMS` (`db/mongo-connection.ts:19`). Một GET S3 treo trong thumbnail → mọi thumbnail và mọi apply sau đó trong process đứng tới khi socket chết.
- Thumbnail (`ai-poster-query-service.ts:138-142`) giải mã nguyên poster mỗi lần (PNG/WebP/AVIF không có shrink-on-load như JPEG). Trang 20 dòng xếp 20 việc vào hàng; apply bấm lúc đó phải đợi hết; người dùng rời trang thì việc đã xếp vẫn chạy (không huỷ theo `req.close`).
- Sửa: cấu hình `requestHandler: { requestTimeout, throwOnRequestTimeout: true }` cho S3Client; sinh thumbnail một lần rồi lưu S3 private (hết lặp giải mã), hoặc bỏ việc thumbnail khi request đã đóng; cân nhắc tách hàng đợi thumbnail khỏi apply.
- Nhiều container: hàng đợi chỉ trong process. Tính đúng đắn dữ liệu vẫn giữ nhờ khoá DB + lease importer + lease media (`import-media-service.ts:53-61`); khác biệt chỉ là: bấm đồng thời ở 2 container → 1 cái 409 "đang được tạo" thay vì hội tụ, và bộ nhớ đỉnh nhân theo số container, cộng thêm N1 dễ xảy ra hơn. Deploy hiện tại 1 container api → chấp nhận được; nếu scale ra nhiều container phải sửa N1 trước.

### N3 (Low). Regex tên tệp chứa ký tự điều khiển hướng dạng chữ thật
- `ai-attachment-service.ts:27` nhúng trực tiếp U+202A–U+202E, U+2066–U+2069 (grep `[\x{202A}-\x{202E}\x{2066}-\x{2069}]` khớp dòng này). Không sai logic nhưng là mẫu "Trojan Source": GitHub/IDE cảnh báo ký tự ẩn, người review không đọc được. Sửa: dùng escape `‪-‮⁦-⁩` (thêm `‎‏؜` nếu muốn trọn).

### N4 (Low). Lỗi lưu receipt sau commit thành công trả 500
- `ai-poster-apply-service.ts:153` không bọc; Mongo lỗi đúng lúc này → outfit đã tạo nhưng client nhận 500, review còn `processing` có `lockedAt` → bấm lại trong `IMPORT_LEASE_MS` (mặc định 120 s, `env-config.ts:59`) nhận 409, sau đó đối soát được. Tự hồi phục, chỉ cần web hiển thị nút "tạo lại để đối soát" cho trạng thái này.

## Điểm tốt
- Khoá compare-and-set theo `lockId` + `revision`, ghi của request chậm/bị chiếm khoá thành no-op.
- Lưu nháp không thể đua với khoá (cùng document, điều kiện receipt trong filter).
- Test hồi phục mô phỏng lỗi thật (revalidate ném) và dọn attachment thật, đếm document để chứng minh không trùng.
- File đều < 200 dòng, comment ít và giải thích lý do.

## Hành động đề xuất
1. N1: giữ `lockId`/`lockedAt` khi lưu receipt `processing` (hoặc coi thiếu `lockedAt` là quá hạn) + 1 test.
2. N2: timeout cho S3Client; thumbnail lưu sẵn hoặc huỷ khi request đóng.
3. N3: đổi ký tự ẩn thành escape.
4. Bổ sung test lấy lại khoá quá hạn (`lockedAt` cũ) và 403 sai origin.

## Câu hỏi mở
- Có kế hoạch chạy >1 container api không? Nếu có, N1 thành bắt buộc trước khi scale.
- Test chưa được chạy lại trong phiên này (Bash lỗi môi trường, không có PowerShell tool).

**Status:** DONE_WITH_CONCERNS
**Summary:** M1, M2, M3, L1, L4, L7, L11, L12 đã sửa đúng; M4/M5 sửa phần lớn. Có 1 lỗi Medium mới (N1): receipt `processing` của importer được lưu mà mất `lockedAt` nên review có thể bị khoá vĩnh viễn; hàng đợi trong process đúng nhưng phụ thuộc S3 không có timeout.
**Concerns/Blockers:** Chưa chạy lại test (Bash lỗi môi trường, không có PowerShell tool). N1 nên sửa trước khi commit.
