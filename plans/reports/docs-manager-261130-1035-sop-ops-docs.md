# Docs report: SOP ops workflow (phases 01–06)

Date: 2026-11-30. Scope: docs only, no code changed. Phase 08 deliberately not documented.

## Files changed

| File | Change | Lines (after) |
|------|--------|---------------|
| `docs/sop-ops-workflow.md` | New. Detailed SOP doc: outfit number and `/<số>`, item fields, ops progress (8 milestones, gates, cascade, revision guard, metrics due), product catalogue and propagation, Sheet import, remote image fetch guard, PNG poster, reported test numbers, known limits | 299 |
| `docs/system-architecture.md` | Contents entry; `/<số>` row (public routes); admin routes for ops, poster, products, import; `GET /api/public/outfits/number/:number` and `metricsDue` in API table; Outfit fields `number`, `ops`, item ops fields, index rows; new Product model section; revalidation rows (`/<số>`, catalogue propagation, ops writes do not revalidate); env rows; new section "Hỗ trợ SOP vận hành" (API, ops write rules, propagation, Sheet flow, SSRF guard, poster) | 745 (was 646) |
| `docs/project-changelog.md` | New top entry 2026-11-30 "Hỗ trợ SOP vận hành": scope, features, verification numbers from reports, decisions and limits | — |
| `docs/development-roadmap.md` | Date line to 2026-11-30 and plan link; new section "Hỗ trợ SOP vận hành" (phase table 01–08, open items, next steps); milestone row | — |
| `docs/deployment-guide.md` | API env rows: `ADMIN_TIME_ZONE` (API now reads it), `OPS_METRICS_REVIEW_AFTER_DAYS`, `OPS_METRICS_REVIEW_OVERDUE_DAYS`, `REMOTE_IMAGE_FETCH_TIMEOUT_MS`. Note in "Cập nhật phiên bản": new indexes created at API start; duplicate data stops startup | — |
| `docs/code-standards.md` | Short section "Vận hành SOP": public DTO picks fields explicitly, `timestamps: false` for ops and propagation, `ops.revision` guard, `CopyTextButton` for admin copy, alias and poster constants in one place, URL fetch through `guardedGet` | — |

## Verification

- Every claim checked against code: models, `env-config.ts`, `outfit-ops-contract.ts`, `outfit-ops-service.ts`, `product-propagation-service.ts`, `remote-image-fetch-service.ts` and `guarded-https.ts`, sheet-import services, routes, poster constants and checks.
- All cited identifiers grep-verified to exist in source (non-test).
- All relative file links in the six docs resolve to existing files.
- All `#anchor` links checked against GitHub-style heading slugs. Two broken anchors fixed: one new (`#api-vận-hành-sop`, now `#api-vận-hành-admin`), one pre-existing (`#nhóm-admin-app-admin`, now `#nhóm-admin-appadmin`).
- Stale pre-existing reference fixed: `ensureOutfitIndexes()` no longer exists; the doc now names `ensureContentIndexes()`.
- Test numbers are copied from the reports in `plans/reports/`, not re-run.

## Deliberately excluded (phase 08 in progress)

The working tree already contains phase 08 artifacts. They are not documented:
- Untracked: `apps/api/src/routes/admin-google-sheet-sync-routes.ts`, `apps/api/src/scripts/sync-sheet-products.ts`, `apps/api/src/services/outfit-link-check-service.ts`, `packages/shared/src/google-sheet-sync-contract.ts`, and their tests.
- `env-config.ts` has `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`. Not added to `deployment-guide.md`.
- `outfit-ops` shared contract has `LinkCheck*` types and `OUTFIT_OPS_PATHS.linkCheck`. No link-check route is mounted yet, so the route table does not list it.

## Gaps and concerns

1. **Validator not completed.** `.claude/scripts/validate-docs.cjs docs/` was started in the background and was still running with no output at the time of writing. A second run was blocked while it ran. Manual checks above were done instead. Re-run it once it finishes or on a quiet machine.
2. **No shared test count.** No phase 01 report exists, so the shared count is marked "chưa có số".
3. **No full web count after phase 05 or 06.** Phase 04 reports 833 pass and 3 fail (fixed later). Phase 05 and 06 report only their own files.
4. **Stale status in phase files.** `phase-02` to `phase-06` headers still say "Pending" (`phase-05` says "In progress" in `plan.md`). Roadmap follows the reports. Logged as an open item.
5. **Sheet headers unverified** against the real Google Sheet. Marked "chưa kiểm chứng" in the SOP doc and roadmap.
6. **Known behaviour to decide.** Applying tab `2. outfit_product` bumps the outfit's `updatedAt` because it calls `updateOutfit`. Documented as a limit, not changed.
7. **Not run:** `repomix` and `docs/codebase-summary.md` generation, since they are outside the scope the user listed.
8. **Sync safety.** Code files were being modified by other agents during this run (phase 08). The env-config line numbers shifted between reads. Docs reflect the phase 01–06 behaviour as read; re-check the ops service and sheet-import once phase 08 lands.

## Follow-up: phase 08 (automation) documented

Sources: `plans/261130-0921-sop-ops-workflow-support/phase-08-automation.md`, reports `fullstack-developer-261130-1030-phase-08-api-automation.md` and `…-1035-phase-08-web-automation.md`, and the code (checked by reading it).

### Files changed

| File | Change | Lines |
|------|--------|-------|
| `docs/sop-ops-workflow.md` | New sections: Google Sheet sync (env, 5-step service account setup, read logic, endpoints and 409/502 errors, UI, cron script with crontab example), destination check (statuses, page check, storage, SSRF guard), "Tự kiểm" facts per milestone, "Sao chép mapping cho Sheet", post-date autofill, "Việc không tự động hoá" with reasons and the TikTok source. Test table and limits updated | 445 |
| `docs/system-architecture.md` | Ops API table: `link-check` and the Google sheet-import routes. `ops.linkCheck` in the data model. `guarded-https.ts` as the shared guard (with `ExternalIo`). New subsections "Đồng bộ Google Sheet" and "Kiểm tra đích đến" | 763 |
| `docs/deployment-guide.md` | API env rows for the five `GOOGLE_*` variables. New section "Đồng bộ Google Sheet" (checks, cron example) | 533 |
| `docs/project-changelog.md` | 2026-11-30 entry: phase 08 features, test counts, limits | 443 |
| `docs/development-roadmap.md` | Phase 08 row marked done, new open items (real Google Sheet, VPS cron, real shop results), next steps, milestone row | 299 |

### Corrections against the reports and the coordinator's notes

- **Mapping order (confirmed in code):** `buildMappingTsv` numbers "Thứ tự" 1..n across both columns, left then right. The web report's "per side" wording is outdated; the docs follow the code.
- **X/Y:** `anchorToRatio` gives percent/100 rounded to 3 decimals, with trailing zeros dropped (0.5, not 0.500).
- **Errors:** the Google client throws `AppError(502, 'INTERNAL_ERROR', …)`, so the docs show `INTERNAL_ERROR`, not a dedicated code.
- **AI label:** the TikTok Direct Post page has an `is_aigc` field. The docs say the label stays manual because public posting is blocked for unaudited clients, not because the field is missing. Pinned comments are not mentioned on that page.
- **Google UI:** the import button sits on `/admin/products/import`, not in the outfit editor. The Google status fallback (any non-401 failure = not configured) is confirmed in `admin-product-api.ts`.
- **Cron path:** `dist/scripts/sync-sheet-products.js` exists in the API image (the Dockerfile copies `apps/api/dist`, and `tsconfig.build.json` includes `src`). The VPS path `/opt/under30ss` and the crontab line are examples and not run yet.

### Verification

- Every new identifier, env var, route and file path was grep-checked against the code.
- All relative links and `#anchor` links in the six docs resolve (checked with a slug script).
- Line counts: all docs under 800 lines (`system-architecture.md` is the largest at 763).
- Test numbers as given: shared 243, API 443 (54 files, from the API report), web 943 (from the coordinator, not in the web report). To re-run.
- The doc validator (`validate-docs.cjs`) completed after the first pass: 121 internal links OK, 186 config keys confirmed, 19 code references OK. It also flagged 87 code references and 128 config keys, mostly heuristic false positives and pre-existing content. Manual checks of ALL_CAPS tokens in the changed docs found only shorthand names (`AFTER_DAYS`, `OVERDUE_DAYS`), now expanded to full names.

### Still pending or not verified

- Phase 07 is open: e2e, ui-consistency verifying, PNG on real data, independent review. Documented as pending.
- Google Sheet with a real service account and the VPS cron have not been run. Tests use fake fetch and lookup.
- Link-check timeout (8 s) path has no unit test (per the API report).
- The mapping TSV and mapping import use the same "Thứ tự" column. Re-import only needs the relative order inside each side, which the 1..n numbering keeps.

**Status:** DONE_WITH_CONCERNS
**Summary:** Phase 08 is now documented in the SOP doc, architecture, deployment guide, changelog and roadmap, verified against the code; all six docs are under 800 lines and all links resolve.
**Concerns/Blockers:** Google Sheet with a real account and the VPS cron are unverified; phase 07 items stay pending; the validator flags were reviewed by hand, not individually resolved; the web test count (943) comes from the coordinator, not a report.

## Third pass: review fixes and UI checks documented

Sources: `code-reviewer-261130-1045-sop-ops-workflow.md` (incl. its Verification section, 9/10), `ui-consistency-verifying-261130-1055-{ops-poster,products-import,public-editor}.md` (Re-check sections), `fullstack-developer-261130-1105-api-review-fixes.md`, `-1115-web-review-fixes.md`, `-1145-ui-recheck-leftovers.md`, and the coordinator's last fixes. Each claim was checked in code before it was written.

### Files changed

| File | Change | Lines |
|------|--------|-------|
| `docs/sop-ops-workflow.md` | Product code read-only after create (PUT with another code: 400 `fields.code`). One catalogue rule `catalogueItemFields` for propagation, mapping import and "Điền từ danh mục". Whole-VND price input (`parseWholeVndText`). Sheet cell rules: `=HYPERLINK` label, `=IMAGE` empty in text columns, flash rule when price or note is non-empty. Mapping apply: items-only write guarded by `updatedAt` (409), anchors within 0.05 unchanged. Google mapping: outfit-number column required. Google: `=HYPERLINK` kept, quoted tab names, 5,000 rows / 60 columns / 8 MiB, 401 retry once. Product import: one revalidation at the end. SSRF IPv6 list extended, redirect hop destroyed. TSV: `'` prefix for `= + - @`. UI names. Test table: review and UI checks added, final test numbers marked pending. Limits: L16, residual M1, rename resolved | 467 |
| `docs/system-architecture.md` | Product `code` immutable; catalogue rule; batched import revalidation; mapping guard and anchor tolerance; redirect teardown and IPv6 list; Google keep-formula, quoted tab, caps, 401 retry | 764 |
| `docs/deployment-guide.md` | Google section: outfit-number column note, read caps, tab names | 535 |
| `docs/project-changelog.md` | 2026-11-30 entry: new "Review và kiểm tra giao diện" subsection; verification block rewritten (per phase, post-review numbers, final pending); decisions and limits updated (rename resolved, guard, L16) | 451 |
| `docs/development-roadmap.md` | Phase 07 row "Đang làm" (review and UI checks done; e2e, PNG real, final numbers pending); phase 08 row; open items updated (rename item removed; L16 and M1 residual added); next steps; milestone row | 302 |

### Code facts verified

- `updateProduct`: code mismatch → 400 `fields.code` (`product-service.ts`). Web field is read-only on edit.
- `catalogueItemFields` (`product-contract.ts`): price undefined when absent (clears), `isFlashSale` mirrors, link only when non-empty.
- `writeOutfitItemsIfUnchanged` (`mapping-outfit-write.ts`): `findOneAndUpdate({_id, updatedAt}, {$set:{items}})`, no match → 409, `timestamps` not disabled (updatedAt bumps).
- `ANCHOR_TOLERANCE = 0.05` in percent units, strict `<`.
- `requireOutfitColumn: true` only on the Google path (`google-sheet-sync-service.ts`).
- `plainTextCell` / `extractLinkUrl` / `KEPT_FORMULA` (`IMAGE|HYPERLINK`), `toSheetRange` quoting, `MAX_SHEET_ROWS = 5000`, `MAX_SHEET_COLUMNS = 60`, `MAX_RESPONSE_BYTES = 8 MiB`, 401 drops cached token and retries once.
- `revalidateOutfits` batches of 10, called once in `finally` of product import.
- `V6_RANGES` includes `::/96`, `::ffff:0:0:0/96`, `100::/64`, `fec0::/10`, `2001::/32`, `2001:10::/28`, `2001:20::/28`, `2002::/16`, `64:ff9b:1::/48`; `response.destroy()` and `req.destroy()` on redirect hops.
- `textCell` in `ops-mapping-tsv.ts` prefixes `'` for `= + - @`.
- `parseWholeVndText`: `289.5` rejected (grouping required; plain digits accepted).
- Poster: `MARGIN_X = 20`, `CARD_WIDTH = 260`, `COLUMN_GAP = 12`, model x 292, width 496. Already reflected in the SOP doc by the coordinator; kept.
- Stage labels: "Đã đăng TikTok" (posted), "Đã xem số liệu" (metricsReviewed). `FLASH_SALE_LABEL = 'Giá flash sale'`. Required-column labels "Mã outfit" / "Mã SP".

### Notes

- The coordinator edited `sop-ops-workflow.md` and `project-changelog.md` during this pass (poster layout, "Mã outfit" label, `SITE_URL` short link). Those edits were kept; only the statements listed above were changed.
- Test numbers: the review verified API 482/482 (56 files), shared 244/244, web 1004/1005 in the full run (the failing test passes when re-run alone). Docs show these as review numbers, with the final figures marked as pending the coordinator's message. Earlier per-phase numbers are kept as history.
- Link and anchor check: all six docs OK; line counts all under 800 (`system-architecture.md` 764).
- Review questions: Q1 (rename) is decided in code (read-only code) and documented; Q2 (missing catalogue price) is decided in code (clears the price) and documented; Q3 and Q4 are addressed in code but not tried against the real Sheet; Q5 is closed by the coordinator.

**Status:** DONE
**Summary:** Docs now match the review fixes, the catalogue rule, the mapping guard, Google limits, SSRF changes and the UI names; test numbers are placeholders until the coordinator's final message.
**Concerns/Blockers:** Final test/e2e numbers pending the coordinator. e2e and real PNG are still open (phase 07).

## Final numbers and phase 07 closed

Numbers from the coordinator, on the final code (2026-11-30): lint 0 errors (2 existing warnings in `apps/web/test/admin/outfit-editor.test.tsx`); typecheck clean (shared, api, web, desktop); shared 244/244; API 486/486 (56 files); web 1009/1009 (140 files, idle machine); desktop 98/98; E2E 136/136 on the rebuilt compose stack, including `e2e/sop-ops-workflow.spec.ts` (4 tests); api and web Docker images rebuilt.

Placeholders filled in `docs/sop-ops-workflow.md`, `docs/project-changelog.md` and `docs/development-roadmap.md`. No "chờ điều phối" text remains in `docs/`.

Phase 07 marked done in the roadmap. The PNG and visual items are closed: a real 3 + 3 poster rendered with real item photos and Be Vietnam Pro was checked visually. The two 390px visual baselines were re-taken after the showArrows default change (2026-11-18). Pre-existing e2e problems fixed by the coordinator are recorded in the changelog: the admin-outfit-flow "Thông tin" tab and the baselines.

E2E note added: the feed specs assume `homeMode` = `feed`, and the dev DB is `sections`. The run set `feed` temporarily and restored `sections`. This is recorded in `sop-ops-workflow.md`, the roadmap's open items, and `deployment-guide.md` (dev e2e section).

Still open, not phase 07: the Google Sheet with a real account, the cron on a VPS, real shop results for the destination check, the Sheet's outfit-column header (unverified), the phase file headers 02–06 that still say "Pending" (plan.md says completed).

Line counts: all docs under 800 (system-architecture 764). Links and anchors checked.

**Status:** DONE
**Summary:** Placeholders filled with the final numbers, phase 07 marked done, and the e2e homeMode note recorded across the docs.
**Concerns/Blockers:** none for phase 07. Google Sheet real-account and VPS cron verification remain open.
