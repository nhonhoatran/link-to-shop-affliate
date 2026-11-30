# Phase 02 report: API outfit number, ops progress, metricsDue

Status: DONE. API typecheck clean; full API suite 46 files / 293 tests pass.

## Files
New: `apps/api/src/lib/calendar-date.ts`, `services/outfit-ops-service.ts`, `services/outfit-ops-mapper.ts`; tests `outfit-number.test.ts` (10), `outfit-ops-routes.test.ts` (11), `outfit-ops-calendar-date.test.ts` (2), `admin-stats-metrics-due.test.ts` (3).
Edited: `services/outfit-service.ts`, `public-outfit-service.ts`, `admin-stats-service.ts`, `routes/public-outfit-routes.ts`, `admin-outfit-routes.ts`, `admin-outfit-ops-routes.ts`.

## Endpoints
- `GET /api/public/outfits/number/:number` (published only; bad format/draft/unknown = 404).
- `GET /api/admin/outfits/:id/ops`, `PUT .../ops/steps/:step`, `PUT .../ops/content`.
- Admin list: `q` `15`/`#15` also matches number; `stage` filter (`new` includes outfits without ops).
- Stats: `metricsDue` filled (max 20, oldest first).

## Behaviour notes
- `updateOutfit(id, input)` signature unchanged; result gains optional `previousNumber`. PUT: `number: null` unsets, absent keeps; `seoDescription` absent or empty unsets (fixes old bug).
- Duplicate number gives 409 with `fields.number` = "Số outfit #n đã dùng cho outfit khác" (create and update). Slug conflict unchanged.
- Ops writes: revision-guarded, one retry, then 409; `timestamps: false` (test proves `updatedAt` unchanged and no revalidate). Empty-string content fields are dropped on store.
- Gate 409s: `message` = `OPS_GATE_MESSAGES[reason]`, `fields.step` (step route) or `fields.content` (content route).
- `getAdminStats(env, now = new Date())` takes optional `now`; the stats route (not mine) still calls it with env only.
- Revalidate uses `outfitRevalidationFor` on create/update/delete/featured.

## Open questions
- A missing Origin header is allowed by the existing origin middleware (only foreign Origin gets 403), so the 403 test uses a foreign Origin.
- No index on `ops.stage` / `ops.content.postedAt` (models read-only for me). Fine at current scale; add if outfit count grows.
