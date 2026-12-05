# Phase 6 — API admin: cảnh báo, báo cáo, lượt chạy

## Context Links

- `apps/api/src/create-app.ts`, mẫu route: `apps/api/src/routes/admin-google-sheet-sync-routes.ts`, `admin-stats-routes.ts`
- Phân trang admin: env `ADMIN_PAGE_SIZE_DEFAULT`, `ADMIN_PAGE_SIZE_MAX` (`docs/code-standards.md` mục "Danh sách lọc")
- Contract P1: `ops-alert-contract.ts`, `daily-report-contract.ts`, `sheet-sync-run-contract.ts`

## Overview

- Priority: P1. Status: Hoàn thành (2026-12-05). Phụ thuộc: P5.
- Route admin (đã đăng nhập) để trang web render phía server: lọc/tìm/phân trang làm ở API.

## Key Insights

- Trang và badge nav đều server-render → API phải trả đúng 1 trang, đã lọc.
- "Chạy ngay" có thể dài (ảnh) → trả `202 { runId }` ngay, web làm mới trang theo trạng thái run.

## Requirements

| Route | Mô tả |
|---|---|
| `GET /api/admin/automation/status` | Bật/tắt, lượt sync/daily gần nhất (thời điểm, trạng thái, đếm), lượt kế tiếp dự kiến, có đang chạy không (`isAutomationRunning()`), `staleSync` (lượt OK cuối cũ hơn 3 × chu kỳ — hệ số guard kỹ thuật) |
| `POST /api/admin/automation/sync-runs` `{ apply }` | Gọi `startManualSheetSync({ apply }, { ctx })` (`services/automation/sheet-manual-sync.ts`): trả `{ runId }` (đã tạo bản ghi run) hoặc `null` → 409. Lease bận → 409 "Đang có lượt chạy"; chưa cấu hình Sheet → 409 như hiện tại; OK → 202 `{ runId }`, chạy nền |
| `POST /api/admin/automation/daily-runs` | Chạy lại việc hằng ngày cho hôm nay; 202 `{ runId }` (bản ghi run đã tạo); 409 khi bận |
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

- [x] Query + mapper cảnh báo
- [x] Counts
- [x] Status, runs, báo cáo ngày
- [x] Route chạy tay
- [x] Mount + test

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

## Quyết định khi làm (2026-12-05)

- Route: `GET automation/status`, `POST automation/sync-runs` (202 `{runId}`), `POST automation/daily-runs` (202 `{runId}` như sync-runs: `runDailyJob` có hook `onStarted`, API trả khi bản ghi run đã có, vẫn trong lease), `GET automation/sync-runs`, `GET automation/sync-runs/:id?tab&severity`, `GET alerts`, `GET alerts/counts`, `GET daily-reports`. Chạy tay: chưa cấu hình Sheet / lease bận / server đang dừng → 409.
- `href` cảnh báo là đường dẫn admin web (đã đối chiếu `ADMIN_PATHS.*Edit`, trang sửa nhận `_id`): SP theo `code` → `/admin/products/<id>`; outfit theo `_id` hoặc dòng Sheet `#N` / `#N/<mã SP>` (ưu tiên outfit có `sheet:outfit:N`, rồi mới tới `number`) → `/admin/outfits/<id>`; BST theo `_id` hoặc mã `sheet:collection:<code>` → `/admin/collections/<id>`; bản ghi không còn (kể cả `_id` đã xoá) thì không có `href`.
- `staleSync`: lượt `ok` hoặc `partial` (chỉ bỏ qua vài dòng) cuối cùng cũ hơn 3 × chu kỳ; chưa từng có lượt ghi được mà lượt `apply` đầu tiên đã quá 3 × chu kỳ cũng tính là cũ.
- Link Sheet (đã chốt 2026-12-05): mỗi lượt sync đọc `gid` các tab một lần (`readTabIds`, `GET …/spreadsheets/{id}?fields=sheets.properties(sheetId,title)`, cùng API key trong header). Lỗi bước này không làm hỏng lượt chạy, chỉ là không có link. Lưu `sheetLinks: { spreadsheetId, tabs: [{ tab, gid }] }` trên run. `AutomationStatusDto.sheetLinks` (`editUrl` + `tabs`, chỉ khi khớp Sheet đang cấu hình); `AdminAlertDto.sheetRowHref` = `…/edit#gid=<gid>&range=A<row>` cho cảnh báo dòng Sheet. Hàm dùng chung: `sheetEditUrl`, `sheetTabHref`.
- `countOpenAlerts` chỉ còn một bản (`ops-alert-query-service`), job ngày dùng `.open`.
- Index partial `{ startedAt: 1 }` với điều kiện `status: 'running'` cho `failStaleSyncRuns`; `SheetSyncRunModel.createIndexes()` đã nằm trong `ensureContentIndexes`.
- Kiểu response dùng chung ở shared: `AdminAlertListResponse`, `SyncRunListResponse`, `StartedRunResponse`, `syncRunDetailQuerySchema` (P8 parse `searchParams` bằng schema này).
- `lastSync` của status gồm cả lượt chạy thử (để Settings xem trước `statusValues` khi chưa bật tự động); `nextSyncAt`/`staleSync` chỉ tính lượt `apply` (stale = lượt `ok` cuối cũ hơn 3 × chu kỳ). `nextSyncAt` không bao giờ nằm trong quá khứ.
- `SHEET_SYNC_MAX_WORDS` export từ shared, web dùng lại (đã bỏ bản trùng; test chạm trần vẫn so với schema).
- Tick scheduler trả `'disabled'` chỉ khi cả sync lẫn báo cáo ngày đều tắt; còn lại `'not-due'`. API_PATHS thêm đường dẫn mới.

## Next Steps

P8 dựng trang; P9 test e2e.
