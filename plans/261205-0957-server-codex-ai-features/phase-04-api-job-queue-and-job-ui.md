# Phase 4 — Hàng đợi job, ảnh đính kèm, UI job dùng chung

## Context Links

- `apps/api/src/create-app.ts`, `apps/api/src/server.ts`, `apps/api/src/lib/semaphore.ts`, `apps/api/src/storage/s3-client.ts` (hiện chỉ `putObject`)
- `apps/api/src/services/import-media-service.ts` (`validateImageType`, pipeline sharp), `image-processing-service.ts`, `settings-service.ts` (`getUploadMaxMb`)
- `apps/api/src/middleware/error-handler-middleware.ts` (log `error` khi 5xx)
- Web: `apps/web/src/components/admin/admin-nav.tsx`, `apps/web/src/lib/admin-paths.ts`, `apps/web/src/app/admin/(protected)/import-tokens/page.tsx` (mẫu trang danh sách SSR), `confirm-dialog.tsx`, `shell/use-admin-toast`
- Checklist UI từ P2 bước 0

## Overview

- Priority: P1. Status: Done (2026-12-05). Phụ thuộc: P2, P3.
- Xây xương sống dùng chung cho 4 tính năng: model job + ảnh đính kèm, dispatcher có giới hạn đồng thời, client gọi worker, route admin, nút AI + tiến độ dùng chung ở web, trang "Lịch sử AI", nút "Kiểm tra kết nối" trên Settings.

## Key Insights

- Chỉ 1 instance api (compose) → dispatcher chạy trong tiến trình api, đếm `running` bằng DB để an toàn khi khởi động lại.
- Mỗi feature chỉ khác "dựng input" (dữ liệu + ảnh) và "hậu xử lý output" → registry `feature → { buildInput, postProcess }`. P6–P9 chỉ thêm file input của mình + 1 dòng đăng ký.
- Kết quả dùng `uploadMaxMb` sẵn có cho ảnh tải lên; ảnh lưu `private/ai/<attachmentId>.<ext>` (rustfs chỉ cho đọc ẩn danh `public/`).
- Undici `fetch` có `headersTimeout` 300 s → client worker dùng `node:http` với `AbortSignal`.
- Cần thêm `getObject`/`deleteObject` vào `ObjectStorage` (test recorder cập nhật theo).

## Requirements

Chức năng (API, tất cả sau `requireAdmin`):
- `POST /api/admin/ai/attachments` (multipart 1 file, ≤ `uploadMaxMb`) → kiểm định dạng thật (dùng lại `validateImageType`, export ra), lưu S3 private, trả `{ id, width, height }`.
- `GET /api/admin/ai/attachments/:id/content` → stream ảnh (`Cache-Control: private, no-store`, `nosniff`).
- `POST /api/admin/ai/jobs` `{ feature, outfitId?, attachmentIds? }` → kiểm: tính năng bật, đã có key, worker cấu hình, hàng chờ < `maxQueued` (429 nếu đầy) → tạo job `pending`, kích dispatcher → `201 { job }`.
- `GET /api/admin/ai/jobs/:id` → DTO (có `queuePosition` khi pending, `elapsedMs` khi running).
- `GET /api/admin/ai/jobs?feature&status&outfitId&page&size` → danh sách phân trang server-side.
- `POST /api/admin/ai/jobs/:id/cancel` (pending → cancelled; running → abort) và `POST /:id/retry` (failed/cancelled → job mới `retryOf`, cùng input).
- `GET /api/admin/ai/worker` → `{ reachable, codexVersion, maxConcurrency }` cho Settings.
- Dispatcher: claim nguyên tử `findOneAndUpdate({status:'pending'}, sort createdAt)` khi `running < min(settings.concurrency, worker.maxConcurrency)`; worker trả 503 → trả job về `pending`, thử lại sau (nhịp kiểm kỹ thuật 5 s chỉ khi còn job pending).
- Khởi động api: job `running` → `failed` "Bị gián đoạn do khởi động lại, bấm Chạy lại". Dọn: attachment quá `attachmentRetentionDays` (S3 + doc), job quá `jobRetentionDays` — chạy khi khởi động và khi tạo job (tối đa 1 lần/giờ).
- `connectionTest`: input rỗng, dùng để kiểm provider/model/key từ Settings.

Chức năng (web):
- `useAiJob(feature)` hook: `start(body)`, poll `GET` mỗi 2 s (hằng số kỹ thuật của UI, không phải giá trị nghiệp vụ) tới khi kết thúc, `cancel()`, `retry()`, trạng thái + thời gian đã chạy.
- `AiRunButton`: một nút tại chỗ; khi chạy hiện "Đang chờ (thứ 2 trong hàng)…" / "AI đang làm… 0:35" + nút "Hủy"; lỗi hiện `FormError` có "Thử lại"; tính năng tắt/thiếu key → nút disabled kèm lý do + link "Mở Settings › AI".
- Trang `/admin/ai-jobs` (SSR theo `searchParams`, lọc tính năng/trạng thái, phân trang): thời điểm, tính năng, người chạy, đối tượng (link outfit/poster), trạng thái, thời lượng, lỗi tóm tắt, nút Hủy/Chạy lại. Có job chưa xong → component nhỏ gọi `router.refresh()` mỗi 5 s.
- Settings › AI › Kết nối: trạng thái worker + nút "Kiểm tra kết nối" (chạy `connectionTest`, hiện "Kết nối được: model …, 12 giây" hoặc lỗi đã che).

## Architecture

```
ai_jobs: { feature, status, outfitId?, attachmentIds[], input (dữ liệu không bí mật), createdBy:{id,email},
           model, providerHost, promptVersion, result?, warnings[], error?, retryOf?, attempt,
           createdAt, startedAt?, finishedAt?, durationMs?, leaseUntil? }
           index: {status:1, createdAt:1}, {outfitId:1, feature:1, createdAt:-1}, {createdAt:-1}
ai_attachments: { ownerAdminId, key, mime, width, height, bytes, sha256, createdAt }

POST jobs → ai-job-service.create → registry[feature].buildInput(ctx, job) (P6–P9) → save pending → dispatcher.kick()
dispatcher.tick → claim → loadAiRuntimeSettings → prompt = buildAiPrompt(template, input.data, nonce)
  → images = load S3 → ai-image-normalize (rotate, strip metadata, resize imageMaxEdge, jpeg/png)
  → ai-worker-client.run (node:http, AbortController lưu trong Map<jobId>) → zod lại
  → registry[feature].postProcess(output, job) → done | failed (lỗi qua redactRuntimeError(text,[key]))
promptVersion = prompt mặc định ? version mặc định : `custom-<sha256 8 ký tự>`
```

## Related Code Files

Tạo (api): `models/ai-job-model.ts`, `models/ai-attachment-model.ts`, `services/ai/{ai-job-service,ai-job-dispatcher,ai-job-recovery,ai-worker-client,ai-attachment-service,ai-image-normalize,ai-feature-registry,ai-input-connection-test,ai-job-mapper}.ts`, `routes/admin-ai-routes.ts`, test `apps/api/test/ai-jobs.test.ts`, `ai-attachments.test.ts`, `ai-secrets-never-leak.test.ts` (worker giả = HTTP server thật trong test).

Tạo (web): `lib/ai/use-ai-job.ts`, `components/admin/ai/{ai-run-button,ai-copy,ai-job-table,ai-job-row-actions,ai-jobs-auto-refresh}.tsx|ts`, `app/admin/(protected)/ai-jobs/page.tsx`, `app/admin/_lib/admin-ai-api.ts`, `components/admin/settings/settings-ai-connection-test.tsx`, test tương ứng.

Sửa: `apps/api/src/storage/s3-client.ts`, `apps/api/src/config/env-config.ts` (`AI_WORKER_URL`, `AI_WORKER_TOKEN` optional), `apps/api/src/create-app.ts` (mount `/ai`, miễn JSON-only cho `/api/admin/ai/attachments`), `apps/api/src/server.ts` (start/stop dispatcher, recovery), `apps/api/src/services/import-media-service.ts` (export `validateImageType`), `apps/web/src/lib/admin-paths.ts`, `apps/web/src/components/admin/admin-nav.tsx`, `apps/web/src/components/admin/settings/settings-ai-provider-fields.tsx` (gắn component kiểm tra kết nối).

## Implementation Steps

1. Storage: `getObject(key) → Buffer` (giới hạn kích thước), `deleteObject(key)`; cập nhật recorder test.
2. Model + service attachment + route upload/stream; test định dạng giả mạo bị 400, người ngoài (chưa login) 401.
3. Model job + mapper + service (create/get/list/cancel/retry) + registry có `connectionTest`.
4. Worker client `node:http`: timeout = `timeoutSeconds` + 30 s, abort, không đưa body/headers vào lỗi.
5. Dispatcher + recovery + dọn; nối `server.ts` (dừng khi SIGTERM, abort job đang chạy).
6. Route `admin-ai-routes.ts`, mount trong `create-app.ts`.
7. Test API: vòng đời đủ trạng thái, đồng thời = 1 (job 2 chờ đến khi job 1 xong), hủy pending/running, retry tạo bản ghi mới, khởi động lại → failed, hàng chờ đầy → 429, đổi prompt/concurrency trên settings có hiệu lực job sau, **key không xuất hiện** trong response, document Mongo (quét toàn bộ collection), console.
8. Web: hook + nút + trang lịch sử + kiểm tra kết nối; theo checklist ui-consistency.
9. `pnpm --filter @under30ss/api test`, `pnpm --filter @under30ss/web test`, `pnpm typecheck`, `pnpm lint`.

## Todo List

- [x] Storage get/delete (API)
- [x] Attachments (upload, stream, dọn) (API)
- [x] Jobs (model, service, dispatcher, recovery, route) (API)
- [x] Test bí mật không rò rỉ (API)
- [x] Web: `useAiJob`, `AiRunButton`, `/admin/ai-jobs`, nav, kiểm tra kết nối

## Success Criteria

- Test đồng thời: với `concurrency=1`, tại mọi thời điểm worker giả nhận tối đa 1 request.
- Hủy job running: worker giả nhận sự kiện đóng kết nối < 1 s.
- Không chuỗi key nào trong `ai_jobs`, response, log test (assert quét chuỗi).
- Trang `/admin/ai-jobs` render server-side (HTML ban đầu có dòng dữ liệu), lọc/phân trang qua URL.

## Risk Assessment

| Rủi ro | K × T | Giảm thiểu |
|---|---|---|
| Job kẹt `running` khi api chết | Trung bình × Trung bình | Recovery khi khởi động + `leaseUntil` |
| Ảnh lớn làm api tốn RAM khi chuẩn hoá | Trung bình × Trung bình | `limitInputPixels`, xử lý tuần tự từng ảnh, cạnh dài theo settings, tổng byte ảnh mỗi job ≤ `AI_WORKER_MAX_REQUEST_MB`; job đang dựng payload thì không dựng job khác (đồng thời 1 ở cả bước chuẩn bị) |
| Worker trả 503 `low_memory` | Trung bình × Thấp | Job về `pending`, thử lại theo nhịp 5 s có lùi dần tới 60 s; UI hiện lý do |
| S3 private lộ qua `/media/*` | Thấp × Cao | Caddy chỉ map bucket; rustfs chỉ cho ẩn danh `public/*`; test GET `/media/private/...` → 403 trên stack Docker |
| Poll 2 s tạo tải | Thấp × Thấp | Chỉ poll khi có job của trang; dừng khi kết thúc |

Rollback: tắt cả 4 tính năng trên Settings (không cần redeploy); revert code để lại 2 collection không dùng.

## Security Considerations

- Route chỉ admin; job/attachment không lọc theo người tạo (mọi admin cùng thấy, như các trang admin khác) — ghi ở câu hỏi mở về phân quyền.
- Ảnh chuẩn hoá xoá EXIF/GPS trước khi rời api.
- Lỗi worker lưu vào job đã qua `redactRuntimeError(text, [apiKey])`, cắt 2000 ký tự.
- Không lưu prompt đã ghép (có dữ liệu shop) — chỉ version/hash.

## Next Steps

P5 smoke thật bằng nút "Kiểm tra kết nối"; P6–P9 đăng ký feature vào registry.


## Kết quả (web)

- Đã làm: `lib/ai/{ai-api-urls,use-ai-job}.ts`; `components/admin/ai/{ai-copy,ai-run-button,ai-jobs-query,ai-jobs-filters,ai-jobs-table,ai-job-row-actions,ai-jobs-auto-refresh}`; trang `/admin/ai-jobs` (+ loading) và `app/admin/_lib/admin-ai-api.ts`; mục "Lịch sử AI" trong nav, `ADMIN_PATHS.aiJobs`; khối "Kiểm tra kết nối" trong Settings › AI.
- Kiểm tra kết nối: chỉ gọi API khi bấm nút (GET status + POST job `connectionTest`), không gọi lúc mở trang vì tab AI luôn được mount trong form Cài đặt.
- Hook báo lỗi poll sau 3 lần liên tiếp thất bại; nút AI chưa gắn vào trang tính năng nào (P6-P9).
- Câu chữ mới nằm trong `components/admin/ai/ai-copy.ts` và `ai-job-row-actions.tsx` để duyệt.
- Test: `apps/web/test/admin/ai/*` (hook, nút, danh sách, kiểm tra kết nối) + nav; typecheck, eslint và toàn bộ test web đều qua.
- Giữ nguyên có chủ đích: nút lọc ghi "Lọc" (trang không có ô gõ chữ nên "Tìm" dễ gây hiểu nhầm); nút Huỷ tại chỗ không hỏi lại (job của chính admin vừa bấm) còn trang Lịch sử AI có xác nhận (job của bất kỳ admin); link "Mở outfit" giữ nguyên cho tới khi P6 thêm nhãn outfit vào job DTO (việc theo dõi cho P6).
- Sau kiểm UI: hộp xác nhận ở dòng lịch sử đóng kèm thông báo khi trạng thái đổi lúc đang mở; chữ "huỷ", "Chạy lại", "Mở Cài đặt › AI" thống nhất; `ai-job-progress.tsx` dùng chung cho nút AI và khối kiểm tra kết nối.

## Kết quả (API)

- Hoàn tất phần API (bước 1–7). Điểm khác với bản kế hoạch:
  - Kiểm tra kết nối là một job thường (`POST /api/admin/ai/jobs {feature:'connectionTest'}`); endpoint `/ai/worker` được thay bằng `GET /api/admin/ai/status` (`aiStatusSchema`).
  - `AI_WORKER_URL`, `AI_WORKER_TOKEN` (tùy chọn) và `AI_WORKER_MAX_REQUEST_MB` (mặc định 40) thêm vào env; thiếu URL hoặc token thì AI tắt, tạo job trả 409 kèm `fields.reason = worker_not_configured`.
  - Lỗi từ chối tạo job: 409 `CONFLICT` với `fields.reason` là `worker_not_configured`, `no_api_key` hoặc `feature_disabled`; hàng chờ đầy 429 `RATE_LIMITED`; tính năng chưa đăng ký (content, imagePrompts, imageCheck, posterImport trước P6–P9) 400.
  - Phản hồi: tạo job 201 `{ job }`; xem, hủy, chạy lại trả DTO trần (chạy lại trả job mới, 201).
  - Registry `ai-feature-registry.ts`: mỗi feature thêm một dòng `AI_FEATURE_HANDLERS`, handler gồm `buildInput`, `imageKeys?`, `postProcess`.
  - Dispatcher chạy trong tiến trình api, `server.ts` gọi `getAiRuntime(ctx).start()/stop()`; khởi động lại thì job `running` chuyển `failed`; dọn dữ liệu tối đa 1 lần/giờ.
  - `@under30ss/codex-runner` được thêm làm dependency của api (dùng `redactRuntimeError`); `apps/api/Dockerfile` đã bổ sung bước build và copy gói này.
  - Test: `ai-jobs.test.ts`, `ai-attachments.test.ts`, `ai-secrets-never-leak.test.ts` (worker giả là HTTP server thật).
- Việc còn lại của phase: phần web (bước 8) và bước 9 phía web.

### Sửa sau review (API)

- Bắt lỗi ở tác vụ job (không còn unhandled rejection khi ghi trạng thái lỗi); dispatcher luôn khởi động dù recovery/dọn dữ liệu lỗi; có nhịp tick lại khi tick lỗi hoặc còn job pending.
- Hai giới hạn mới trong Settings › AI: `maxWaitMinutes` (mặc định 30, 5–240; job bị worker từ chối quá lâu thì `failed`) và `maxImageMegapixels` (mặc định 40, 4–100; từ chối ảnh tải lên vượt trần và dùng làm `limitInputPixels`).
- Body gửi worker dựng trong chuỗi tuần tự rồi buông tham chiếu ảnh; client lấy body ra khỏi payload khi gửi.
- Huỷ thua race thì đọc lại và chuyển nhánh (đang chạy thì abort, đã xong thì 409); chạy lại bấm đúp trả cùng một job; `ECONNRESET`/`EPIPE` trước khi worker trả lời coi là `busy`; thêm dọn S3 khi tạo bản ghi ảnh lỗi, che token worker, ảnh hỏng báo rõ.
- Lỗi Windows 3221226505: `agent: false` chưa làm hết lỗi; `ai-jobs.test.ts` chạy riêng 10 lần vẫn sập khoảng 3/10 lần (trước đó 3/10), bỏ nhóm huỷ thì còn 1/10 (mẫu nhỏ).

### Kiểm thêm (2026-12-05)

- Đầu-cuối trên Docker local: api build từ Dockerfile mới; `GET /api/admin/ai/status` đúng; job `connectionTest` đi trọn api → ai-worker → Codex → HTTPS thật (host thử trả 404 → `failed`, 10 s, lỗi đã che); tính năng chưa đăng ký → 400; key thử không có trong response, `ai_jobs`, log api/worker.
- Crash `3221226505` của tiến trình vitest chỉ xảy ra trên Windows: `ai-jobs.test.ts` chạy riêng 10 lần trên Windows chết 3/10 (không có assertion nào sai), còn trong container Linux `node:24-bookworm` đạt 10/10 và toàn bộ test api 89/89 file, 758/758 test. Không chặn deploy (server chạy Linux); nguyên nhân gốc trên Windows chưa xác định.
- Review: `reports/code-reviewer-261205-1510-phase-04-review.md`; kiểm UI: `reports/ui-verify-261205-1500-phase-04-web.md`.
