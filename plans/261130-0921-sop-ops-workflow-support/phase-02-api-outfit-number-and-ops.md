# Phase 02 — API: số outfit, public theo số, tiến độ vận hành, thống kê

## Context Links
- [plan.md](./plan.md) · [phase-01](./phase-01-shared-contracts-and-wiring.md)
- Hợp đồng: `packages/shared/src/outfit-schemas.ts`, `outfit-ops-contract.ts`, `api-contract.ts`, `admin-stats-contract.ts`
- Mẫu code/test: `apps/api/src/services/outfit-service.ts`, `apps/api/test/outfits-admin-crud.test.ts`, `apps/api/test/helpers/*`

## Overview
- Priority P1. Status: Done. Owner: agent A. Chạy song song với P3–P6.
- Khách đi từ comment ghim tới `/<số outfit>`; admin theo dõi 8 mốc SOP; tổng quan nhắc xem số liệu.

## Key Insights
- P1 đã có: trường model (`number`, trường món, `ops`), index, mapper (`number`, `opsStage`), `outfitRevalidationFor`, env `OPS_METRICS_REVIEW_AFTER_DAYS`, `OPS_METRICS_REVIEW_OVERDUE_DAYS`, `ADMIN_TIME_ZONE`, stub `routes/admin-outfit-ops-routes.ts` đã mount dưới `/api/admin/outfits`.
- Lỗi trùng key được error handler đổi thành 409 với `fields.<key>` (tiếng Anh). Bắt riêng để có câu tiếng Việt.
- Ghi `ops` phải dùng `timestamps: false` (không đổi `updatedAt`, giữ thứ tự feed).
- `updateOutfit` dùng `$set: input`: trường cấp outfit bị bỏ trống không được xoá. Lỗi sẵn có với `seoDescription` (editor bỏ trường khi rỗng → giá trị cũ còn nguyên).

## Requirements
1. Số outfit:
   - Tạo/sửa nhận `number`. PUT: `number: null` → `$unset`; không gửi → giữ. Sửa luôn `seoDescription`: PUT không gửi hoặc rỗng → `$unset` (ghi test).
   - Trùng số → 409 `CONFLICT`, `fields.number` = `Số outfit #<n> đã dùng cho outfit khác`. Trùng slug giữ hành vi cũ.
   - Danh sách admin: `q` dạng `15` hoặc `#15` khớp thêm `number`; `stage` lọc `ops.stage` (`new` khớp cả outfit chưa có `ops`).
   - Revalidate: route tạo/sửa/xoá/featured dùng `outfitRevalidationFor({ slug, number }, previous)` để làm mới `/<số>` hiện tại và số cũ.
2. Public: `GET /api/public/outfits/number/:number` (dùng `parseOutfitNumber`, sai dạng → 404), chỉ outfit `published`, trả `PublicOutfitDto` như route slug. Service `getPublishedOutfitByNumber`.
3. Tiến độ (`routes/admin-outfit-ops-routes.ts`, service mới `services/outfit-ops-service.ts`):
   - `GET /:id/ops` → `OutfitOpsDto` (mặc định `stage: 'new'`, `steps: {}`, `content: {}`).
   - `PUT /:id/ops/steps/:step` body `setOpsStepRequestSchema`. `step` sai → 404. Dùng `applyOpsStepChange` với `status` và `ops.content` hiện tại; `by` = email admin (tra `req.session.adminId`). Cổng chặn → 409 `CONFLICT`, `message` = `OPS_GATE_MESSAGES[reason]`, `fields.step`.
   - `PUT /:id/ops/content` body `updateOpsContentRequestSchema` (thay toàn bộ). `checkOpsContentChange` → 409 khi xoá link/ngày của outfit đã đăng.
   - Ghi kiểu đọc-sửa-ghi có điều kiện `ops.revision` (hoặc `ops` chưa tồn tại); lệch thì đọc lại và thử thêm 1 lần, vẫn lệch → 409. Lưu `stage = computeOpsStage(steps)`, `revision + 1`, `timestamps: false`. `doneAt` lưu Date, DTO trả ISO.
   - `metricsDueOn` = `postedAt` + `OPS_METRICS_REVIEW_AFTER_DAYS` ngày, chỉ khi `stage === 'posted'`.
   - Không revalidate web (dữ liệu chỉ admin thấy).
4. Thống kê (`admin-stats-service.ts`): thay `metricsDue: []` bằng outfit `ops.stage = 'posted'` có `ops.content.postedAt <= hôm nay - AFTER` (ngày theo `ADMIN_TIME_ZONE`), sắp xếp `postedAt` tăng dần, tối đa 20. `overdue` khi `postedAt <= hôm nay - OVERDUE`. `dueOn` = `postedAt + AFTER`.

## Architecture
- Hàm ngày thuần (`todayInTimeZone(tz, now)`, `addDaysToIsoDate`) trong `apps/api/src/lib/calendar-date.ts`, có unit test.
- Mapper ops record → DTO trong `services/outfit-ops-mapper.ts`.

## Related Code Files
- Sở hữu (được sửa): `apps/api/src/services/outfit-service.ts`, `public-outfit-service.ts`, `admin-stats-service.ts`, `outfit-ops-service.ts` (mới), `outfit-ops-mapper.ts` (mới), `apps/api/src/lib/calendar-date.ts` (mới), `routes/public-outfit-routes.ts`, `routes/admin-outfit-routes.ts`, `routes/admin-outfit-ops-routes.ts`, test mới `apps/api/test/outfit-number*.test.ts`, `outfit-ops*.test.ts`, `admin-stats-metrics-due.test.ts`, `apps/api/test/admin-stats.test.ts` (nếu cần).
- Chỉ đọc: `packages/shared/**`, `models/outfit-model.ts`, `outfit-mapper.ts`, `revalidate-web-service.ts`, `create-app.ts`, `env-config.ts`. Cần đổi các file này → dừng và báo lại.
- Không đụng: `apps/web/**`, `apps/desktop/**`, file sản phẩm/nhập Sheet/media (P3).

## Implementation Steps
1. Đọc hợp đồng và code liệt kê ở trên.
2. Số outfit trong service + route + test (tạo, trùng 409, xoá bằng null, giữ khi thiếu, tìm `#15`, lọc `stage`, revalidate `/15` và số cũ, public theo số: 200/404 draft/404 sai dạng như `015`).
3. Sửa xoá `seoDescription` + test.
4. Service/route tiến độ + test (thứ tự, cascade, cổng publish, cổng TikTok, không đổi `updatedAt`, `by` là email, đồng thời, 401 khi chưa đăng nhập, 403 thiếu Origin).
5. `metricsDue` + test với ngày giả lập (`vi.useFakeTimers` hoặc inject `now`).
6. `pnpm --filter @under30ss/api typecheck` và `pnpm --filter @under30ss/api test` đều đạt.

## Todo List
- [ ] Số outfit (service, route, revalidate, tìm, lọc)
- [ ] Public theo số
- [ ] Sửa xoá seoDescription
- [ ] Tiến độ (GET/PUT step/PUT content)
- [ ] metricsDue
- [ ] Test, typecheck

## Success Criteria
- Toàn bộ test API đạt, có test mới cho từng yêu cầu. Không đổi hành vi cũ ngoài lỗi `seoDescription`.

## Risk Assessment
- Fake timers với mongodb-memory-server có thể treo → ưu tiên truyền `now` vào hàm.

## Security Considerations
- Route ops sau `requireAdmin`; ghi cần Origin hợp lệ (middleware sẵn có). `ops` không bao giờ xuất hiện ở route public.

## Next Steps
- P5 dùng các route tiến độ và `metricsDue`; P4 dùng `number`, `stage`.
