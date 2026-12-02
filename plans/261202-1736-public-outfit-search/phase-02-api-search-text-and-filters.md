# Phase 02: API, trường searchText, bộ lọc và backfill

## Context Links

- Model: `apps/api/src/models/outfit-model.ts`, `collection-model.ts`
- Chỗ ghi: `services/outfit-service.ts:118-185`, `services/sheet-import/mapping-outfit-write.ts:13-22`, `services/collection-service.ts:86-125`
- Đọc public: `services/public-outfit-service.ts:66-84`, `services/public-collection-service.ts:21-41`, `routes/public-outfit-routes.ts:18-20`
- Helper: `lib/mongo-query-helpers.ts` (`escapeRegex`)
- Mẫu script: `scripts/sync-sheet-products.ts`; script chạy trong container bằng `node dist/scripts/<tên>.js` (`docs/sop-ops-workflow.md:300`)

## Overview

- Priority: P2. Status: pending. Phụ thuộc phase 01. Chạy song song với phase 03.
- Phase này lưu `searchText` ở mọi chỗ ghi trường được tìm, lọc theo từ, thêm `q` cho `GET /api/public/outfits`, đổi tìm collection sang không dấu, và thêm script backfill.

## Key Insights

Kiểm kê chỗ ghi (grep `OutfitModel.(create|update*|findOneAndUpdate|findByIdAndUpdate|bulkWrite)`):

| Chỗ ghi | Đụng trường tìm? | Xử lý |
|---|---|---|
| `createOutfit` (admin POST, nhập desktop `import-content-service.ts:82`) | Có | `searchText` trong `create` |
| `updateOutfit` → `buildUpdate` (admin PUT, gửi cả bản) | Có | `$set.searchText` từ input |
| `upsertOutfitBySlug` (`seed-service`, `seed-demo-service`) | Có | `$set: { ...rest, searchText }` |
| `writeOutfitItemsIfUnchanged` (áp mapping từ sheet) | Có, chỉ `items` | tính từ `{ ...outfit, items }` |
| `createCollection` (admin, nhập desktop, seed demo) | Có | `searchText` trong `create` |
| `updateCollection` (admin PUT, seed demo) | Có | `$set.searchText` từ input |
| `applyFeatured`, ops (`outfit-ops-service.ts:72`), thành viên collection, `moveCollection` (`order`), lan sản phẩm (`product-propagation-service.ts:51`: price/flash/link) | Không | giữ nguyên |

- Không dùng middleware Mongoose vì `writeOutfitItemsIfUnchanged` chỉ `$set` items và query middleware không thấy `title`. Muốn dùng middleware thì phải đọc lại tài liệu, thêm một lượt đọc và dễ sai. Gọi tường minh thì minh bạch hơn, có test bảo vệ, và backfill chạy lại được để sửa sai lệch.
- Regex `(?:^|[^a-z0-9])<token>` không dùng được index. Lọc `status: 'published'` đi qua index `{status, updatedAt, _id}`, rồi regex chạy trên tập đã đăng (hiện cỡ trăm bản ghi). Không thêm index cho `searchText`.
- `$text` bị loại: theo doc MongoDB, text index bỏ dấu theo Unicode PropList nhưng chỉ khớp nguyên từ đã stem, không khớp tiền tố, và mỗi collection chỉ có 1 text index. `đ` (U+0111) là chữ cái, không tách ra dấu được (suy luận, chưa chạy thử).

## Requirements

- Chức năng: `GET /api/public/outfits?q&page&size` lọc outfit đã đăng, AND theo từ, sắp `updatedAt` giảm dần. `GET /api/public/collections?q` khớp không dấu trên name + slug. `q` rỗng thì trả như cũ.
- DTO giữ nguyên `PublicOutfitCardDto` (`slug`, `title`, `modelImage`, `updatedAt`). `searchText` có `select: false` và mapper chọn từng trường, nên không lộ ra.
- Page size dùng `settings.looksPageSize`, kẹp bởi `PUBLIC_PAGE_SIZE_MAX` như hiện tại. Không thêm env.

## Architecture

- Model: `searchText?: string` trong interface, schema `searchText: { type: String, select: false }` cho cả outfit và collection.
- `mongo-query-helpers.ts`: `searchTextFilter(q?: string)` trả `null` hoặc `{ $and: tokens.map(t => ({ searchText: new RegExp(`(?:^|[^a-z0-9])${escapeRegex(t)}`) })) }`.
- `listPublishedOutfitCards(query: z.output<typeof publicOutfitCardsQuerySchema>)` gộp filter vào `{ status: 'published' }`. Route parse bằng `publicOutfitCardsQuerySchema`.
- `listPublishedCollections` thay `$or` regex bằng `searchTextFilter`.
- `listAdminOutfits` đổi sang `parseOutfitNumberQuery` (DRY). Admin vẫn tìm bằng regex cũ, ngoài phạm vi phase này.
- Backfill: `services/search-text-backfill-service.ts` export `backfillSearchText()`. Hàm đi cursor qua outfit rồi collection, chọn `+searchText`, tính lại, và chỉ ghi bản khác bằng `bulkWrite` (lô 500, chốt kỹ thuật) với `timestamps: false` để thứ tự feed không đổi. Trả `{ outfits: { scanned, updated }, collections: {...} }`.
- Script `scripts/backfill-search-text.ts` theo mẫu `sync-sheet-products.ts`: in một dòng tóm tắt, mã thoát 0/1. Thêm `"search:backfill": "tsx --conditions=source src/scripts/backfill-search-text.ts"` vào `apps/api/package.json`.

## Related Code Files

- Sửa: `models/outfit-model.ts`, `models/collection-model.ts`, `lib/mongo-query-helpers.ts`, `services/outfit-service.ts` (186 dòng, sau sửa khoảng 190), `services/sheet-import/mapping-outfit-write.ts`, `services/collection-service.ts`, `services/public-outfit-service.ts`, `services/public-collection-service.ts`, `routes/public-outfit-routes.ts`, `apps/api/package.json`
- Tạo: `services/search-text-backfill-service.ts`, `scripts/backfill-search-text.ts`, `test/public-outfit-search.test.ts`, `test/search-text-write-paths.test.ts`, `test/search-text-backfill.test.ts`
- Sửa test: `test/collections-public.test.ts` (chỉ **thêm** ca không dấu, không sửa ca cũ)

## Implementation Steps

1. Thêm trường vào model và `searchTextFilter`.
2. Gắn `buildOutfitSearchText` / `buildCollectionSearchText` vào 6 chỗ ghi ở bảng trên.
3. Thêm `q` cho outfit cards (route + service), đổi bộ lọc collection, đổi admin sang `parseOutfitNumberQuery`.
4. Viết service và script backfill, thêm script vào package.json.
5. Viết test (vitest + mongodb-memory-server, `startTestApp`). Tạo outfit qua admin API hoặc service, **không** qua `seedOutfit` (helper đó bỏ qua chỗ ghi).
6. Chạy `pnpm --filter @under30ss/api typecheck`, `test`, `build`. Kiểm tra `dist/scripts/backfill-search-text.js` có trong output.

## Todo List

- [x] Model + filter helper
- [x] 6 chỗ ghi
- [x] Route/service outfit cards `q`, collection không dấu, admin dùng `parseOutfitNumberQuery`
- [x] Backfill service, tự chạy lúc API khởi động (`server.ts`, sau khi kết nối DB, không chặn, lỗi chỉ log). Đã chốt 2026-12-02: bỏ script CLI và package script, khởi động lại API là chạy lại backfill
- [x] Test: search, write paths, backfill, ca không dấu cho collection

## Success Criteria

- `?q=ao so mi` khớp `Áo sơ mi trắng`; `?q=trang ao` khớp (AND, không theo thứ tự); `?q=ao` không khớp `Bao tay`; `?q=den` khớp `Đầm đen`.
- Tên/subtitle của món `hidden`, và `productCode` như `P23`, không bao giờ khớp. Draft không bao giờ trả về.
- `q` dài 101 ký tự trả 400; `.*` trả 0 kết quả; `total` khớp với bộ lọc.
- Test write paths: sau mỗi chỗ ghi (create, PUT, upsert, áp mapping sheet, create/PUT collection), `searchText` (đọc bằng `+searchText`) bằng giá trị builder trả về. Sau featured, ops và lan sản phẩm, `searchText` không đổi.
- Backfill: bản ghi thiếu `searchText` được ghi, `updatedAt` không đổi; chạy lần 2 thì `updated: 0`.
- Toàn bộ test API cũ xanh, kể cả `collections-public.test.ts`.

## Risk Assessment

| Rủi ro | K × A | Giảm thiểu |
|---|---|---|
| Sau này thêm chỗ ghi mà quên `searchText` | Trung bình × Trung bình | Test write paths, quy tắc trong `docs/code-standards.md` (phase 04), backfill chạy lại được |
| Regex quét chậm khi dữ liệu lớn | Thấp × Trung bình | Giới hạn 100 ký tự / 8 từ; chỉ quét tập đã đăng; quá khoảng 10k outfit thì xem lại (bảng token/n-gram) |
| Không có rate limit cho GET public (`create-app.ts` không có limiter) | Thấp × Trung bình | Chi phí mỗi truy vấn có trần. Ngưỡng limiter nếu cần thì đặt trên `/settings` (để câu hỏi mở) |
| Có dữ liệu chưa backfill lúc vừa deploy | Cao (nếu quên) × Trung bình | Bước deploy bắt buộc + kiểm tra sau deploy (phase 04) |

## Security Considerations

- Mọi từ đều `escapeRegex`, regex tuyến tính, không ReDoS. Zod chặn kiểu và độ dài.
- `searchText` có `select: false` và mapper chọn từng trường, nên không lộ qua admin lẫn public.
- Builder bỏ món hidden và trường nội bộ, nên truy vấn không dò được `productCode` hay `variant`.

## Next Steps

- Phase 04 viết e2e và tài liệu deploy (lệnh backfill).
- Rollback: revert commit. Trường `searchText` còn trong DB vô hại (select false). Nếu muốn dọn thì `$unset` bằng một lệnh, phải xác nhận trước khi chạy.
