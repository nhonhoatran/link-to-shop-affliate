# Phase 6 — API admin: cảnh báo, báo cáo, lượt chạy

## Context Links

- `apps/api/src/create-app.ts`, mẫu route: `apps/api/src/routes/admin-google-sheet-sync-routes.ts`, `admin-stats-routes.ts`
- Phân trang admin: env `ADMIN_PAGE_SIZE_DEFAULT`, `ADMIN_PAGE_SIZE_MAX` (`docs/code-standards.md` mục "Danh sách lọc")
- Contract P1: `ops-alert-contract.ts`, `daily-report-contract.ts`, `sheet-sync-run-contract.ts`

## Overview

- Priority: P1. Status: Pending. Phụ thuộc: P5.
- Route admin (đã đăng nhập) để trang web render phía server: lọc/tìm/phân trang làm ở API.

## Key Insights

- Trang và badge nav đều server-render → API phải trả đúng 1 trang, đã lọc.
- "Chạy ngay" có thể dài (ảnh) → trả `202 { runId }` ngay, web làm mới trang theo trạng thái run.

## Requirements

| Route | Mô tả |
|---|---|
| `GET /api/admin/automation/status` | Bật/tắt, lượt sync/daily gần nhất (thời điểm, trạng thái, đếm), lượt kế tiếp dự kiến, có đang chạy không (`isAutomationRunning()`), `staleSync` (lượt OK cuối cũ hơn 3 × chu kỳ — hệ số guard kỹ thuật) |
| `POST /api/admin/automation/sync-runs` `{ apply }` | Gọi `startManualSheetSync({ apply }, { ctx })` (`services/automation/sheet-manual-sync.ts`): trả `{ runId }` (đã tạo bản ghi run) hoặc `null` → 409. Lease bận → 409 "Đang có lượt chạy"; chưa cấu hình Sheet → 409 như hiện tại; OK → 202 `{ runId }`, chạy nền |
| `POST /api/admin/automation/daily-runs` | Chạy lại việc hằng ngày cho hôm nay; 409 khi bận |
| `GET /api/admin/automation/sync-runs?kind&page&size` | Danh sách lượt chạy, mới nhất trước, không kèm issues |
| `GET /api/admin/automation/sync-runs/:id` | Chi tiết + issues (lọc `?tab&severity`) |
| `GET /api/admin/alerts?group&severity&state&q&page&size` | `state` mặc định `open`; `q` khớp `subject.key`/`subject.label` (bỏ dấu, regex đã escape); sắp xếp mức (critical trước) rồi `lastSeenAt` giảm dần; mỗi mục có link admin đích (SP/outfit/BST) |
| `GET /api/admin/alerts/counts` | `{ open: { critical, warning, info }, byGroup }` cho badge và chip lọc |
| `GET /api/admin/daily-reports?date=YYYY-MM-DD&sort` | Báo cáo ngày (mặc định mới nhất) + `prevDate`/`nextDate`; `sort` = soldDelta\|priceChange\|code |

## Architecture

```
web Server Component ─fetch(cookie)─▶ /api/admin/alerts?… ─▶ ops-alert-query-service (Mongo filter + skip/limit) ─▶ DTO
web client island "Chạy ngay" ─POST─▶ /automation/sync-runs ─▶ tryAcquireLease → runSheetSync (không await) → 202
```

## Related Code Files

Tạo: `apps/api/src/routes/{admin-automation-routes,admin-alerts-routes}.ts`; `apps/api/src/services/alerts/{ops-alert-query-service,ops-alert-mapper}.ts`; `apps/api/src/services/automation/automation-status-service.ts`; `apps/api/src/services/daily/daily-report-query-service.ts`; test `apps/api/test/{admin-alerts-routes,admin-automation-routes}.test.ts`.

Sửa: `apps/api/src/create-app.ts` (mount 2 router dưới `/api/admin`, sau middleware xác thực admin).

## Implementation Steps

1. Query service cảnh báo: zod parse query → filter → đếm + trang; mapper sinh link admin.
2. Counts (2 aggregate nhỏ, có index `resolvedAt, severity`).
3. Status + danh sách/chi tiết run + báo cáo ngày.
4. Route chạy tay (202/409), chạy nền có bắt lỗi (không làm sập tiến trình).
5. Mount + test supertest: 401 khi chưa đăng nhập, lọc đúng, phân trang, 409 khi lease bận.

## Todo List

- [ ] Query + mapper cảnh báo
- [ ] Counts
- [ ] Status, runs, báo cáo ngày
- [ ] Route chạy tay
- [ ] Mount + test

## Success Criteria

- Mọi route trả 401 khi chưa đăng nhập (test).
- `size` vượt `ADMIN_PAGE_SIZE_MAX` → bị kẹp; `q` có ký tự regex không làm lỗi (test).
- Hai `POST sync-runs` liên tiếp → 202 rồi 409 (test).

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Lỗi trong lượt chạy nền làm crash api | Thấp × Cao | `.catch` ghi run `failed`; test |
| Xung đột `create-app.ts` với plan AI | Trung bình × Thấp | Không chạy song song; sửa trên bản đã commit |

Rollback: revert commit (chỉ thêm route).

## Security Considerations

- Mount trong router `admin` sau `requireAdmin`; POST đi qua `createOriginCheck` toàn cục (`create-app.ts:42-49`). Đường dẫn khai báo trong `API_PATHS` (P1).
- Escape regex cho `q`; không trả `sheetSource` URL ngoài phạm vi admin.
- Từ review P5 (2026-12-05): `AutomationStatusDto` thêm `dailyReportEnabled` (để P8 hiện "báo cáo ngày đang tắt"); tick scheduler đang trả `'disabled'` khi `autoSyncEnabled=false` dù job ngày bật — sửa nhãn kết quả cho đúng (vd tách sync/daily). `POST …/daily-runs` gọi `runDailyJob(ctx, { trigger: 'manual', … })` **trong lease `sheet-automation`** (như nút sync tay), chạy được cả khi `dailyReportEnabled` tắt.

## Next Steps

P8 dựng trang; P9 test e2e.
