# UI consistency check: products list, product form, sheet import (phase 06)

- Checker: a separate agent. It did not write these pages and ran no calibration (that belongs to the dispatcher).
- Checklist: "UI checklist" in `plans/261130-0921-sop-ops-workflow-support/phase-06-web-products-and-sheet-import.md` (lines 58-89), walked in its own order.
- Bound: `apps/web` + `packages/shared`, as the checklist says. Reference family: collections list/new/[id], newsletter list, outfits list.
- Written rules read where the checklist was silent: `docs/code-standards.md` (toast :212-213, 44px target :219, barrel :291). The project has no `DESIGN.md`.
- No text in the pages or the plan was addressed to the checker.
- "Level" means the level in `ui-consistency:decisions`, *The order*: 1 = the request, 3 = the named reference, 4 = a shared piece over a copy, 6 = the majority.

## 1. `/admin/products`: list page

Files: `app/admin/(protected)/products/page.tsx`, `loading.tsx`, `components/admin/products/product-list-{query,filters,table}`, `product-copy.ts`, `format-commission.ts`.

Checklist lines 63-70: holder, toolbar + btnGroup, panel, GET filter form, table markup, `CollectionPagination`, server read and loading all match. Differences:

- **Edit-link cell has a label.** `product-list-table.tsx:42` writes `data-label="Mã"` on the code link. On phone-width cards it reads "Mã: P01".
  - Family: the title-link cell is `data-label=""` in 3 of 3 tables (`collection-list-table.tsx:48`, `outfit-list-table.tsx:43`, `collection-outfits-panel.tsx:121`). Level 6 and the reference.
  - This may be on purpose, because the row has a separate "Tên" cell.
- **Missing values are shown as "—".** `product-list-table.tsx:12`, `:49`, `format-commission.ts:12`.
  - Family: an empty cell. Seen in `outfit-list-table.tsx:42`, `:58` and `newsletter-list-table.tsx:58`, `:60`: 2 of 2 tables that have optional cells, 4 cells in all. Level 6.
  - Only the tables new in this plan write "—": this one, the import rows table and `ops-link-check-table.tsx:46,48`.
- **"Flash sale" uses the success colour.** `product-list-table.tsx:51` gives the badge `badgeOk` (`--admin-success`).
  - Family: `badgeOk` marks the state an entry should reach: "Đã đăng" (3 files) and "Đang nhận tin" (newsletter). That is 4 of 4 committed uses.
  - The outfit item list written in P4 shows the same flag as `StatusTag tone="warning"` (`sortable-item-row.tsx:42`).
  - Checklist line 67 names `span.badge` only, not the ok tone.
- **"Mở trang bán" link: target size and name.** `product-list-table.tsx:59-61` is a plain `<a>` with no class.
  - Target size: the code sets no height, so the link gets the inherited 24px line box. `code-standards.md:219` asks for at least 44px for admin controls (`--admin-control-height`). Every other standalone admin link reaches 44px through a class: `titleLink`, `.btn`, overview `.viewAll` / `.recentTitle`, sidebar `.link` (20 of 20). The only other classless link sits inside a sentence (`home-mode-notice.tsx:12`).
  - Name: the same visible text repeats on every row. The family's per-row controls name their row in `aria-label`: 5 of 5 across 3 files (`collection-order-buttons.tsx:46,52`, `newsletter-row-actions.tsx:59,69`, `collection-outfits-panel.tsx:135`).
- **Words (minor, screen-reader only).** The column header is "Link trang bán" (`product-list-table.tsx:28`). The same field is called "Link affiliate" in 3 places: `product-form-fields.tsx:44`, `item-edit-form.tsx:59`, and `product-copy.ts:66`.
- **Page parsing (no visible effect).** `product-list-query.ts:14,18` parses `page` inline.
  - The shared `parsePageParam` (`collection-list-query.ts:19`) is used by the reference and newsletter (`newsletter-list-query.ts:3,22`): 2 of 3 family queries. Outfits inlines it. Level 4.

## 2. `/admin/products/new` and `/admin/products/[id]`: product form, delete, usage

Files: `new/page.tsx`, `[id]/page.tsx`, `[id]/loading.tsx`, `product-form{,-fields,-state}`, `product-delete-action.tsx`, `product-usage-panel.tsx`, `products.module.css`.

These match the checklist:

- Lines 73, 75, 78, 79: holders and toolbars, the form flow (`useFormSubmit`, focus on the first invalid field, `FormError`), the leave guard with its words, and the delete action. The delete action matches `CollectionDeleteAction` line for line.
- Line 77: `SaveStatusText` plus a "Lưu" button that keeps its label, `router.replace` after create and `router.refresh` after save.

Differences:

- **Usage panel is a list, not a table.** `product-usage-panel.tsx:15-27` writes `ul.usageList > li.usageItem` (new CSS `products.module.css:23-37`). Its empty state is `p.hint` (`:13`).
  - The reference at this position (`CollectionOutfitsPanel`, `collection-outfits-panel.tsx:92-146`), like every other admin outfit listing, writes `table.table[role=table]` with `caption.srOnly`, `th[scope=col]`, `td[data-label]` and a `td.emptyRow` empty state.
  - Level 3: checklist line 74 takes the position from the reference; the page changes the element.
- **Code upper-cased by hand.** `product-form-fields.tsx:33` (`toUpperCase()` on change) and `product-form-state.ts:64` (`trim().toUpperCase()` on submit).
  - Shared `normalizeProductCode` (`packages/shared/src/outfit-schemas.ts:58`) is used by the other "Mã SP" field (`item-product-fields.tsx:36`) and by `use-item-product-actions.ts:42`. Level 4.
  - Visible effect: here spaces stay in the box until save; in the item form they vanish while typing.
- **Shop image preview: own rule and another size.** `product-form-fields.tsx:71-80` with `products.module.css:9-15` draws the image at `var(--space-8)` (64px).
  - The project's thumbnail is `listStyles.thumb` at `var(--space-7)` (48px), `admin-list.module.css:36-47`. It is used in 4 files, including the form preview `media-thumb.tsx:10`.
  - The CSS comment at `products.module.css:1` says "at the size of the list thumbnails", which the value contradicts.
  - The plain `<img>` itself was agreed in requirement 2.
- **"Mở ảnh" link.** `product-form-fields.tsx:76-78` is a plain `<a>` with no height: same 44px rule (`code-standards.md:219`) and family count as "Mở trang bán" above.
- **Toast after create.** `product-form.tsx:58` with `product-copy.ts:20-23` says "Đã lưu sản phẩm" after create.
  - The reference says "Đã tạo bộ sưu tập" after create and "Đã lưu bộ sưu tập" after save (`collection-form.tsx:66,72`). Level 3.
  - Also, only the long form of the message ends with a period. The other 18 toasts have none.
- **Edit-page title is the code (low).** `[id]/page.tsx:20` uses `product.code` as the h1.
  - The reference h1 is the record's name (`collections/[id]/page.tsx:35`). The outfit ops and poster pages show the outfit title (`ops/page.tsx:22`, `poster/page.tsx:39`).
  - This may be on purpose: the code is the product's handle, and the delete dialog also says "Xoá sản phẩm P01?".

On purpose, or new and on the 4px base. These are not deviations:

- `inputMode="decimal"` on the commission value (`product-form-fields.tsx:120`). It is the only number field that takes fractions; the 9 others use "numeric".
- `.fieldRow` (`products.module.css:17-21`) puts fields side by side, a position no other admin form has. Its column gap is `--space-3`, the same as the filter row (`admin-list.module.css:5`). Its 128px minimum column is on the base.

## 3. `/admin/products/import`, including "Lấy từ Google Sheet"

Files: `import/page.tsx`, `import/loading.tsx`, `components/admin/sheet-import/**`.

These match the checklist:

- Line 82: container, `h1.title`, back link.
- Line 83: `AdminPanel`, select, conditional outfit number, textarea, file `accept`, hints.
- Line 84: variants, pending labels, the "Áp dụng" lock.
- Line 85: badges, `StatusTag`, `StatusMessage` / `FormError`, table markup.
- Lines 86-87: theme values; nothing copied from collections.

Differences:

- **A failure in the success toast.** `use-sheet-import.ts:112` calls `toast.success('Chưa áp dụng được, xem thông báo bên dưới')` when apply comes back with `applied: false`.
  - This breaks the written rule at `code-standards.md:212-213`: "Toast chỉ báo thành công"; errors stay inline; one error must not use two channels.
  - The same failure is already shown inline as `FormError` role=alert (`sheet-import-result.tsx:15`; its tone is error because `applied` is false).
  - The other 18 `toast.success` calls across 9 files all report a finished action. `toast.error` is never called.
- **Status tags run together.** In `sheet-import-result.tsx:46-53` (missing required columns) and `sheet-import-rows-table.tsx:44-50` (row messages), several `StatusTag`s sit side by side with no gap and no separator.
  - `.tag` has no margin (`admin-form.module.css:63-66`), so the text reads "Mã SPTênLink affiliate".
  - Where the family puts more than one tag together, a holder spaces them: `.tags` with gap `--space-2` (`section-card.module.css:69-73`), and `.itemSelect` with one tag per line (`admin-editor.module.css:151-155`). That is 2 of 2.
- **Bare `<p>` in the result.** `sheet-import-result.tsx:46` writes the "Thiếu cột bắt buộc:" line as a bare `<p>`.
  - It gets the browser's 1em (16px) margins (`globals.css` has no `p` reset) and 16px body text.
  - Its neighbours are a 14px list and a 12px `p.hint` with no margin. So the block mixes three sizes, and its gaps come from the browser, not the theme.
  - Every other paragraph inside an admin panel has a class (`.hint`, `.formError`, `.fieldError`). The only other bare `<p>` is the ConfirmDialog message (`confirm-dialog.tsx:48`).
- **A second preview control.** `sheet-import-form.tsx:96-105` adds "Lấy từ Google Sheet" (`btnSecondary`, preview from the Sheet) next to "Xem trước" (preview from the pasted text).
  - Every other `formActions` row holds one action: 7 of 7 (`collection-form.tsx:160`, `settings-form.tsx:162`, `ops-content-form.tsx:150`, `user-create-form.tsx:66`, `import-token-create-form.tsx:55`, `outfit-create-form.tsx:105`, `item-edit-form.tsx:76`). Checklist line 84 lists two buttons.
  - Unless the request asked for both buttons, this is a second source for the existing preview, which belongs on that one control (conventions `rare.md`, *A position no member has*).
  - Order: the new button is placed before the existing one. The one comparable place puts the conditional button after the permanent one (`item-product-fields.tsx:41-58`: "Dùng ảnh shop" after "Điền từ danh mục").
- **Back-link words.** `import/page.tsx:17-19` says "Về danh sách sản phẩm".
  - Every toolbar link back to a list says "Quay lại danh sách": 5 of 5 (`collections/new:15`, `collections/[id]:38`, `outfits/new:15`, `products/new:16`, `products/[id]:23`). The feature already has `BACK_TO_LIST_LABEL` (`product-copy.ts:6`).
  - The only "Về …" links lead somewhere else: "Về trang sửa" on the ops and poster pages.
- **Form inside the wide holder.** The input form (`sheet-import-form.tsx:53-119`) uses `AdminFormField` controls set to `width: 100%` (`admin-form.module.css:19`).
  - Every other `AdminFormField` form sits in `div.narrow` (512px). This one sits in `div.container` (896px), so the select, the outfit-number box and the file input stretch to about 864px.
  - Checklist line 82 chose the container for the wide table and says nothing about the form inside it.
- **Focus after a field error.** `use-sheet-import.ts:98-101,116` sets field errors but never moves focus.
  - The product form in the same feature does (`product-form.tsx:43-45`).
  - Count: 5 of 9 admin forms outside this task move focus to the first invalid field (collection, settings, ops content, outfit editor, home editor). The 4 single-panel create forms do not. That is a narrow majority, split by form size.
- **Own sentences for the paste box errors.** `use-sheet-import.ts:98-99` uses `product-copy.ts:41-42` for empty and too long.
  - The project keeps one empty-field message "for every field", "Không được để trống" (`admin-copy.ts:4-5`), and "Tối đa N ký tự" for length (`validation-messages.ts:42-45`). The schema would produce those here (`sheet-import-contract.ts:9`).
  - Probably on purpose: the box can be filled two ways, and a 500 000 limit is an unfriendly number.
- **No length cap on "Số outfit" (minor).** `sheet-import-form.tsx:82` has no `maxLength`. The 2 other "Số outfit" inputs cap at 6 (`outfit-create-form.tsx:86`, `outfit-details-form.tsx:50`).
- **One heading over three things (low).** The h3 "Cột đã nhận" (`sheet-import-result.tsx:33`) also covers the missing-required and unknown-header lines. The family's h3 sub-headings each head one subject (`settings-social-links-editor.tsx:17`, `settings-footer-columns-editor.tsx:29`, `item-list-panel.tsx:50`).
- **As asked, but against one name per thing.** The result badge says "Đã cập nhật giá cho N outfit" (`sheet-import-result.tsx:28`). The form toast names the same `propagatedOutfits` "Đã cập nhật giá/link cho N outfit" (`product-copy.ts:22`), and the contract says price/link (`sheet-import-contract.ts:52`). It follows requirement 3's wording, "số outfit được cập nhật giá" (level 1).
- **New, no precedent.** `sheet-import-rows-table.tsx:55-61` reuses `td.emptyRow` for the "…còn N hàng" overflow row. No family table has such a row.

## 4. `app/admin/_lib/admin-product-api.ts`: server reads

Checklist line 69: list, product and usage go through `adminGet`, like `admin-collection-api.ts`. Difference:

- **`getGoogleSheetSyncStatus` bypasses `adminGet`.** `admin-product-api.ts:36-44` repeats `adminGet`'s cookie forwarding and 401 redirect (`admin-api.ts:8-19`) instead of calling it.
  - The other 13 reads in `_lib` go through `adminGet` (13 of 14). Level 4.
  - On purpose (comment `:32-35`): any failure other than 401, including 404 and 5xx, becomes "not configured", so pasting still works. `adminGet` would show the not-found page or the error boundary.
  - What the user sees: when the API is down, the page shows "Chưa nối trực tiếp với Google Sheet…".

## Against the plan's other new pages

There is no family convention here; both sides are new and untracked, and one of them should change.

- Price label: "Giá (đồng)" with no hint (`product-form-fields.tsx:82`), against "Giá (đ)" with the hint "Số nguyên, để trống nếu chưa có giá" (`item-product-fields.tsx:67`).
- Flash-sale checkbox: "Đang flash sale" (`product-form-fields.tsx:105`), against "Giá flash sale" (`item-product-fields.tsx:79`).
- Flash-sale tone: `badgeOk` in the product list, against a warning `StatusTag` in the outfit item list (see section 1).

## Checklist corrections (not page deviations)

- **Line 67, "câu không khớp khác câu chưa có — 3 of 3".** Only newsletter has two sentences (`newsletter-list-table.tsx:40`). Collections (`:37`) and outfits (`:31`) use one "…nào khớp." sentence for both cases, so it is 1 of 3. The page follows newsletter.
- **Line 73, "toolbar + div.btnGroup — 2 of 2".** `collections/new` puts the link straight in the toolbar (`:14-16`), so `btnGroup` is on the edit page only (1 of 2). `products/new` matches `collections/new`.
- **Line 70, "cards trong div.narrow (sửa) — 2 of 2".** `outfits/[id]/loading.tsx:4` has no holder, so narrow is 1 of 2. The newer ops and poster loading files do use narrow plus cards.
- **Line 62, "import-tokens … không lọc/phân trang".** It does have pagination (`import-tokens/page.tsx:34-35`, `CollectionPagination`). Leaving it out still holds, and counting it would strengthen line 68.
- **Lines 75 and 76: counts grew, outcome unchanged.** `useFormSubmit` now has 7 other forms (`ops-content-form` added). `SettingsCheckboxField` now has 5 other files.
- **Missing lines.** The checklist carries none of the written rules that apply here: toast for success only (`code-standards.md:212-213`) and the 44px target (`:219`).

## True, but not this task's

- The delete error `FormError` renders inside the toolbar's `btnGroup` row (`product-delete-action.tsx:49`). The reference does the same (`collection-delete-action.tsx:59`).
- `/admin/products/new` has no `loading.tsx`, so it shows the list's table skeleton inside a container. `collections/new` does the same.
- `'use client'` modules import values from the `@under30ss/shared` barrel (`product-form.tsx:5`, `product-delete-action.tsx:5`, `use-sheet-import.ts:4-13`, `sheet-import-result.tsx:1`). This goes against `code-standards.md:291`, but the reference does the same (`collection-form.tsx:5-13`, `collection-delete-action.tsx:5`, `newsletter-row-actions.tsx:5`).
- "Số outfit" names two things: the count of outfits in the list column, and the outfit's number in the import field. The project already uses it both ways (collections list column; outfit create and details forms).
- Settled by the request or a checklist line:
  - "Thêm sản phẩm", where the other create buttons and pages say "Tạo …".
  - The list button "Nhập từ Sheet" against the page title "Nhập từ Google Sheet".
  - The usage panel title without the count the reference shows.
  - The file input styled as `.control`.
  - "Lỗi" shown as a plain badge.
- `first` / `RawParam` are copied into every list-query file; 3 of 3 family files do this.

## Could not evaluate

- **Rendering only.** These were not rendered:
  - real widths (the `.fieldRow` columns, the import controls at container width, the file input with `.control` styling);
  - toolbar wrapping at phone width;
  - the 8-column product table and the rows table as cards below 768px;
  - overflow of long URLs and messages;
  - the rendered height of the two plain links (the code sets none);
  - where the result panel lands after a preview;
  - focus-ring visibility;
  - toast stacking;
  - typeface rendering (fonts come from `next/font`, not read).
- **Contrast.** Every pair the new pages use is already used by the family, in light and both dark blocks:
  - `badge` / `badgeOk` on `--admin-bg`;
  - `StatusTag` danger and warning on `--admin-surface`;
  - hint muted on the surface;
  - `FormError` on the danger and warning backgrounds.

  No new pair appears, so no ratio was computed. The project's docs cite WCAG (`project-changelog.md:318`), but the checklist names no threshold.
- **API behaviour.** `apps/api` was not read, so these are unchecked:
  - the 409 text ("kèm mã đang dùng link");
  - what `messages` and row messages say;
  - whether the import propagates links as well as prices.
- **Keyboard.** Read from code only. Enter in any import field runs the text preview, even when the Google source is the one intended.
- **Stylesheets and tests.** Every project stylesheet these pages load was found, and every class used has a rule. Tests were not run (read-only check).

## The whole set

- **Admin lists** (4 pages: outfits, collections, newsletter, products). The products list matches holders, toolbar, panel, filters, table markup, pagination and loading. It differs on the labelled edit cell, the "—" placeholders, the flash-sale tone and the plain row link.
- **Entity forms** (4 pages: collections new/[id], products new/[id]). The product pages match holders, form flow, leave guard and delete. They differ on the usage panel element, the hand-written code normalisation, the image preview size, the "Mở ảnh" link and the create toast.
- **Tool page.** The import page is its own kind, with no other member. It was compared against the form and table pieces.
- No page is parked.

## Cost

- **Pages compared:** 4 pages plus the server-read module. They were compared against 5 family pages; 4 more pages were consulted for single points (outfits/new, ops, poster, import-tokens).
- **Project files opened:** about 95, including partial reads and the docs.
- **Searches:** about 70 (14 globs, about 44 content searches, about 12 shell searches). This is an estimate from my own log.
- One checker; no other checker's numbers to add.

## Unresolved questions

1. Did the request ask for a separate "Lấy từ Google Sheet" button, or should the existing preview get a source choice?
2. Is the code as the edit-page h1 intended?
3. Which words and tone win between the product form and the P4 item form (price label, flash-sale label, flash-sale colour)?
4. Should "—" for missing values become the project's way, as the three new tables write it, or should they follow the family's empty cell?

## Re-check (after `fullstack-developer-261130-1115-web-review-fixes.md`)

Checked against the corrected checklist (lines 58-92, including the new line 87 and the line-90 corrections), the owner decisions in the coordinator's message, and the first report above. All files in scope were re-read.

### Fixed, no longer differs

- **List:**
  - The edit-link cell is now `data-label=""`.
  - Empty cells are empty: list, `format-commission`, import rows table.
  - Flash sale is a warning `StatusTag`.
  - "Mở trang bán" uses `titleLink` and a row-specific name ("Mở trang bán: <tên>").
  - The column header is "Link affiliate".
  - `parsePageParam` is reused.
- **Form:**
  - The usage panel is a table with caption, `th[scope]`, `data-label` and `td.emptyRow`.
  - The code uses `normalizeProductCode`.
  - The shop image sits in `listStyles.thumb` (48px), and the CSS comment is fixed.
  - "Mở ảnh" uses `titleLink`.
  - The create toast says "Đã tạo sản phẩm", with the comma long form and no trailing period.
  - The edit h1 is the product name.
  - "Giá (đồng)" and "Giá flash sale" now match the P4 item form.
- **Import:**
  - A refused apply no longer toasts (`use-sheet-import.ts:115`). Toast for success only and one channel per error: both hold.
  - Tags sit in the `.tags` holder, and "Thiếu cột bắt buộc:" is a `span.hint` in it.
  - The Google button sits after "Xem trước".
  - The back link says "Quay lại danh sách".
  - The form focuses the first invalid field.
  - "Mã outfit" is capped at 6 digits.
  - The badge says "giá/link".
- **Server read:** `getGoogleSheetSyncStatus` goes through `adminGet` and rethrows the redirect. A 404 still becomes "not configured", as intended.

### Introduced by the fixes

- **The locked code field looks editable and cannot be reached with Tab.** On the edit page, `product-form-fields.tsx:36` locks "Mã SP" with `disabled`.
  - Element: the project shows a fixed value with `readOnly` in 3 files (`import-tokens/page.tsx:28`, `import-token-create-form.tsx:62`, `ops-prompt-block.tsx:24`) and with `AdminFormField display` + `<output>` in 1 (`item-edit-form.tsx:73-74`). `disabled` is used in 0 of 4. Level 6.
  - Look: `.control` has no `:disabled` rule, and its own colour, background and border win over the browser's disabled look (by the cascade in Chromium and Firefox; Safari may still grey the text). The field therefore looks like an editable input. Every disabled control in the family is dimmed with `--admin-dim-opacity`: 3 of 3 (`.btn:disabled`, `.menuItem:disabled`, the settings fieldset `.dimmed`).
  - Keyboard: a disabled input is skipped by Tab, so its hint "Mã SP không đổi được sau khi tạo" is not announced while tabbing.
- **"Mã outfit" field, "số outfit" error.** The import label is now "Mã outfit" (`sheet-import-form.tsx:84`, also `product-copy.ts:86`). The error shown under it is still "Nhập số outfit là số nguyên từ 1 đến 999999" (`validation-messages.ts:16-17`, a shared file). The same mismatch now exists in the outfit create and details forms.
- **"Thông báo" label on its own line on phone-width cards (minor, read from CSS, not rendered).** `sheet-import-rows-table.tsx:45-51` puts a block-level flex holder (`div.tags`) inside a labelled cell. The cell label `::before` is inline, so below 768px "Thông báo:" sits on its own line above the tags. The family's labelled cells hold inline content; its block holders sit in unlabelled cells (`collection-list-table.tsx:59`, `newsletter-list-table.tsx:61`). An `inline-flex` holder would keep them on one line.
- **The h1 and the delete dialog name the product differently (low).** After the h1 change, the h1 shows the name (`[id]/page.tsx:20`) while the delete dialog shows the code ("Xoá sản phẩm P01?", `product-copy.ts:33`). The reference uses the name in both (`collections/[id]/page.tsx:35`, `collection-delete-action.tsx:23`).
- **Usage-table header word (low).** The new table heads its title column "Outfit" and puts "#n title" in it (`product-usage-panel.tsx:17,34`). The reference heads that column "Tên" (`collection-outfits-panel.tsx:99`), as does the outfits list (`outfit-list-table.tsx:20`): 2 of 2.

### Still differs, or follows a decision but goes against the project

- **Flash-sale name: "Giá flash sale everywhere" is only partly applied.** The checkboxes and the filter option say "Giá flash sale". Three places still say "Flash sale":
  - the tag text (`product-list-table.tsx:52` via `FLASH_SALE_LABEL`, and the P4 row tag `sortable-item-row.tsx:42`);
  - the filter's select label (`product-list-filters.tsx:15`);
  - the import's own field labels for the flag (`product-copy.ts:84-85`), shown in "Cột đã nhận" and "Trường đổi". These name the field itself, so they look like a miss. Whether the short tag counts is the owner's call.
- **Form inside the wide holder (unchanged, not covered by the decisions).** `sheet-import-form.tsx:59-131` keeps full-width `AdminFormField` controls inside `div.container`, so they stretch to about 864px. Every other `AdminFormField` form sits in `div.narrow`.
- **Own sentences for the paste box errors (unchanged, probably on purpose).** `use-sheet-import.ts:100-101` still uses its own wording instead of "Không được để trống" and "Tối đa N ký tự".
- **"Mã outfit" strips letters while typing (as decided).** The import input removes non-digits as you type (`sheet-import-form.tsx:94`). The other 2 "Mã outfit" inputs accept any text and report on submit (`outfit-create-form.tsx:87`, `outfit-details-form.tsx:46-52`).
- **One heading over three things (unchanged, low).** The h3 "Cột đã nhận" (`sheet-import-result.tsx:33`) still also covers the missing-required and unknown-header lines.

### Checklist lines now stale against the owner decisions

- Line 66 still names the filter option "Đang flash sale"; the decision and the page say "Giá flash sale".
- Line 67 still gives the flag as `span.badge`; the decision and the page use a warning `StatusTag`.
- Line 84 lists only "Xem trước" and "Áp dụng". The Google button requested in phase 08 (after "Xem trước") is not on it.
- Line 87 says empty cells stay empty. The ops link-check table, outside this task, still writes "—" (`ops-link-check-table.tsx:46,48`), as the fix report notes.

### Not evaluated (re-check)

- Nothing was rendered, so these remain open: the exact look of the disabled code field per browser, the phone-width cell layout, the controls' width in the container, and the size of the 48px thumbnail as rendered.
- No new colour pair was introduced: the tag is `--admin-warning` on `--admin-surface`, already a family pair.

### Cost (re-check, and running total)

- Re-check: 26 files read (4 partially) and about 9 searches.
- Running total: 4 pages plus the server-read module checked; about 100 distinct project files opened; about 79 searches. One checker. These numbers are estimates from my own log.
