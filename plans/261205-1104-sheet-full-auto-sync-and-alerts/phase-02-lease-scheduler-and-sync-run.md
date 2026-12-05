# Phase 2 — Lease, scheduler, bản ghi lượt chạy, tab SP

## Context Links

- `apps/api/src/server.ts` (khởi động/dừng), `apps/api/src/services/google-sheets/{google-sheet-sync-service,google-sheets-client}.ts`
- `apps/api/src/services/sheet-import/product-sheet-import-service.ts` (dùng lại nguyên vẹn cho tab SP)
- Mẫu lease: `apps/api/src/models/import-operation-model.ts` (`leaseOwner`, `leaseUntil`)
- Contract P1: `sheet-sync-run-contract.ts`, `ops-alert-contract.ts`

## Overview

- Priority: P1. Status: Hoàn thành (2026-12-05). Phụ thuộc: P1.
- Dựng khung chạy tự động: lease, scheduler, orchestrator 1 lượt, bản ghi lượt chạy, đối chiếu cảnh báo theo scope. Lượt chạy của phase này mới có bước tab SP; P3/P4 gắn thêm bước.

## Key Insights

- Chỉ có 1 instance api (compose) nhưng vẫn cần lease: khởi động lại giữa lượt, hoặc script tay chạy cùng lúc.
- `readRange` gọi 2 request (FORMATTED + FORMULA) mỗi tab → 10 request/lượt; 30 phút/lượt ≈ 480 request/ngày. Hạn mức Sheets API chưa tra số chính xác — kiểm lại trên trang quota Google Cloud khi bật thật.
- Đọc lỗi một tab không được coi là "mọi dòng đã bị xoá".

## Requirements

- `job-lease-service.ts`: `acquireLease(name, ttlMs)`, `renewLease`, `releaseLease`. Lấy nguyên tử bằng `findOneAndUpdate({_id, $or:[{leaseUntil:{$lt:now}}, {owner:me}]}, upsert)`; E11000 khi tranh chấp = không lấy được. TTL kỹ thuật 10 phút, gia hạn sau mỗi bước.
- `sheet-automation-scheduler.ts`: `startSheetAutomation(ctx)` / `stopSheetAutomation()`; tick 60 s (guard kỹ thuật, ghi lý do trong code); mỗi tick đọc settings; `autoSyncEnabled=false` → bỏ qua; đến hạn khi `now − startedAt lượt sync gần nhất ≥ syncIntervalMinutes`. Có chỗ gắn bước hằng ngày (P5 thêm).
- `sheet-sync-run-service.ts`: `runSheetSync({ trigger, apply })` → tạo run `running` → các bước theo thứ tự → `ok` (không lỗi dòng) / `partial` (có issue lỗi) / `failed` (lỗi đọc/Google/chưa cấu hình) / `dry-run`. Lỗi một bước không chặn bước độc lập sau (vd. tab BST vẫn chạy khi một outfit lỗi), nhưng bước phụ thuộc tab đọc hỏng thì bỏ qua.
- `sheet-sync-steps.ts`: danh sách bước `[{ tab, run(ctx, state) }]`; P2 có bước `product` gọi `importProductSheet(rows, apply, revalidate)` rồi đổi `SheetImportRowResult` → issue (`error` → warning/critical theo loại, `skip` → info).
- `ops-alert-service.ts` (lõi): `reconcileAlerts(scope, candidates, now)` → upsert theo `fingerprint` (mở lại nếu đã đóng, tăng `occurrences`, cập nhật `lastSeenAt`), đóng (`resolvedAt`) cảnh báo đang mở của scope mà không còn trong `candidates`. Scope tab đọc hỏng → không gọi reconcile cho scope đó.
- Cảnh báo hệ thống scope `sheet:run`: lượt `failed` → critical "Đồng bộ Sheet thất bại: <lý do dễ hiểu>"; lượt sau thành công tự đóng.
- Script `sync-sheet-products.ts` giữ nguyên hành vi (chỉ tab SP) để không phá cron cũ; tài liệu P9 khuyên gỡ cron vì scheduler đã làm.

## Architecture

```
server.ts ─start─▶ scheduler.tick (60s)
  └─ acquireLease('sheet-automation') ─ fail → return
     ├─ settings = loadSheetSyncSettings()
     ├─ sync due? → runSheetSync({trigger:'schedule', apply:true})
     │     run.create(running) → for step of STEPS: read tab → step.run → renewLease → run.update(tab summary, issues)
     │     → revalidate batch → run.finish(status) → reconcileAlerts('sheet:<tab>', issuesToCandidates) cho tab đọc OK
     ├─ (P5) daily due? → runDailyJob()
     └─ releaseLease
```
Chạy tay (P6): `POST` → thử lease → 409 nếu đang chạy → chạy nền, trả `runId`.

## Related Code Files

Tạo: `apps/api/src/services/automation/{job-lease-service,sheet-automation-scheduler}.ts`; `apps/api/src/services/sheet-sync/{sheet-sync-run-service,sheet-sync-steps,sheet-sync-issues,sheet-sync-product-step}.ts`; `apps/api/src/services/alerts/ops-alert-service.ts`; test `apps/api/test/{job-lease,sheet-sync-run-product,ops-alert-reconcile,sheet-automation-scheduler}.test.ts`.

Sửa: `apps/api/src/server.ts` (start sau `connectMongo`, stop khi SIGTERM/SIGINT).

## Implementation Steps

1. Lease service + test tranh chấp (2 owner cùng lấy, chỉ 1 thắng; hết hạn thì owner khác lấy được).
2. Alert reconcile + test (mở, giữ, đóng, mở lại, scope khác không bị đụng).
3. Run service + step product + chuyển issue; test với fixture P1 và Google client giả (`io.fetch`).
4. Scheduler với đồng hồ tiêm vào (`now()`), test: tắt → không chạy; đến hạn → chạy 1 lần; lease bận → bỏ qua.
5. Nối `server.ts`; log 1 dòng tóm tắt mỗi lượt (không log API key, không log nội dung ô).

## Todo List

- [x] Lease + test
- [x] Reconcile cảnh báo + test
- [x] Run service + bước SP + test
- [x] Scheduler + test
- [x] Nối server.ts

## Success Criteria

- Hai lượt đồng thời (scheduler + tay) → chỉ 1 chạy, lượt kia 409/bỏ qua (test).
- Đổi `syncIntervalMinutes` trên Settings → tick kế tiếp dùng giá trị mới, không restart (test).
- Lượt Google lỗi → run `failed` + 1 cảnh báo critical; lượt sau OK → cảnh báo có `resolvedAt` (test).

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| api chết giữa lượt → run kẹt `running` | Trung bình × Thấp | Khi khởi động: run `running` quá TTL lease → `failed` "bị ngắt" |
| Tick chồng tick | Thấp × Trung bình | Cờ `busy` trong tiến trình + lease |
| Xung đột `server.ts` với plan AI P4 | Trung bình × Thấp | Không chạy song song; sửa trên bản đã commit |

Rollback: tắt `autoSyncEnabled` (tức thì); hoặc revert commit — model/collection mới bỏ lại vô hại.

## Security Considerations

- Không thêm route ở phase này. Log không chứa key/ô dữ liệu.
- Host gọi ra vẫn cố định `sheets.googleapis.com` (client sẵn có).

## Next Steps

P3 gắn bước outfit + outfit_product.

## Bổ sung sau review (2026-12-05)

- Scheduler: mỗi tick lấy lease một lần nếu có việc đến hạn (sync đến hạn **và** `autoSyncEnabled`, hoặc job nào đó `isDue`); chạy sync trước (nếu đến hạn) rồi từng job đến hạn. Job daily không phụ thuộc `autoSyncEnabled`. Hook: `AutomationJob { name, isDue(settings, now), run(ctx, renew) }`, truyền vào `startSheetAutomation(ctx, jobs)`.
- Chạy tay (P6): `startManualSheetSync({ apply }, { ctx })` lấy lease ngay, trả `{ runId }` sau khi bản ghi run được tạo, hoặc `null` khi bận; việc chạy nền, nhả lease khi xong, được theo dõi để shutdown chờ. `isAutomationRunning()` đọc lease cho `AutomationStatusDto.running`. `runSheetSync` có `onStarted(runId)`.
- `renew()` ném `LeaseLostError` (con của `RunAbortedError`) khi mất lease; run kết thúc `failed`, không ghi tiếp, không mở/đóng cảnh báo.
- Dừng êm: `stopSheetAutomation()` đặt cờ dừng, `renew()` ném `ServerStoppingError` ở bước kế → run `failed` "dừng do khởi động lại server", nhả lease. Chờ tối đa `SHUTDOWN_WAIT_MS` (45 s) < `stop_grace_period` 60 s (yêu cầu ở P9).
- `SyncRunIssueDto.code` kiểu `AlertType` (shared); `NOT_CONFIGURED_MESSAGE` export từ `google-sheet-sync-service.ts`; log lỗi tick kèm `code` của Mongo (không kèm message).
- Run `running` mồ côi được đánh `failed` mỗi khi giữ lease (tick hoặc chạy tay), ngoài lần dọn khi khởi động.
