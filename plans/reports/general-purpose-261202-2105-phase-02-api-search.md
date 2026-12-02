# Phase 02 (API) – searchText, bộ lọc, backfill lúc khởi động

Trạng thái: DONE. Chưa commit.

## Đã làm

- Model: `searchText` (`select: false`) cho outfit + collection.
- `lib/mongo-query-helpers.ts`: `searchTextFilter(q)` → `$and` regex `(?:^|[^a-z0-9])<token đã escape>`, `null` khi không có từ.
- 6 chỗ ghi set `searchText`: `createOutfit`, `buildUpdate` (PUT), `upsertOutfitBySlug`, `writeOutfitItemsIfUnchanged` (tính từ title/seoDescription cũ + items mới), `createCollection`, `updateCollection`. Grep lại mọi `OutfitModel/CollectionModel` write: chỗ còn lại (featured, ops, membership, moveCollection, lan sản phẩm) không đụng trường tìm.
- `GET /api/public/outfits` parse bằng `publicOutfitCardsQuerySchema`, lọc `status: published` + `searchTextFilter(q)`, sort `updatedAt` giảm dần. `/collections?q` đổi sang `searchTextFilter`. Admin list dùng `parseOutfitNumberQuery`.
- Backfill: `services/search-text-backfill-service.ts` (`backfillSearchText`, `formatBackfillSummary`). Cursor lean, chỉ ghi bản khác, `bulkWrite` lô 500, `timestamps: false`; filter ghim giá trị cũ để không đè lên lần sửa đồng thời của admin.
- Gắn vào `src/server.ts` sau `connectMongo` + `app.listen`, không await; thành công log 1 dòng `[api] searchText backfill: X/Y outfits, A/B collections updated`, lỗi log `[api] searchText backfill failed: ...` rồi chạy tiếp. `createApp` không đụng → test không bị ảnh hưởng.
- Bỏ script CLI + package script `search:backfill` (YAGNI: khởi động lại API là chạy lại).
- Public DTO không lộ `searchText`: mapper chọn từng trường; test kiểm card keys và body admin create/PUT.

## Test

- Mới: `test/public-outfit-search.test.ts` (4), `test/search-text-write-paths.test.ts` (5), `test/search-text-backfill.test.ts` (2); `collections-public.test.ts` thêm 1 ca, ca cũ không sửa.
- `pnpm --filter @under30ss/api typecheck`: exit 0.
- `pnpm --filter @under30ss/api test`: lần 1 có 2 worker crash native (exit 3221226505, flake đã biết); chạy lại: `Test Files 59 passed (59)`, `Tests 498 passed (498)`.
- `npx eslint apps/api/src` (+ 4 file test): exit 0. `build` exit 0.

## Lưu ý cho phase 04

- Tài liệu deploy: không còn lệnh backfill thủ công; kiểm tra log khởi động có dòng `searchText backfill`.
- Chưa chạy server thật với Mongo để xem log (chỉ test bằng mongodb-memory-server).
