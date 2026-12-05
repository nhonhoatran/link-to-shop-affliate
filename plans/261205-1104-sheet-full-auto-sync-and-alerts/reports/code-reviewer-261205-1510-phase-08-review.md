# Code review — Phase 8 (trang Thống kê & cảnh báo, badge nav, banner Sheet)

Worktree `D:/MyProject/affliate-sheet-sync`, nhánh `feat/sheet-auto-sync`, HEAD 9c26457, thay đổi chưa commit (web).

## Điểm: 8.5/10

Code gọn, đúng spec: lọc/sắp xếp/phân trang đều ở server (link/form GET), Sheet text render dạng text (không `dangerouslySetInnerHTML`), poll dừng khi `running=false` và dọn khi unmount, badge có nhãn đọc đủ, bảng có caption, mức hiện bằng chữ + màu. Có 2 lỗi thật làm hỏng trang (đã sửa) và 1 chỗ siết link ngoài theo yêu cầu bảo mật.

## Critical

- `apps/web/src/app/admin/_lib/admin-automation-api.ts:22-31` (bản cũ) — `orNull` bọc `adminGet`, mà `adminGet` gặp 404 thì gọi `notFound()`, còn `unstable_rethrow` ném tiếp lỗi `notFound`. Vì `getAlertCounts()` chạy trong layout `(protected)`, một 404 của `alerts/counts` (API cũ chưa có route khi deploy lệch, proxy sai đường) biến **mọi trang admin** thành trang "không tìm thấy" — trái spec "lỗi thì ẩn badge, không làm hỏng trang". Cài đặt và dải trạng thái dính y vậy. **Đã sửa.**

## Major

- `apps/web/src/components/admin/alerts/alerts-query.ts:49` — `page` không chặn trần. `?page=999999999` → API trả 400 (`max(MAX_LIST_PAGE)`) → `adminGet` ném lỗi → trang lỗi. Yêu cầu "giá trị xấu không được làm sập trang". **Đã sửa** (kẹp về `MAX_LIST_PAGE`, giống `import-tokens/page.tsx:20`, `parse-looks-page-param.ts:8`).
- `alert-row.tsx:50`, `automation-status-strip.tsx:44`, `sync-run-detail.tsx:113` — link Sheet chỉ qua `isSafeHref` (cho mọi http/https). Yêu cầu: `sheetRowHref`/link Sheet chỉ `https://docs.google.com`. `alert.href` (đối tượng nội bộ) cũng nhận được URL ngoài. **Đã sửa.**

## Minor (chưa sửa, ghi nhận)

- `components/admin/alerts/daily-report-table.tsx` — bảng báo cáo ngày render toàn bộ dòng, không phân trang (API P6 trả hết `rows`, sắp xếp ở server). Shop vài trăm SP thì ổn; nhiều nghìn SP thì nên thêm phân trang ở API. Không đổi API trong phase này.
- Layout App Router giữ nguyên khi điều hướng phía client, nên badge chỉ cập nhật khi tải lại trang hoặc `router.refresh()` (vd nút "Chạy ngay"). Chi phí: 1 request `alerts/counts` (no-store, có `cache()` dùng chung với trang alerts) mỗi lần render layout. Chấp nhận được.
- `admin-nav.tsx:64` — badge hiện số đầy đủ; số lớn (vd 1234) có thể tràn ở chế độ rail. Có thể hiển thị "99+" (giữ số đầy đủ trong nhãn đọc).
- `alerts/page.tsx:41` — trang > tổng số trang mà không có bộ lọc sẽ hiện "Không có gì cần xử lý" dù trang 1 vẫn có cảnh báo (chỉ khi sửa URL tay).
- `automation-run-buttons.tsx:37` — nhãn "Đang chạy…" luôn gắn vào nút "Chạy ngay" khi có lượt chạy, kể cả khi lượt đang chạy là báo cáo ngày. Poll vẫn chạy khi tab trình duyệt ẩn (4 s/lần, dừng khi run xong).
- `outfits/[id]/page.tsx:15` — banner nằm trước toolbar chứa `<h1>` của editor (thứ tự đọc: banner trước tiêu đề). Ở trang BST thì banner nằm sau tiêu đề — chưa thống nhất vị trí.
- `alerts-query.ts:47` — `slice(0, 100)` trùng số với `alertListQuerySchema.q.max(100)` ở shared; nên lấy từ một hằng chung khi có dịp.
- `sheetTabNames` dùng nguyên giá trị range trong Cài đặt làm tên tab; nếu người dùng nhập `1. outfit!A:Z` thì câu "Cách sửa" hiện cả phần `!A:Z`.

## Đã kiểm, ổn

- searchParams: view lạ → `alerts`; group/severity/state/sort/kind lạ bị bỏ; `date` kiểm regex; mảng param lấy phần tử đầu. Chi tiết run: id sai → API 404 → `notFound()`; tab/severity lạ bị bỏ từng cái.
- Auth: mọi lời gọi chuyển cookie phiên (`forwardCookieHeader`), 401 → `/admin/login` (server) và `useRedirectOnUnauthorized` (nút chạy).
- Cache: fetch có cookie → `cache: 'no-store'`; API đặt `Cache-Control: no-store`; sau khi bấm chạy thì `router.refresh()` dựng lại cả layout và trang.
- XSS: message/hint/label/key/tên tab render dạng text; link ngoài `target="_blank" rel="noopener noreferrer"`.
- Giờ: `formatAdminDate(..., ADMIN_TIME_ZONE)` như các trang admin khác; ngày báo cáo `YYYY-MM-DD` được đảo thứ tự, không đổi múi giờ.
- File < 200 dòng; comment tiếng Anh, ít; không dùng `db push`; không đụng `apps/api`, `packages/shared`.

## Các sửa đã làm

1. `apps/web/src/app/admin/_lib/admin-automation-api.ts` — thay `orNull(adminGet)` bằng `getOrNull(path)`: gọi `apiGet` với cookie, 401 → `redirect(LOGIN_PATH)`, lỗi khác (kể cả 404) → `null`; vẫn `unstable_rethrow` cho lỗi điều khiển của Next.
2. `apps/web/src/components/admin/alerts/alerts-query.ts` — `page: Math.min(parsePageParam(raw.page), MAX_LIST_PAGE)`.
3. `apps/web/src/components/admin/alerts/alerts-format.ts` — thêm `googleSheetHref()` (chỉ origin `https://docs.google.com`, ràng buộc nền tảng) và `adminInternalHref()` (chỉ đường dẫn nội bộ); dùng ở `alert-row.tsx`, `automation-status-strip.tsx`, `sync-run-detail.tsx`.
4. `apps/web/src/components/admin/alerts/automation-run-buttons.tsx` — id ghi chú báo cáo ngày dùng `useId()` thay chuỗi cố định `daily-run-note` (tránh trùng id nếu component xuất hiện 2 lần).
5. Test: `test/admin/alerts-page.test.tsx` — mock `@/lib/api-client-server` cho side panel; ca "status lỗi" giờ ném `ApiError 404` thật; thêm ca `page=999999999` → gửi API `page=100000`. `test/admin/alert-row.test.tsx` — thêm ca link Sheet/đối tượng trỏ host lạ bị bỏ.

## Kiểm chứng

- `pnpm --filter @under30ss/web typecheck` → sạch.
- `cd apps/web && npx vitest run` → 152 file, 1113 test pass.
- `npx eslint` các file đụng tới → 0 lỗi, 0 cảnh báo (bỏ qua cảnh báo cấu hình `Pages directory cannot be found` có sẵn).

## Câu hỏi mở

- Có cần phân trang bảng báo cáo ngày ở API (P6) không, hay số SP đủ nhỏ để giữ một bảng?
- Badge có cần dạng "99+" không?

## Bổ sung sau quyết định (2026-12-05)

Đã làm theo 6 quyết định (chi tiết ở phase-08 "Quyết định sau review"): phân trang báo cáo ngày ở API + web, badge "99+", thông báo trang vượt quá trang cuối, nút "Đang chạy…" đúng loại + dừng poll khi tab ẩn, `tabTitleOfRange` và `ADMIN_LIST_SEARCH_MAX_LENGTH` chuyển sang shared, banner Sheet dưới `<h1>` ở cả hai trang sửa. Các mục Minor tương ứng ở trên đã xử lý.

Kiểm chứng: shared build OK; `pnpm -r typecheck` sạch; shared 350/350; web 152 file / 1121 test pass; api 86 file pass (3 file `ai-settings`, `outfit-collection-ids`, `stock-price-alerts` bị worker crash 0xC0000409 khi chạy cả bộ, chạy riêng đều pass); eslint các file đụng tới sạch.
