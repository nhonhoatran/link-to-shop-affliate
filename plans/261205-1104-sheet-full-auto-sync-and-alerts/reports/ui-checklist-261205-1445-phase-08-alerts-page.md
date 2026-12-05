# UI checklist — Phase 8: trang "Thống kê & cảnh báo", badge nav, banner Sheet

Kind: trang danh sách admin render server (toolbar h1 + panel lọc GET + bảng + phân trang). Reference (phase chỉ định):
`products/page.tsx`, `collections/page.tsx`. Family: 4 trang danh sách SSR (`products`, `collections`, `newsletter`,
`outfits`) trên 6 ứng viên (`users`, `import-tokens` không có lọc/phân trang nên loại). Theme: `apps/web/src/styles/admin-theme-tokens.css`
(sáng + tối), spacing `--space-1..8` gốc 4px; không có `DESIGN.md`. Đọc ngày 2026-12-05.

## Trang `/admin/alerts` (và `/admin/alerts/runs/[id]`)

- [ ] Khung trang — `div.container` → `div.toolbar` (h1 `.title`, nhóm nút `.btnGroup`) → `div.panel` — 4 of 4 trang danh sách (grep `styles.container`, `styles.toolbar`, `styles.panel` trên 4 page.tsx).
- [ ] Query — file `*-list-query.ts` riêng: `parse…(raw)` khoan dung (`first()`, `parsePageParam`) + `build…Href(query, page)` bỏ param mặc định — 4 of 4 (`product-list-query`, `collection-list-query`, `newsletter-list-query`, `outfit-list-query`). Giá trị enum đọc từ mảng shared (`ALERT_GROUPS`, `ALERT_SEVERITIES`, `ALERT_STATES`, `DAILY_REPORT_SORTS`, `SYNC_TABS`), không chép chữ.
- [ ] API client — `app/admin/_lib/admin-*-api.ts`, `URLSearchParams` + `adminGet<T>(API_PATHS…)` — 6 of 6 file `_lib/admin-*-api.ts`. Lỗi phụ (status, counts) không làm hỏng trang: `unstable_rethrow` + `null` như `getGoogleSheetSyncStatus` (1 tiền lệ, level 3 theo phase "lỗi thì ẩn badge").
- [ ] Lọc — `<form method="get" role="search" className={listStyles.filters}>` + `AdminFormField compact` + `<select {...control}>`/`<input type="search">` + nút "Tìm" `btn btnSecondary` — 4 of 4 file `*-list-filters.tsx`.
- [ ] Chọn chế độ xem + chip nhóm — **chưa có piece**: không trang nào có tab dạng link. Viết bằng `Link` + `btn btnSecondary` + `aria-current="page"`, kiểu "đang chọn" chép đúng khai báo của `.btnToggle[aria-pressed='true']` (admin.module.css:107) sang `[aria-current='page']` trong `alerts.module.css` — level 7 (không có convention; giữ cùng giá trị của nút bật/tắt). Trong `<nav aria-label>`.
- [ ] Bảng — `listStyles.table role="table"`, `<caption className={styles.srOnly}>`, `th scope="col"`, `td data-label` (thành thẻ dưới 768px), dòng trống `listStyles.emptyRow` có chữ khác cho "đang lọc" và "không có gì" — 4 of 4 bảng (`product-list-table`, `newsletter-list-table`, `collection-list-table`, `outfit-list-table`).
- [ ] Phân trang — `CollectionPagination` (shared, nhận `hrefForPage`) — 3 of 4 page (products, newsletter, collections dùng nó; outfits dùng `PaginationLinks` riêng) — shared piece (checker sửa từ "2 of 4").
- [ ] Nhãn mức — `StatusTag tone="error"` (Nghiêm trọng), `tone="warning"` (Cảnh báo); mức thông tin: `listStyles.badge` (không màu) — `StatusTag` dùng ở `product-list-table`; luôn có chữ, không chỉ màu.
- [ ] Ngày giờ — `formatAdminDate(iso, ADMIN_TIME_ZONE, true)` trong `<time dateTime>`; zone truyền từ `getWebEnv()` ở server — 5 of 5 page có ngày (`newsletter`, `outfits`, `users`, `import-tokens`, `ops`).
- [ ] Số / tiền — `Intl.NumberFormat('vi-VN')`, `formatVnd`, `formatCommission` (product) — shared pieces trong `products/` và `lib/format-vnd.ts`.
- [ ] Thẻ tổng báo cáo ngày — `overview.module.css` `.kpiGrid/.kpi/.kpiLabel/.kpiValue/.kpiHint` + `adminStyles.panel` (1 tiền lệ, `overview-kpi-grid.tsx`) — reuse class, không viết lại.
- [ ] Dải trạng thái — nền `--admin-danger-bg`/`--admin-warning-bg` qua class `formError`/`formWarning` (admin-form.module.css) — 2 class dùng ở `FormError` (shared); dải thường dùng `.hint`. Link ngoài `target="_blank" rel="noopener noreferrer"` như `product-list-table` (Mở shop).
- [ ] Nút "Chạy ngay" (client island) — `apiFetch` POST + `useRedirectOnUnauthorized` + `describeApiFailure` → `FormError`; nhãn nút đổi khi chờ ("Đang chạy…"); kết quả qua `StatusMessage` (role=status) + `useAdminToast().success`; `router.refresh()` — như `ops-link-check.tsx` + `newsletter-row-actions.tsx`.
- [ ] Loading — `AdminSkeleton variant="table"` trong `.container` — 6 of 6 `loading.tsx` danh sách.
- [ ] Không chép từ reference: nút "Thêm/Nhập" của products, chữ trống của SP, lọc flash sale.

## Badge nav

- [ ] `AdminNav` nhận prop đếm; badge là `<span aria-hidden>` số + `<span>` ẩn chỉ đọc "N cảnh báo cần xử lý" (class ẩn = `.srOnly` của admin.module.css); màu `--admin-danger` / `--admin-danger-contrast` (có ở cả 2 theme). Ở chế độ rail badge vẫn thấy (nằm trên icon). Prop đi qua `AdminSidebar` và `AdminTopbar → AdminNavDrawer` (thêm 1 prop, không sửa gì khác).

## Banner Sheet

- [ ] Dùng `FormError tone="warning"` (shared, nền `--admin-warning-bg`, role=status) — piece có sẵn cho thông báo mức trang; đặt trên form sửa (BST: dưới toolbar; outfit: trên `OutfitEditor`). Chỉ hiện khi DTO có `sheetKey`.

## Quyết định

- Ngày giờ trong bảng/danh sách: `formatAdminDate(iso, zone, true)`. Riêng dải trạng thái dùng `formatMoment` (chỉ giờ khi cùng ngày, khác ngày thì `formatAdminDate`) vì phase yêu cầu "Đồng bộ lần cuối 10:30 (12 phút trước)". Ngày báo cáo `YYYY-MM-DD` đổi thứ tự bằng tay (đã là ngày theo múi admin, `Date` sẽ lệch).
- Nút chạy tay không nằm ở toolbar (toolbar 4 of 4 chỉ chứa nút/link, nút này kèm ghi chú + lỗi): đặt dưới dải trạng thái, cùng vùng `section` trạng thái.

- Test trang đặt ở `test/admin/alerts-page.test.tsx` đúng đường dẫn phase ghi (level 1, vượt convention `test/app/`); test component ở `test/admin/`.
- Tab dạng link là piece mới cục bộ (`alerts.module.css`); chỉ trang này dùng nên không đưa lên shared.

Cost: ~30 file project mở, ~20 lượt search; skill files: finding-patterns SKILL.md, words.md, checklist.md, values SKILL.md.
