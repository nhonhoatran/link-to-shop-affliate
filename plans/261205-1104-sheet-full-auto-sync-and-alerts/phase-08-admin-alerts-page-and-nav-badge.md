# Phase 8 — Trang "Thống kê & cảnh báo" + badge nav

## Context Links

- Mẫu trang danh sách SSR có lọc/phân trang: `apps/web/src/app/admin/(protected)/products/page.tsx`, `collections/page.tsx`
- `apps/web/src/components/admin/admin-nav.tsx`, `shell/{admin-sidebar,admin-nav-drawer}.tsx`, `apps/web/src/lib/admin-paths.ts`
- Trang sửa outfit/BST: `apps/web/src/app/admin/(protected)/{outfits,collections}/[id]/page.tsx`
- API P6

## Overview

- Priority: P1. Status: Pending. Phụ thuộc: P6.
- Một trang `/admin/alerts` với 3 chế độ xem (`?view=alerts|daily|runs`), render server; badge số cảnh báo cần xử lý trên nav; banner "đồng bộ từ Sheet" ở trang sửa outfit/BST.

## Key Insights

- **Bắt buộc trước khi code UI:** `ui-consistency:finding-patterns` (+ `planning`); cuối phase `ui-consistency:verifying`.
- Người dùng mở trang để biết "hôm nay có gì cần sửa" → mặc định chế độ Cảnh báo, chỉ cảnh báo đang mở, nghiêm trọng lên đầu.
- Mọi lọc là link/form GET → URL chia sẻ được, không JS vẫn chạy; JS chỉ cho nút chạy tay và tự làm mới khi run đang chạy.

## Requirements

Đầu trang (mọi chế độ): dải trạng thái "Đồng bộ lần cuối 10:30 (12 phút trước) · Thành công · Lượt tới khoảng 11:00"; tắt tự động → dải vàng "Đang tắt tự động đồng bộ — bật trong Cài đặt" (link thẳng tab); `staleSync` → dải đỏ. Nút "Chạy ngay" (chính) và "Chạy thử (không ghi)" (phụ); nút chạy tay báo cáo ngày (`POST daily-runs`, 202 `{runId}`) phải ghi rõ ngay trên nút/ghi chú: chạy bây giờ sẽ tính là báo cáo hôm nay, lượt tự động theo giờ của hôm nay sẽ bỏ qua; đang chạy → nút khoá, hiện "Đang chạy…", trang tự làm mới mỗi vài giây tới khi xong (client island nhỏ, `router.refresh()`).

Chế độ **Cảnh báo** (mặc định):
- Chip nhóm có số đếm: Tất cả · Dữ liệu Sheet · Link & ảnh · Giá & lượt bán · Tồn kho; chọn mức; "Đang mở / Đã tự hết"; ô tìm mã/tên.
- Cảnh báo về dòng Sheet có `sheetRowHref` (P6) → hiện link "Mở dòng trong Sheet" (tab mới, `rel="noopener noreferrer"`); không có `sheetRowHref` thì không hiện link. Dải trạng thái có thể dùng `status.sheetLinks` + `sheetTabHref()` (shared) để mở tab.
- Mỗi dòng: nhãn mức (màu + chữ, không chỉ màu), câu mô tả dễ hiểu, "Cách sửa" (vd "Mở Sheet tab 1. outfit, dòng 7, điền cột Ảnh mẫu"), đối tượng là link (SP → trang SP, outfit → trang sửa, dòng Sheet → mở Sheet), lần đầu thấy / lần cuối thấy. Cảnh báo tồn kho liệt kê outfit chứa SP (số + tên + trạng thái, link).
- Trống → "Không có gì cần xử lý" + thời điểm kiểm gần nhất.

Chế độ **Báo cáo ngày**: chọn ngày bằng nút ‹ ngày trước / ngày sau ›; thẻ tổng (lượt bán tăng, hoa hồng tiềm năng — nhãn đã chốt (câu hỏi mở #7, 2026-12-05): **"hoa hồng tiềm năng (ước tính theo số bán toàn shop)"**, giữ hiển thị, dùng đúng nhãn này ở thẻ tổng và tiêu đề cột; SP tăng/giảm giá, hết hàng, sắp hết, link chưa xác minh); bảng SP: mã, tên, giá trước → sau (%), đã bán trước → sau (+), tồn (hoặc "ảo"), hoa hồng tiềm năng; sắp xếp bằng link tiêu đề cột.

Chế độ **Lịch sử đồng bộ**: bảng lượt chạy (loại, kích hoạt, bắt đầu, thời lượng, trạng thái, tạo/sửa/lỗi); bấm → `/admin/alerts/runs/[id]`: đếm theo tab + danh sách issue lọc theo tab/mức.

Nav: mục "Thống kê & cảnh báo" có badge = số cảnh báo đang mở mức nghiêm trọng + cảnh báo (ẩn khi 0; `aria-label` đọc đủ "N cảnh báo cần xử lý"). Số lấy ở layout server (1 request `alerts/counts`, lỗi thì ẩn badge, không làm hỏng trang).

Banner ở trang sửa outfit/BST có `sheetKey`: "Outfit này đồng bộ từ Google Sheet. Tên, trạng thái, món và điểm neo sẽ theo Sheet ở lượt đồng bộ sau — sửa trong Sheet."

Responsive: bảng thành thẻ trên mobile theo pattern hiện có.

## Architecture

```
admin layout (server) ─▶ GET alerts/counts ─▶ AdminNav(badge)
/admin/alerts?view=…&group&severity&state&q&page ─▶ page.tsx (server) ─▶ GET status + (alerts | daily-reports | sync-runs) ─▶ HTML
AutomationRunButtons (client) ─POST sync-runs─▶ 202 ─▶ refresh loop khi status.running
```

## Related Code Files

Tạo: `apps/web/src/app/admin/(protected)/alerts/{page,loading}.tsx`, `alerts/runs/[id]/page.tsx`; `apps/web/src/app/admin/_lib/admin-automation-api.ts`; `apps/web/src/components/admin/alerts/{automation-status-strip,automation-run-buttons,alerts-view-tabs,alert-filters,alert-list,alert-row,daily-report-summary,daily-report-table,sync-run-list,sync-run-detail,alerts-copy}.tsx|ts`; `apps/web/src/components/admin/sheet-managed-banner.tsx`; test `apps/web/test/admin/{alerts-page,alert-row,daily-report-table,sheet-managed-banner}.test.tsx`.

Sửa: `apps/web/src/lib/admin-paths.ts` (`alerts`, `alertRun(id)`), `apps/web/src/components/admin/admin-nav.tsx` (mục + badge), `apps/web/src/app/admin/(protected)/layout.tsx` (lấy counts), `apps/web/src/app/admin/(protected)/{outfits,collections}/[id]/page.tsx` (banner).

## Implementation Steps

1. `ui-consistency:finding-patterns` + `planning`.
2. API client admin + parse query (`searchParams`) dùng schema shared.
3. Dải trạng thái + nút chạy (client island nhỏ nhất có thể).
4. Chế độ Cảnh báo, rồi Báo cáo ngày, rồi Lịch sử + trang chi tiết run.
5. Badge nav + banner.
6. Test component + `ui-consistency:verifying`.

## Todo List

- [ ] finding-patterns + planning
- [ ] API client + parse query
- [ ] Dải trạng thái + nút chạy
- [ ] 3 chế độ xem + chi tiết run
- [ ] Badge nav + banner
- [ ] Test + verifying
- [ ] wire Settings status preview (page.tsx TODO, sheetStatusValues) to GET automation/status

## Success Criteria

- Từ nav tới cảnh báo cần sửa: 1 click; lọc theo nhóm: 1 click; mở Sheet/đối tượng: 1 click.
- Tắt JS: lọc, phân trang, đổi ngày vẫn chạy (link GET).
- Badge đúng số đang mở (critical + warning), ẩn khi 0 (test).
- Không có lọc/sắp xếp phía client trên dữ liệu đã tải (review code).

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Request counts trên mọi trang admin làm chậm | Thấp × Thấp | Aggregate có index; lỗi → ẩn badge |
| Nhiều cảnh báo info gây nhiễu | Trung bình × Trung bình | Mặc định lọc đang mở, sắp mức; badge không đếm info |
| Xung đột `admin-nav.tsx`/`admin-paths.ts` với plan AI | Trung bình × Thấp | Không chạy song song; làm trên bản đã commit |

Rollback: revert commit web; API vẫn chạy độc lập.

## Security Considerations

- Trang nằm trong `(protected)`; gọi API bằng cookie admin. Nội dung cảnh báo (từ Sheet) render dạng text, không `dangerouslySetInnerHTML`; link ngoài qua `safe-href`.

## Next Steps

P9 e2e + tài liệu.
