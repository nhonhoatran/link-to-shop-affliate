# Phase 08 API automation report

## Files
New: `packages/shared/src/google-sheet-sync-contract.ts`; `apps/api/src/services/guarded-https.ts`, `services/outfit-link-check-service.ts`, `services/google-sheets/{google-sheets-client,google-sheet-sync-service}.ts`, `routes/admin-google-sheet-sync-routes.ts`, `lib/external-io.ts`, `scripts/sync-sheet-products.ts`; tests `test/google-sheet-sync.test.ts`, `test/outfit-link-check.test.ts`, `test/helpers/app-with-io.ts`.
Changed: shared `outfit-ops-contract.ts` (additive: `LinkCheck*` types, `OutfitOpsDto.linkCheck?`, `OUTFIT_OPS_PATHS.linkCheck`, `outfitOpsUrl.linkCheck`), shared `index.ts`; api `env-config.ts`, `models/outfit-model.ts` (ops.linkCheck), `outfit-ops-mapper.ts`, `outfit-ops-service.ts` (`storeOutfitLinkCheck`; other ops writes preserve linkCheck), `admin-outfit-ops-routes.ts`, `remote-image-fetch-service.ts` (now uses guarded-https; re-exports isBlockedAddress/RequestFn, 64 old tests pass), `sheet-import/{sheet-table,product-sheet-import-service,mapping-sheet-import-service}.ts` (accept `string | string[][]`), `lib/app-context.ts` (optional `io`), `create-app.ts`, `package.json` (`sheet:sync-products`), `.env.example`, `apps/api/.env.example`, `infra/docker-compose.yml`.

## Endpoints (all behind requireAdmin)
- `GET /api/admin/sheet-import/google` -> `{configured, productRange, mappingRange}`
- `POST .../google/products/preview|apply` body `{}`; `POST .../google/mapping/preview|apply` body `{outfitNumber}` -> `SheetImportResult`. Not configured -> 409; Google errors -> 502 with Vietnamese message (403 not shared, 404/400 wrong id/tab, 429, network, bad key).
- `POST /api/admin/outfits/:id/link-check` -> 200 full `OutfitOpsDto` with `linkCheck`; 404 unknown/malformed id. Slow (up to ~8 s/link, 4 parallel).
- Page check: origin of WEB_REVALIDATE_URL + `/<number>` or `/look/<slug>`; draft -> `skipped`. Link statuses: 2xx ok; 403/429/timeout unverified; other 4xx/5xx, DNS/connect, http or internal redirect, >5 redirects error.

## Env (optional, all-or-none for first three; empty string = unset)
`GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (PEM, `\n` escapes ok), `GOOGLE_SHEETS_PRODUCT_RANGE` (`0. product`), `GOOGLE_SHEETS_MAPPING_RANGE` (`2. outfit_product`).

## Cron
`pnpm --filter @under30ss/api sheet:sync-products` (dev). In compose/VPS: `docker compose exec -T api node dist/scripts/sync-sheet-products.js` (built output; check dist path matches tsconfig.build) from host cron, e.g. `0 * * * *`. Exit 1 on failure or any row error; prints summary.

## Service account setup (5 steps)
1. Google Cloud Console: create/select a project; enable "Google Sheets API".
2. IAM > Service Accounts > Create (no roles needed).
3. Keys > Add key > JSON; copy `client_email` and `private_key`.
4. Put them in `.env` (`GOOGLE_SERVICE_ACCOUNT_EMAIL`, key on one line with `\n`), plus the Sheet ID from its URL.
5. Share the Sheet with the service account email as Viewer; check tab names match the range vars; restart API.

## Tests
shared 243 pass; api full suite 443 pass (54 files; +20 new: Google client/JWT signature/cache/errors/env/routes, link check statuses/SSRF/redirects/storage); typecheck clean; eslint 0 errors (4 pre-existing warnings in other tests).

## Notes / open questions
- Link timeout (8 s) path not unit tested (would need fake timers); the guard timeout is covered by the image fetch test.
- Mapping tab preview lists `skip` rows for other outfits (existing behaviour).
- Compose cron command path (`dist/scripts/...`) not verified against the built image.
- Docs (setup guide) left to main per phase plan.
