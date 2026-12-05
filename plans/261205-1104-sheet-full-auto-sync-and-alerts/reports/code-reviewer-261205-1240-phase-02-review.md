# Review Phase 2 — lease, scheduler, lượt chạy, bước SP, đối chiếu cảnh báo

Ngày: 2026-12-05. Worktree `D:/MyProject/affliate-sheet-sync` (nhánh `feat/sheet-auto-sync`), thay đổi chưa commit.

## Phạm vi

- `apps/api/src/services/automation/{job-lease-service,sheet-automation-scheduler}.ts`
- `apps/api/src/services/sheet-sync/{sheet-sync-run-service,sheet-sync-steps,sheet-sync-product-step,sheet-sync-issues}.ts`
- `apps/api/src/services/alerts/ops-alert-service.ts`, `apps/api/src/server.ts`
- Test: `job-lease`, `ops-alert-reconcile`, `sheet-automation-scheduler`, `sheet-sync-run-product`, `helpers/sheet-sync-test-kit`
- Mọi file < 200 dòng (lớn nhất: `sheet-sync-run-service.ts` 132).

## Kiểm chứng

- `pnpm -r typecheck`: 5/5 Done (trước và sau khi sửa).
- `pnpm --filter @under30ss/api test`: chạy 2 lần, cả 2 lần đều dính flake Windows `Worker exited unexpectedly 3221226505` (lần 1 ở `settings-listing-fields.test.ts`, lần 2 ở `public-outfit-feed.test.ts`); lần 2: 64/65 file pass, 552 test pass. Chạy riêng 2 file bị flake: 15/15 pass. 4 file test Phase 2 chạy riêng: 25/25 pass (đã gồm test mới).

## Đánh giá chung

Chất lượng tốt. Lease nguyên tử đúng (upsert + `$or` → E11000 khi tranh chấp; Mongo không tự retry upsert vì filter có `$or`). Tab đọc hỏng không bao giờ đóng cảnh báo hay bị coi là xoá dòng (product import không xoá SP; header/cột thiếu → throw). Dry run không ghi dữ liệu, không đụng cảnh báo. `severityRank` + `searchText` luôn được `$set`. Scope cô lập nhờ fingerprint chứa scope + filter `scope` khi đóng. Log chỉ in `error.name`, không in key/ô.

## Critical

Không có.

## Major

1. **Lượt chạy kẹt `running` mãi khi tiến trình chết < 10 phút sau khi bắt đầu** — `sheet-automation-scheduler.ts:54` chỉ dọn run có `startedAt` cũ hơn TTL, và chỉ lúc khởi động. Docker `stop` mặc định chờ 10 s rồi SIGKILL (compose không đặt `stop_grace_period`), trong khi `stopSheetAutomation` chờ lượt đang chạy xong → deploy giữa lượt = run kẹt vĩnh viễn trong lịch sử. **Đã sửa** (xem dưới).
2. **API chưa đủ cho P5 (daily)** — `sheet-automation-scheduler.ts:34-42`: `jobs` chỉ chạy khi *sync đến hạn* và `autoSyncEnabled=true`. P5 yêu cầu daily chạy theo `dailyReportHour` độc lập ("sau bước sync *nếu* sync cũng đến hạn"). Với interval dài, daily bị trễ tới 1 interval; tắt auto sync thì daily không bao giờ chạy. Đề xuất P5: lấy lease mỗi tick khi có job, sync chỉ chạy khi `syncDue`, mỗi job tự kiểm đến hạn (vd. `AutomationJob` trả về sớm nếu chưa đến hạn). Cần chốt: tắt auto sync có tắt luôn daily không.
3. **API chưa đủ cho P6 (chạy tay 202 + `runId`)** — `withLease` (`job-lease-service.ts:41`) chỉ trả kết quả khi job xong; `runSheetSync` chỉ trả `runId` ở cuối. Route P6 cần: biết ngay lease có lấy được không (409) và có `runId` trước khi trả 202. Đề xuất P6 thêm: hook `onStarted(runId)` trong `SheetSyncRunDeps` (hoặc tách tạo run), và hàm lease kiểu "lấy lease rồi chạy nền, trả boolean". Lượt chạy tay chạy nền cũng nên được `stopSheetAutomation` chờ khi tắt máy (hiện chỉ chờ tick). `AutomationStatusDto.running` cần hàm đọc lease còn sống (chưa có, P6 tự thêm).

## Minor

1. `job-lease-service.ts:50` — `renew()` nuốt kết quả `false` (mất lease). Một bước > 10 phút làm mất lease mà job vẫn chạy tiếp → có thể chạy chồng với chủ lease mới. Một instance nên rủi ro thấp; nên cho `renew()` throw khi mất lease để lượt dừng ở bước kế.
2. Tắt máy: `server.ts:32` chờ lượt chạy xong không giới hạn; Docker giết sau 10 s. Nên đặt `stop_grace_period` cho service `api` trong compose prod, hoặc truyền tín hiệu dừng để lượt dừng sau bước hiện tại (quan trọng khi P5 kiểm link tuần tự).
3. `sheet-sync-issues.ts:22` — `issue.code as AlertType` ép kiểu không kiểm; code lạ → `group` undefined, cảnh báo không lọt chip nhóm nào. Nên đổi `SyncRunIssueDto.code` thành `AlertType` (contract P1) hoặc guard `code in ALERT_TYPE_GROUPS`.
4. `ops-alert-service.ts:30` — fingerprint theo `subject.key`; nhiều dòng lỗi cùng mã SP (vd. P1 trùng 3 lần) gộp thành 1 cảnh báo, chỉ giữ dòng cuối. Chấp nhận được (thêm số dòng sẽ làm cảnh báo đóng/mở lại khi chèn dòng), ghi nhận.
5. `sheet-sync-run-service.ts:19` trùng nguyên văn `NOT_CONFIGURED` trong `google-sheet-sync-service.ts:10` (DRY). Nên export một chỗ.
6. Log tick lỗi chỉ in `error.name` (`sheet-automation-scheduler.ts:62`) — an toàn nhưng khó điều tra lỗi Mongo trên prod; cân nhắc in thêm `code` của lỗi Mongo.

## Kiểm theo yêu cầu

| Hạng mục | Kết quả |
|---|---|
| Lease nguyên tử / E11000 | OK, có test 4 owner tranh nhau |
| Gia hạn lease khi chạy dài | Sau mỗi bước; mất lease không được báo (Minor 1) |
| Dọn run kẹt lúc khởi động (> 10 phút) | An toàn với 1 instance (không lượt nào của tiến trình khác còn sống lúc khởi động); thiếu trường hợp chết < 10 phút → đã sửa |
| Tick không chồng, không làm sập tiến trình | OK: cờ `inFlight` + lease; mọi promise đều có `.catch`; `timer.unref()` |
| Tắt máy sạch | Chờ lượt xong rồi đóng HTTP + Mongo; xem Minor 2 |
| Tab đọc hỏng không đóng cảnh báo / không coi là xoá | OK (test `unreadable tab`, `Google error keeps tab alerts`) |
| Reconcile: mở lại, `occurrences`, `severityRank`, `searchText`, scope | OK, có test |
| Dry run không đụng cảnh báo/dữ liệu | OK, có test |
| Không log key / nội dung ô | OK (lỗi không phải AppError chỉ log tên; test `cell secret`) |
| Bộ nhớ (2.9 GB) | Ổn: issues giữ trong RAM theo tab, run ghi tối đa 500 |
| Giá trị fix cứng | Chỉ hằng kỹ thuật (TTL 10', tick 60', chunk 500, 500 ký tự lý do) có ghi lý do; nghiệp vụ đọc từ settings mỗi tick |
| Comment | Ít, tiếng Anh, giải thích "vì sao" |

## Đã sửa trong worktree

1. `apps/api/src/services/automation/sheet-automation-scheduler.ts` — khi đã giữ lease, gọi `failStaleSyncRuns(clock(), clock())` trước khi chạy: mọi run `running` lúc này đều mồ côi (mọi lượt đều chạy dưới lease). Lưu ý cho P6: lượt chạy tay phải tạo run *sau* khi lấy lease.
2. `apps/api/src/services/sheet-sync/sheet-sync-run-service.ts` — cập nhật doc `failStaleSyncRuns` theo cách dùng mới; sửa thụt lề dòng `console.log` tóm tắt lượt (4 → 2 dấu cách).
3. `apps/api/test/sheet-automation-scheduler.test.ts` — thêm test "fails a run orphaned by a recent crash once it holds the lease".

## Câu hỏi còn mở

- Tắt `autoSyncEnabled` có tắt luôn báo cáo ngày (P5) không?
- Có muốn đặt `stop_grace_period` cho `api` trong compose prod (P9) không?
