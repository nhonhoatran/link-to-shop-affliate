# Phase 05 — Web: trang vận hành, xuất PNG 1080 × 1920, nhắc xem số liệu

## Context Links
- [plan.md](./plan.md) · [phase-01](./phase-01-shared-contracts-and-wiring.md) · [phase-02](./phase-02-api-outfit-number-and-ops.md) (route tiến độ)
- Hợp đồng: `packages/shared/src/outfit-ops-contract.ts` (`outfitOpsUrl`, `applyOpsStepChange`, `OPS_GATE_MESSAGES`), `admin-stats-contract.ts` (`metricsDue`), `public-outfit-dto.ts`
- Có sẵn: `components/admin/ops/ops-copy.ts`, `lib/poster/poster-constants.ts`, `lib/format-vnd.ts`, `lib/admin-paths.ts`
- Ảnh poster tham chiếu bố cục: `assets-source/lookbook-samples/outfit-dramatic-reference.png` (người mẫu giữa, món hai bên, đường cong có mũi tên)
- Hình học đường nối web: `components/lookbook/compute-connector-paths.ts`

## Overview
- Priority P1. Status: Done. Owner: agent D. Song song P2–P4, P6; test mock `fetch`.
- SOP bước 4 (đo, kiểm, xuất PNG 1080 × 1920), duyệt 1–3, bước 5–6 (URL thật, đăng, xem số liệu sau 3–5 ngày, bàn giao), prompt tạo ảnh.

## Key Insights
- Hai trang con độc lập với editor (không dính trạng thái chưa lưu): `/admin/outfits/[id]/ops`, `/admin/outfits/[id]/poster`. Đọc bản đã lưu qua API admin.
- Tiến độ lưu ngay mỗi lần tick (API P2). Cổng chặn kiểm ở client bằng `applyOpsStepChange` để giải thích sớm, server vẫn là nơi quyết định.
- Canvas 2D: không cần thư viện. Font Be Vietnam Pro do `next/font` đổi tên family → đọc `getComputedStyle(document.documentElement).getPropertyValue('--font-be-vietnam-pro')`, chờ `document.fonts.load`. Ảnh `crossOrigin = 'anonymous'`; canvas bị "tainted" (ảnh khác origin khi `pnpm dev`) → báo lỗi rõ.
- Trang web lookbook chỉ vẽ đường nối khi `showArrows`; poster là ảnh tĩnh nên luôn vẽ đường nối + vòng tròn tại điểm, đầu mũi tên theo `showArrows`.

## Requirements
### Trang vận hành `/admin/outfits/[id]/ops`
1. Đầu trang: tiêu đề outfit, `#số` + link ngắn, trạng thái đăng, nhãn tiến độ; link về editor và "Xuất PNG". Cảnh báo: chưa có số ("Link TikTok `/<số>` chưa dùng được"); đã đánh dấu đăng TikTok nhưng outfit đang nháp ("Khách mở link trong comment ghim sẽ gặp 404"); tới hạn/quá hạn xem số liệu.
2. "Tiến độ": 8 mốc theo `OPS_STEP_COPY` (label + hint), ai/khi nào tick (giờ theo múi giờ admin), nút tick/bỏ tick. Mốc chưa tới lượt bị khoá kèm lý do; bỏ tick hỏi xác nhận vì xoá các mốc sau. Gần Duyệt 2 hiện checklist so ảnh với hàng thật (SOP): màu từng món đúng màu đã chọn; cổ/tay/độ dài áo; quần có đỉa hay cạp chun; màu dây/khoá thắt lưng; form rộng/ôm; không chữ/logo/watermark lạ.
3. "Bộ nội dung đăng" (một form, nút Lưu): caption (hook), hashtag, comment ghim (nút "Gợi ý" điền `Link từng món: <origin>/<số>` khi có số), link TikTok, ngày đăng (`input type=date`). "Ghi chú bàn giao" trong cùng form: gợi ý khung mã outfit, bước đã xong, file đang dùng, mục chưa kiểm, bước kế tiếp. Lỗi trường từ API hiện tại ô.
4. "Prompt tạo ảnh" (`lib/ops/*`, thuần, có test): mẫu SOP tiếng Anh giữ nguyên câu — Prompt 1 toàn thân (danh sách món hiển thị: `promptHint` hoặc `tên, biến thể`; ô Scene), Prompt 2 nửa thân (ô chi tiết cần nét), Prompt 3 cận giày (ô tiêu điểm), prompt sửa một món (chọn món + mô tả màu/chất liệu/kiểu dáng), prompt tách nền trắng (chọn món). Mỗi prompt có nút sao chép. Kèm danh sách "Luôn đính kèm": ảnh người mẫu gốc + 1 ảnh đã duyệt; ảnh shop từng món đúng màu (mã SP, biến thể). Không lưu ô nhập.
### Xuất PNG `/admin/outfits/[id]/poster`
5. Layout thuần (`lib/poster/poster-layout.ts`, có test): canvas 1080 × 1920 nền trắng; vùng người mẫu ở giữa (cắt kiểu cover, căn giữa); hai cột thẻ, mỗi bên ≤ 3 thẻ chia đều chiều cao; thẻ: ô ảnh vuông nền trắng (ảnh contain), tên in hoa đậm (≤ 3 dòng, cắt "…"), dòng phụ nghiêng (1 dòng), giá đậm. Hằng số kích thước gom một chỗ để chỉnh. Ánh xạ điểm `anchor` (0–100 trên ảnh gốc) sang toạ độ poster theo phần ảnh đã cắt.
6. Đường nối: Bézier như web (`curveRatio` 0.45) từ mép trong ô ảnh thẻ tới điểm; nét viền trắng dày phía dưới + nét đậm phía trên để nổi trên ảnh tối; vòng tròn tại điểm; mũi tên mở khi `showArrows`.
7. Kiểm tra trước khi xuất (`lib/poster/poster-checks.ts`, thuần, có test): chặn — không có món hiển thị; bên nào > `POSTER_MAX_CARDS_PER_SIDE`; món hiển thị thiếu điểm; điểm rơi ngoài phần ảnh sau khi cắt; ảnh không tải được. Cảnh báo — đường nối giao nhau (lấy mẫu Bézier thành đoạn thẳng, nêu cặp món); món thiếu giá; món thiếu link; outfit chưa đăng. Giá flash sale → phải tick "Đã báo admin về giá flash sale" mới bật nút tải (SOP: thông báo admin trước khi xuất).
8. Trang: xem trước canvas thu nhỏ, danh sách kiểm tra, nút "Tải PNG 1080 × 1920" → `under30ss-<số hoặc slug>-1080x1920.png` (`canvas.toBlob`). Dùng dữ liệu đã lưu, món `hidden` bị loại (dùng `toPublicOutfitDto` để giống trang khách).
### Tổng quan
9. Panel "Cần xem số liệu" trên `/admin` từ `stats.metricsDue`: số, tên, ngày đăng, nhãn "Quá hạn" khi `overdue`, link tới trang vận hành. Không có mục thì ẩn panel.

## Architecture
- `app/admin/(protected)/outfits/[id]/ops/page.tsx`, `.../poster/page.tsx` (server: tải outfit + ops; 404 khi không có), component client trong `components/admin/ops/**` và `components/admin/poster/**`. Gọi API như các trang admin hiện có (`app/admin/_lib/admin-api.ts` cho phía server; tạo `app/admin/_lib/admin-ops-api.ts` nếu cần).
- Vẽ canvas tách khỏi layout: `lib/poster/draw-poster.ts` (nhận context + layout), `lib/poster/load-poster-assets.ts`.

## Related Code Files
- Sở hữu: `apps/web/src/app/admin/(protected)/outfits/[id]/ops/**`, `.../outfits/[id]/poster/**`, `app/admin/(protected)/page.tsx`, `app/admin/_lib/admin-ops-api.ts` (mới), `components/admin/ops/**` (giữ `ops-copy.ts`, được bổ sung), `components/admin/poster/**`, `components/admin/overview/**`, `lib/poster/**` (giữ `poster-constants.ts`), `lib/ops/**`, test `apps/web/test/admin/ops/**`, `test/admin/poster/**`, `test/lib/poster/**`, `test/lib/ops/**`, test tổng quan liên quan.
- Chỉ đọc: `lib/admin-paths.ts`, `lib/format-vnd.ts`, `components/lookbook/compute-connector-paths.ts`, `packages/shared/**`.
- Không đụng: editor outfit, form món, danh sách outfit (P4), sản phẩm/nhập (P6), `apps/api/**`.

## Implementation Steps
1. `ui-consistency:finding-patterns` cho trang admin dạng form/panel; checklist vào `plans/reports/`.
2. Thư viện thuần (`lib/ops`, `lib/poster`) + test.
3. Trang vận hành + test component (tick, khoá, cổng, lưu nội dung, lỗi 409).
4. Trang poster + test (kiểm tra, flash sale, tải, lỗi ảnh). Render thử một poster thật bằng trình duyệt tự động nếu có stack, xem PNG bằng mắt, chỉnh hằng số.
5. Panel tổng quan + test.
6. `pnpm --filter @under30ss/web typecheck`, `test`, lint đạt; `ui-consistency:verifying`.

## Todo List
- [ ] finding-patterns checklist
- [ ] lib/ops prompt + test
- [ ] lib/poster layout, checks, crossing, draw + test
- [ ] Trang vận hành
- [ ] Trang xuất PNG
- [ ] Panel cần xem số liệu
- [ ] Test, typecheck, lint, verifying

## Success Criteria
- PNG đúng 1080 × 1920, có đủ thẻ, giá, đường nối, vòng tròn; kiểm tra chặn/cảnh báo đúng; tiến độ khoá đúng thứ tự.

## Risk Assessment
- jsdom không có canvas: test vẽ bằng context giả; kiểm hình thật ở P7.
- Font chưa tải → chờ `document.fonts.load` với timeout, vẫn vẽ bằng font dự phòng và báo.

## Security Considerations
- Chỉ admin. Không gửi ảnh/PNG ra ngoài. Link TikTok hiển thị qua `rel="noopener noreferrer"`.

## Next Steps
- P7 kiểm PNG thật và luồng tiến độ trên stack.

## UI checklist (ui-consistency, đọc 2026-11-30)

Bound: `apps/web` + `packages/shared` (không UI). Component mới chủ repo duyệt 2026-11-30: `components/admin/ops/*`, `components/admin/poster/*`, `components/admin/overview/overview-metrics-due-list.tsx`; dùng `components/admin/copy-text-button.tsx` (P1).

Trang vận hành và trang xuất PNG against admin detail page with panels (holder hẹp + toolbar + chồng `AdminPanel`) — from `collections/[id]` (toolbar) và `settings` (panel), 5 members (`collections/new`, `collections/[id]`, `settings`, `users`, `import-tokens`) of 7 candidates (`outfits/[id]` là editor có tab riêng; `not-found` không phải trang dữ liệu):
- [ ] holder `div.narrow` — 5 of 5 (S1)
- [ ] toolbar `div.toolbar` > `h1.title` (tên outfit) + `div.btnGroup` với `Link.btn.btnSecondary` ("Về trang sửa", "Xuất PNG" hoặc "Vận hành") — collections/[id] là trang duy nhất có nhóm nút (level 7)
- [ ] thân `div.stack` gồm các `AdminPanel` (section + `h2.panelTitle`) — shared piece, hơn 15 nơi (level 4)
- [ ] cảnh báo đầu trang — `p[role="status"]` với `formError formWarning` như `home-mode-notice.tsx`
- [ ] danh sách 8 mốc (vị trí chưa trang nào có) — `ol` các hàng: nhãn, `p.hint` (hint SOP), dòng ai/khi nào bằng `formatAdminDate(iso, ADMIN_TIME_ZONE, true)`, trạng thái `span.badge` (+`badgeOk` khi xong), nút `button.btn.btnSecondary` tự đổi nhãn khi chờ; mốc bị khoá: `disabled` + lý do qua `aria-describedby` tới `span.hint`, như nút "Đặt nổi bật" của editor
- [ ] bỏ tick — `ConfirmDialog` danger nêu các mốc sau sẽ bị xoá
- [ ] form nội dung đăng — `useFormSubmit` + `AdminFormField` + `FormError` + `formActions` (`SaveStatusText` + `button.btn.btnPrimary` "Lưu") + toast thành công (`useAdminToast().success`) + `useUnsavedChangesGuard`/`ConfirmDialog` + `useSaveShortcut`, như `collection-form.tsx` (shared piece, 6 form; dòng toast bổ sung 2026-11-30 theo kiểm tra UI)
- [ ] prompt — ô nhập `AdminFormField`; prompt trong `textarea readOnly` như ô token của `import-token-create-form.tsx`; `CopyTextButton`
- [ ] poster — panel "Xem trước 1080 × 1920" (canvas gốc 1080 × 1920, co bằng CSS `max-width`); panel "Kiểm tra trước khi xuất": mỗi mục `StatusTag tone="error"` (chặn) hoặc `tone="warning"` (cảnh báo) kèm câu giải thích; xác nhận flash sale bằng `SettingsCheckboxField`; nút `button.btn.btnPrimary` "Tải PNG 1080 × 1920" tự đổi nhãn khi chờ ("Đang tạo PNG…"); kết quả `StatusMessage`
- [ ] tổng quan — `AdminPanel id="overview-metrics-due" title="Cần xem số liệu"`, `ul` hàng như `OverviewRecentList` (class `recentList`, `recentRow`, `recentTitle`, `recentDate` của `overview.module.css`), "Quá hạn" là `span.badge`, ngày là `time`; ẩn khi rỗng — panel anh em (level 3)
- [ ] `loading.tsx` — `AdminSkeleton variant="cards"` trong `div.narrow`, như `collections/[id]` (`settings` dùng `variant="lines"` cho form dài; sửa 2026-11-30 theo kiểm tra UI)
- [ ] nút cuối panel xuất (Tải PNG) đặt trong `formActions` như mọi form; nút bị khoá nói lý do qua `aria-describedby`; nút lặp theo hàng (mốc, sao chép prompt) có tên truy cập riêng theo hàng
- [ ] giá trị qua theme (`--space-*`, `--text-*`, `--admin-*`); kích thước poster là hằng ở `lib/poster/*` (kích thước ảnh xuất, không phải giao diện)
- [ ] không copy: nút "Ẩn token" (chỉ dành cho token bí mật)

Search: S1 = `styles\.(narrow|container|toolbar|stack|btnGroup)` trên `app/admin/(protected)/**/page.tsx`; S4 = `useFormSubmit|AdminFormField|FormError|SaveStatusText|useUnsavedChangesGuard|ConfirmDialog|useAdminToast|describeApiFailure|apiFetch` (69 file, 274 lần trong apps/web/src).
