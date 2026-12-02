# Phase 01: Hợp đồng shared và hàm chuẩn hoá

## Context Links

- `packages/shared/src/slugify-vietnamese.ts` (đã có bỏ dấu + `đ`→`d`, tái dùng)
- `packages/shared/src/collection-contract.ts:31-39` (`MAX_COLLECTION_SEARCH_LENGTH`, `publicCollectionListQuerySchema`)
- `packages/shared/src/public-outfit-list-contract.ts:7-11` (`publicOutfitListQuerySchema`, dùng chung cho feed và trang collection)
- `packages/shared/src/public-outfit-dto.ts:59-63` (quy tắc món hiện: `item.anchor && !item.hidden`)
- `packages/shared/src/outfit-schemas.ts:46-51` (`parseOutfitNumber`), `revalidate-contract.ts:8-9` (hằng đường dẫn)
- `apps/api/src/services/outfit-service.ts:43` (admin đang tự `replace(/^#/, '')`)

## Overview

- Priority: P2. Status: done (2026-12-02). Chặn phase 02 và 03 ("contract freeze").
- Mọi thay đổi là thêm mới hoặc tái cấu trúc giữ nguyên hành vi, repo luôn xanh sau phase.

## Key Insights

- `slugifyVietnamese` đã fold dấu. Tách phần fold ra `foldVietnamese` để chuẩn hoá tìm kiếm và slug dùng chung một chỗ (DRY).
- Dấu câu **giữ nguyên** trong `searchText`. Nhờ vậy test hiện có "`[edit]` chỉ khớp `Summer [edit]`" và "`.*` không khớp gì" (`apps/api/test/collections-public.test.ts:64-72`) vẫn đúng.
- Món public = có `anchor` và không `hidden` (đúng quy tắc DTO). Dùng một predicate chung để chỉ mục tìm kiếm luôn khớp những gì khách thấy.
- `number` **không** đưa vào `searchText`. Số chỉ xử lý bằng nhảy thẳng; nếu đưa vào thì `15` sẽ khớp cả `#150`, `#115`.

## Requirements

- Chức năng: chuẩn hoá chữ, tách từ, dựng `searchText` cho outfit và collection, schema `q` chung, hằng `/search`, parse `#15`.
- Phi chức năng: hàm thuần, không phụ thuộc runtime, có unit test.

## Architecture

File mới `packages/shared/src/search-text.ts`:

```ts
export const MAX_PUBLIC_SEARCH_LENGTH = 100; // technical guard
export const MAX_SEARCH_TOKENS = 8;          // technical guard
export const normalizeSearchText = (s: string) => foldVietnamese(s).replace(/\s+/g, ' ').trim();
export const toSearchTokens = (q: string) => [...new Set(normalizeSearchText(q).split(' ').filter(Boolean))].slice(0, MAX_SEARCH_TOKENS);
export const buildOutfitSearchText = (o: { title: string; seoDescription?: string; items: SearchableItem[] }) => ...;
export const buildCollectionSearchText = (c: { name: string; slug: string }) => normalizeSearchText(`${c.name} ${c.slug}`);
export const publicSearchQuerySchema = z.string().trim().max(MAX_PUBLIC_SEARCH_LENGTH);
export const parseOutfitNumberQuery = (q: string) => parseOutfitNumber(q.trim().replace(/^#/, ''));
```

- `foldVietnamese(s)` nằm trong `slugify-vietnamese.ts`: `đ/Đ`→`d`, `NFD`, bỏ `̀-ͯ`, `toLowerCase()`. `slugifyVietnamese` gọi lại hàm này.
- `isPublicOutfitItem(item)` export từ `public-outfit-dto.ts`; `toPublicOutfitDto` dùng nó.
- `publicOutfitCardsQuerySchema = publicOutfitListQuerySchema.extend({ q: publicSearchQuerySchema.optional() })`: chỉ dùng cho `GET /outfits`. Feed và trang collection không nhận `q`.
- `publicCollectionListQuerySchema.q` đổi sang `publicSearchQuerySchema.optional()`. `MAX_COLLECTION_SEARCH_LENGTH` giữ làm alias của `MAX_PUBLIC_SEARCH_LENGTH`, để web cũ vẫn build trong lúc phase 03 chưa xong.
- `SEARCH_PAGE_PATH = '/search'` đặt cạnh `LOOKS_PAGE_PATH`.

## Related Code Files

- Tạo: `packages/shared/src/search-text.ts`, `packages/shared/src/search-text.test.ts`
- Sửa: `slugify-vietnamese.ts`, `public-outfit-dto.ts`, `public-outfit-list-contract.ts`, `collection-contract.ts`, `revalidate-contract.ts`, `index.ts`
- Xoá: không có

## Implementation Steps

1. Thêm `foldVietnamese` vào `slugify-vietnamese.ts`, rồi cho `slugifyVietnamese` dùng nó. Chạy `slugify-vietnamese.test.ts` (phải xanh, không sửa test).
2. Thêm và export `isPublicOutfitItem`, áp vào `toPublicOutfitDto`.
3. Tạo `search-text.ts` như phần Architecture. `SearchableItem = Pick<OutfitItem, 'name' | 'subtitle' | 'anchor' | 'hidden'>`.
4. Thêm `publicOutfitCardsQuerySchema` và đổi schema `q` của collection. Thêm `SEARCH_PAGE_PATH`. Export trong `index.ts`.
5. Viết `search-text.test.ts`, rồi chạy `pnpm --filter @under30ss/shared test` và `typecheck`.

## Todo List

- [x] `foldVietnamese` + refactor slugify
- [x] `isPublicOutfitItem`
- [x] `search-text.ts` (hằng, normalize, tokens, builders, schema, `parseOutfitNumberQuery`)
- [x] Schema `q` cho outfit cards và collection, `SEARCH_PAGE_PATH`, export
- [x] Unit test

## Success Criteria

- Test: `"Áo Sơ Mi"`→`"ao so mi"`; `"Đầm ĐEN"`→`"dam den"`; chuỗi NFD bằng chuỗi NFC; khoảng trắng được gộp; `"[edit]"` giữ nguyên.
- `toSearchTokens` khử trùng lặp, cắt còn 8 từ, trả `[]` khi chỉ có khoảng trắng.
- `buildOutfitSearchText` bỏ món `hidden`, bỏ món không `anchor`, và không chứa `productCode`/`variant` (test với `P23`).
- `parseOutfitNumberQuery`: `'#15'`→15, `' 15 '`→15, `'015'`→null, `'15a'`→null.
- Test slugify cũ vẫn xanh. `pnpm typecheck` xanh toàn repo.

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Refactor slugify làm đổi slug | Thấp × Cao | Giữ thứ tự xử lý cũ, test có sẵn bảo vệ |
| Vòng import shared | Thấp × Trung bình | `search-text.ts` chỉ import `slugify-vietnamese`, `public-outfit-dto`, `outfit-schemas` |

## Security Considerations

- Giới hạn độ dài 100 ký tự và 8 từ là chốt kỹ thuật chống truy vấn nặng, không phải giá trị nghiệp vụ.
- Builder chỉ đọc trường public, nên trường nội bộ không có cửa lọt vào chỉ mục.

## Next Steps

- Phase 02 và 03 bắt đầu song song.
- Rollback: revert commit. Mọi thay đổi đều thêm mới, hoặc tái cấu trúc giữ nguyên hành vi.
