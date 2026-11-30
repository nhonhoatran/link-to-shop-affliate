# Phase 04 — Web: trang `/<số>`, thẻ món theo SOP, editor outfit

## Context Links
- [plan.md](./plan.md) · [phase-01](./phase-01-shared-contracts-and-wiring.md)
- Hợp đồng: `packages/shared/src/outfit-schemas.ts`, `public-outfit-dto.ts`, `api-contract.ts`, `product-contract.ts` (`productApiUrl.byCode`), `sheet-import-contract.ts` (`MEDIA_FROM_URL_PATH`)
- Quy chuẩn UI: `docs/code-standards.md` mục "Giao diện (web)"; skill `ui-consistency` (checklist trước khi sửa UI)

## Overview
- Priority P1. Status: Done. Owner: agent C. Song song P2, P3, P5, P6 (API có thể chưa xong: test web mock `fetch`).
- Khách mở `under30ss.vn/15` thấy lookbook; thẻ món có giá, ảnh thẻ nền trắng; admin nhập số outfit, mã SP, biến thể, giá, flash sale, ẩn món, gợi ý prompt.

## Key Insights
- `buildOutfitMetadata` đã đặt canonical `/look/<slug>`: tái dùng cho `/<số>`.
- Route `app/(public)/[number]/page.tsx` nhận mọi path một đoạn chưa khớp route tĩnh: không phải số hợp lệ (`parseOutfitNumber`) → `notFound()` (giữ 404 như cũ).
- `toPublicOutfitDto` (P1) đã loại món `hidden` và thêm `price`; preview admin đi qua hàm này.
- `hooks/admin/editor-state.ts` đã 204 dòng: tách phần ánh xạ món sang file mới trước khi thêm trường.
- Hằng `POSTER_MAX_CARDS_PER_SIDE` ở `lib/poster/poster-constants.ts`; `formatVnd` ở `lib/format-vnd.ts`; nhãn tiến độ `OPS_STAGE_LABELS` ở `components/admin/ops/ops-copy.ts` (P1 tạo, chỉ import).

## Requirements
### Public
1. `/<số>`: loader `getOutfitByNumber` trong `lib/seo/public-data-loaders.ts` (cùng cách cache/tag/revalidate như `getOutfitBySlug`, gọi `apiUrl.publicOutfitByNumber`). Tách thân trang `/look/[slug]` thành component dùng chung (vd. `components/public/look-page-body.tsx`) để hai route render giống nhau. `generateMetadata` như trang slug.
2. Thẻ lookbook (`components/lookbook/lookbook-item-card.tsx`): dòng giá `formatVnd(price)` (`data-item-price`) dưới tên/dòng phụ, chỉ khi có giá; cả thẻ vẫn là một link. Ảnh thẻ nền trắng qua token mới (`--lookbook-card-image-bg: #ffffff` trong `styles/design-tokens.css`, kèm cỡ chữ giá). Chế độ `fill` của feed không vỡ bố cục.
3. Sheet "Mua đồ" (`components/feed/feed-shop-sheet.tsx`): hiện giá dưới tên khi có.
### Admin
4. Form tạo (`outfit-create-form.tsx`) và form thông tin (`outfit-details-form.tsx`): ô "Số outfit" (số nguyên 1–999999, để trống = không có). Form thông tin hiện link ngắn `<origin>/<số>` + nút sao chép khi có số; ghi chú khi outfit là nháp ("Link chỉ mở được khi outfit đã đăng"). Xoá số → PUT gửi `number: null`. Lỗi 409 `fields.number` hiện tại ô.
5. Editor state: `number`; món thêm `productCode`, `variant`, `price`, `isFlashSale`, `hidden`, `promptHint`; snapshot/dirty và `toOutfitInput` đầy đủ (trường rỗng bỏ khỏi body).
6. Form món (`item-edit-form.tsx`, tách file nếu > 200 dòng): Mã SP (tự in hoa) + nút "Điền từ danh mục" (`GET productApiUrl.byCode`) → điền link, giá, flash sale; điền tên khi tên đang rỗng hoặc tên mặc định `Món N`; 404 → "Chưa có mã này trong danh mục". Nếu SP có `imageUrl`: nút "Dùng ảnh shop" (`POST MEDIA_FROM_URL_PATH` `{ url, kind: 'item' }`) thay ảnh món, có trạng thái đang tải và lỗi. Biến thể, Giá (đ, số nguyên), "Giá flash sale", "Ẩn khỏi lookbook (giữ trong mapping)", "Mô tả cho prompt (tiếng Anh)".
7. Danh sách món (`item-list-panel.tsx`): nhãn "Ẩn", "Giá flash sale", "Chưa có giá"; cảnh báo khi một bên có > `POSTER_MAX_CARDS_PER_SIDE` món hiển thị ("Bên trái có 4 thẻ hiển thị; poster chỉ chứa tối đa 3"). Không chặn lưu.
8. Danh sách outfit (`outfit-list-table.tsx`, `outfit-list-filters.tsx`, `outfit-list-query.ts`, trang `outfits/page.tsx`): cột "#" (số), cột "Tiến độ" (`OPS_STAGE_LABELS`), lọc theo tiến độ (`stage`), gợi ý tìm "tên, slug hoặc #số".
9. Thanh công cụ editor (`outfit-editor-toolbar.tsx`): link "Vận hành" (`ADMIN_PATHS.outfitOps(id)`) và "Xuất PNG" (`ADMIN_PATHS.outfitPoster(id)`); khi đang có thay đổi chưa lưu, đi qua guard sẵn có.

## Architecture
- Gọi API phía client theo cách các hook admin hiện có (xem `hooks/admin/use-outfit-actions.ts`, `lib/api-client-*`). Không thêm dependency.
- Chữ giao diện tiếng Việt; dùng component form/field có sẵn (`AdminFormField`, `admin-form.module.css`).

## Related Code Files
- Sở hữu: `apps/web/src/app/(public)/[number]/**`, `app/(public)/look/[slug]/page.tsx`, `components/public/look-page-body.tsx` (mới), `lib/seo/public-data-loaders.ts`, `components/lookbook/**`, `components/feed/feed-shop-sheet*.{tsx,css}`, `styles/design-tokens.css` (chỉ thêm token lookbook), `components/admin/outfit-*.tsx`, `components/admin/item-*.tsx`, file mới trong `components/admin/` cho form món/editor, `components/admin/map-editor-state-to-public-dto.ts`, `hooks/admin/**`, `app/admin/(protected)/outfits/page.tsx`, `outfits/new/**`, `outfits/[id]/page.tsx`, test trong `apps/web/test/lookbook/**`, `test/public/**`, `test/app/**` (trang public/outfit), `test/admin/**` (outfit/món/danh sách), `test/hooks/**`.
- Chỉ đọc: `lib/admin-paths.ts`, `components/admin/admin-nav.tsx`, `lib/format-vnd.ts`, `lib/poster/poster-constants.ts`, `components/admin/ops/ops-copy.ts`, `packages/shared/**`.
- Không đụng: `components/admin/ops/**` (trừ import), `components/admin/poster/**`, `components/admin/products/**`, `components/admin/sheet-import/**`, `app/admin/(protected)/outfits/[id]/ops|poster/**`, `app/admin/(protected)/products/**`, `app/admin/(protected)/page.tsx`, `components/admin/overview/**`, `apps/api/**`.

## Implementation Steps
1. Chạy skill `ui-consistency:finding-patterns` cho editor outfit và lookbook trước khi sửa UI; ghi checklist vào `plans/reports/`.
2. Public: loader, route `/<số>`, component dùng chung, giá trên thẻ và sheet, token. Test.
3. Admin: tách editor-state, thêm trường, form, danh sách, toolbar. Test.
4. `pnpm --filter @under30ss/web typecheck`, `pnpm --filter @under30ss/web test`, `pnpm lint` (file của mình) đều đạt. Chạy `ui-consistency:verifying`.

## Todo List
- [ ] finding-patterns checklist
- [ ] `/<số>` + component dùng chung
- [ ] Giá trên thẻ, nền trắng, sheet Mua đồ
- [ ] Số outfit ở form tạo/thông tin + link ngắn
- [ ] Trường món + điền từ danh mục + dùng ảnh shop
- [ ] Danh sách món: nhãn + cảnh báo 3 thẻ/bên
- [ ] Danh sách outfit: cột #, tiến độ, lọc
- [ ] Toolbar link Vận hành / Xuất PNG
- [ ] Test, typecheck, lint, verifying

## Success Criteria
- Test web đạt (cũ + mới). `/15` hiện đúng outfit #15 đã đăng, `/015` và `/abc` 404. Không đổi bố cục khi món không có giá.

## Risk Assessment
- Snapshot visual e2e lookbook có thể đổi nếu token ảnh nền ảnh hưởng ảnh PNG trong suốt; P7 chạy lại.

## Security Considerations
- Link mua vẫn qua `affiliateLinkProps`. Không render dữ liệu vận hành ra trang public.

## Next Steps
- P7 e2e: `/<số>`, giá trên thẻ.

## UI checklist (ui-consistency, đọc 2026-11-30)

Bound: `apps/web` (app mount mọi trang) + `packages/shared` (không có UI). Component mới chủ repo duyệt 2026-11-30: `components/public/look-page-body.tsx`; `components/admin/copy-text-button.tsx` (đã có, P1).

`/<số>` against lookbook page (render giống `/look/[slug]` theo plan) — from `/look/[slug]`, 1 member of 1 candidate:
- [ ] thân trang — `LookPageBody` dùng chung: `PublicPage` → JSON-LD → `LookBreadcrumb` → `LookbookCard` > `LookbookLayout headingLevel="h1"` → `RelatedOutfitsSection` — thứ tự của trang named (level 3)
- [ ] giá trên thẻ — trong link của `LookbookItemCard`, sau dòng phụ: `span.itemPrice[data-item-price]`; bộ chữ như `.itemSubtitle` (cỡ qua token mới `--lookbook-price-size: var(--lookbook-subtitle-size)`, `font-weight: var(--font-weight-bold)`, `line-height: var(--lookbook-line-height)`, `color: var(--color-ink)`); token đặt trong `styles/design-tokens.css` như mọi `--lookbook-*` (level 4)
- [ ] nền ảnh thẻ — `.cardImage { background: var(--lookbook-card-image-bg) }`, token `#ffffff` trong design-tokens.css — SOP yêu cầu (level 1), viết qua token (level 4)
- [ ] sheet Mua đồ — giá dưới tên trong hàng sheet, class trong `feed-shop-sheet.module.css`, cùng token cỡ chữ
- [ ] hover/cursor không đổi: thẻ vẫn là một `a` qua `affiliateLinkProps` (level 4: card và hotspot cùng dùng)

Admin editor (vị trí mới trong vùng đã có):
- [ ] ô số outfit (form tạo, form thông tin) — `AdminFormField` + `input inputMode="numeric"`; link ngắn + `CopyTextButton label="Sao chép link"`; ghi chú bản nháp qua prop `hint` — `AdminFormField` dùng ở mọi form admin (level 4)
- [ ] cờ món "Giá flash sale", "Ẩn khỏi lookbook (giữ trong mapping)" — `SettingsCheckboxField` (`components/admin/settings/settings-checkbox-field.tsx`), shared piece 3 file; checkbox viết tay ở `section-fields.tsx`, `admin-entity-picker.tsx` là vai trò khác (level 4)
- [ ] ô mã SP, biến thể, giá, mô tả prompt — `AdminFormField`; nút "Điền từ danh mục", "Dùng ảnh shop" là `button.btn.btnSecondary` trong `div.btnGroup`, tự đổi nhãn khi chờ ("Đang điền…", "Đang tải ảnh…") — quy tắc ghi trong `save-status-text.tsx`; kết quả bằng `StatusMessage`, lỗi của nút bằng `FormError` (role=alert, 8 of 9 nơi báo lỗi thao tác nút; sửa 2026-11-30 theo kiểm tra UI, bản trước ghi nhầm `FieldError`)
- [ ] nhãn hàng món — `StatusTag tone="warning"` cho "Giá flash sale", "Chưa có giá" như "Chưa đặt điểm" (`sortable-item-row.tsx`; `StatusTag` dùng ở 2 file); món ẩn không mang "Chưa có giá" và "Chưa đặt điểm" (món ẩn có giá flash sale vẫn giữ nhãn "Giá flash sale"); món ẩn là `span.badge` trung tính "Ẩn khỏi lookbook" (không dùng chữ "Ẩn" vì trùng nút "Ẩn" = gỡ đăng trên thanh công cụ)
- [ ] cảnh báo quá 3 thẻ/bên — `p[role="status"]` với `formError formWarning` như `home-mode-notice.tsx` (class dùng chung)
- [ ] danh sách outfit — cột "#", "Tiến độ" theo `th[scope=col]` + `td[data-label]` của `outfit-list-table.tsx`; tiến độ là `span.badge` (+`badgeOk` khi "Đã xem số liệu"); lọc tiến độ là `select` trong `OutfitListFilters` như lọc trạng thái (3 of 3 bộ lọc dùng select trong form GET)
- [ ] link "Vận hành", "Xuất PNG" — `Link.btn.btnSecondary` trong thanh hành động editor; guard chưa lưu tự chặn link nội bộ (`use-unsaved-changes-guard.ts`)
- [ ] lỗi API theo trường — `scopeErrors(errors, 'items.<i>.')`; `number` thuộc tab "Thông tin" (`map-errors-to-editor-tabs.ts` đã đúng); câu tiếng Việt cho trường mới đã có ở `validation-messages.ts` (P1)
- [ ] giá trị qua theme: `var(--space-*)` (bước 4px: 4–64), `--text-*`, `--admin-*`; không literal ngoài nét 1px
- [ ] không copy: nút "Xem trang" mở tab mới vì là link ra trang khách; link nội bộ admin không mở tab mới

Search (apps/web/src): `StatusTag|SettingsCheckboxField|type="checkbox"|navigator\.clipboard|formStyles\.(formWarning|tag)|<AdminPanel|AdminFormField`.
