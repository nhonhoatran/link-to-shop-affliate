# Web review fixes (apps/web only)

Verify: typecheck pass; web tests 1005/1005 (140 files; last full run 1003 + 2 test-helper slips fixed and re-run green); `eslint apps/web` 0 errors, 2 warnings (existing, in `test/admin/outfit-editor.test.tsx`).

## Review items
| Item | Change | Test |
|---|---|---|
| H1 | New `lib/parse-whole-vnd-text.ts` (strip spaces . , đ ₫ vnd; digits only else null). Used by product form price/soldCount/stock and by item editor `parsePriceText`. Commission keeps decimal-comma (`toDecimal`) | `test/lib/parse-whole-vnd-text.test.ts` (289.000, 289,000, 289 000, 289000đ, 289.000 ₫, "", abc, product + item paths); product-form edit test sends 259.000 as 259000 |
| M3 | `ProductFormFields codeLocked` on edit: disabled input + hint "Mã SP không đổi được sau khi tạo"; create unchanged | product-form.test (locked/enabled, code still sent), products-pages edit test |
| M4 | `ops-mapping-tsv.ts` `textCell`: code/variant/name starting `= + - @` get leading `'` | ops-mapping-tsv.test (4 prefixes, normal text untouched) |
| M5 | `patchFromProduct` uses shared `catalogueItemFields`: no price clears input, isFlashSale mirrors, link only when non-empty | item-product-fields.test |
| L9 + D4 | `OutfitShortLink({number, origin})` (no window.location); editor page passes `getWebEnv().SITE_URL` through `OutfitEditor siteUrl` -> `OutfitDetailsForm`; ops summary uses same component | outfit-numbers-and-preview.test, ops-review-fixes.test, editor test (`https://site.test/15`) |
| L10 | dropped "(sau 3–5 ngày)" from notice and from the step-6 hint | ops-review-fixes.test |
| L11 + D11 | step buttons `aria-label` "<step label>: <button>"; `CopyTextButton ariaLabel` -> "Sao chép prompt: <prompt title>" | ops-automation (8 distinct names), ops-content-and-prompts (5 distinct) |
| L12 | keys `index:message` in sheet-import result + rows table | sheet-import-form.test (duplicate messages, no key warning) |
| L13 | `numberFromText` (editor) / create form / import form use `parseOutfitNumber` (-1 when invalid) | outfit-numbers-and-preview.test (1e3, 0x10, 015, 12.5) |
| L14 | poster checks use decoded model size when loaded (>0), stored size otherwise | poster-export-panel.test (square decoded image -> narrower crop) |
| L15 | `REVOKE_DELAY_MS = 10_000` | `test/lib/poster/export-poster-png.test.ts` |

## Ops / poster
D1 prompt box = shared `.control`, `.promptText` + `--font-mono` removed. D2 prompt titles `h3.panelTitle`. D3 content form `toast.success("Đã lưu bộ nội dung đăng")`. D5 stage badge `badgeOk` at metricsReviewed. D6 second poster link removed (`OpsLookbookTools` is just the mapping copy button, D7 standalone). D8 one `.listCaption` for Tự kiểm / "So ảnh với hàng thật trước khi duyệt" / "Luôn đính kèm". D9 `buildStepFacts` takes `timeZone`, uses `formatAdminDate` (`formatIsoDay` removed; output is now vi-VN short, e.g. `3/12/26`). D10 link-check status always `span.badge` (+badgeOk). D12 "Gợi ý" disabled reason via `aria-describedby`. D13 "Thông tin outfit", column "Đích đến / mã HTTP", "chưa có giá". D14/P5 strings moved into `ops-copy.ts` and new `poster/poster-copy.ts`. P1 download button in `formActions` with result line. P2 disabled reason (`loading` / `blocked` / `flashUnconfirmed`) via aria-describedby. P3 `StatusMessage` stays mounted for "Đang tải ảnh…" / "Đang kiểm tra…". P4 "Chưa có giá", "Chưa có link affiliate". Tests: ops-review-fixes.test.tsx, poster-export-panel.test.tsx (new describe), ops-facts/automation updates.

## Editor / list
A1 create hint mentions draft + short link after publishing. A2 label "Mã outfit" (create, details, import form, `outfitNumber` field label). A3 fill buttons in `styles.btnGroup`. A4 "Giá (đồng)", "Ví dụ: P23." A5 "món hiển thị". A6 (superseded by later decision 7): empty cells stay empty (outfit list already `''`; product list/import tables no "—"). A6a hidden items no "Chưa có giá". A7 posted stage label "Đã đăng TikTok". A8 hint removed, label "Tìm theo tên, slug hoặc #số". C1 fill failures in `FormError` (role=alert); empty code marks Mã SP invalid (`codeError`). C2 badge "Ẩn khỏi lookbook". O1 live preview counts only visible items. O2 feed photo slide shows `formatVnd` price (`.itemPrice`, `data-item-price`). Tests: outfit-editor-number-and-ops-ui, item-product-fields, outfit-numbers-and-preview, feed-item-photo-price.

## Later messages
- Import result: `missingRequired: ['outfitNumber']` / change key shown as "Mã outfit" (`SHEET_FIELD_LABELS`); test in sheet-import-form.test (apply stays locked).
- Products/import (11 decisions): (1) failed apply no longer toasts; (2) `.tags` holder for StatusTags (result + rows); (3) "Mở trang bán: <tên>" and "Mở ảnh" use `titleLink` (44px); (4) Google button after "Xem trước"; (5) usage panel is a table (caption, th scope, data-label, empty row); (6) `normalizeProductCode`, shop image in `listStyles.thumb`, CSS comment fixed, `parsePageParam`, `getGoogleSheetSyncStatus` via `adminGet` in try/catch (NEXT_REDIRECT digest rethrown so 401 still redirects); (7) empty cells empty, product-code cell `data-label=""`; (8) flash sale = warning `StatusTag`, flag named "Giá flash sale" (form, filter option); (9) back link "Quay lại danh sách", create toast "Đã tạo sản phẩm", edit h1 = product name; (10) "Thiếu cột bắt buộc:" is `span.hint` in the tags holder; (11) import form focuses first invalid field, "Mã outfit" digits only, maxLength 6; (12) badge "Đã cập nhật giá/link cho N outfit". Toast long form now comma-style without trailing period ("Đã lưu sản phẩm, đã cập nhật giá/link cho N outfit"). Tests in sheet-import-form.test, admin-products-pages.test, product-form.test.

## Notes
- `OutfitEditor` now has a required `siteUrl` prop (existing tests updated).
- D9: `metricsDueOn` is a calendar day; `formatAdminDate` with a negative-offset ADMIN_TIME_ZONE would show the previous day (fine for Asia/Ho_Chi_Minh). Overview list uses `'UTC'` for that reason; ask if you want the same here.
- Not done: ops link-check table keeps "—" for empty destination/note (decision 7 named only the outfit list and product tables).
- No edits outside apps/web.

**Status:** DONE_WITH_CONCERNS
**Summary:** All listed review, ops/poster, editor/list and later products/import items are implemented with tests; typecheck, 1005 web tests and eslint (0 errors) pass.
**Concerns/Blockers:** D9 day-string timezone caveat above; ops link-check table still shows "—" for empty cells.
