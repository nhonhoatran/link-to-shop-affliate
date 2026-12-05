# Review Phase 5 — snapshot, báo cáo ngày, cảnh báo giá/tồn, kiểm link/ảnh, dọn dữ liệu (worktree `feat/sheet-auto-sync`, HEAD 4d244c2, chưa commit)

Điểm: **8.5/10** sau khi sửa (trước khi sửa: 7.5/10). Status: DONE_WITH_CONCERNS.

## Phạm vi

- Mới: `apps/api/src/services/url-probe-service.ts`, `apps/api/src/services/daily/*` (12 file + `virtual-stock.test.ts`), test `apps/api/test/{daily-report,stock-price-alerts,link-image-health,retention-cleanup,daily-job-schedule}.test.ts`.
- Sửa: `outfit-link-check-service.ts` (import probe), `server.ts` (1 dòng + 1 import — tối thiểu).
- Kiểm chứng: `pnpm --filter @under30ss/shared build` OK; `pnpm -r typecheck` OK (5/5). `apps/api` `npx vitest run`: 80/82 file pass, 2 file rớt do worker 3221226505 (`desktop-import-http`, `sheet-outfit-image-retry`) → chạy riêng 1/1 và 5/5 pass. `packages/shared` 23/23 file (350 test). `apps/web` 145/145 file (1076 test).

## Đã sửa / thêm trong worktree

| # | Mức | Vấn đề | Sửa |
|---|---|---|---|
| F1 | Quyết định chủ repo | Job ngày tự chạy ngay khi deploy, không có công tắc. | Setting `dailyReportEnabled` (boolean, mặc định `false`) trong `packages/shared/src/sheet-sync-settings-schema.ts` (+ default + test). `daily-schedule.ts` `isDailyJobDue` trả `false` khi tắt, độc lập `autoSyncEnabled`; `runDailyJob` chạy tay vẫn được. Web: công tắc "Bật báo cáo & cảnh báo hằng ngày" đầu panel Báo cáo hằng ngày (`settings-automation-daily-fields.tsx`, cùng kiểu `SettingsCheckboxField` của `autoSyncEnabled`), form state `settings-automation-form-state.ts`; test web "turns the daily report on from its panel…", test API "never runs on its own while the daily report is turned off". |
| F2 | Major | **Dội request mỗi phút**: báo cáo lưu cuối cùng và `isDue` chỉ xét "chưa có báo cáo hôm nay". Một bước lỗi không phải abort (snapshot/lập báo cáo/lưu báo cáo, vd lỗi Mongo tạm, BSON quá lớn) → lượt kết thúc `partial` không có báo cáo → mỗi tick 60 s chạy lại cả job, gồm ~60 request kiểm link tới TikTok/Shopee (dễ bị chặn IP), và tạo thêm 1 run/phút (~1.000 run/ngày). | `daily-schedule.ts` `scheduledRunEndedToday`: lượt `trigger: 'schedule'` mới nhất bắt đầu hôm nay (theo `ADMIN_TIME_ZONE`) đã kết thúc khác `failed`/`running` → không đến hạn nữa trong ngày; chờ ngày sau hoặc chạy tay. Lượt `failed` (bị ngắt / process chết) vẫn làm lại như spec. Query dùng index `{kind, startedAt}` sẵn có. Test "does not retry a scheduled run that ended partial today, but does retry an aborted one or yesterday's". |
| F3 | Minor | Đếm ngày lỗi dựa vào `previous.lastStatus === 'error'` cùng ngày → chạy lại trong ngày theo chuỗi error → unverified (429/timeout) → error đếm **2 ngày** trong 1 ngày lịch, có thể báo chết sớm. | `link-health-model.ts` thêm `lastFailedAt?`; `link-health-state.ts` `nextHealthState` đếm theo ngày của `lastFailedAt` (ok → bỏ, unverified → giữ), `saveHealthState` `$unset` trường vắng. Test "still counts the day once when a blocked probe falls between two errors that day". |
| F4 | Minor | `daily-job-schedule.test.ts` bị nhân đôi: dòng 126–192 lặp lại 59–124 (5 test chạy 2 lần, describe `runDailyJob` thứ 2 chứa test lịch). | Xoá phần lặp; file 148 dòng. |
| D1 | Docs | Câu hỏi mở #7 đã chốt; rollout cần bật công tắc mới. | `phase-08`: nhãn "hoa hồng tiềm năng (ước tính theo số bán toàn shop)"; `plan.md` #7 ghi đã chốt; `phase-09` bước 6 (e2) bật `dailyReportEnabled`; `phase-05` thêm mục "Sau review". |

## Đối chiếu trọng tâm review

- **SSRF (url-probe)**: OK. Cả `checkLink` lẫn `probeImageUrl` đi qua `guardedGet` (chung với `fetchRemoteImage`): chỉ https, cổng 443, không credentials, chặn IP nội bộ ngay trong `lookup` của socket (không có cửa sổ DNS rebinding), mỗi hop redirect được kiểm lại, tối đa 5 redirect, 1 timeout 8 s cho cả chuỗi. Ảnh: `response.destroy()` ngay sau khi đọc status + content-type — không tải body. Link: đọc tối đa 64 KB rồi bỏ.
- **TikTok chặn bot**: 403/429/timeout → `unverified`, ảnh 200 `text/*` → `unverified`; `unverified` không cộng không reset; `isDead` đòi `lastStatus === 'error'`. Test "never calls a blocked link dead" (4 ngày 403/429). Xem mối lo C1.
- **Ngày lỗi theo `ADMIN_TIME_ZONE`, chạy lại cùng ngày**: đúng sau F3. Snapshot upsert `{date, code}`, báo cáo `replaceOne` theo `date`, cảnh báo theo fingerprint → chạy lại không nhân đôi (test idempotent).
- **Tồn kho ảo**: `isVirtualStock` dùng `noteMarksVirtualStock` của shared + ngưỡng `virtualStockThreshold`; `stockLevel` → `unknown` → không cảnh báo, không đếm hết/sắp hết.
- **% đổi giá**: giá trước thiếu hoặc 0 → không có `priceChangePercent` → không cảnh báo, không đếm tăng/giảm. `priceChangeAlertPercent` min 1 nên 0% không bao giờ cảnh báo.
- **Đơn vị hoa hồng**: `percent` lưu dạng 10 (= 10%) → `gained × price × value / 100`; `vnd` → `gained × value`; số không đơn vị (`unverified` ở parser) → không có `commissionUnit` → không tính. Chỉ phần tăng của "đã bán" được tính.
- **Mức/scope/details**: khớp spec (stock: hết + outfit đã đăng → critical, khác → warning; sắp hết → warning/info; giá → info; link affiliate → critical/warning; ảnh mẫu Drive → warning; ảnh SP → info). Không URL nào vào cảnh báo (test kiểm `shop.test` không có trong alert).
- **Reconcile**: `daily:price/stock` chỉ chạy khi có báo cáo; `daily:links` chỉ chạy khi vòng kiểm chạy hết (lỗi giữa chừng hoặc abort → ném ra trước `reconcileLinkAlerts`); `healthCheckEnabled=false` → không đụng scope links, không prune `link_health`. Test "leaves existing alerts untouched when the check is aborted".
- **Retention**: cảnh báo chỉ xoá khi `resolvedAt < cutoff` (open = null không khớp `$lt`); run `status != 'running'`; prune `link_health` chỉ sau lượt kiểm chạy đủ.
- **RAM 2,9 GB**: snapshot dùng cursor + bulkWrite 500; báo cáo cursor batch 500; kiểm link tuần tự. Dòng báo cáo vẫn giữ hết trong RAM và trong 1 document (xem M2).
- **RunAbortedError**: `step()` bắt, đánh dấu aborted, bỏ mọi bước sau, ghi run `failed`, ném lại để scheduler `break`. Đúng.
- **Lịch ngày**: giờ địa phương qua `Intl` (`hourCycle: 'h23'`), ngày qua `todayInTimeZone`; bắt kịp trong ngày khi server tắt lúc giờ báo cáo; 1 lần/ngày (test 06:59 / 07:00 / 15:00 / hôm sau).
- **File < 200 dòng**: tất cả (lớn nhất `daily-job-service.ts` 122). Comment tiếng Anh, ít. Hằng số còn lại (timeout 8 s, 5 redirect, 64 KB, batch 500, gia hạn lease mỗi 20 đích) là chốt kỹ thuật, đã ghi nhãn.

## Mối lo còn lại (chưa sửa)

| # | Mức | Vị trí | Nội dung | Đề xuất |
|---|---|---|---|---|
| C1 | Major (cần dữ liệu thật) | `url-probe-service.ts:32-43` | Chỉ 403/429/timeout là `unverified`. Chặn bot dạng khác — 503 (Cloudflare/Akamai challenge), reset kết nối (`connect`), vòng redirect tới trang verify (`too-many-redirects`) — thành `error` → sau `deadAfterFailedDays` ngày báo link chết (critical nếu trong outfit đã đăng). Không kiểm chứng được TikTok trả gì cho bot khi không có mạng thật. | Ở P9 khi bật thật: đọc `link_health.lastHttpStatus` vài ngày đầu; nếu thấy 5xx/connect hàng loạt với host TikTok thì xếp các mã đó vào `unverified` cho kind `affiliate`. |
| M1 | Minor | `link-health-targets.ts:40-47` | `loadUsedCodes` đếm cả món `hidden`, còn `loadOutfitUsage` bỏ món ẩn → SP chỉ còn ở dạng ẩn trong outfit đã đăng vẫn bị kiểm và link chết mức critical. | Thêm `{ 'items.hidden': { $ne: true } }` vào `$match` nếu muốn nhất quán. |
| M2 | Minor | `daily-report-service.ts:95-101`, `retention-cleanup-service.ts` | `daily_reports` (1 doc/ngày chứa mọi dòng SP) không có retention → tăng mãi; giới hạn 16 MB/doc ≈ vài chục nghìn SP. | Quyết định của chủ repo: dọn theo `snapshotRetentionDays` hay setting riêng. |
| M3 | Minor | `link-health-targets.ts:27-37` | Cùng URL nhưng khác kind (vd ảnh SP trùng link affiliate SP khác) → kind sau bị bỏ, subject mất. Hiếm. | Khoá theo `kind + url` nếu cần. |
| M4 | Info | `sheet-automation-scheduler.ts:52` | Tick trả `'disabled'` khi `autoSyncEnabled=false` dù job ngày đang bật (chỉ là nhãn kết quả). `AutomationStatusDto` chưa có `dailyReportEnabled`. | P6/P8: thêm vào DTO nếu trang cảnh báo cần hiện "báo cáo ngày đang tắt". |
| M5 | Info | P6 | Nút chạy tay `runDailyJob` phải lấy lease `sheet-automation` như nút sync tay, để không chạy chồng với scheduler. | Ghi cho P6. |

## Câu hỏi mở

1. M2: báo cáo ngày giữ bao lâu?
2. F2 chọn "lượt partial không có báo cáo → chờ hôm sau / chạy tay" (không thêm setting backoff). Nếu muốn tự thử lại sau N phút thì cần setting riêng trên `/settings`.

## Bổ sung — áp dụng quyết định của chủ repo (2026-12-05)

| # | Nội dung | File |
|---|---|---|
| C1 | Kiểm hằng ngày đảo quy tắc: chỉ 404/410/`ENOTFOUND` là `error`; 403/429/5xx/timeout/reset/vượt redirect/không https/địa chỉ nội bộ/ảnh trả HTML → `unverified`; 2xx và 3xx cuối → `ok`; vẫn lưu `lastHttpStatus`. Nút kiểm tay ở ops (`checkLink`) giữ quy tắc cũ (test `outfit-link-check` không đổi). | `guarded-https.ts` (lý do `not-found` khi `ENOTFOUND`), `url-probe-service.ts` (`checkLinkHealth`, `probeImageHealth`, 2 bộ phân loại), `link-image-health-service.ts`; test helper `fake-https.ts` (`errorCode`) |
| M1 | Món `hidden` không còn làm SP thành đích kiểm. Đã thử bỏ fix → test rớt (`expected ['shop.test/hid'] to deeply equal []`). | `link-health-targets.ts`; `product-fixtures.ts` (`hidden`) |
| M2 | `daily_reports` dọn theo `snapshotRetentionDays`; gợi ý `/settings` ghi rõ áp dụng cả báo cáo. | `retention-cleanup-service.ts`, `settings-automation-copy.ts` |
| M3/M4/M-A | Ghi vào `phase-05` (chốt) và `phase-06` (DTO + nhãn tick + lease cho nút chạy tay). | plan |

Test mới: "calls only 404, 410 and an unknown host a failure…" (503, ECONNRESET, vượt redirect, 404, 410, ENOTFOUND, ảnh), "skips products that only sit in an outfit as hidden items", "removes daily reports with the same window as snapshots", web "says the snapshot retention also covers the daily reports".
Kiểm chứng: `pnpm -r typecheck` OK; api 82/82 file (705 test); shared 23/23 (350); web 145/145 (1077). Shared không đổi ở lượt này nên không build lại.
`apps/web/test/admin/settings-automation-fields.test.tsx` giờ 219 dòng (file test, vượt mốc 200).
