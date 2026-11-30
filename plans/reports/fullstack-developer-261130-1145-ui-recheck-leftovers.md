# UI re-check leftovers: item -> change -> test

1. Mã SP locked: `products/product-form-fields.tsx` `disabled` -> `readOnly` (hint via control aria-describedby kept). Tests: product-form.test.tsx, admin-products-pages.test.tsx now `toHaveAttribute('readonly')`.
2. "Mã outfit": validation-messages.ts (number, outfitNumber), outfit-service.ts duplicate -> "Mã outfit #n đã dùng cho outfit khác", ops-copy.ts "Đặt mã outfit…", api mapping-sheet-import-service.ts "Thiếu mã outfit" (user-facing message). Counts ("Số outfit" column/setting labels) left: they mean a count, not the code. Tests: outfit-number.test.ts (API), sheet-import-form, validation-messages-operations-fields, ops-review-fixes.
3. "Giá flash sale": FLASH_SALE_LABEL, import field labels (product-copy.ts), product-list-filters label, sortable-item-row tag. Tests: admin-products-pages, outfit-editor-number-and-ops-ui.
4. sheet-import.module.css `.tags` -> inline-flex.
5. Delete dialog names product: `buildProductDeleteMessage(name)` -> `Xoá sản phẩm "<tên>"?`; ProductDeleteAction prop `code` -> `name`; page passes product.name. Usage table header "Outfit" -> "Tên". Test: product-form.test.tsx asserts dialog name.
6. Ops/poster:
   - R1 `.summary` margin-bottom var(--space-3).
   - R2 names "<action> <row>" no colon (stepButtonName, copyPromptLabel); tests in ops-automation, ops-workspace-steps, ops-content-and-prompts.
   - R3 "Luôn đính kèm" is h3.panelTitle; test ops-review-fixes asserts heading.
   - R4 `.factList`/`.attachList` merged into `.bulletList` (ops-step-row, ops-prompts-panel).
   - R6 poster disabled reason moved into the formActions row beside the button.
   - R7 one StatusMessage (checks panel) "Đang tải ảnh…" then empty; reason only when ready. Test poster-export-panel updated.
7. design-tokens.css: --lookbook-card-image-bg moved into Colors group, value unchanged.
Plans: phase-06 lines 18, 66, 67, 84; phase-04 lines 28, 85 updated.

Verify: web typecheck clean; web tests 1004/1005 first run, the 1 failure (ops-review-fixes, R3 expectation) fixed, re-ran ops/poster/products suites 68/68 green (full web suite not re-run after that fix); API 482/482; eslint 0 errors, 2 warnings in apps/web/test/admin/outfit-editor.test.tsx (pre-existing, not touched by me).

Deviation: R7 "Đang kiểm tra…" step dropped (POSTER_CHECKING, loading reason removed): there is no separate checking phase (checks are computed synchronously once images load), so text goes loading -> empty.

**Status:** DONE_WITH_CONCERNS
**Summary:** All 7 items and both plan files applied; typecheck, API tests and eslint clean.
**Concerns/Blockers:** Full web suite not re-run after the final one-test fix (affected suites pass). R7 "Đang kiểm tra…" has no separate phase, so it was removed.
