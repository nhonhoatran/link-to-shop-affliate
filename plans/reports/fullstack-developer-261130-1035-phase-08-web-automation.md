# Phase 08 web report: automation UI (requirements 10-13)

## Files (apps/web/src)
New: `lib/ops/{ops-facts,ops-mapping-tsv,apply-tiktok-url-change}.ts`, `components/admin/ops/{ops-link-check,ops-link-check-table,ops-lookbook-tools}.tsx`.
Edited: `components/admin/ops/{ops-copy.ts,ops-step-row,ops-steps-panel,ops-workspace,ops-content-form}.tsx`, `ops.module.css`; `components/admin/sheet-import/{use-sheet-import.ts,sheet-import-form.tsx}`; `components/admin/products/product-copy.ts` (Google import copy); `app/admin/_lib/admin-product-api.ts` (`getGoogleSheetSyncStatus`); `app/admin/(protected)/products/import/page.tsx` (async, passes status); `app/admin/(protected)/outfits/[id]/ops/page.tsx` (passes modelImage, side, order, anchor, isFlashSale).
Tests: new `test/lib/ops/{ops-mapping-tsv,ops-facts}.test.ts`, `test/admin/ops/ops-automation.test.tsx`, `test/admin/sheet-import/sheet-import-google.test.tsx`; edited fixtures in `test/admin/ops/*`, `sheet-import-form.test.tsx`, `test/app/admin-products-pages.test.tsx`.

## Behaviour
- Import: status fetched server-side with cookie; any non-401 failure = null = "not configured" (pasted import must keep working, also when web ships before API). Configured: "Lấy từ Google Sheet" button next to Xem trước, acts on the selected data type (products ignores textarea; mapping needs outfit number), hint shows the tab name. Not configured: one hint line, no button. Hook keeps the source of the last preview; "Áp dụng" posts to the same source's apply endpoint and stays locked unless kind/outfit number (and text for pasted) match the preview.
- Ops "Tự kiểm": pure `buildStepFacts` (reuses `runPosterChecks` with no failed images) rendered under each milestone; imagesApproved has none. lookbookChecked row also has the poster page link and "Sao chép mapping cho Sheet" (CopyTextButton). urlVerified row: last-run summary line (time, page status, ok/error/unverified counts), "Chạy kiểm tra đích đến" (pending "Đang kiểm tra…") POST then table (caption srOnly, th scope, data-label, badge/StatusTag), unverified note. Tick gates untouched.
- TSV: header per spec, left then right column, order 1-based per side over all items, X/Y = percent/100 rounded 3 decimals, hidden = "Không", tabs/newlines in cells replaced by space.
- Post date: first link (empty to value) with empty date sets today (admin zone); editable afterwards.

## Verification
- typecheck pass. eslint on all owned files: 0 errors (after last fix, 1 warning removed).
- Focused: lib/ops, admin/ops, admin/sheet-import, admin-products-pages = all pass. Full suite result in Status below.

## Notes
- `OpsWorkspaceProps.outfit` now requires `modelImage` and items need `side`/`order` (fixtures updated).
- Link-check POST sends `{}` JSON body.
- Not verified against the live API (mocked fetch only).
