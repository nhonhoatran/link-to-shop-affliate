# Affiliate metrics integration — technical journal, 2026-12-10

Implementation, live Sheet update, independent read-back, and manual execution through the hourly Windows task are verified. At initial implementation handover, no commit had been created.

## Delivered behavior

- `sheet:sync-affiliate-metrics` scans the first Google Sheets tab by metadata and matches the existing headers. The default mode is dry-run; `--apply` writes only changed numeric price/sold/stock cells.
- TikTok extraction reads embedded JSON without evaluating scripts. It binds the product to the final HTTPS URL, validates all SKU combinations and VND prices, deduplicates consistent records, and rejects incomplete or unsafe counts.
- The price cell stores the minimum SKU price; reports retain maximum price and each SKU. Stock is the sum of the complete published SKU list. Exact published quantities do not establish physical warehouse inventory; very large shop quantities may be virtual.
- Pre-write checks protect sheet identity, headers, row identity, formulas, and cells edited during retrieval. Post-write checks verify saved raw numbers and identities. Snapshots and intended writes are saved before mutation; a per-sheet PID lock prevents overlapping local runs.
- OpenRouter or direct DeepSeek can produce validated title/notes advisories in the local report. AI cannot supply or change the numeric metrics. Credentials remain in ignored local configuration or the external service-account file, not in tracked source or reports.

## Verification evidence

| Check | Observed result |
|---|---|
| API tests | 549 passed; 88 focused tests passed |
| Build and static checks | API typecheck/build and source lint passed after the CLI rewrite |
| Live dry-run | 23 product rows: 21 readable TikTok products, one unsupported Routine link, one blank link |
| Live apply | 20 updated products, one unchanged product, one unsupported link; 48 cells written |
| Independent raw-grid comparison | 48 expected changes, zero unexpected changes, 35 existing formulas preserved |
| AI live check | 21/21 OpenRouter DeepSeek-v3.2 advisories passed schema validation |
| Scheduler execution | Hourly `Under30ss Affiliate Sheet Metrics` installed; manual run completed with 3 updated products, 18 unchanged, 3 verified cell writes, and the expected unsupported Routine result |

The live apply ran at 12:09 Bangkok time. Source evidence and values are point-in-time observations and will change as products sell.

Local evidence: [apply report](../../test-results/affiliate-metrics/2026-12-10T05-09-31-642Z-2872/report.json), [independent verification](../../test-results/affiliate-metrics/2026-12-10T05-09-31-642Z-2872/verification.json), [scheduled-path report](../../test-results/affiliate-metrics/2026-12-10T05-12-49-467Z-3724/report.json). Runtime snapshots and reports are under ignored `test-results/affiliate-metrics/`.

## Review decisions and remaining limits

The first review found incomplete combination validation, formatted-number comparison, and stale write-column risks. The final implementation validates property/value IDs and complete combination coverage, compares raw typed numbers, and checks header and row identity before and after writing. Corresponding regression tests passed.

Routine cannot currently be refreshed by this extractor; its existing values remain intact. Blank affiliate links are skipped. Google read/write checks are best effort against simultaneous human edits, because the values API does not provide an atomic compare-and-swap for this operation.

The installed task requires the computer to be awake, online, and the configured Windows user logged in. Its manual run started at 12:12:47 Bangkok time and completed at 12:13:24. Task state returned to Ready, hourly repetition was `PT1H`, and the next registered start was 12:16:11. Task result 2 is the documented partial-result exit code for the unsupported Routine row, not a failure of the 21 TikTok products.

The scheduled run received 20 valid AI advisories and one advisory failure. Occasional provider failures are isolated from numeric extraction and cannot change price, sold count, or stock values.

Plan synchronization covered every step in [the plan](../261210-affiliate-sheet-refresh/plan.md); no separate phase files exist. The unrelated existing change to `plans/reports/desktop-ai-smoke/package.json` was excluded from this work.
