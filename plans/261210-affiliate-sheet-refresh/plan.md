---
title: Affiliate metrics refresh
status: completed
priority: P1
effort: medium
branch: feat/sop-ops-workflow
tags: [affiliate, google-sheets, automation]
created: 2026-12-10
---

# Affiliate metrics refresh

Status: implementation, automated checks, live apply, independent read-back, and manual Task Scheduler execution complete. Hourly Windows task installed and verified.

Migration note (2026-12-10): the Windows checks below remain historical evidence. The current scheduler is the enabled hourly VPS timer; the Windows task is Disabled. See the [VPS deployment plan](../261210-affiliate-server-deploy/plan.md).

## Goal and authorization

Scan the first tab of the user's Google Sheet, follow `Link affiliate`, extract current price, exact sold count, and exact published SKU stock, then write verified numeric values back. User supplied the spreadsheet, test OpenRouter key, and Google service-account file for this integration. Proceed with reversible implementation, checks, and scoped Sheet updates under that authorization.

## Plan

- [x] Validate the service-account file locally without printing secrets. Authentication, first-tab metadata, and Editor access verified. The private key remains outside tracked files.
- [x] Add a standalone CLI in `apps/api` using guarded HTTPS transport. Resolve the first tab from metadata; map required headers and reject ambiguous headers. Preserve formulas and unrelated cells.
- [x] Extract TikTok `product_info` bound to its HTTPS final product URL. Validate numeric fields, complete unique size/color combinations, currency, duplicate SKU consistency, and safe stock sums. Retain per-SKU evidence and price range; the single price cell uses the minimum SKU price.
- [x] Add optional OpenRouter/direct DeepSeek advisory normalization over compact evidence. Use official provider endpoints and environment-only credentials. AI title/notes stay in the local report and cannot alter numeric source values. Live OpenRouter DeepSeek-v3.2 advisories passed for 21 products.
- [x] Default to dry-run; `--apply` writes sparse RAW numeric cells. Re-read sheet, headers, identity, formulas, and old values immediately before writing; verify saved numeric cells and identity afterward. Save the original snapshot and intended writes before the API mutation. Use a per-sheet process lock.
- [x] Provide environment examples, setup/run documentation, and Windows scheduling scripts. Configure the local service-account path without embedding its key. Complete live dry-run/apply, typecheck, build, lint, and relevant tests.
- [x] Install hourly task `Under30ss Affiliate Sheet Metrics` for the current Windows user.
- [x] Verify a manual execution through Task Scheduler reaches a completed report. The run updated three cells across three products, left 18 products unchanged, and reported the unsupported Routine link. Task state returned to Ready; exit code 2 denotes this expected partial result.

## Checks

- [x] Payload parsing, product identity mismatch, SKU completeness/deduplication, zero/missing/rounded counts, price range/currency.
- [x] Strict AI advisory schema, provider isolation, credential redaction, and preservation of numeric metrics.
- [x] Header mapping, formula preservation, row-edit guard, RAW sparse writes, and read-back verification.
- [x] Existing Google Sheets behavior and integration tests continue passing: 549 tests and 88 focused tests reported passing; typecheck/build and source lint passed after the CLI rewrite.
- [x] Live dry-run: 23 product rows, 22 nonempty affiliate links, 21 readable TikTok products, one unsupported Routine link, and one blank link.
- [x] Live apply: 20 updated products, one unchanged product, one unsupported link; 48 cells written. Independent full raw-grid comparison found exactly 48 expected changes, zero unexpected changes, and all 35 formulas preserved.
- [x] Scheduled-path execution completed at 12:13 Bangkok time: 3 updated products, 18 unchanged, one unsupported Routine link, 3 verified cell writes. AI returned 20 valid advisories and one advisory failure; numeric extraction and updates remained successful. Hourly repetition `PT1H` and next start 12:16:11 Bangkok were verified.

## Constraints

- Existing user modification to `plans/reports/desktop-ai-smoke/package.json` is outside scope.
- No new admin UI or Mongo schema changes; the existing Google import can read refreshed Sheet data as before.
- Editor sharing is required for the service-account email, independently of the OpenRouter key.
- Do not invent unavailable platform data or overwrite unrelated commission/stock notes.
- Exact stock means the quantity TikTok publishes for the complete SKU list. Physical warehouse stock is not verifiable through these affiliate links; large published quantities may be virtual.
- Conflict checks around Google writes are best effort, not an atomic compare-and-swap against simultaneous human edits. The local lock prevents overlapping runs on this machine.
- Routine remains unsupported and its cells stay unchanged. Blank links are skipped. No successful physical-stock validation is claimed.
- AI requests may occasionally fail or time out; advisory failures do not alter the verified numeric source values. The installed task requires an awake machine, network, and the configured Windows user logged in.

## Evidence and sync-back

- [Technical report and journal](../reports/affiliate-metrics-2026-12-10.md)
- [Live apply report](../../test-results/affiliate-metrics/2026-12-10T05-09-31-642Z-2872/report.json)
- [Independent verification](../../test-results/affiliate-metrics/2026-12-10T05-09-31-642Z-2872/verification.json)
- [Task Scheduler execution report](../../test-results/affiliate-metrics/2026-12-10T05-12-49-467Z-3724/report.json)
- Full plan-directory sweep found no separate `phase-*.md` files to synchronize. All completed work maps to the checklists above; no implementation or verification steps remain pending.
