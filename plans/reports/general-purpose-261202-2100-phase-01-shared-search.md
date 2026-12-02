# Phase 01: hợp đồng shared cho tìm kiếm public

Plan: `plans/261202-1736-public-outfit-search/phase-01-shared-search-contract.md`. Chưa commit.

## Export mới (`@under30ss/shared`)

- `foldVietnamese(input: string): string` (`slugify-vietnamese.ts`); `slugifyVietnamese` gọi lại hàm này, giữ thứ tự xử lý cũ.
- `isPublicOutfitItem<T extends Pick<OutfitItem,'anchor'|'hidden'>>(item: T): item is T & { anchor: Anchor }` (`public-outfit-dto.ts`), `toPublicOutfitDto` dùng nó.
- `search-text.ts`:
  - `MAX_PUBLIC_SEARCH_LENGTH = 100`, `MAX_SEARCH_TOKENS = 8` (chốt kỹ thuật)
  - `normalizeSearchText(input: string): string`
  - `toSearchTokens(query: string): string[]`
  - `type SearchableItem = Pick<OutfitItem,'name'|'subtitle'|'anchor'|'hidden'>`, `interface SearchableOutfit { title; seoDescription?; items: readonly SearchableItem[] }`
  - `buildOutfitSearchText(outfit: SearchableOutfit): string`
  - `buildCollectionSearchText(collection: { name: string; slug: string }): string`
  - `publicSearchQuerySchema = z.string().trim().max(MAX_PUBLIC_SEARCH_LENGTH)`
  - `parseOutfitNumberQuery(query: string): number | null`
- `publicOutfitCardsQuerySchema` (= list schema + `q`), `type PublicOutfitCardsQuery` (`public-outfit-list-contract.ts`).
- `SEARCH_PAGE_PATH = '/search'` (`revalidate-contract.ts`).
- `publicCollectionListQuerySchema.q` dùng `publicSearchQuerySchema.optional()`; `MAX_COLLECTION_SEARCH_LENGTH` giữ làm alias.

## File

- Tạo: `packages/shared/src/search-text.ts`, `packages/shared/src/search-text.test.ts`
- Sửa: `slugify-vietnamese.ts`, `public-outfit-dto.ts`, `public-outfit-list-contract.ts`, `collection-contract.ts`, `revalidate-contract.ts`, `index.ts`

## Kiểm chứng

- `pnpm --filter @under30ss/shared test`: `Test Files 15 passed (15)`, `Tests 267 passed (267)` (search-text + slugify: 30 test, slugify cũ không sửa).
- `pnpm --filter @under30ss/shared typecheck`: exit 0. `build`: exit 0.
- `pnpm typecheck` toàn repo (shared, api, web, desktop, root): exit 0.
- `npx eslint packages/shared/src`: exit 0.

## Câu hỏi còn mở

- Không có.
