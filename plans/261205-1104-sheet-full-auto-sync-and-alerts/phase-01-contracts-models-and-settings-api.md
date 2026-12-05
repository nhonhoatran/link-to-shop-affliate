# Phase 1 — Contract, model, settings API

## Context Links

- Mẫu settings Mixed + parse lại mỗi lần đọc: `settings.ai` (plan `261205-0957-server-codex-ai-features` phase 2, `apps/api/src/services/ai/ai-settings-service.ts`)
- `packages/shared/src/google-sheet-settings-schema.ts`, `settings-schemas.ts`, `slugify-vietnamese.ts` (`foldVietnamese`), `index.ts`
- `apps/api/src/models/{settings,outfit,collection}-model.ts`, `services/google-sheets/google-sheet-settings-service.ts`, `services/settings-service.ts`
- `docs/code-standards.md` mục "Cấu hình, không fix cứng", "Hợp đồng dùng chung"

## Overview

- Priority: P1. Status: Hoàn thành (2026-12-05). Phụ thuộc: phase 2 của plan AI đã commit (cùng sửa settings hub).
- Đóng băng mọi contract + schema Mongo của tính năng ở một phase, toàn bộ là trường optional/thêm mới → repo luôn xanh, các phase sau chỉ đọc.

## Key Insights

- `importReference` là danh tính phiên desktop (`import-content-service.ts:54-88`) → cần trường riêng `sheetSource`.
- `ImageRef` chỉ có key/width/height, không có URL nguồn → URL nguồn + key sinh ra lưu trong `sheetSource`.
- Settings có sẵn khuôn `googleSheet` (subdoc typed) và `ai` (Mixed + zod). `sheetSync` theo khuôn `ai` để thêm trường sau này không cần đổi schema Mongo.
- Membership BST đã ghi `timestamps: false` (`collection-membership-service.ts:23-24`).

## Requirements

Chức năng:
- `googleSheet` thêm `outfitRange` ("1. outfit"), `collectionRange` ("3. collection"), `collectionOutfitRange` ("4. collection_outfit"); giữ `productRange`, `mappingRange`.
- `sheetSync` (mọi giá trị là **mặc định**, sửa trên Settings, có validate):

| Trường | Mặc định | Ràng buộc |
|---|---|---|
| `autoSyncEnabled` | false | bool |
| `syncIntervalMinutes` | 30 | 5–1440 |
| `publishStatusWords` | ["Đã đăng"] | 1–10 mục, mỗi mục 1–60 ký tự, không trùng sau khi chuẩn hoá |
| `removedRowAction` | `draft` | `draft` \| `keep` |
| `maxUnpublishPerRun` | 3 | 0–100 |
| `maxImageFetchesPerRun` | 20 | 1–100 |
| `dailyReportHour` | 7 | 0–23 (múi giờ `ADMIN_TIME_ZONE`) |
| `healthCheckEnabled` | true | bool |
| `healthCheckDelayMs` | 1500 | 200–10000 |
| `deadAfterFailedDays` | 2 | 1–7 |
| `lowStockThreshold` | 10 | 0–1.000.000 |
| `virtualStockThreshold` | 1.000.000 | 1.000–1.000.000.000 |
| `virtualStockKeywords` | ["số ảo"] | 0–10 mục, không trùng sau khi chuẩn hoá; khớp theo từ/cụm nguyên (`noteMarksVirtualStock`) |
| `priceChangeAlertPercent` | 10 | 1–100 |
| `snapshotRetentionDays` | 180 | 7–730 |
| `resolvedAlertRetentionDays` | 90 | 7–365 |
| `syncRunRetentionDays` | 30 | 1–365 |

- Hàm shared `normalizeStatusWord`, `isPublishStatus(value, words)`.
- DTO/enum: lượt chạy (`SyncRunDto`, `SyncRunTrigger` = schedule\|manual, `SyncRunKind` = sync\|daily, `status` = running\|ok\|partial\|failed\|dry-run), cảnh báo (`AlertType`, `AlertSeverity` = critical\|warning\|info, `AlertGroup` = sheet-data\|link-image\|price-sales\|stock, `AdminAlertDto`, `alertListQuerySchema` {group?, severity?, state = open\|resolved, q?, page}), `AlertCountsDto`, `DailyReportDto`, `AutomationStatusDto`, `runSheetSyncRequestSchema` {apply: boolean}.
- DTO admin outfit/BST thêm `sheetKey?: string` (để editor hiện banner "đồng bộ từ Sheet").

Phi chức năng: không đổi hành vi hiện có; file < 200 dòng; comment tiếng Anh, tối thiểu.

Bổ sung sau review (2026-12-05):
- `ops_alerts.severityRank` (0 critical, 1 warning, 2 info; `alertSeverityRank`) + index `{resolvedAt, severityRank, lastSeenAt:-1}`; `ops_alerts.searchText` (`select:false`) do writer P2 ghi bằng `buildAlertSearchText` (shared).
- `noteMarksVirtualStock(note, keywords)` (shared): bỏ dấu, khớp từ/cụm nguyên theo ranh giới từ.
- `DailyReportTotalsDto.unverifiedLinks`; `collection.sheetSource.pagePath`; `syncRunListQuerySchema` {kind?, page, size?}.
- `sheetKey` không còn gắn trong `toOutfit`: `toAdminOutfitDto(outfit, resolveUrl, sheetKey?)`, route admin gọi `findOutfitSheetKey`; BST truyền qua record như cũ.
- Không thêm retention cho `daily_reports` (1 doc/ngày, YAGNI). Form settings web phải gửi đủ 5 tên tab (xem P7).

## Architecture

Mongo mới / thêm:
```
outfit.sheetSource?   { key, lastSeenAt, missingSince?, modelImage?: {url, key}, items: [{productCode, itemId, imageUrl?, imageKey?}] }
collection.sheetSource? { key, lastSeenAt, missingSince?, cover?: {outfitKey, imageKey}, memberOutfitIds: ObjectId[] }
job_leases            { _id: 'sheet-automation', owner, leaseUntil }
sheet_sync_runs       { kind, trigger, apply, status, startedAt, finishedAt?, tabs: {<tab>: {read, create, update, unchanged, skip, error}},
                        issues: [{tab, row, key, code, severity, message}] (cắt 500), statusValues: [{tab, value, count, published}],
                        images: {fetched, pending}, error? }   index {kind, startedAt:-1}
ops_alerts            { fingerprint (unique), type, group, severity, scope, subject: {kind, key, label, tab?, row?}, message, hint?,
                        details?, firstSeenAt, lastSeenAt, resolvedAt?, occurrences }  index {resolvedAt, severity, lastSeenAt:-1}, {group, resolvedAt}
product_snapshots     { date 'YYYY-MM-DD', code, price?, soldCount?, stock?, stockVirtual, commissionValue?, commissionUnit? } unique {date, code}
daily_reports         { date (unique), comparedTo?, generatedAt, totals, rows[] }
link_health           { _id: urlHash, url, kind: affiliate|product-image|model-image, consecutiveFailedDays, lastStatus, lastHttpStatus?, lastCheckedAt }
```
Index `outfit`: unique partial `{ 'sheetSource.key': 1 }`; tương tự `collection`. Retention làm bằng `deleteMany` theo setting (TTL index không đổi được từ UI).

Settings: `PUT /api/admin/settings` nhận `sheetSync` optional (thiếu = giữ nguyên, như `ai`) và `googleSheet` 3 tab mới; `GET` trả `sheetSync` đã gộp mặc định.

## Related Code Files

Tạo: `packages/shared/src/{sheet-sync-settings-schema,sheet-status-words,sheet-sync-run-contract,ops-alert-contract,daily-report-contract}.ts` + test `sheet-status-words.test.ts`, `sheet-sync-settings-schema.test.ts`; `apps/api/src/models/{job-lease,sheet-sync-run,ops-alert,product-snapshot,daily-report,link-health}-model.ts`, `apps/api/src/models/sheet-source-schema.ts`; `apps/api/src/services/sheet-sync/sheet-sync-settings-service.ts`; `apps/api/test/fixtures/real-sheet-sample.ts` (5 tab rút gọn từ Sheet thật, P01–P05, #14, #15, C01); `apps/api/test/sheet-sync-settings.test.ts`.

Sửa: `packages/shared/src/{index,settings-schemas,google-sheet-settings-schema,api-contract,collection-contract}.ts`; `apps/api/src/models/{settings,outfit,collection}-model.ts`; `apps/api/src/services/{settings-service,outfit-mapper,collection-mapper}.ts`; `services/google-sheets/google-sheet-settings-service.ts`.

## Implementation Steps

1. Shared: schema settings + mặc định + `resolveSheetSyncSettings(raw)` (giá trị hỏng → mặc định, không ném).
2. `sheet-status-words.ts`: `foldVietnamese` → lowercase → gộp khoảng trắng → trim; so bằng tuyệt đối. Test: "Chưa làm HTML, chưa đăng" ≠ "Đã đăng"; "  ĐÃ ĐĂNG " = "Đã đăng".
3. Contract lượt chạy, cảnh báo, báo cáo ngày, trạng thái tự động; export qua `index.ts`.
4. Model mới + `sheet-source-schema.ts` (subdoc dùng chung outfit/BST); thêm index.
5. `sheet-sync-settings-service.ts`: `loadSheetSyncSettings()`, `toAdminSheetSync()`, `toSheetSyncUpdate()`; nối vào `settings-service.ts`; mở rộng `google-sheet-settings-service.ts` 3 tab.
6. Mapper admin thêm `sheetKey`; mapper public không đổi (test chứng minh `sheetSource` không lộ ra public).
7. Fixture Sheet thật (giữ công thức `=IMAGE(...)`, link Drive, "#14", "50.3%").
8. `pnpm -r typecheck` + test.

## Todo List

- [x] Schema settings + mặc định + test
- [x] Chuẩn hoá chữ trạng thái + test
- [x] Contract run/alert/report/status
- [x] Model + index + sheet-source subdoc
- [x] Nối settings API + 3 tab mới
- [x] `sheetKey` trong DTO admin, public không lộ
- [x] Fixture Sheet thật

## Success Criteria

- `GET /api/admin/settings` trả `sheetSync` đủ mặc định khi DB trống; `PUT` giá trị ngoài khoảng → 400 với key lỗi `sheetSync.<field>`.
- `PUT` không gửi `sheetSync` → dữ liệu cũ giữ nguyên (test).
- Public DTO outfit/BST không có `sheetSource` (test).
- Toàn bộ test hiện có xanh.

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Đụng file settings mà plan AI đang sửa dở | Cao × Trung bình | Chỉ bắt đầu sau commit phase 2 plan AI |
| Đổi contract sau khi phase sau đã code | Trung bình × Trung bình | Phase sau chỉ đọc; đổi → quay lại P1 có review |

Rollback: revert commit; trường mới đều optional, dữ liệu cũ không bị ảnh hưởng.

## Security Considerations

- Settings chỉ admin đăng nhập sửa được (route sẵn có). Không thêm secret mới; API key Sheet vẫn write-only.
- `sheetSource` (URL Drive nguồn) chỉ ở DTO admin.

## Next Steps

P2 (lease + run), P7 (UI settings) mở khoá.
