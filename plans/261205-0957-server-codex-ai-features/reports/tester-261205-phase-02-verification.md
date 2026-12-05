# Kiểm chứng Phase 2 — Settings › AI (API + tab web)

Ngày: 2026-12-05. Phạm vi: working tree (chưa commit). Spec: `phase-02-ai-settings.md`. Báo cáo triển khai: `reports/fullstack-developer-261205-phase-02-ai-settings.md`.

## Kết quả chạy

| Lệnh | Kết quả |
|---|---|
| `pnpm -r typecheck` | Sạch, 5 package, exit 0 |
| `pnpm --filter @under30ss/api test` | Lần 1 (512 test, trước khi thêm test): 60/60 file, 512 đạt. Sau khi thêm test: có 3 lần chạy, xem mục "Flake" |
| `pnpm --filter @under30ss/web test` | Bản cuối (1040 test): 142/143 file, 1038 đạt, 2 rớt (đều Google Sheet, xem mục "Flake") |
| `pnpm --filter @under30ss/shared test` | 19 file, 307 test đạt |
| `pnpm lint` | 0 error, 3 warning (không thuộc file Phase 2: `env-config.ts`, `outfit-editor.test.tsx` x2) |

## So sánh HEAD (851995d) và working tree

Đối chứng bằng worktree tạm ở `D:/MyProject/affliate-head-check` (detached HEAD, `pnpm install --frozen-lockfile`), không dùng stash. Worktree đã gỡ; `git worktree list` chỉ còn các worktree có sẵn, cây làm việc chính không đổi.

| Test | HEAD lần 1 | HEAD lần 2 | Working tree lần 1 | Working tree lần 2 (cuối) | Chạy riêng file |
|---|---|---|---|---|---|
| "sends the ID from a pasted link…" (timeout 5 s) | đạt | **rớt** (timeout 5030 ms) | **rớt** (timeout 5072 ms) | **rớt** (timeout 5020 ms) | đạt 3/3 (2 lần) |
| "keeps a saved key unless it is removed…" | đạt | đạt | đạt | **rớt** (`fetch` gọi 2 lần thay vì 1, do test trước còn chạy ngầm) | đạt |
| "draws a 1080 x 1920 preview…" (poster-export) | đạt | đạt | đạt | đạt | không cần |

Kết luận: test Google Sheet timeout là flake có sẵn, tái hiện trên HEAD (1 trên 2 lần chạy full). Không thấy test poster-export rớt trong 4 lần chạy full ở đây, nên không xác nhận được flake đó. Lần rớt thứ hai của Google Sheet ở working tree là hệ quả: test bị timeout vẫn chạy nền và cộng thêm lần gọi vào `fetchMock` dùng chung. Chưa đo được tần suất trên HEAD cho trường hợp này.

## Test đã thêm (chỉ file test)

1. `apps/api/test/ai-settings.test.ts`:
   - "accepts the edge values of jobsPageSize and minFreeMemoryMb and rejects values just outside them": biên 5/100 và 300/2048 đạt 200; 4, 101, 299, 2049 → 400 đúng field `ai.limits.jobsPageSize` / `ai.limits.minFreeMemoryMb`.
   - "keeps GET settings working when legacy invalid data sits in a non-AI field": ghi thẳng qua driver `contactEmail: 'not-an-email'`, `homeMode: 'bogus-mode'`, `uploadMaxMb: -5` cùng AI hợp lệ. GET phải 200, AI trả đúng, không lộ key.
2. `apps/web/test/admin/settings-ai-fields.test.tsx`:
   - "blocks a limit outside its range…": `jobsPageSize=4` → "Nhập số nguyên từ 5 trở lên", `minFreeMemoryMb=2049` → "Nhập số nguyên tối đa 2048"; không gửi request; focus vào ô lỗi đầu tiên theo thứ tự form (`minFreeMemoryMb`).

Kết quả file mới: API `ai-settings.test.ts` 12/12 đạt; web `settings-ai-fields.test.tsx` 9/9 đạt.

## Ma trận tiêu chí thành công

| Tiêu chí | Test hiện có | Trạng thái |
|---|---|---|
| Key không có trong JSON GET/PUT/public | API test 1 (cả PUT lỗi 400, log console) | Đạt |
| Key không có trong HTML render | Web test 1, 2 (`container/document.body.innerHTML`) | Đạt ở DOM client. Chưa có test HTML SSR của trang admin (DTO không chứa key nên về lý thuyết không lọt) |
| `null` xoá key | API test 2; web test 3 | Đạt |
| Thiếu `apiKey` giữ key | API test 2; web test 3 | Đạt |
| `ai` thiếu trong PUT giữ nguyên AI đã lưu | API test 3 | Đạt |
| Trường thiếu trong `ai` bị xoá về mặc định | API test 4 | Đạt |
| Range → 400 đúng field | API: concurrency (cũ), jobsPageSize, minFreeMemoryMb (mới); web: jobsPageSize, minFreeMemoryMb (mới) | Đạt |
| Prompt chứa key (mới hoặc đã lưu) → 400 đúng field | API test 8 | Đạt |
| Dữ liệu cũ sai ở field không-AI không làm GET lỗi | API test mới (xem Bug B1) | Đạt với fixture có `updatedAt` |
| Nhóm AI lưu hỏng bị bỏ, không crash | API test 9 | Đạt |

## Bug và rủi ro

- **B1 (thấp):** `getAdminSettings` gọi `updatedAt.toISOString()` không có kiểm tra. Doc không có `updatedAt` khiến GET trả 500. Khi test mới ghi doc thiếu `updatedAt`, GET trả 500 (đã thấy). Thêm `updatedAt` vào fixture thì test đạt. Đây là suy luận từ việc đổi fixture, chưa đọc stack trace. Doc do Mongoose ghi luôn có `updatedAt` (timestamps), nên tác động thực tế thấp. Vị trí: `apps/api/src/services/settings-service.ts` (dòng `updatedAt: updatedAt.toISOString()`). Gợi ý, không sửa: fallback khi thiếu `updatedAt`.
- **Báo cáo triển khai đã lỗi thời ở mục "Lệch so với phase file" (dòng 62):** `adminSettingsSchema.parse` không còn bọc DTO. Trong `apps/api/src/` chỉ còn `adminAiSettingsSchema` trong `ai-settings-service.ts`. Nên cập nhật báo cáo. Câu hỏi mở 1 cũng coi như đã có đáp án.

## Flake

- **Google Sheet "sends the ID from a pasted link…":** timeout 5 s khi chạy full, có sẵn trên HEAD. Chạy riêng đạt. Không nới timeout, không sửa test (ngoài phạm vi, và không được làm yếu test).
- **Cô lập test Google Sheet:** test timeout để lại promise chạy nền, làm test sau (`keeps a saved key…`) đếm sai `fetchMock`. Cần một task riêng: dọn mock/await trong test bị timeout, hoặc rút ngắn chuỗi gõ.
- **API `home-layout-admin.test.ts`:** một lần worker crash `exit 3221226505` (khi chạy full, lần 3), đã chạy riêng đạt 12/12. Đây là lỗi worker đã biết, không liên quan Phase 2.
- **API teardown:** lần chạy 2 có `Errors 1 error` (`MongoClientClosedError` không xử lý, `mongodProcess didnt exit`). Khi đó 60/60 file và 514/514 test đạt, nhưng pnpm vẫn exit 1. Chưa đối chứng HEAD cho phần API.

## Đếm test

- API: 60 file. Trước khi thêm: 512. Sau khi thêm: 514.
- Web: 143 file. Trước khi thêm: 1039. Sau khi thêm: 1040.
- Shared: 307 (không đổi).

## Ghi chú

- Không commit. Không sửa implementation. Không đụng `server/.env`. Không dùng `git stash`.
- Báo cáo này do tester viết, không thay thế báo cáo triển khai.

## Câu hỏi mở

1. Có cần `getAdminSettings` chịu được doc thiếu `updatedAt` (B1) không, hay coi là dữ liệu không hợp lệ?
2. Có mở task riêng để sửa cô lập test Google Sheet không?
3. Đã đối chứng teardown lỗi MongoDB trên HEAD chưa? Chưa.
4. Có cần test HTML SSR của trang admin để khoá tiêu chí "key không có trong HTML" không?

**Status:** DONE_WITH_CONCERNS
**Summary:** Typecheck, lint, shared test đạt. API 514 test và web 1038/1040 đạt ở lần chạy cuối; các lỗi rớt là flake có sẵn (Google Sheet timeout tái hiện trên HEAD; worker crash và teardown MongoDB của API). Thêm 3 test (2 API, 1 web) cho range và dữ liệu cũ sai ở field không-AI; phát hiện B1 (GET 500 khi doc thiếu `updatedAt`, mức thấp).
**Concerns/Blockers:** B1 chưa đọc stack trace; báo cáo triển khai lỗi thời ở mục adminSettingsSchema; flake Google Sheet cần task riêng để sửa cô lập test; teardown MongoDB của API chưa đối chứng HEAD.
