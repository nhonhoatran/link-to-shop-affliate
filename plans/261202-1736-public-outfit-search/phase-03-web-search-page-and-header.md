# Phase 03: Web, header, trang /search, form dùng chung

## Context Links

- `apps/web/src/components/public/site-header.tsx:27`, `collection-search.tsx` (form GET native, chạy không cần JS), `collection-copy.ts`, `parse-collection-search-param.ts`
- `apps/web/src/app/(public)/collections/page.tsx` + `collections-page.module.css` (mẫu: title, form, link xoá, dòng đếm, PublicMessage, grid, phân trang)
- `apps/web/src/components/public/related-outfits-section.tsx` (mẫu section: h2 + grid h3 + nút outline "Xem tất cả")
- `apps/web/src/lib/seo/public-data-loaders.ts`, `public-collection-loaders.ts`, `absolute-url.ts`, `build-collection-metadata.ts:51-57` (mẫu noindex khi có `q`)
- `apps/web/src/lib/api-client-server.ts:20-31` (`revalidate` → `next.revalidate`)

## Overview

- Priority: P2. Status: pending. Phụ thuộc phase 01. Chạy song song với phase 02 (test web mock loader).
- Phase này dùng chung một form tìm cho header, `/collections` và `/search`, và thêm trang `/search` render server-side.

## Key Insights

- `CollectionSearch` hiện gắn cứng `action=/collections` và placeholder "Tìm bộ sưu tập". Đổi tên thành `PublicSearchForm` có prop `action`/`label`/`placeholder` (git mv, không tạo bản sao).
- `/collections` và `/search` có chung khối tiêu đề + form + "Xoá tìm kiếm" + dòng đếm. Gom vào `SearchPageHeader` (DRY), CSS chuyển từ `collections-page.module.css`.
- Fetch kết quả outfit dùng `revalidate: 0` (không cache). Path revalidation không xoá cache dữ liệu của URL `?q=` bất kỳ, nên nếu có cache thì outfit vừa ẩn vẫn hiện tới 300 giây (`PUBLIC_REVALIDATE_SECONDS`). Collection dùng lại `getPublicCollectionPage` (tag `collections`, đã hết hạn khi có ghi).
- Nhảy số dùng lại `getOutfitByNumber` rồi `redirect(outfitPath(slug))`, tới canonical `/look/<slug>`. Không đặt `redirect()` trong `try/catch`.

## Requirements

Luồng người dùng (1 lần gõ, 1 lần Enter):

- **q rỗng** (`/search`): h1 "Tìm kiếm", ô tìm, PublicMessage "Nhập tên outfit, món đồ hoặc số outfit" kèm nút "Xem tất cả outfit" (`/looks`). Không gọi API.
- **q = `15`/`#15`** và outfit đã đăng: chuyển 307 tới `/look/<slug>`.
- **Có kết quả**: dòng tóm tắt "N outfit, M bộ sưu tập cho “q”". Section h2 "Outfit" + `OutfitCardGrid` (h3) + `LooksPagination` giữ `q`. Ở trang 1 có thêm section h2 = `settings.collectionsLabel ?? DEFAULT_COLLECTIONS_LABEL` + `CollectionCardGrid` (h3), tối đa `looksPageSize`; còn nữa thì nút outline "Xem tất cả M bộ sưu tập" tới `/collections?q=`.
- **Không có gì**: PublicMessage h2 "Không tìm thấy kết quả" / "Thử từ khoá khác, viết không dấu cũng được." kèm nút về `/looks`, form vẫn giữ từ khoá, có link "Xoá tìm kiếm".
- `page` vượt tổng: `notFound()`. Page sai dạng thì về trang 1 (`parseLooksPageParam`).
- Metadata: `title` = "Tìm kiếm: q | siteName", `robots: { index: false, follow: true }`, không đặt canonical.
- Header: `id="header-site-search"`, `action=/search`, label/placeholder "Tìm outfit, bộ sưu tập". Bố cục mobile giữ nguyên (cùng class `.search`, cùng hàng `search` trong grid).

Tái dùng (ui-consistency): `PublicPage`, `PublicMessage`, `OutfitCardGrid`, `CollectionCardGrid`, `LooksPagination`, `public-button.module.css` (outline), `visually-hidden.module.css`, `DecorativeIcon` + lucide `Search`, `parseLooksPageParam`, copy theo kiểu `*-copy.ts`.

Chuỗi copy giao diện theo quy ước file copy hiện có (`collection-copy.ts`). Chúng không phải tham số vận hành.

## Architecture

- `components/public/public-search-form.tsx` (+ `.module.css`, đổi tên từ `collection-search.*`): `{ id, action, query?, label, placeholder }`, `maxLength={MAX_PUBLIC_SEARCH_LENGTH}`, nút submit `aria-label` = `SEARCH_COPY.submit`.
- `components/public/search-page-header.tsx` (+ `.module.css`): `{ title, formId, action, query, label, placeholder, clearHref, clearLabel, summary? }`, render h1 + form `key={query}` + link xoá (khi có `query`) + `<p>` tóm tắt.
- `components/public/search-copy.ts`: `SEARCH_COPY` (label, submit, clear, title, prompt, outfitsHeading, noResults, tryAgain, summary(n, m, q), seeAllCollections(m), viewAllLooks).
- `components/public/parse-search-query-param.ts` (đổi tên từ `parse-collection-search-param.ts`): `parseSearchQueryParam`.
- `components/public/search-results.tsx`: hai section kết quả (outfit + collection) để `page.tsx` dưới 200 dòng.
- `lib/seo/absolute-url.ts`: helper chung `withSearchQuery(path, page, q)`; `collectionsPagePath` dùng lại; thêm `searchPagePath(q, page)`.
- `lib/seo/public-data-loaders.ts`: `searchPublicOutfits = cache((q, page, size) => apiGet<PublicOutfitListResponse>(..., { revalidate: 0 }))`.
- `lib/seo/build-search-metadata.ts`: `buildSearchMetadata({ settings, query })`.
- `app/(public)/search/page.tsx`: `generateMetadata` + luồng ở trên. Hai lệnh gọi outfit và collection chạy `Promise.all`.

## Related Code Files

- Tạo: `app/(public)/search/page.tsx`, `components/public/search-results.tsx`, `search-page-header.tsx`, `search-page-header.module.css`, `search-copy.ts`, `lib/seo/build-search-metadata.ts`, `test/app/search-page.test.tsx`
- Đổi tên + sửa: `collection-search.tsx` → `public-search-form.tsx`, `collection-search.module.css` → `public-search-form.module.css`, `parse-collection-search-param.ts` → `parse-search-query-param.ts`, `test/public/parse-collection-search-param.test.ts` → `test/public/parse-search-query-param.test.ts`
- Sửa: `site-header.tsx`, `app/(public)/collections/page.tsx`, `collection-copy.ts` (bỏ `submit`/`clear` trùng nếu chuyển sang `SEARCH_COPY`), `lib/seo/absolute-url.ts`, `lib/seo/public-data-loaders.ts`, `test/public/site-header.test.tsx`
- Xoá: `app/(public)/collections/collections-page.module.css` (rule chuyển sang `search-page-header.module.css`)

## Implementation Steps

1. Đổi tên form + parse param, cập nhật import, giữ nguyên hành vi `/collections` (test cũ phải xanh).
2. Tạo `SearchPageHeader`, chuyển `/collections` sang dùng nó, xoá CSS cũ.
3. Header dùng `PublicSearchForm` trỏ tới `SEARCH_PAGE_PATH`.
4. Thêm `searchPagePath`, `searchPublicOutfits`, `buildSearchMetadata`, `SEARCH_COPY`.
5. Viết `search/page.tsx` + `search-results.tsx`.
6. Viết/sửa test, rồi chạy `pnpm --filter @under30ss/web typecheck`, `test`, `build`. Grep `collection-search` không còn tham chiếu nào.

## Todo List

- [x] `PublicSearchForm` + `parseSearchQueryParam` (rename)
- [x] `SearchPageHeader`, `/collections` dùng lại
- [x] Header trỏ `/search`
- [x] Path, loader, metadata, copy
- [x] Trang `/search` + `search-results.tsx`
- [x] Test

## Success Criteria

- `search-page.test.tsx`:
  - q rỗng thì không gọi loader và hiện lời nhắc.
  - `#15` có outfit thì `redirect('/look/<slug>')`. `15` không có outfit thì gọi `searchPublicOutfits`.
  - Kết quả có h2 Outfit + h2 bộ sưu tập (chỉ trang 1).
  - Link phân trang dạng `/search?page=2&q=...`.
  - Không kết quả thì hiện thông báo + link xoá. Vượt trang thì `notFound`.
  - Metadata có `robots.index === false`.
- `site-header.test.tsx`: `action='/search'`, searchbox tên "Tìm outfit, bộ sưu tập".
- `collections-page.test.tsx` xanh mà không phải sửa.
- Form vẫn là `<form method="get">`, chạy không cần JS.

## Risk Assessment

| Rủi ro | K × A | Giảm thiểu |
|---|---|---|
| Label dài làm vỡ header mobile 360px | Thấp × Trung bình | Cùng class, input `min-width: 0`; e2e `public-responsive-viewports.spec.ts` phải xanh |
| Không cache thì mỗi lần tìm đều gọi API | Trung bình × Thấp | Chấp nhận (noindex, lưu lượng thấp); chi phí truy vấn có trần |
| Nuốt `redirect()` trong try/catch | Thấp × Trung bình | Không bọc try; có test redirect |

## Security Considerations

- Tham số được cắt dài ở web trước khi gửi, API validate lại bằng zod.
- Từ khoá chỉ hiển thị qua JSX (tự escape) và encode bằng `URLSearchParams`.
- Trang noindex nên không tạo trang rác cho SEO.

## Next Steps

- Phase 04 viết e2e trên header và trang này.
- Rollback: revert commit. Header quay về `/collections`, còn `/search` trả 404.
