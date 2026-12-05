# Phase 5 — Snapshot, báo cáo ngày, cảnh báo, kiểm link/ảnh

## Context Links

- `apps/api/src/services/outfit-link-check-service.ts` (`checkLink`, `mapWithLimit`), `guarded-https.ts`
- `apps/api/src/services/sheet-import/sheet-cell-parsers.ts` (`parseCommission`: % / đ / chưa rõ đơn vị)
- `apps/api/src/lib/calendar-date.ts` (`todayInTimeZone`), env `ADMIN_TIME_ZONE`
- P2: `ops-alert-service.ts`, `sheet-automation-scheduler.ts`, `sheet-sync-run-model`

## Overview

- Priority: P1. Status: Pending. Phụ thuộc: P2 (P3/P4 để có dữ liệu outfit liên quan).
- Việc hằng ngày, chạy 1 lần/ngày sau `dailyReportHour`: snapshot SP → báo cáo chênh lệch → cảnh báo giá (c), tồn kho (d), link/ảnh chết (b) → dọn dữ liệu cũ.

## Key Insights

- "Đã bán" trong Sheet nhiều khả năng là số bán toàn shop → hoa hồng tính ra là **tiềm năng**, không phải thu nhập thật. Nhãn UI và tài liệu phải nói rõ.
- Tồn kho ảo (vd 19.987.542, ghi chú "Số ảo") → coi là "không rõ": không cảnh báo sắp hết, không tính chênh lệch tồn.
- TikTok hay trả 403/429/timeout hoặc trang captcha 200 cho bot → `unverified` không bao giờ tính là chết; "chết" chỉ khi `error` liên tiếp ≥ `deadAfterFailedDays` ngày.
- Ảnh nguồn (CDN, Drive) chết không làm hỏng web (ảnh đã nằm S3) → mức thấp hơn link affiliate chết.
- Server bị tắt lúc giờ báo cáo → chạy khi lên lại trong ngày; ngày bị lỡ không bù (snapshot là số tại thời điểm), báo cáo ghi "so với ngày X".

## Requirements

1. Đến hạn: chưa có `daily_reports.date = hôm nay` và giờ địa phương ≥ `dailyReportHour`. Chạy trong cùng lease `sheet-automation`, sau bước sync nếu sync cũng đến hạn. Ghi run `kind: daily`, mỗi bước try/catch riêng.
2. Snapshot: mỗi SP 1 dòng/ngày (upsert `{date, code}`): giá, đã bán, tồn, `stockVirtual` (tồn ≥ `virtualStockThreshold` **hoặc** ghi chú chứa từ khoá trong `virtualStockKeywords`, so bỏ dấu), hoa hồng + đơn vị.
3. Báo cáo ngày: so với snapshot gần nhất trước đó → mỗi SP: giá trước/sau, % đổi, đã bán trước/sau, tăng; hoa hồng tiềm năng = tăng × (giá × % hoặc số đ); đơn vị chưa rõ → không tính, ghi "chưa rõ đơn vị". Tổng: tổng tăng đã bán, tổng hoa hồng tiềm năng, số SP tăng/giảm giá, hết hàng, sắp hết, số cảnh báo đang mở theo mức.
4. Cảnh báo scope `daily:price`: |% đổi giá| ≥ `priceChangeAlertPercent` → info (kèm outfit đã đăng chứa SP). Đóng khi báo cáo ngày sau không còn vượt ngưỡng.
5. Cảnh báo scope `daily:stock`: tồn = 0 (không ảo) → critical nếu SP nằm trong outfit đã đăng, ngược lại warning; 0 < tồn ≤ `lowStockThreshold` → warning nếu trong outfit đã đăng, info nếu không. `details.outfits` = danh sách outfit (số, tên, trạng thái) chứa SP, lấy 1 query `items.productCode $in` (index sẵn có).
6. Kiểm link/ảnh (khi `healthCheckEnabled`): đích = link affiliate + `imageUrl` của SP đang có trong ít nhất 1 outfit, + URL Drive ảnh mẫu trong `sheetSource`. Khử trùng URL. Tuần tự, nghỉ `healthCheckDelayMs` giữa 2 request, gia hạn lease mỗi 20 đích. Ảnh: chỉ đọc status + content-type rồi huỷ (không tải cả ảnh). Lưu `link_health`; scope `daily:links`: affiliate chết trong outfit đã đăng → critical, khác → warning; ảnh mẫu Drive chết → warning ("lần đổi ảnh sau sẽ lỗi"); ảnh SP CDN chết → info ("web vẫn còn ảnh").
7. Tách `checkLink` ra `url-probe-service.ts` (thêm `probeImageUrl`), `outfit-link-check-service.ts` import lại — hành vi và test cũ giữ nguyên.
8. Dọn: snapshot cũ hơn `snapshotRetentionDays`, cảnh báo đã đóng cũ hơn `resolvedAlertRetentionDays`, run cũ hơn `syncRunRetentionDays`, `link_health` không còn được tham chiếu.
9. Đăng ký vào scheduler (P2) bằng `AutomationJob` `{ name, isDue(settings, now), run(ctx, renew) }` qua `startSheetAutomation(ctx, [dailyJob])` (sửa dòng gọi trong `server.ts`). `isDue` tự kiểm `daily_reports.date`/`dailyReportHour`, KHÔNG phụ thuộc `autoSyncEnabled` hay sync đến hạn; scheduler lấy lease khi có việc đến hạn, chạy sync (nếu đến hạn) rồi các job đến hạn. Job gọi `renew()` giữa các bước/đích kiểm link: hàm này gia hạn lease và ném lỗi (`RunAbortedError`) khi mất lease hoặc server đang dừng → job dừng. Scheduler gọi `runDailyJob` khi đến hạn; nút tay ở P6 có thể chạy lại báo cáo hôm nay (ghi đè).

## Architecture

```
scheduler tick ─▶ (lease) ─▶ daily due? ─▶ runDailyJob
  snapshotProducts(today) ─▶ buildDailyReport(today vs prev) ─▶ save report
  ─▶ reconcileAlerts('daily:price'), reconcileAlerts('daily:stock')
  ─▶ healthCheck (tuần tự) ─▶ link_health ─▶ reconcileAlerts('daily:links')
  ─▶ retention cleanup ─▶ run(kind:daily) finish
```

## Related Code Files

Tạo: `apps/api/src/services/daily/{daily-job-service,product-snapshot-service,daily-report-service,stock-price-alerts,link-image-health-service,retention-cleanup-service,virtual-stock}.ts`; `apps/api/src/services/url-probe-service.ts`; test `apps/api/test/{daily-report,stock-price-alerts,link-image-health,retention-cleanup,daily-job-schedule}.test.ts`, `apps/api/src/services/daily/virtual-stock.test.ts`.

Sửa: `apps/api/src/services/outfit-link-check-service.ts` (import probe), `apps/api/src/services/automation/sheet-automation-scheduler.ts` (bước daily).

## Implementation Steps

1. `virtual-stock.ts` + test (ngưỡng, từ khoá có/không dấu).
2. Snapshot + báo cáo (hàm thuần tính chênh lệch, test nhiều đơn vị hoa hồng, SP mới không có ngày trước).
3. Cảnh báo giá/tồn + danh sách outfit liên quan.
4. Tách probe; chạy lại `outfit-link-check.test.ts` phải xanh.
5. Kiểm link/ảnh tuần tự với `io` giả (403 → unverified, 404 2 ngày → chết, 404 1 ngày → chưa báo).
6. Dọn dữ liệu theo setting.
7. Nối scheduler; test giờ báo cáo theo `ADMIN_TIME_ZONE` (06:59 không chạy, 07:00 chạy, chạy 1 lần/ngày).

## Todo List

- [ ] Tồn kho ảo
- [ ] Snapshot + báo cáo ngày
- [ ] Cảnh báo giá + tồn kho (+ outfit liên quan)
- [ ] Tách url probe, test cũ xanh
- [ ] Kiểm link/ảnh tuần tự + link_health
- [ ] Dọn dữ liệu
- [ ] Nối scheduler + test giờ

## Success Criteria

- Fixture 2 ngày: báo cáo đúng chênh lệch giá/đã bán, hoa hồng tiềm năng đúng cho % và đ, "chưa rõ đơn vị" khi thiếu (test).
- SP tồn 19.987.542 hoặc ghi chú "Số ảo" → không có cảnh báo tồn (test).
- Link trả 403 nhiều ngày → không có cảnh báo chết (test).
- Thời gian kiểm ~60 đích với nghỉ 1,5 s ≤ khoảng 2–3 phút; RAM tiến trình không tăng đáng kể (đo khi bật thật ở P9).

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| TikTok chặn → nhiều "chưa xác minh" | Cao × Thấp | Không báo chết; báo cáo hiện số chưa xác minh |
| Captcha trả 200 → link chết mà báo sống | Trung bình × Trung bình | Ghi rõ giới hạn trong tài liệu; giữ nút kiểm tay sẵn có ở ops |
| Hiểu nhầm hoa hồng tiềm năng là thu nhập | Trung bình × Trung bình | Nhãn "tiềm năng (theo lượt bán toàn shop)"; câu hỏi mở #7 |
| Job daily dài giữ lease, sync trễ | Thấp × Thấp | Trễ tối đa vài phút; chấp nhận |

Rollback: `healthCheckEnabled=false` tắt phần mạng; revert commit không ảnh hưởng dữ liệu nghiệp vụ.

## Security Considerations

- Mọi request ra ngoài qua `guardedGet` (chặn IP nội bộ, chỉ https, giới hạn redirect/body). User-Agent cố định như link check hiện có.
- Không lưu body phản hồi; chỉ status, host cuối.

## Next Steps

P6 mở API đọc cảnh báo/báo cáo/lượt chạy.
