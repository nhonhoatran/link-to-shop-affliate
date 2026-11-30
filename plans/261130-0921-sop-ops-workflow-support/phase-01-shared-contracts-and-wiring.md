# Phase 01 — Hợp đồng shared và nối dây

## Context Links
- [plan.md](./plan.md) · [Kiến trúc](../../docs/system-architecture.md) · [Quy chuẩn code](../../docs/code-standards.md)

## Overview
- Priority: P1 (chặn mọi phase sau). Status: Done. Owner: phiên chính.
- Định nghĩa hợp đồng dùng chung và dựng sẵn file/điểm nối để P2–P6 làm song song không đụng file.

## Key Insights
- `toPublicOutfitDto` đang spread `...item`: thêm trường admin vào món sẽ lộ ra public. Phải chọn trường tường minh.
- PUT outfit dùng `$set: input` nên không xoá được trường tuỳ chọn ở cấp outfit (`seoDescription` hiện bị lỗi này). `number` dùng `null` để xoá.
- `updateMany`/`findOneAndUpdate` có timestamps sẽ đổi `updatedAt` → đảo thứ tự feed. Ghi tiến độ và lan giá phải dùng `timestamps: false`.

## Requirements
- Shared: schema số outfit, mã SP, giá VND, trường món mới, quy tắc đăng bỏ qua món ẩn, DTO public chọn trường, hợp đồng tiến độ (khoá mốc, nội dung đăng, cổng chặn), hợp đồng sản phẩm, hợp đồng nhập Sheet, đường dẫn API mới.
- API: model/mapper outfit có trường mới + index; helper revalidate theo `{ slug, number }`; env mới; stub route đã mount.
- Web: `ADMIN_PATHS` mới, mục nav "Sản phẩm", `formatVnd`, hằng poster, copy tiến độ.

## Architecture
Hợp đồng (file `packages/shared/src/`):

| File | Nội dung |
|------|----------|
| `outfit-schemas.ts` | `outfitNumberSchema` (1–999999), `parseOutfitNumber`, `productCodeSchema` (`^[A-Z0-9][A-Z0-9._-]{0,31}$`), `normalizeProductCode`, `priceVndSchema` (1–1e9). Món: `productCode?`, `variant?` (≤80), `price?`, `isFlashSale?`, `hidden?`, `promptHint?` (≤200). Outfit: `number?`; `outfitUpdateSchema.number` nhận `null` |
| `public-outfit-dto.ts` | Món public thêm `price?`; loại món `hidden`; chọn trường tường minh |
| `outfit-ops-contract.ts` | `OPS_STEP_KEYS` (8 mốc), `OpsStage`, `opsContentSchema`, `OutfitOpsDto`, `setOpsStepRequestSchema`, `updateOpsContentRequestSchema`, `computeOpsStage`, `applyOpsStepChange`, `OPS_GATE_MESSAGES`, `OUTFIT_OPS_PATHS` |
| `product-contract.ts` | `productInputSchema`, `ProductDto`, `AdminProductListItemDto`, `adminProductListQuerySchema`, `ProductUsageDto`, `ProductWriteResponse`, `normalizeAffiliateUrlKey`, `PRODUCT_API_PATHS` |
| `sheet-import-contract.ts` | `productSheetImportRequestSchema`, `mappingSheetImportRequestSchema`, `SheetImportResult`, `SHEET_IMPORT_PATHS`, `MEDIA_FROM_URL_PATH`, `mediaFromUrlRequestSchema` |
| `api-contract.ts` | `API_PATHS.public.outfitByNumber`, `apiUrl.publicOutfitByNumber`; list item thêm `number?`, `opsStage`; query thêm `stage` |
| `admin-stats-contract.ts` | `metricsDue: AdminMetricsDueItemDto[]` |

API: `outfit-model.ts` (trường + index `number` unique partial, `items.productCode`), `outfit-mapper.ts`, `revalidate-web-service.ts` (`outfitRevalidationFor`), `env-config.ts` (`OPS_METRICS_REVIEW_AFTER_DAYS`=3, `OPS_METRICS_REVIEW_OVERDUE_DAYS`=5, `ADMIN_TIME_ZONE`=`Asia/Ho_Chi_Minh`, `REMOTE_IMAGE_FETCH_TIMEOUT_MS`=10000), stub `admin-outfit-ops-routes.ts`, `admin-product-routes.ts`, `admin-sheet-import-routes.ts` mount trong `create-app.ts`.

Web: `lib/admin-paths.ts`, `components/admin/admin-nav.tsx`, `lib/format-vnd.ts`, `lib/poster/poster-constants.ts`, `components/admin/ops/ops-copy.ts`.

## Related Code Files
- Modify: các file trên, `.env.example`, `apps/api/.env.example`, `infra/docker-compose.yml`, `packages/shared/src/index.ts`.
- Create: `outfit-ops-contract.ts`, `product-contract.ts`, `sheet-import-contract.ts` và test shared tương ứng.

## Implementation Steps
1. Sửa/viết schema shared, test shared.
2. Model/mapper/revalidate/env API, stub route, mount.
3. Web paths, nav, format, hằng poster, copy tiến độ.
4. `pnpm --filter @under30ss/shared build`, typecheck toàn repo, test shared.

## Todo List
- [x] Shared schemas + test
- [x] API model, mapper, revalidate, env, stub route
- [x] Web glue
- [x] Build shared, typecheck

## Success Criteria
- Typecheck toàn repo đạt; test shared đạt; test API/web hiện có vẫn đạt.

## Risk Assessment
- Đổi `toPublicOutfitDto` → kiểm lại test feed/lookbook.

## Security Considerations
- Không lộ `isFlashSale`, `promptHint`, `productCode`, `variant`, `hidden` ra public.

## Next Steps
- Giao P2–P6 song song.
