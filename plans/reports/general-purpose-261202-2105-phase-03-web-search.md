# Phase 03 (web): header, trang /search, form dùng chung

Trạng thái: DONE_WITH_CONCERNS (chưa kiểm header 360px bằng trình duyệt thật).

## Đã làm

- Đổi tên bằng `git mv` (đã stage, chưa commit): `collection-search.*` → `public-search-form.*`, `parse-collection-search-param.ts` → `parse-search-query-param.ts` (+ test), `collections/collections-page.module.css` → `components/public/search-page-header.module.css`.
- `PublicSearchForm`: thêm prop `action`/`label`/`placeholder`, `maxLength=MAX_PUBLIC_SEARCH_LENGTH`.
- `SearchPageHeader`: h1 + form + "Xoá tìm kiếm" (về `action`) + dòng tóm tắt. `/collections` dùng lại, hành vi giữ nguyên.
- Header: `id="header-site-search"`, `action=/search`, label/placeholder "Tìm outfit, bộ sưu tập". Không đổi CSS header.
- `searchPagePath`, helper `withSearchQuery` dùng chung với `collectionsPagePath`.
- `searchPublicOutfits(q, page, size)` gọi `GET /api/public/outfits?page&size&q` với `revalidate: 0`.
- `buildSearchMetadata`: title "Tìm kiếm: q | siteName", `robots { index: false, follow: true }`, không canonical.
- `SEARCH_COPY` (`search-copy.ts`); bỏ `submit`/`clear` khỏi `COLLECTIONS_COPY`.
- `/search/page.tsx` + `search-results.tsx` (+ `search-results.module.css`, file thêm ngoài ma trận, cùng rule với `related-outfits-section.module.css`).
  - q rỗng: lời nhắc + nút "Xem tất cả outfit", không gọi API.
  - `15`/`#15` có outfit: `redirect('/look/<slug>')`, không bọc try/catch.
  - Có kết quả: tóm tắt "N outfit, M bộ sưu tập cho “q”", section Outfit (h2, thẻ h3, phân trang giữ `q`), section bộ sưu tập chỉ ở trang 1 (nhãn theo setting, tối đa `looksPageSize`, nút outline "Xem tất cả M bộ sưu tập" → `/collections?q=`).
  - Không có gì: PublicMessage "Không tìm thấy kết quả" + nút `/looks`; form giữ từ khoá, có link xoá.
  - Vượt trang: `notFound()`.
- Bộ sưu tập được tải ở mọi trang (cache tag `collections`) để dòng tóm tắt đếm đúng; chỉ hiện ở trang 1.

## Mẫu UI tái dùng (theo /collections và related-outfits-section)

`PublicPage`, `PublicMessage` (h2 + nút primary), `OutfitCardGrid`, `CollectionCardGrid`, `LooksPagination`, `public-button.module.css` (outline), `visually-hidden.module.css`, `DecorativeIcon` + lucide `Search`, `parseLooksPageParam`, copy theo kiểu `*-copy.ts`, token CSS sẵn có.

## Kiểm chứng

- `pnpm --filter @under30ss/web typecheck`: exit 0.
- `npx eslint apps/web/src` + các file test đã sửa: exit 0.
- `npx vitest run` trong apps/web: 141 file, 1021 test pass (lần chạy đầu, không bị flake).
- Test sửa vì header đổi có chủ đích: `test/public/site-header.test.tsx` (action `/search`, tên searchbox mới). `collections-page.test.tsx` không sửa, vẫn xanh.
- Test mới: `test/app/search-page.test.tsx` (11 ca), thêm 1 ca `searchPublicOutfits` trong `test/lib/public-data-loaders.test.ts`.
- `git grep collection-search|CollectionSearch|parseCollectionSearchParam` trong src/test: không còn tham chiếu.

## Câu hỏi còn mở

- Header 360px chỉ kiểm bằng tính toán: ô nhập còn ~258px, placeholder ~22 ký tự cỡ 14px (~170px), nên vừa. Dev server không chạy nên chưa chụp màn hình. Phase 04 (`public-responsive-viewports.spec.ts`) cần xác nhận.
- Ở 768–1024px cột tìm kiếm hẹp, placeholder có thể bị cắt, nhưng bố cục không vỡ.
- Chưa chạy `pnpm build` cho web.
