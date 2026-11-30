# UI consistency check: ops page, poster page, overview panel (2026-11-30)

Checked against: "UI checklist" in `plans/261130-0921-sop-ops-workflow-support/phase-05-web-ops-and-poster-export.md:73-92`, walked in its own order, then the project where the checklist is silent.
Checker: separate agent, not the author. No calibration run (that is the dispatcher's job).
Bound for counts: the checklist's 5 family members (`collections/new`, `collections/[id]`, `settings`, `users`, `import-tokens`) for page-level lines. For shared pieces: all of `apps/web/src` (what the pages can import). Parallel work in the tree (P4 editor/list, P6 products/sheet-import: untracked or modified) is named separately when cited and never counted as family.
Paths below are under `apps/web/src/` unless they start with `plans/` or `docs/`.

## 1. Ops page: `app/admin/(protected)/outfits/[id]/ops/page.tsx` + `components/admin/ops/**` against "admin detail page with panels"

Checklist lines, in order:
- holder: matches (page.tsx:20)
- toolbar: matches (page.tsx:21-31)
- stack of `AdminPanel`s: matches (page.tsx:32)
- top notices: match (`FormError tone="warning"` gives `p[role=status].formError.formWarning`, ops-workspace.tsx:57-59)
- 8-step `ol`: structure matches (ops-steps-panel.tsx:76, ops-step-row.tsx)
- un-tick `ConfirmDialog` danger: matches (ops-steps-panel.tsx:93-109)
- content form: has every listed piece
- prompts: has every listed piece
- loading: matches
- **values through theme: does not match (D1)**
- not-copied: nothing copied

| # | Region, where | What the page does | Line or count it breaks | What the project uses instead |
|---|---|---|---|---|
| D1 | Prompt text box: ops-prompt-block.tsx:22, ops.module.css:77-80 | Adds `.promptText`: `font-family: var(--font-mono, monospace)` plus `--text-sm` | "giá trị qua theme". **`--font-mono` is defined in none of `styles/*.css`** (design-tokens, admin-theme-tokens, client-theme-tokens), so it renders the `monospace` fallback. It also breaks "prompt trong textarea readOnly như ô token". | The token box (import-token-create-form.tsx:62) uses the shared `.control` unchanged (font: inherit, 16px sans). There is no monospace anywhere else in apps/web/src. Proposal: add a `--font-mono` entry to design-tokens.css, or drop the class (level 3, the named box). |
| D2 | Prompt block titles ×5 and "Luôn đính kèm": ops-prompt-block.tsx:19, ops-prompts-panel.tsx:80, ops.module.css:71-75 | `h3` with its own `.promptTitle` (14px / 500) | Typography: a hand-written style where a shared one exists | `h3` inside an `AdminPanel` uses `.panelTitle` (16px / 700 / tight, admin.module.css:58-63) in 3 of 3 pre-existing files: item-list-panel.tsx:50, settings-footer-columns-editor.tsx:29, settings-social-links-editor.tsx:17. Settings is the checklist's panel reference. P6 sheet-import-result.tsx:33 does the same. Level 4. |
| D3 | Content form save success: ops-content-form.tsx:67-72 | Shows only the status line "Đã lưu", no toast | Form line "như collection-form.tsx" | The named reference toasts on save (collection-form.tsx:28,40,66 "Đã lưu bộ sưu tập"), and so do settings-form.tsx:53, the editor (use-outfit-actions.ts:70-72) and P6 product-form.tsx:52. That is 4 of 4 other `SaveStatusText` forms. docs/code-standards.md:212 sends success through `toast.success` via `useAdminToast`. Level 3. |
| D4 | Short link in "Tổng quan outfit": ops-workspace.tsx:66-67, ops.module.css:8-10 | Writes `#n` and the bare URL in a span, with no "Link ngắn:" label and no copy button | Shared piece rewritten | `OutfitShortLink` (outfit-short-link.tsx:8-22, used at outfit-details-form.tsx:55) renders `p.hint` "Link ngắn: …" plus `CopyTextButton` "Sao chép link". Level 4. Note: the ops page builds the origin from `SITE_URL` (env); `OutfitShortLink` uses `window.location.origin`. Reusing it would change which origin is shown. |
| D5 | Stage badge: ops-workspace.tsx:65 | Always a plain `badge` | One value, two looks | The only other place that shows the stage, outfit-list-table.tsx:54-56 (P4), adds `badgeOk` at `metricsReviewed`. 1 vs 1, no level settles it; the two owners need to pick one. |
| D6 | Link to the poster page ×2: page.tsx:27-29 "Xuất PNG"; ops-lookbook-tools.tsx:18-20 with ops-copy.ts:71 "Mở trang xuất PNG để xem chi tiết" | Same destination twice on one page, under two names | A role the family has once | The editor has this link once, named "Xuất PNG" (outfit-editor-toolbar.tsx:67-69). Requirement 1 asks only for the header link. If another phase asked for the second one, ignore this (not checked: that is process state). |
| D7 | Mapping copy row (lookbook tools): ops-lookbook-tools.tsx:17-22 | Puts `CopyTextButton` (button with its status line stacked inside its own div, copy-text-button.tsx:34-44) into a `btnGroup` (align-items: center) next to a `Link` | Region moved into another holder | When the status line fills, the copy item grows and the Link re-centres; the line sits under the copy button only. The project's copy row with sibling buttons keeps the status line after the group (import-token-create-form.tsx:64-68). The other two uses of `CopyTextButton` stand alone (outfit-short-link.tsx:20, ops-prompt-block.tsx:24). The actual shift is unevaluated. |
| D8 | Captioned bullet lists: ops-step-row.tsx:62, ops-step-row.tsx:73, ops-prompts-panel.tsx:80 | Three captions written three ways on one page: "Tự kiểm" as `span.factsTitle` (14px/500, ink); the image check as `p.hint` (12px, muted, ends with a colon); "Luôn đính kèm" as `h3.promptTitle` | One role written three ways | The three lists are three copies of one rule (ops.module.css:52-56, 82-86, 100-104). No pre-existing admin page has a captioned text list (`<ul\|<ol` search over components/admin: all others are interactive). P6 sheet-import-result.tsx:33-37 captions its list with `h3.panelTitle`. |
| D9 | "Tự kiểm" due date: lib/ops/ops-facts.ts:19-22, used at :53 | Formats the day by hand (`formatIsoDay`, DD/MM/YYYY) | Shared helper rewritten | `formatAdminDate` (lib/format-admin-date.ts:5): 8 call sites in 8 files. This task's own overview formats the same kind of value with `formatAdminDate(day, 'UTC')` (overview-metrics-due-list.tsx:24). Level 4. Same output today. |
| D10 | Link-check table, "Kết quả" column: ops-link-check-table.tsx:9-13 | "Mở được" is `span.badge.badgeOk`; "Lỗi" and "Chưa xác minh" are `StatusTag` (coloured text, no background, not uppercase) | Not covered by the checklist; re-derived from the code | Every other status column uses one piece for all its values. `span.badge`: outfit-list-table.tsx:49-51 and :54-56, collection-outfits-panel.tsx:127-129, P6 sheet-import-rows-table.tsx:38-40 (even its error is a plain badge). Plain text: import-token-list.tsx:54. Level 6. The rest of the table (role=table, srOnly caption, th scope, data-label, emptyRow) matches outfit-list-table, user-list and import-token-list. |
| D11 | Repeated per-row buttons: ops-step-row.tsx:39-47 (×8 "Đánh dấu xong"/"Bỏ đánh dấu"); ops-prompt-block.tsx:24 (×5 "Sao chép prompt") | The accessible name does not include the row | Accessibility, against the family | 12 files name repeated buttons after their row, e.g. user-list.tsx:68, import-token-list.tsx:57, settings-link-row.tsx:55, settings-footer-column-card.tsx:36-42, collection-outfits-panel.tsx:135, collection-order-buttons.tsx:46,52. That covers 4 of 4 family members with per-row buttons. `CopyTextButton` has no prop for this, so fixing it means changing a shared piece (proposal). Level 6. |
| D12 | "Gợi ý" button: ops-content-form.tsx:108-115 | Disabled when there is no number. Its reason (:94) is the textarea's hint, not tied to the button. | The checklist's locked-button rule | Locked buttons with a reason use `aria-describedby` pointing to a `span.hint` (outfit-editor-toolbar.tsx:54,59-63; ops-step-row.tsx:43,55-59): 2 of 2. The poster has the same problem (P2). |
| D13 | Words | a) "Tổng quan outfit" (ops-workspace.tsx:60). b) "Trang đích / mã HTTP" (ops-link-check-table.tsx:27). c) "N thiếu giá" (ops-facts.ts:40). d) The notice says "Đã đến hạn xem số liệu…" for both due and overdue (ops-notices.ts:22). | One name per thing | a) "Tổng quan" is the name of the dashboard (admin-nav.tsx:29, (protected)/page.tsx:10,37); the editor calls the outfit info panel "Thông tin outfit" (outfit-details-form.tsx:23). b) "đích đến" is used for the same thing ×4 (ops-copy.ts:75-78, table caption :22). c) The project writes "Chưa có giá" (sortable-item-row.tsx:43, hint at item-product-fields.tsx:67). d) The overview marks the same outfit "Quá hạn" (overview-metrics-due-list.tsx:22); requirement 1 names both "tới hạn/quá hạn". |
| D14 | Where strings live (not visible to the user) | Most ops strings are inline in the components; ops-copy.ts holds only some | docs/code-standards.md:287: an area's new strings go in its copy file | newsletter-copy.ts, home-editor-copy.ts and P6 product-copy.ts follow that rule. Low priority. |

No convention to break:
- Field-to-field spacing inside a prompt block is 20px (group gap 8, ops.module.css:61, plus field margin 12, admin-form.module.css:5). The content form above uses 12px. Settings itself writes 20 (settings-repeatable-list.module.css:34-38 rows below 768px) and 24 (`.group`, :1-10).
- List items at `--text-sm` are on the scale and new here.

## 2. Poster page: `app/admin/(protected)/outfits/[id]/poster/page.tsx` + `components/admin/poster/**` against "admin detail page with panels"

Checklist lines, in order:
- holder: matches (page.tsx:37)
- toolbar: matches (page.tsx:38-48)
- stack: matches (page.tsx:49)
- "Xem trước" panel: matches. The canvas is 1080×1920 and shrunk by CSS width/max-width (poster-export-panel.tsx:98-102, poster.module.css:1-8).
- checks: match. `StatusTag` error/warning plus a sentence (poster-checks-list.tsx:10-17).
- flash-sale confirmation: matches, `SettingsCheckboxField` (:106-112)
- primary button with pending label "Đang tạo PNG…": matches (:116-118)
- result `StatusMessage`: matches (:120)
- loading: matches
- theme: matches; every `var()` exists
- not-copied: nothing copied

| # | Region, where | What the page does | Line or count it breaks | What the project uses instead |
|---|---|---|---|---|
| P1 | Action row at the end of the panel: poster-export-panel.tsx:115-120 | Primary button in `div.btnGroup`: left-aligned, with nothing written above it (btnGroup has no margin and the panel has no stack, so it sits flush under the list or checkbox). The result line is below the row. | Not covered by the checklist; counted in the family | End-of-panel primaries sit in `formActions` (right-aligned, `margin-top: --space-4`, result line beside the button): collection-form.tsx:160, settings-form.tsx:162, import-token-create-form.tsx:55, user-create-form.tsx:66-67. That is 4 of 4 in the family. The ops page's own form does the same (ops-content-form.tsx:150), and so does P6 sheet-import-form.tsx:94-117, whose gated "Áp dụng" button is the closest analog. Only not-found.tsx:17-18 (not a family page) uses btnGroup. Level 6. |
| P2 | Download button: :116 | `disabled={!canDownload}` with no `aria-describedby`. The reasons are in the list above and in the checkbox hint. | Locked-with-reason pattern | outfit-editor-toolbar.tsx:54, ops-step-row.tsx:43 (2 of 2). P6 sheet-import-form.tsx:95 puts the blocked reason in the status line beside its gated button. |
| P3 | Loading: :101, :104 | `{!ready ? <StatusMessage>Đang tải ảnh…</StatusMessage> : null}` mounts with its text and unmounts when ready. The second indicator for the same wait, "Đang kiểm tra…", is a plain `p.hint`, not a live region. | The rule written in `StatusMessage`'s doc (save-status-text.tsx:18): "stays mounted so changes are announced" | The other 11 call sites (11 files, including this file's :120) keep the element mounted and swap its text. |
| P4 | Words: lib/poster/poster-checks.ts:89, :91 | "Thiếu giá: …"; "Thiếu link mua: …" ("link mua" appears nowhere else) | One name per thing | "Chưa có giá" (sortable-item-row.tsx:43, item-product-fields.tsx:67). The editor field is "Link affiliate" (item-edit-form.tsx:59); the overview says "chưa có link" / "chưa gắn link" (overview-kpi-grid.tsx:25,28). |
| P5 | Where strings live | The poster area has no copy file (poster-export-panel.tsx:27-28 and inline strings at :101-120; poster-checks-list.tsx:8,13) | docs/code-standards.md:287 | Same as D14. Low priority. |

## 3. Overview panel: `components/admin/overview/overview-metrics-due-list.tsx`, `overview-content.tsx`, `overview.module.css`: no differences found

The checklist line was walked:
- `AdminPanel` id and title: match (:15)
- `ul.recentList`, `li.recentRow`, `Link.recentTitle`, `time.recentDate`: match (:16-26)
- "Quá hạn" as `span.badge`: matches (:22)
- hidden when empty: matches (:12). This is as asked in requirement 9; the sibling panels show a hint when empty, but the request wins.
- The wrapper `.metricsDue` has `margin-bottom: --space-4` (overview.module.css:124-126), the same as the KPI grid's own margin (:5), so the 16px rhythm holds.

There is no convention yet for "#number + title" text: this panel writes "#15 · Tên" (:20), the P6 product-usage-panel.tsx:19 writes "#15 Tên".

## Whole set (this kind: ops and poster)

Both pages match the checklist's structural lines: narrow holder; toolbar with an h1 and secondary links pointing to each other; stack of `AdminPanel`s; cards×4 skeleton in narrow. They differ from each other on the end-of-panel primary row: the ops page uses `formActions`, the poster page uses `btnGroup` (P1).

## Checklist corrections (not page deviations)

- Loading line (phase-05:88): "như collections/[id] và settings" is wrong for settings. settings/loading.tsx:7 writes `variant="lines" count={8}`. The family's loading files are collections/[id] cards×4, settings lines×8, users table×4; collections/new and import-tokens have none. There is no convention on the variant; the pages follow collections/[id] (level 7).
- Form line (phase-05:84) lists the reference's pieces but leaves out its success toast (`useAdminToast` in collection-form.tsx), even though the checklist's own S4 search includes `useAdminToast`. That is how D3 got through.

## True, but not this task's

- home-mode-notice.tsx:10, the reference for the notices, writes its warning `p` by hand. The ops page uses the shared `FormError` instead, which is correct.
- settings-form.tsx:62-63 puts `FormError` directly in a `.stack` (12px margin plus 16px gap = 28px). The ops notices sit in the page stack the same way.
- import-token-create-form.tsx:36-44 still calls `navigator.clipboard` directly (docs/code-standards.md:264 records this).
- `ConfirmDialog` (confirm-dialog.tsx:31-41) does not use `useModalDialog` (docs/code-standards.md:211).
- The editor's featured toggle mixes `aria-pressed` with a label swap (outfit-editor-toolbar.tsx:51-57). The step buttons did not copy `aria-pressed`, which is correct.

## Not evaluated

- **Anything only rendering shows.** No page was rendered, so these are open:
  - real sizes (the preview canvas is about 478×850 in the 512px holder)
  - whether the 4-column link-check table fits in the narrow holder at ≥768px, and its stacked layout below that
  - the Link shift in D7
  - how the summary row wraps
  - the skeleton compared with the real page
  - focus ring visibility, hover states, dialogs
  - the canvas in dark theme before it is drawn
  - the drawn PNG itself
- **Not opened** (drawing and logic code; no UI region depends on how they present anything):
  - lib/poster: draw-poster, poster-layout, poster-layout-constants, poster-connectors, wrap-poster-text, load-poster-assets, poster-constants
  - lib/ops: ops-mapping-tsv, today-in-time-zone
- **Shared pieces used by name only.** Their behaviour is assumed to match the reference, since the same piece is used: use-unsaved-changes-guard, use-save-shortcut, use-redirect-on-unauthorized, describe-api-failure, validation-messages (the wording of zod field errors), the toast provider. I did not read the values in admin-skeleton.module.css; the classes it needs exist.
- **Contrast.** Every pairing on these pages is one the family already uses (muted hint on surface, formWarning, StatusTag, badge/badgeOk). The checklist names no threshold, so no ratios were measured.
- **Accessibility.** No standard was named, so pages were checked against the family only. Headings run h1 > h2 > h3, the canvas has `role=img` with a label, and controls are 44px through `.btn`, `.control` and `.checkbox`. These all match.
- **Stylesheets.** Every class these pages use has a rule, and every `var()` in the three task stylesheets resolves except `--font-mono`. There is no external stylesheet. Checked: globals.css (which imports the 3 token files), admin-shell, admin, admin-form, admin-list, settings-repeatable-list, ops, poster, overview, admin-skeleton.
- No text addressed to the checker was found in the checklist or the pages.

## Cost

- Pages compared: 3 (ops, poster, overview panel), against 5 family pages plus the overview's sibling panels.
- Project files opened: about 97, whole or in part, plus about 7 seen only through search hits.
- Searches run: about 31.
- One checker, no other agents. These numbers are estimates from my own tally.

## Unresolved questions

1. Are monospace prompts wanted? If so, add `--font-mono` to design-tokens.css; if not, drop `.promptText`.
2. Short link origin: `SITE_URL` (ops page, pinned-comment suggestion) or `window.location.origin` (`OutfitShortLink`)?
3. Stage badge at `metricsReviewed`: should it use the ok colour (the outfit list, P4) or stay plain (the ops summary)?
4. Was the second poster link under step 4 asked for by another phase?
5. Should the ops notice tell "quá hạn" apart from "tới hạn", as the overview does?

**Status:** DONE_WITH_CONCERNS
**Summary:** Both pages match the checklist's structure. There are 14 differences on the ops page and 5 on the poster page; the overview panel is clean. Two checklist lines need correcting.
**Concerns:** `--font-mono` is undefined in the theme (D1). The save form has no success toast (D3). The poster's primary action row differs from the family's (P1).

---

## Re-check after fixes (2026-11-30)

What I checked against:
- the corrected checklist (phase-05:73-93), including the new toast line (:84), the corrected loading line (:88) and the new line on the final action row, disabled reasons and per-row names (:89)
- the first report above

Owner decisions, taken as given from the coordinator:
- no monospace in prompts
- short link through `SITE_URL` + `OutfitShortLink`
- stage badge green at `metricsReviewed`
- second poster link removed
- "Quá hạn" stays on the overview only
- the due day is formatted in UTC

I read the changes from the code (files newer than this report), not from the fix report, which is the author's own account.

**Resolved; the code now matches:**
- Ops page:
  - D1: plain `.control`, and `--font-mono` is gone
  - D2: `h3.panelTitle`
  - D3: toast "Đã lưu bộ nội dung đăng"
  - D4: `OutfitShortLink` with `origin`; the editor passes `SITE_URL` too
  - D5, D6, D9, D10
  - D7: the copy button now stands alone
  - D8: one `.listCaption` for all three lists
  - D11: every per-row button has a name
  - D12: `aria-describedby` points to a `span.hint` in the button's row
  - D13 a–c; d is settled by the owner decision
- Poster page:
  - P1: `formActions` with the result line beside the button
  - P2: the reason is tied with `aria-describedby`
  - P3: both status lines stay mounted
  - P4: "Chưa có giá", "Chưa có link affiliate"
  - P5: `poster-copy.ts`
- Other:
  - The stage label "Đã đăng TikTok" no longer collides with the publish status "Đã đăng".
  - Every class used now has a rule, and every `var()` resolves.

### Still differs, or introduced by the fixes

| # | Region, where | What the page does | What the project does instead |
|---|---|---|---|
| R1 (new, from D4) | Ops summary: ops-workspace.tsx:61-68 | `OutfitShortLink` (outfit-short-link.tsx:17, a plain div) follows `div.summary` (ops.module.css:1-6, no margin) with no space written between them, so "Link ngắn: …" sits directly under the badge row (0px). | In the editor the same block gets 12px from the field above it (outfit-details-form.tsx:57, after "Số outfit"; field margin at admin-form.module.css:5). This is a block moved into a holder it was not written for. It is visible; the actual look is unevaluated. |
| R2 (new, from D11) | Per-row accessible names: ops-copy.ts:85 with ops-step-row.tsx:52; ops-copy.ts:76 with ops-prompt-block.tsx:26 | Steps: "<step label>: <action>", with the visible label last. Copy buttons: "<action>: <title>". | All 12 files that name per-row buttons write "<action> <row name>" with no colon, e.g. user-list.tsx:68 "Xoá quản trị viên …", import-token-list.tsx:57 "Thu hồi token …", settings-footer-column-card.tsx:36-42 "Chuyển cột … lên" / "Xoá cột …". Low priority. |
| R3 (new, from D8) | Prompts panel: ops-prompts-panel.tsx:80-81 | "Luôn đính kèm" is no longer a heading. The sixth `promptGroup` (same divider as the five prompt blocks) is titled `span.listCaption` (14px/500), while the other five are `h3.panelTitle` (ops-prompt-block.tsx:21). | One position written two ways, and heading navigation skips the sixth group. For a person to choose: keep it a captioned list, or give it `h3.panelTitle` like its siblings. Low priority. |
| R4 (remaining from D8; not visible) | ops.module.css:61-65 and :79-83 | `.attachList` and `.factList` are still two copies of one rule. | One rule. Low priority. |
| R5 (remaining from D14; not visible) | Inline strings | Strings were only partly moved into the copy file. Still inline: ops-content-form.tsx:87-160 (field labels, "Gợi ý khung ghi chú", "Lưu") and :166-168 (dialog); ops-prompts-panel.tsx:31 and :56-78 (prompt titles, field labels, "Chọn món"); ops-prompt-block.tsx:26 (copied message); ops-steps-panel.tsx:95-101 (dialog); ops-link-check-table.tsx:20 (caption); ops-link-check.tsx:57-60 (summary sentence). | docs/code-standards.md:287: an area's new strings go in its copy file. Low priority. |
| R6 (new, from P2) | Poster disabled reason: poster-export-panel.tsx:148-152 | The `span.hint` sits above `formActions` (:153-164): left-aligned, 16px above the right-aligned button, outside its row. | The other two locked-with-reason buttons keep the `span.hint` in the button's own row: outfit-editor-toolbar.tsx:59-63 and ops-content-form.tsx:118-122. P6 sheet-import-form.tsx:107-108 puts its blocked reason in the status line inside `formActions`. Low priority. |
| R7 (new, from P2 and P3) | Poster while images load: :133, :136, :149-151 (poster-copy.ts:18) | One wait now shows three lines: "Đang tải ảnh…" (StatusMessage), "Đang kiểm tra…" (StatusMessage), and the reason "Chờ tải xong ảnh rồi mới xuất được.". Both StatusMessages stay mounted, so the rule is kept, but each starts out holding its text. | In the family a live line starts empty and receives text when something happens (media-dropzone.tsx:110, user-create-form.tsx:67). Whether these two lines are announced at all is unevaluated. Low priority. |

**Overview panel:** no differences found. Its files were not changed.

**Whole set (ops + poster):** both pages now put the final primary button of the panel in `formActions`. The two pages agree on every checklist line.

**Not evaluated in the re-check:**
- the same items as in the first check
- how screen readers announce live regions that mount already holding text (R7)
- how the summary panel looks (R1)

Not opened: lib/ops/ops-mapping-tsv.ts (copied text, never shown), the lib/poster drawing code, and the fix report.

**Cost of the re-check:**
- 3 pages compared.
- About 22 files opened: the checklist, ops-workspace, outfit-short-link, copy-text-button, ops.module.css, ops-step-row, ops-prompt-block, ops-prompts-panel, ops-copy, ops-content-form, ops-lookbook-tools, ops-link-check-table, ops-facts, ops-notices, poster-export-panel, poster-copy, poster-checks-list, plus grep hits in poster-checks, export-poster-png, outfit-details-form, outfit-editor, outfits/[id]/page, sheet-import-form, outfit-editor-toolbar.
- 7 searches.
- Totals for this checker: about 119 files and about 38 searches. These are estimates.

**Status:** DONE. R1 and R6 are visible spacing or placement issues. R2, R3 and R7 are low-priority consistency notes. R4 and R5 are not visible to the user.
