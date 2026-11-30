# API review fixes (SOP ops workflow)

Verify: shared 243 pass; api typecheck clean; api 56 files / 482 tests pass; eslint apps/api packages/shared 0 errors/0 warnings. No shared changes, no new deps, web/docs untouched.

| Item | Change | Test |
|---|---|---|
| M5 | `product-propagation-service.ts` and `mapping-sheet-row.ts` `applyCatalogue` use `catalogueItemFields`. Same semantics: price mirrors (absent clears), flash mirrors, link only when product has one. | existing propagation tests; `sheet-import-mapping-guards` (mirror case) |
| M1 | New `sheet-import/mapping-outfit-write.ts`: `findOneAndUpdate({_id, updatedAt}, {$set:{items}})`; no match -> 409 "Outfit vừa được sửa ở nơi khác, hãy xem trước lại". `outfitUpdateSchema` still validates composed outfit; published revalidation kept. | `sheet-import-mapping-guards`: status/title changed during image fetch is not overwritten (409); only items written |
| M2 | `importMappingSheet(..., { requireOutfitColumn })`; Google sync passes true -> `outfitNumber` in `missingRequired`, nothing applied. Paste stays optional. | guards test (service level, both modes) |
| M3 | `updateProduct` rejects code change: 400 VALIDATION_ERROR, `fields.code` "Không đổi mã SP sau khi tạo; hãy tạo mã mới". | `products-catalogue` (replaced old 409-rename test) |
| M6 | `collectProductPropagation` (no revalidate) + `revalidateOutfits` (dedupe by slug, batches of 10). Product import collects across rows, revalidates once in `finally`. `propagateProductToOutfits` kept as wrapper for routes. | `sheet-import-products`: one revalidate hit, outfit once, draft excluded |
| L1 | `guarded-https.ts` blocklist: ::/96, ::ffff:0:0:0/96, 64:ff9b:1::/48, fec0::/10, 2002::/16, 100::/64, 2001::/32, 2001:10::/28, 2001:20::/28 (plus prior ranges). | `remote-image-fetch`: each probe form blocked, public 2001:4860/2a00 allowed |
| L2 | Redirect hop: `response.destroy()` + `req.destroy()`. Fake network now records `responses`. | `remote-image-fetch`: hop responses destroyed |
| L3 | Client refuses >5,000 rows or >60 cols (502, vi message); body read capped at 8 MiB (content-length and streamed). | `google-sheets-client-limits` |
| L4 | 401 from Sheets: drop cached token (only if it is the one used), retry once with fresh token; second 401 -> 502. | `google-sheets-client-limits` |
| L5 | Product row: with price or note column and no flash column, `isFlashSale = /flash/ in price/note`; neither column -> keep. | `sheet-import-products` (set, clear, keep) |
| L6 | Removed dead `claimed` set (kept `seen`). | existing mapping tests |
| L7 | Anchor compare tolerance 0.05 (`sameAnchor`); within tolerance keeps stored anchor, so no write/updatedAt bump. | guards test: round trip unchanged + updatedAt equal; real move updates |
| L8 | Doc comment on `parseMappingRow` fixed (blank "Có trên lookbook" hides). | n/a |
| L17 | `models/outfit-ops-schema.ts` holds ops/link-check docs+schemas; `outfit-model.ts` 112 lines, re-exports the types. | typecheck + suite |
| L18 | `listMetricsDue` `.select(DUE_FIELDS)`; public by slug/number/id/featured/feed `.select({ ops: 0 })` (`PUBLIC_EXCLUDE`). | existing admin-stats/public tests |
| Q3 | `toSheetRange`: bare tab name -> `'0. product'` (quotes doubled); ranges with `!` or leading `'` unchanged. | limits test: helper cases + requested URL; `google-sheet-sync` URLs updated |
| Q4 | Merge keeps `=HYPERLINK(` (case-insens.) like `=IMAGE(`; `extractLinkUrl` for affiliate column, `extractImageUrl` also reads HYPERLINK; pasted text too. | parsers test, limits merge test, products import test |

Notes: web should show the field label for `missingRequired: ['outfitNumber']` (raw key, same as `productCode`). Pre-existing dev-only vite CJS warning unrelated.

**Status:** DONE
**Summary:** All 17 API items implemented with tests; shared, typecheck, full API suite and eslint are clean.
**Concerns/Blockers:** none
