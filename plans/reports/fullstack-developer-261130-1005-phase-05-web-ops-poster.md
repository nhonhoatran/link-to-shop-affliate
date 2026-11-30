# Phase 05 report: web ops page, PNG poster export, overview panel

## Files (all under apps/web unless noted)
New pages: `src/app/admin/(protected)/outfits/[id]/ops/{page,loading}.tsx`, `.../poster/{page,loading}.tsx`, `src/app/admin/_lib/admin-ops-api.ts` (`getOutfitOps`).
Edited: `components/admin/ops/ops-copy.ts` (added `IMAGE_CHECK_ITEMS`, existing exports kept), `components/admin/overview/overview-content.tsx` + `overview.module.css` (`.metricsDue`). `app/admin/(protected)/page.tsx` not changed (panel lives in OverviewContent).
`components/admin/ops/`: ops-workspace (client state holder), ops-steps-panel, ops-step-row, ops-content-form, ops-prompts-panel, ops-prompt-block, ops.module.css.
`components/admin/poster/`: poster-export-panel, poster-checks-list, use-poster-assets, poster.module.css.
`components/admin/overview/overview-metrics-due-list.tsx`.
`lib/poster/`: poster-layout-constants, poster-layout, poster-connectors, poster-checks, wrap-poster-text, draw-poster, load-poster-assets, export-poster-png, poster-file-name (poster-constants untouched).
`lib/ops/`: image-prompts, ops-notices (notices, handoff template, pinned comment suggestion, content values), today-in-time-zone.
Tests: `test/lib/poster/*` (4 files), `test/lib/ops/*` (2), `test/admin/ops/*` (2), `test/admin/poster/poster-export-panel.test.tsx`, `test/app/admin-overview-page.test.tsx` (fixture got `metricsDue: []`, +2 tests).

## Layout constants (lib/poster/poster-layout-constants.ts, one place to tune)
Canvas 1080x1920, white. Margins: x 30, top 60, bottom 60. Card = 300 wide, square tile 300x300 (image contain, white). Model area x 290..790 (500 wide), y 60..1860, cover crop centred (overlaps the inner 40px of each column; harmless for 9:16 photos with blank sides). Text: name 700 28px/34 uppercase, max 3 lines with "…"; subtitle italic 24px/32 1 line; price 700 30px/40; gaps 18/6. Per side up to 3 cards, slot = 1800/n, card centred in slot. Connector: curveRatio 0.45 (same math as web), white halo 9px under 4px dark line, anchor circle r11 with 4px ring, arrow arms 26px at +-pi/7, tip stops outside the circle; arrows only when showArrows. Font: CSS var `--font-be-vietnam-pro`, `document.fonts.load` 400 and 700 with 3 s timeout, fallback system fonts plus a visible warning.

## Checks (lib/poster/poster-checks.ts, pure)
Block: no visible item; side with >3 visible items; visible item without anchor; anchor outside the cropped model area; image (model or item) failed to load. Warn: crossing connectors (24-segment polylines, names the pair), missing price, missing affiliate link, outfit not published. Flash sale on a visible item: checkbox "Đã báo admin về giá flash sale" must be ticked to enable download. Tainted canvas (SecurityError on toBlob) and encode failure show clear Vietnamese errors.

## Ops page
Toolbar (Về trang sửa, Xuất PNG), warnings (no number, posted but draft, metrics due), summary panel (#số, short link, status, stage), "Tiến độ" (8 rows from OPS_STEP_COPY, who/when via formatAdminDate+ADMIN_TIME_ZONE, button, locked reason via aria-describedby from `applyOpsStepChange` + `OPS_GATE_MESSAGES`, ConfirmDialog listing later steps on uncheck, image checklist under Duyệt 2), content form (useFormSubmit + opsContentSchema + guard + Ctrl+S, suggestions for pinned comment and handoff note), prompts panel (P1/P2/P3/fix/white-bg with readOnly textarea + CopyTextButton, "Luôn đính kèm" list). Overview: "Cần xem số liệu" panel above the two-column section, hidden when empty, "Quá hạn" badge, link to the ops page.

## Verification
- typecheck: pass (last run before the final full suite). eslint on all owned files: 0 errors, 0 warnings.
- New/changed tests: 88 tests in 10 files pass (lib/poster 27 + draw-poster 6, lib/ops 15, ops components 23, poster panel 10, overview 7 incl. 2 new).
- Full web suite: see Status line in the reply (run in background at report time).
- Visual: rendered the poster in headless Chromium (Vite IIFE bundle of the real draw code, scratchpad script) with 3+3 cards and the dramatic reference image as the model, with arrows. Layout, text wrapping/ellipsis, italic subtitle, price format, halo + circle + arrowheads look right. Fonts were fallback (no Be Vietnam in that page); synthetic swatches stood in for product photos. Real PNG with real data and real font remains for P7.

## Deviations and open questions
1. `toPublicOutfitDto` is not used: it drops items without an anchor, which the "missing anchor" block check needs to see. Poster filters `hidden` itself, same rule and sort (`side`, `order`) as the public DTO.
2. Overdue/due on the ops page: API gives only `metricsDueOn`; the page shows "đã đến hạn" when today (admin zone, computed server-side) >= `metricsDueOn`. It does not show "quá hạn" there (window is env-configurable on the API).
3. Subtitle line on the poster is `subtitle` only (variant is not shown; spec says italic sub line).
4. Model area overlaps card columns by 40px (text column of a 3-line name can touch the photo edge). If real photos have content near the edges, reduce `modelWidth` or `cardWidth`.
5. Posted/`urlVerified` gates use the saved content, not unsaved form text: tell the person to save first (button stays locked with the API message).
6. Prompt "Scene"/inputs are not persisted, by spec.
7. Pre-existing `AdminStatsResponse.metricsDue` is required: any other test fixture of stats outside my files must add it.
