# Phase 04 report: web public + outfit editor

## Files
New: app/(public)/[number]/page.tsx, components/public/look-page-body.tsx, hooks/admin/editor-item.ts (item mapping split out), hooks/admin/use-item-product-actions.ts, components/admin/item-product-fields.tsx, components/admin/outfit-short-link.tsx.
Edited: look/[slug]/page.tsx (uses LookPageBody), lib/seo/public-data-loaders.ts (getOutfitByNumber), design-tokens.css (+--lookbook-price-size, --lookbook-card-image-bg), lookbook.module.css (.cardImage bg, .itemPrice), lookbook-fill.module.css (price size follows feed subtitle size), lookbook-item-card.tsx, feed-shop-sheet.tsx + css, hooks/admin/editor-state.ts (200 lines), use-outfit-actions.ts, map-editor-state-to-public-dto.ts, item-edit-form.tsx, item-list-panel.tsx, sortable-item-row.tsx, outfit-create-form.tsx, outfit-details-form.tsx, outfit-editor-toolbar.tsx, outfit-list-{filters,table,query}, outfits/page.tsx.
All paths under apps/web/src.

## Behaviour
- `/<n>`: parseOutfitNumber else notFound (015, abc, 0, -1, 1000000, 1.5 never hit the API); API 404 -> notFound; same body + metadata as slug page (canonical /look/<slug>).
- Price: `span[data-item-price]` in the card link (formatVnd), only when price set; sheet row price under name. Card image bg white via token.
- Editor state: `number` (text) + `initialNumber`; blank + stored -> PUT `number: null`; blank + none -> key absent. Snapshot treats null == absent. save() validates with outfitInputSchema (number null stripped for validation, re-added to body), so `featured:false` still sent as before.
- Item fields: productCode (auto upper-case), variant, price (text; "289.000" accepted; non-integer -> -1 so schema rejects, message from validation-messages), isFlashSale, hidden, promptHint; empty fields omitted.
- "Điền từ danh mục": GET by-code; fills code, link (if non-empty), price, flash sale, name only when empty or "Món N"; 404 -> "Chưa có mã này trong danh mục"; "Dùng ảnh shop" appears only after a lookup returned imageUrl; POST MEDIA_FROM_URL_PATH, busy labels, errors via FieldError; useRedirectOnUnauthorized on both.
- Item rows: "Ẩn" badge, StatusTag "Flash sale", "Chưa có giá"; hidden items no longer show "Chưa đặt điểm". Per-side warning (visible items only, role=status formWarning); not blocking.
- Outfit list: "#" and "Tiến độ" columns (badgeOk for metricsReviewed), stage select filter, `stage` forwarded to API and pagination links, search hint "Tên, slug hoặc #số".
- Toolbar: Link.btn.btnSecondary "Vận hành" / "Xuất PNG" (same tab; unsaved guard intercepts).
- Short link `<origin>/<n>` + CopyTextButton "Sao chép link" uses the SAVED number (initialNumber); draft note in field hint.

## Tests
New: outfit-number-page (9 incl. each 404 case), lookbook-item-price (2), item-product-fields (9), outfit-editor-number-and-ops-ui (13), outfit-number-and-item-fields-state (6), +1 feed-shop-sheet, outfit-list-table updated (7 columns, +1).
Typecheck clean. eslint clean on my files. Full web suite: 833 pass, 3 fail, all in test/app/admin-overview-page.test.tsx (phase 05/overview owner, not my files).

## Checklist deviations
None known. `OutfitListQuery.stage` is optional (not required) so existing callers/tests compile.

## Open questions
- Short link shows only for a saved number (typed-but-unsaved gives no link); confirm that is wanted.
- Price in fill mode uses subtitle token; e2e visual snapshots may shift (white card bg, price line) for P7.
- editor-state.ts is exactly 200 lines.
