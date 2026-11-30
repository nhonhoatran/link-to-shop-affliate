# Phase 03 report: API products, sheet import, image from link

Status: DONE_WITH_CONCERNS. Typecheck clean. Full API suite: 52 files / 423 tests pass (mine: 6 files / 130 tests).

## Files
New src: models/product-model.ts; services/product-mapper.ts, product-service.ts, product-propagation-service.ts, remote-image-fetch-service.ts; services/sheet-import/{sheet-cell-parsers, sheet-table, sheet-aliases, sheet-import-result, product-sheet-row, product-sheet-import-service, mapping-sheet-row, mapping-sheet-import-service}.ts.
Edited: routes/admin-product-routes.ts, routes/admin-sheet-import-routes.ts, routes/admin-media-routes.ts (+POST /from-url), db/mongo-connection.ts (import + ProductModel.createIndexes()).
Tests: products-catalogue (14), sheet-import-parsers (23), sheet-import-products (11), sheet-import-mapping (11), remote-image-fetch (64), media-from-url (7); helpers/fake-https.ts, helpers/product-fixtures.ts.

## Endpoints (all behind requireAdmin)
- GET/POST /api/admin/products; GET/PUT/DELETE /:id; GET /by-code/:code; GET /:id/usage. POST/PUT return ProductWriteResponse with propagatedOutfits.
- POST /api/admin/sheet-import/products/{preview,apply}; /mapping/{preview,apply} -> SheetImportResult.
- POST /api/admin/media/from-url -> 201 MediaUploadResponse; 400 fields.url (Vietnamese).

## Alias tables as implemented (normalised headers)
As in the spec, in sheet-aliases.ts. Product: code, name, affiliateUrl, imageUrl, price, soldCount, stock, variants, commission, note, flashSale. Mapping: outfitNumber, productCode (same as code), variant, order, displayName, onLookbook, side, x, y. Header row = row (of first 10) with most distinct known fields, min 2; first column wins per field, repeats go to unknownHeaders.

## Behaviour notes / decisions
- Delimiter: tab if any of the first 10 non-empty lines has a tab, else comma (a title row above the header has no tab).
- Price cell may contain "flash" ("Flash 199k", "199k (flash sale)"): the word is stripped before parsing and turns isFlashSale on (when there is no flash column).
- Ratio: values <= 1 are ratios, >1 up to 100 percent, "%" always percent. Anchor = ratio*100 rounded to 2 decimals.
- Commission plain number: value kept, unit unset, warning; same number re-imported keeps a unit someone verified.
- Product import: error rows do not block good rows. Apply recomputes from text; unchanged rows are not written or propagated.
- Mapping import: empty outfit cell (when an outfit column exists) = skip "Thiếu số outfit"; repeated code in one outfit = error on the 2nd row; item name > 80 = row error. New item side = emptier side (tie left), order = max+1 on that side. A blocked rule check fetches nothing and writes nothing (placeholder image used for validation).
- Remote fetch: guard runs in the connect-time `lookup` (all addresses must be public); IP literals checked before connect; extra block 64:ff9b::/96 (NAT64). Overall timeout covers redirects + body.
- Propagation: updateMany by _id with arrayFilters, timestamps:false; tested updatedAt unchanged; revalidate in batches of 10 outfits.

## Concerns / open questions
1. Mapping apply calls updateOutfit (owned by P2), which writes with timestamps, so updatedAt of the outfit DOES change on a mapping apply (same as an editor save). The lead's note says "any outfit write must not change updatedAt", the spec says call updateOutfit. If it must not bump, P2 needs a `touch: false` option on updateOutfit; I did not assert updatedAt for mapping. Propagation (the product path) is tested to not change it.
2. Empty outfit-number cell in the mapping sheet is skipped (no inheritance from the row above for merged cells). Easy to change if the real sheet merges cells.
3. Renaming a product code via PUT does not rewrite outfit items that still carry the old code.
4. Actual Sheet headers unverified; preview lists recognised columns/unknownHeaders.
5. File ownership: nothing outside the allowed list was edited. mongo-connection.ts: only import + createIndexes (no init()).

**Status:** DONE_WITH_CONCERNS
