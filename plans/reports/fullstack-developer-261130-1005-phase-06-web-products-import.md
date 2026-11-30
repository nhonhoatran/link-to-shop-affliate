# Phase 06 report: web products + sheet import

## Files (all new)
- app/admin/_lib/admin-product-api.ts
- app/admin/(protected)/products/{page,loading}.tsx, new/page.tsx, [id]/{page,loading}.tsx, import/{page,loading}.tsx
- components/admin/products/: product-copy, format-commission, product-list-{query,filters,table}, product-form{,-fields,-state}, product-delete-action, product-usage-panel, products.module.css
- components/admin/sheet-import/: use-sheet-import, sheet-import-{form,result,rows-table}, sheet-import.module.css
- tests: test/app/admin-products-pages.test.tsx (6), test/admin/products/product-form.test.tsx (9), test/admin/sheet-import/sheet-import-form.test.tsx (11) = 26 pass

## Behaviour
- List: GET filter form (q, flashSale select), CollectionPagination keeps q/flashSale, table per checklist, external link new tab noopener noreferrer.
- Form: useFormSubmit + productInputSchema; code auto upper; numbers parsed (bad text -> schema message on field); empty optional fields omitted (PUT replaces); 409 fields.code/affiliateUrl land on fields; toast adds "Đã cập nhật giá/link cho N outfit"; unsaved guard, Ctrl+S, delete dialog with usage count.
- Import: apply enabled only when preview matches current kind/outfit/text, no missing required, create+update >= 1, not yet applied; reason line shown. File read via File.text(), > SHEET_IMPORT_MAX_CHARS blocked client-side (also for paste). Preview table max 500 rows + "…còn N hàng". Text held in React state only.

## Verification
- web typecheck: my files clean; only errors are test/admin/admin-hooks-and-list-query.test.tsx (missing `stage` in OutfitListQuery) = other agent's file.
- eslint on my src+test files: clean. Full web suite not run (focused files only).

## Notes / open questions
- Imported copy constants (import page strings) also live in product-copy.ts (~100 lines).
- Edit page does not remount form on refresh (key = id, like collections); after save, header code title updates via refresh but form keeps local state.
- Edit page delete usage count = usage.items.length (outfits), matches API usage response.
- Mapping apply: result.messages shown as warnings when applied, as errors on preview.
