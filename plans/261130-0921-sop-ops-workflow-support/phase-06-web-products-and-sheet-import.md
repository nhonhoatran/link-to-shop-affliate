# Phase 06 — Web: danh mục sản phẩm và nhập từ Google Sheet

## Context Links
- [plan.md](./plan.md) · [phase-01](./phase-01-shared-contracts-and-wiring.md) · [phase-03](./phase-03-api-products-and-sheet-import.md) (API, quy tắc nhập)
- Hợp đồng: `packages/shared/src/product-contract.ts`, `sheet-import-contract.ts`
- Mẫu trang admin danh sách/form: `app/admin/(protected)/collections/**`, `components/admin/collections/**`, `app/admin/_lib/admin-collection-api.ts`, `components/admin/pagination-links.tsx`

## Overview
- Priority P1. Status: Done. Owner: agent E. Song song P2–P5; test mock `fetch`.
- SOP bước 1: danh mục SP (mã, link affiliate, giá, đã bán, tồn kho, biến thể, hoa hồng, flash sale, ghi chú), kiểm trùng link; nhập tab `0. product` và `2. outfit_product`.

## Key Insights
- Đường dẫn đã có trong `ADMIN_PATHS` (`products`, `productNew`, `productEdit`, `productImport`); mục nav "Sản phẩm" đã thêm.
- Sửa SP lan giá/link sang outfit: API trả `propagatedOutfits` → báo bằng toast.
- Nhập: dán từ Sheets là TSV. Ô `IMAGE()` chỉ giữ link khi bật "Hiện công thức" (Ctrl + `) trước khi copy.

## Requirements
1. `/admin/products`: tìm (`q`: mã, tên, link), lọc "Giá flash sale", phân trang phía server giữ query; bảng: Mã, Tên, Giá (+ nhãn "Giá flash sale"), Tồn kho, Đã bán, Hoa hồng (`10%`, `15.000đ`, hoặc "chưa rõ đơn vị"), số outfit dùng, link mở trang bán (tab mới, `rel="noopener noreferrer"`). Nút "Thêm sản phẩm", "Nhập từ Sheet". Trạng thái rỗng.
2. `/admin/products/new` và `/admin/products/[id]`: form đủ trường `ProductInput`; mã tự in hoa; giá/số nguyên; hoa hồng = giá trị + đơn vị (Phần trăm / VND / Chưa xác minh). Lỗi 409 `fields.code`/`fields.affiliateUrl` hiện tại ô (kèm mã đang dùng link). Sau lưu: toast, thêm "Đã cập nhật giá/link cho N outfit" khi `propagatedOutfits > 0`. Trang sửa: danh sách outfit đang dùng mã (`usage`, link tới editor), xoá có xác nhận (nói rõ các món trong outfit giữ dữ liệu đã chép). Ảnh shop (`imageUrl`) hiện thumbnail `<img>` thường + link mở.
3. `/admin/products/import`: chọn loại — "Sản phẩm (tab 0. product)" hoặc "Mapping outfit (tab 2. outfit_product)" (thêm ô số outfit). Ô dán + chọn tệp `.csv,.tsv,.txt` (đọc `File.text()`, chặn > `SHEET_IMPORT_MAX_CHARS`). Hướng dẫn ngắn: bật "Hiện công thức" để giữ link ảnh; copy cả hàng tiêu đề. "Xem trước" → cột đã nhận (field ← tiêu đề), tiêu đề không nhận, cột bắt buộc thiếu, tóm tắt theo hành động, bảng hàng (số hàng, mã, hành động có nhãn màu, trường đổi, thông báo), thông báo chung. "Áp dụng" chỉ bật khi preview không thiếu cột bắt buộc và có ≥ 1 hàng tạo/sửa; dữ liệu đổi sau preview thì phải xem trước lại. Kết quả apply hiện như preview + số outfit được cập nhật giá.
4. Nhãn hành động tiếng Việt: Tạo mới, Cập nhật, Không đổi, Bỏ qua, Lỗi.

## Architecture
- Phía server dùng `app/admin/_lib/admin-product-api.ts` (mới, theo mẫu `admin-collection-api.ts`); thao tác ghi phía client qua hook/hàm fetch theo mẫu collections.
- Component trong `components/admin/products/**` và `components/admin/sheet-import/**`, mỗi file < 200 dòng.

## Related Code Files
- Sở hữu: `apps/web/src/app/admin/(protected)/products/**`, `app/admin/_lib/admin-product-api.ts`, `components/admin/products/**`, `components/admin/sheet-import/**`, test `apps/web/test/admin/products/**`, `test/admin/sheet-import/**`, `test/app/admin-products*.test.tsx`.
- Chỉ đọc: `lib/admin-paths.ts`, `components/admin/admin-nav.tsx`, `lib/format-vnd.ts`, component admin dùng chung (`admin-panel`, `admin-form-field`, `confirm-dialog`, `pagination-links`, toast), `packages/shared/**`.
- Không đụng: editor outfit/form món (P4), trang vận hành/poster/tổng quan (P5), `apps/api/**`.

## Implementation Steps
1. `ui-consistency:finding-patterns` theo trang collections; checklist vào `plans/reports/`.
2. API client + trang danh sách + test.
3. Form tạo/sửa, usage, xoá + test (409, lan giá, xoá).
4. Trang nhập + test (đọc tệp, giới hạn, preview, apply, khoá nút khi dữ liệu đổi).
5. `pnpm --filter @under30ss/web typecheck`, `test`, lint đạt; `ui-consistency:verifying`.

## Todo List
- [ ] finding-patterns checklist
- [ ] Danh sách sản phẩm
- [ ] Form tạo/sửa + usage + xoá
- [ ] Trang nhập Sheet
- [ ] Test, typecheck, lint, verifying

## Success Criteria
- Test web đạt; luồng nhập tách rõ xem trước/áp dụng; lỗi trùng hiện đúng ô.

## Risk Assessment
- Bảng preview dài (hàng nghìn dòng) → hiện tối đa 500 hàng đầu kèm số còn lại; tóm tắt vẫn đủ.

## Security Considerations
- Link ngoài mở tab mới với `noopener noreferrer`; `imageUrl` chỉ https (schema). Không lưu nội dung dán ở localStorage.

## Next Steps
- P7 e2e: nhập tab product → giá hiện trên thẻ outfit.

## UI checklist (ui-consistency, đọc 2026-11-30)

Bound: `apps/web` + `packages/shared` (không UI). Component mới chủ repo duyệt 2026-11-30: `components/admin/products/*`, `components/admin/sheet-import/*`.

`/admin/products` against admin list (thư mục `app/admin/(protected)/<entity>/page.tsx`; container → toolbar → panel lọc + bảng + phân trang) — from `collections` (có nút tạo và link sửa như sản phẩm; thêm cùng ngày 2026-11-08 với newsletter), 3 members (`outfits`, `collections`, `newsletter`) of 5 candidates (`users`, `import-tokens` là danh sách kèm form tạo, không lọc/phân trang):
- [ ] holder `div.container` — 3 of 3 (S1)
- [ ] toolbar `div.toolbar` > `h1.title` + `Link.btn.btnPrimary` "Thêm sản phẩm" — 3 of 3 toolbar, 2 of 2 trang có nút tạo; "Nhập từ Sheet" là `Link.btn.btnSecondary`; hai nút trong `div.btnGroup` (vị trí chưa trang nào có; nút phụ của newsletter cũng là `btn btnSecondary`)
- [ ] `div.panel` chứa lọc → bảng → phân trang — 3 of 3
- [ ] lọc — form GET `form[role="search"]` với `listStyles.filters`, mỗi ô `AdminFormField compact`, nút `button.btn.btnSecondary` "Tìm"; lọc flash sale là `select` ("Tất cả" / "Giá flash sale") như lọc trạng thái — 3 of 3 (S2)
- [ ] bảng — `table.table[role="table"]` + `caption.srOnly` + `th[scope=col]` + `td[data-label]` + hàng rỗng `td.emptyRow` (câu "không khớp" khác câu "chưa có") — 3 of 3; nhãn trạng thái `span.badge`; cờ flash sale là `StatusTag tone="warning"` "Giá flash sale"
- [ ] phân trang — `CollectionPagination` với `hrefForPage` giữ `q`, `flashSale` — đa số 2 of 3 (collections, newsletter), so với `PaginationLinks` chỉ outfit dùng (S3)
- [ ] đọc phía server — `app/admin/_lib/admin-product-api.ts` như `admin-collection-api.ts` — 2 of 3 (outfits gọi `adminGet` trực tiếp)
- [ ] `loading.tsx` — `AdminSkeleton variant="table"` (danh sách) và `variant="cards"` trong `div.narrow` (sửa) — 3 of 3 danh sách, 2 of 2 trang sửa

Form sản phẩm against admin entity form — from `collections/new` + `collections/[id]`, 2 members:
- [ ] holder `div.narrow`, toolbar `h1.title` + `div.btnGroup` (`Link.btn.btnSecondary` "Quay lại danh sách"; trang sửa thêm nút xoá) — 2 of 2
- [ ] `div.stack`: form rồi panel "Outfit đang dùng mã này" (`AdminPanel`, hàng link tới `ADMIN_PATHS.outfitEdit`) — vị trí của `CollectionOutfitsPanel` (level 3)
- [ ] form — `form` với `styles.panel`, `noValidate`, `useFormSubmit().handle(productInputSchema, …)`, `FormError`; focus ô `[aria-invalid="true"]` đầu tiên sau lỗi — như `collection-form.tsx` (shared piece, 6 form)
- [ ] ô — `AdminFormField`; số dùng `input inputMode="numeric"`; đơn vị hoa hồng là `select` (Phần trăm / VND / Chưa xác minh); flash sale bằng `SettingsCheckboxField` (shared piece 3 file)
- [ ] hành động — `formActions`: `SaveStatusText` + `button.btn.btnPrimary` "Lưu" (không đổi nhãn) — 2 of 2 form có dòng trạng thái; sau lưu `useAdminToast().success`; tạo xong → `router.replace(productEdit(id))`, sửa xong → `router.refresh()`
- [ ] rời trang khi chưa lưu — `useUnsavedChangesGuard` + `ConfirmDialog` ("Rời trang khi chưa lưu?") + `useSaveShortcut`
- [ ] xoá — như `CollectionDeleteAction`: `button.btn.btnDanger` tự đổi nhãn "Đang xoá…", `ConfirmDialog danger` nêu số outfit dùng mã, `describeApiFailure` + `useRedirectOnUnauthorized`, toast rồi về danh sách

Trang nhập against admin tool page (chưa trang nào có; ghép form và bảng sẵn có):
- [ ] holder `div.container` (trang có bảng rộng; 3 of 3 trang có bảng dùng container); toolbar `h1.title` "Nhập từ Google Sheet" + `Link.btn.btnSecondary` về danh sách
- [ ] panel nhập (`AdminPanel`): loại dữ liệu là `select` trong `AdminFormField`; ô số outfit hiện khi chọn mapping; `textarea` để dán; `input type="file" accept=".csv,.tsv,.txt"`; hướng dẫn qua `hint`
- [ ] nút — `formActions`: "Xem trước" `btn btnSecondary`, "Lấy từ Google Sheet" `btn btnSecondary`, "Áp dụng" `btn btnPrimary`, tự đổi nhãn khi chờ ("Đang xem trước…", "Đang áp dụng…"); "Áp dụng" khoá khi chưa xem trước đúng nội dung hiện tại
- [ ] kết quả (`AdminPanel`): tóm tắt bằng `span.badge`; cột nhận được / không nhận / thiếu bắt buộc (thiếu bắt buộc dùng `StatusTag tone="error"`); bảng hàng theo mẫu bảng danh sách, hành động là `span.badge` (+`badgeOk` cho Tạo mới/Cập nhật), lỗi và cảnh báo của hàng bằng `StatusTag`; câu chung bằng `StatusMessage` hoặc `FormError`
- [ ] giá trị qua theme (`--space-*`, `--text-*`, `--admin-*`); không literal
- [ ] toast chỉ báo thành công, lỗi chỉ ở một kênh (`docs/code-standards.md`, mục hộp thoại/toast); link đứng riêng đạt vùng chạm 44px qua class sẵn có (`docs/code-standards.md`, điều khiển chạm); ô trống để trống như bảng cũ, không "—" (bổ sung 2026-11-30 theo kiểm tra UI)
- [ ] không copy từ collections: nút Lên/Xuống và câu "Bỏ bộ lọc để đổi thứ tự bộ sưu tập"

Sửa 2026-11-30 theo kiểm tra UI: hai câu rỗng khác nhau chỉ có ở 1 of 3 bảng (newsletter), không phải 3 of 3; `btnGroup` trong toolbar chỉ ở trang sửa; holder `narrow` của loading là 1 of 2; `import-tokens` có phân trang.

Search: S1 = `styles\.(container|narrow|toolbar|title|panel|stack|btnGroup)` trên `app/admin/(protected)/**/page.tsx`; S2 = `role="search"|listStyles\.filters`; S3 = `CollectionPagination|PaginationLinks`.
