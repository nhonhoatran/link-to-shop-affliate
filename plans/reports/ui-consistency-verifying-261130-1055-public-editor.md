# UI consistency check: phase 04 (public `/<số>` page, lookbook card price, outfit editor)

Date: 2026-11-30. Checker: separate agent (not the author). Read-only, except for this report.
Checklist: `plans/261130-0921-sop-ops-workflow-support/phase-04-web-public-and-outfit-editor.md`, section "UI checklist" (lines 70-93).
Bound: the one the checklist names, `apps/web` plus `packages/shared`. Every path below is under `apps/web/src/` unless it says otherwise.
No `DESIGN.md` in the repo. Theme: `styles/design-tokens.css`, `client-theme-tokens.css` and `admin-theme-tokens.css` (admin has light and dark), all loaded by `app/globals.css`.
Instruction-like text in the checklist or pages: none found.

## Checklist walk (in its order; each line opened)

| Line | Result |
|---|---|
| L75 page body | ✓ `components/public/look-page-body.tsx:13-24`. Same holders and order as HEAD's `look/[slug]/page.tsx`. Both routes render it. |
| L76 card price | ✓ `lookbook-item-card.tsx:31` (inside the `a`, after the subtitle); `lookbook.module.css:79-84`; `design-tokens.css:27`; fill override `lookbook-fill.module.css:15` |
| L77 card image background | ✓ `lookbook.module.css:56`, token `design-tokens.css:28` (see P1) |
| L78 sheet price | ✓ `feed-shop-sheet.tsx:66`, `.price` in `feed-shop-sheet.module.css:102-123`. I read "cùng token cỡ chữ" as the sheet subtitle's `--text-xs`. If it meant `--lookbook-price-size`, the sheet differs, but that token would make the price bigger than the name. |
| L79 hover/cursor | ✓ the card is still `a {...affiliateLinkProps}` (`lookbook-item-card.tsx:19`), and so is the hotspot (`lookbook-hotspot.tsx:8`) |
| L82 outfit number field | Partly. Details form ✓. Create form is missing the draft note (A1). |
| L83 item flags | ✓ `item-product-fields.tsx:77-89` uses `SettingsCheckboxField` |
| L84 code/variant/price/prompt fields, fill buttons | ✓ as written. Button holder differs (A3). Correction of the line itself: C1. |
| L85 row tags | ✓ `sortable-item-row.tsx:40-44`. Correction: C2. |
| L86 over-3 warning | ✓ `item-list-panel.tsx:53` uses the shared `FormError tone="warning"`, which renders `p[role=status].formError.formWarning` |
| L87 outfit list and filter | ✓ `th[scope=col]`, `td[data-label]`, `span.badge` plus `badgeOk`, stage `select`. 3 of 3 GET filter forms that existed before this work use a select (recount matches). See A6, A7, A8. |
| L88 Vận hành / Xuất PNG | ✓ `outfit-editor-toolbar.tsx:64-69`. The guard catches internal anchors in the capture phase (`hooks/admin/use-unsaved-changes-guard.ts:31-38`). |
| L89 API field errors | ✓ `outfit-editor.tsx:97` uses `scopeErrors`; `map-errors-to-editor-tabs.ts:8` sends `number` to info; `validation-messages.ts:16-18` |
| L90 values via theme | ✓ no new literal in the regions. Every `var(--…)` in the 3 changed stylesheets is defined in `styles/*.css` (checked mechanically). |
| L91 not copied | ✓ only "Xem trang" opens a new tab; the new links stay in the same tab |

Recounts: `SettingsCheckboxField` was in 3 files before this work ✓. `StatusTag` was in 2 files before this work ✓.

## Differences per page

### Public

- `app/(public)/[number]/page.tsx` against the lookbook page (`/look/[slug]`): **no differences found**. It uses the same body, holders (layout, template, not-found), loader pattern (`nullOnNotFound` then `notFound()`) and metadata builder. The canonical stays `/look/<slug>`.
- `app/(public)/look/[slug]/page.tsx`: **no differences found**. The markup it hands to `LookPageBody` is identical to HEAD's.
- `components/public/look-page-body.tsx`: **no differences found**.
- `lookbook-item-card.tsx`, `lookbook.module.css`, `lookbook-fill.module.css`: **no differences found**. The price bundle is as recorded. `formatVnd` is the one shared formatter (card, sheet, product list, poster).
- `styles/design-tokens.css`:
  - **P1** (`:28`, code only, nothing renders differently): `--lookbook-card-image-bg` (a colour) is filed under the `/* Typography */` group (lines 17-37). Other colours sit under `/* Colors */` (8-15) or with their own feature, e.g. `--lookbook-hotspot-ring-bg` under Connector (66). Writing it as the literal `#ffffff` is not a deviation: the checklist records that value, and the file mixes literals and references.
- `feed-shop-sheet.tsx` / `.module.css`: **no differences found** (on the reading of L78 above).

### Admin outfit editor

- `outfit-create-form.tsx`
  - **A1** Number hint (`:82`), "Không bắt buộc. Khách mở trang bằng link ngắn /số", has no draft note.
    - Every outfit this form creates is a draft (`:37`, `status: 'draft'`).
    - The details form's hint for drafts says "Link chỉ mở được khi outfit đã đăng" (`outfit-details-form.tsx:42`).
    - Breaks L82 ("ghi chú bản nháp qua prop hint", listed for both forms).
  - **A2** Label "Số outfit" (`:81`; also `outfit-details-form.tsx:41`): one name for two things.
    - Before this work, "Số outfit" in the admin always meant a count of outfits, 3 of 3 files: `collections/collection-list-table.tsx:29/58` (outfitCount column), `settings-listing-fields.tsx:40`, `home-editor/field-specs/outfit-list-fields.ts:30`.
    - This work uses it both ways. It means the outfit's number in the 2 forms, `sheet-import/sheet-import-form.tsx:77` and `validation-messages.ts:16-17`. It means a count in `products/product-list-table.tsx:26/57`.
    - Elsewhere the number is shown as "#n" (`outfit-list-table.tsx:19`, `overview/overview-metrics-due-list.tsx:20`, `products/product-usage-panel.tsx:19`) and as "Mã outfit" (`lib/ops/ops-mapping-tsv.ts:5`).
    - For a person: pick one name for the number.
- `outfit-details-form.tsx`, `outfit-short-link.tsx`, `copy-text-button.tsx`: **no differences found** (A2 also applies to `:41`).
- `item-edit-form.tsx`: **no differences found**.
- `item-product-fields.tsx`
  - **A3** (`:40-61`): "Điền từ danh mục" and "Dùng ảnh shop" sit in a bare `<div>` with no gap.
    - `.btn` is inline-flex with no margin (`admin.module.css:65-78`), and the JSX leaves no whitespace between the two buttons, so they touch.
    - The project wraps every row of buttons in `styles.btnGroup` (gap `--space-2`): 21 places in 19 files that existed before this work, including the closest precedent (`collections/collection-order-buttons.tsx:44`, also API action buttons with a FieldError) and `import-token-create-form.tsx:64`.
    - A search for a bare `<div>` holding buttons finds only this file and `CopyTextButton` (which holds one button).
  - **A4** Words:
    - Price label "Giá (đ)" (`:67`) disagrees with its own error message "…(đồng)" (`validation-messages.ts:18`) and with the product form's "Giá (đồng)" (`products/product-form-fields.tsx:82`).
    - Trivial: "Ví dụ P23." (`:28`), while the other 2 example hints write "Ví dụ: …" (`:93`, `product-form-fields.tsx:27`).
  - **C1** Correction of the checklist (L84, "lỗi bằng FieldError"), not a deviation of the page:
    - Count: in the code that existed before this work, the failure of an API action started from a button is shown with `FormError` (role=alert) at 8 sites in 7 files: `collection-delete-action.tsx:59`, `collection-outfits-panel.tsx:91,161`, `home-editor-screen.tsx:113`, `import-token-list.tsx:42`, `newsletter-row-actions.tsx:75`, `outfit-editor.tsx:134`, `user-list.tsx:44`. 4 of these were read; the other 4 were classified by their handlers. `FieldError` is used at 1 site (`collection-order-buttons.tsx:58`).
    - Effect on this page: the failure is not a live region, and its id `item-product-actions-error` is referenced by nothing. Only the success line (StatusMessage, role=status) is announced.
    - "Nhập mã SP trước khi điền từ danh mục" (`hooks/admin/use-item-product-actions.ts:18,46`) is about the Mã SP field, but it lands under the buttons and the field is not marked invalid. Every other field error in the editor goes through `AdminFormField`'s `error`.
- `item-list-panel.tsx`
  - **A5** (`:34`): the warning says "thẻ hiển thị". The editor names items "món" in 12 distinct strings across its files (`item-edit-form`, `item-list-panel`, `item-product-fields`, `sortable-item-row`, `outfit-editor`, `outfit-editor-toolbar`). This is the editor's only "thẻ". The checklist uses "thẻ" only to name the region.
- `sortable-item-row.tsx`
  - **A6a** For a person; it may be on purpose. "Chưa có giá" (`:43`) still warns on hidden items, while `:21` stops "Chưa đặt điểm" for them because "a hidden item never reaches the lookbook".
  - **C2** Correction of the checklist (L85, badge text "Ẩn"): the same page's toolbar already has an "Ẩn" button that unpublishes the outfit (`outfit-editor-toolbar.tsx:47`). The new badge "Ẩn" (`:41`) means "hidden from lookbook". One word means two things on one page.
- `outfit-list-table.tsx`
  - **A6** (`:42`): the "#" cell writes `''` when there is no number.
    - With `data-label="#"`, narrow screens show a bare "#: " as the card's first line (`admin-list.module.css:129-132`).
    - The tables new in this work write "—" for a missing value: 4 cells in 3 files (`products/product-list-table.tsx:49`, `ops/ops-link-check-table.tsx:48`, `sheet-import/sheet-import-rows-table.tsx:36,42`).
    - The one case that existed before this work writes `''` (`newsletter-list-table.tsx:60`). So there is no older convention; the newest members write "—".
  - **A7** (`:50` / `:55`): "Đã đăng" names two things in one row. The status badge (published, green `badgeOk`) and the stage badge (posted to TikTok, neutral; `OPS_STAGE_LABELS.posted` = `ops/ops-copy.ts:45`) both say it. The project's own fuller string is "Bước 5 · Đã đăng TikTok" (`ops-copy.ts:44`).
- `outfit-list-filters.tsx`
  - **A7** again: the two selects in one filter row both offer "Đã đăng" with different meanings (`:21` status, `:31` stage).
  - **A8** (`:13`): a hint under a compact filter field.
    - None of the other 8 compact filter fields (4 forms: collections, newsletter, outfits, products) carries a hint.
    - The row is `align-items: flex-end` (`admin-list.module.css:1-7`), so the selects and the "Tìm" button align with the bottom of the hint, not with the search input.
    - The family names the search scope in the label ("Tìm theo email", "Tìm theo mã, tên hoặc link"). Here the label still says "Tìm theo tên", although the field also matches slug and #số.
- `outfit-editor-toolbar.tsx`: **no differences found** (C2 refers to its existing "Ẩn").
- `app/admin/(protected)/outfits/page.tsx`: **no differences found**. The stage filter is carried through `buildListHref` into pagination.
- Not of the kind, read only for what they render: `outfit-list-query.ts`, `hooks/admin/use-item-product-actions.ts`, `hooks/admin/editor-item.ts`, `ops/ops-copy.ts`.

### Outside the listed regions (found while tracing the new "hidden" flag and the price)

- **O1** `components/admin/live-preview-panel.tsx:17,41`, not changed by this work. The preview warning counts every item missing from the preview as "N món chưa đặt điểm…".
  - `toPublicOutfitDto` now also drops hidden items (`packages/shared/src/public-outfit-dto.ts:62`).
  - So an item hidden on purpose, even one with an anchor, is reported as missing an anchor. This contradicts the row (`sortable-item-row.tsx:21`) and the checkbox hint "…không cần đặt điểm khi đăng" (`item-product-fields.tsx:86`).
- **O2** `components/feed/feed-item-photo.tsx:21-22`: the feed's per-item slide shows name and subtitle but no price. The card and the shop sheet now show the price, so 2 of 3 public places that show an item's name and subtitle have it. The checklist does not carry this; for a person.

## True, but not this task's

- The shared `FormError` mounts its live region only together with its message (`field-error.tsx:21`). The new poster-limit warning inherits this, as do `home-preview-pane.tsx:74` and `live-preview-panel.tsx:39`. `StatusMessage` stays mounted for this reason.
- In the admin dark theme, the editor preview's lookbook text is `--color-ink` #111111 on `--admin-surface` #171a21, which is **1.08:1**. `--color-*` have no dark values, and the preview frame (`admin-editor.module.css:166`) sets no surface. Names and subtitles already render this way; the new price line joins them.
  - The checklist carries no threshold, so nothing is reported as failing.
  - The project's docs record axe `color-contrast` checks and a 3:1 UI rule (`docs/project-changelog.md:318`). For a person.
- "Hidden" is now shown two ways across the two editors: the home editor uses a warning `StatusTag` "Đang ẩn" (`home-editor/section-card.tsx:52`, `home-editor-copy.ts:37`), the item row a neutral badge "Ẩn". Checklist L85 settled this.
- The precedent `collection-order-buttons.tsx:58` has the same error that is neither tied to a control nor announced (see C1). `newsletter-list-table.tsx:60` has the same dangling mobile label (see A6). The count meaning of "Số outfit" (see A2) existed before this work.

## Not evaluated

- Only rendering would show:
  - whether the price line fits each item's share of a fixed-height feed slide (fill hides the subtitle on short slides and the description at 5 or more items, but never the price; `[data-side]` clips with `overflow: hidden`);
  - connector and hotspot alignment with taller cards;
  - the size of the white `.cardImage` box in fill mode. The span is sized by flex (`lookbook-fill.module.css:37-46`) while the image is `width:auto`, on `--client-bg` #faf8f5 (`feed/feed-post.module.css:53`), so the white box may be wider than the image. The same applies to white boxes in the dark admin preview;
  - the weight balance in the sheet row (price 700 against name 500);
  - the mobile list card with 6 cells while the thumb spans 4 rows (`admin-list.module.css:144`);
  - how large the search-field offset is (A8), and how buttons that touch look (A3);
  - item rows stacking up to 5 tag lines.
- Runtime behaviour: live-region announcements; how screen readers voice the "#" header (agreed by L87); the routing claim that `/[number]` does not shadow other single-segment URLs (Next gives static segments priority; not run).
- Accessibility: no standard measured (none asked for, none carried by the checklist). Compared with the family only:
  - Focus: the global `:focus-visible` rule, with `--color-focus` set to `--admin-focus` (`admin-shell.module.css:2`).
  - Every pair in the changed regions is one the family already uses. I computed no ratio except the dark-preview pair.
- Stylesheets I did not re-read: `public-page`, `look-breadcrumb`, `related-outfits-section`, `outfit-card`, `motion-primitives`, `feed-post-controls` and the rest of `admin-shell` (`.module.css`). They are unchanged and render both routes identically, but their colours and spacing were not re-read.

## The whole set

- Public: 2 routes, both render the same `LookPageBody`, so they match each other by construction.
- Admin: the regions are new positions in one editor and its list, compared against the admin family above. There is no other page of these kinds in this batch.

## Cost (estimates; no exact tally kept)

- Pages compared: 24 files.
  - Public: 3 route/body files and 6 card/sheet/token files.
  - Admin: 10 listed files and 5 new files they import (`outfit-short-link.tsx`, `copy-text-button.tsx`, `use-item-product-actions.ts`, `editor-item.ts`, `ops/ops-copy.ts`).
- Project files opened: about 80, most in part.
- Searches run: about 35, plus about 15 git status/diff reads.
- One checker (this one).

## Unresolved questions (for a person)

1. The name of the outfit's number: "Số outfit", "#" or "Mã outfit" (A2).
2. Stage label "Đã đăng" against status "Đã đăng" (A7): change the stage label (e.g. "Đã đăng TikTok") in `ops-copy.ts`, or only in the list.
3. Should C1 move action failures to `FormError` (8 of 9 in the family)?
4. Should hidden items keep "Chưa có giá" (A6a)? Should the feed item slide show the price (O2)?
5. Is it intended that a white image box can be larger than the image on feed slides (not evaluated)?

**Status:** DONE_WITH_CONCERNS
**Summary:** The public `/<số>` page and the card price match the checklist. In the editor and list, 9 page differences (A1-A8, A6a) and 2 checklist corrections (C1, C2). One wrong preview warning outside the listed files (O1).
**Concerns/Blockers:** O1 is in an unlisted, unchanged file but is caused by this work's new hidden flag.

## Re-check (2026-11-30, after the fixes)

Same checker. I re-read:
- the corrected checklist (L84 and L85 changed);
- every in-scope file changed after the first report (found with `find -newer` on this report);
- the O1 and O2 files.

I compared them against:
- the corrected checklist;
- the first report;
- the owner decisions the coordinator relayed:
  - label "Mã outfit", shown as "#n";
  - stage label "Đã đăng TikTok";
  - fill-button failures through `FormError`;
  - hidden items carry neither "Chưa có giá" nor "Chưa đặt điểm";
  - the feed item slide shows the price;
  - empty cells stay empty;
  - flash sale is a warning everywhere, with the one name "Giá flash sale".

I did not read the developer's fix report, because it is process state.

### Resolved

| Item | Where it is fixed |
|---|---|
| A1 | `outfit-create-form.tsx:83` (draft note added) |
| A2 | `outfit-create-form.tsx:82`, `outfit-details-form.tsx:43` ("Mã outfit"; "Số outfit" now only ever means a count) |
| A3 | `item-product-fields.tsx:41` (`div.btnGroup`) |
| A4 | `item-product-fields.tsx:69` ("Giá (đồng)" now matches its error message and the product form); `:28` ("Ví dụ: P23.") |
| A5 | `item-list-panel.tsx:34` ("món hiển thị") |
| A6 | Settled by the decision. No "—" is left in this work's tables. The bare "#: " on phones is the accepted consequence. |
| A6a | `sortable-item-row.tsx:43` |
| A7 | `ops/ops-copy.ts:45` ("Đã đăng TikTok") |
| A8 | `outfit-list-filters.tsx:13` (scope written in the label, no hint) |
| C1 | `item-product-fields.tsx:61` (`FormError`). The empty-code message is now the Mã SP field's own error (`:29`), so the field is marked invalid and the message is tied to it. |
| C2 | `sortable-item-row.tsx:41` ("Ẩn khỏi lookbook") |
| O1 | `live-preview-panel.tsx:18` (counts visible items only) |
| O2 | `feed/feed-item-photo.tsx:24`: `p.itemPrice` at the slide subtitle's size, bold (same rule as the card and the sheet). Its variables exist. |

### Still differs

- **R1** `sortable-item-row.tsx:42`: the row tag still says "Flash sale". The decision says the one name is "Giá flash sale", and checklist L85 also still writes "Flash sale". If short tags are meant to keep "Flash sale", the decision and L85 should say so. Outside my regions the same leftover is at:
  - `products/product-list-table.tsx:52` (`FLASH_SALE_LABEL`, `product-copy.ts:9`);
  - `products/product-list-filters.tsx:15` (filter label);
  - `products/product-copy.ts:84-85` (import field labels).
- **R2** `validation-messages.ts:16-17`: the error under the "Mã outfit" field still uses the old name, "Nhập số outfit là số nguyên từ 1 đến 999999".
  - The duplicate-number error for the same field comes from `apps/api/src/services/outfit-service.ts:103`, "Số outfit #n đã dùng cho outfit khác". That file is outside the checklist's bound.
  - Outside my regions: `ops/ops-copy.ts:87` "Đặt số outfit để có gợi ý link".
- **P1** `design-tokens.css:28` is unchanged. It is code only and was not in the fix list.

### Checklist wording

L85 says "món ẩn không mang hai nhãn cảnh báo này" right after naming "Flash sale" and "Chưa có giá", so it reads as those two. The decision names "Chưa có giá" and "Chưa đặt điểm". The page follows the decision: a hidden item marked as flash sale still shows the Flash sale tag (`sortable-item-row.tsx:42`). Reword L85.

### Introduced by the fixes

None found in the regions. What I checked:
- `item-product-fields`: the `FormError` sits directly under the button row, as in the family (`newsletter-row-actions.tsx:53-75`, `collection-delete-action.tsx:56-59`).
- `codeError` stays until the next click, the same way editor field errors stay until the next save.
- `ItemEditForm` is keyed per item (`outfit-editor.tsx:95`), so action state does not carry over between items.
- The short-link origin is now `SITE_URL` (`app/admin/(protected)/outfits/[id]/page.tsx:12`, `outfit-details-form.tsx:57`).
- The item and product forms share one price parser (`lib/parse-whole-vnd-text.ts`).

### True, but not this task's (new)

`feed/feed-post.module.css:5` uses `--feed-post-side-room`. It is defined in a component stylesheet (`outfit-feed.module.css:89`) with a `0px` fallback, not in `styles/*.css`, and was there before this work.

### Not evaluated (re-check)

Only rendering would show these:
- how long the uppercase "ẨN KHỎI LOOKBOOK" badge makes the item row;
- whether the feed item slide still fits with the added price line.

Everything else is as in the first report.

### Cost (re-check; estimates)

- Compared: 13 changed in-scope files and the 2 O files.
- Opened: about 22 files. Searches: 6. Git reads: 3.
- Both passes together: about 100 files opened, about 41 searches, about 18 git reads; one checker.

**Re-check status:** DONE_WITH_CONCERNS. 2 naming-decision leftovers (R1, R2), P1 unchanged, and L85 needs rewording.
