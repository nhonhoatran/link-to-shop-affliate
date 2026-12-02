# Ma trận sở hữu file

Mỗi file chỉ có một phase sở hữu. 02 và 03 chạy song song sau 01; 04 chạy sau cả hai.

| File | Phase | Loại |
|---|---|---|
| `packages/shared/src/search-text.ts` | 01 | tạo |
| `packages/shared/src/search-text.test.ts` | 01 | tạo |
| `packages/shared/src/slugify-vietnamese.ts` | 01 | sửa |
| `packages/shared/src/public-outfit-dto.ts` | 01 | sửa |
| `packages/shared/src/public-outfit-list-contract.ts` | 01 | sửa |
| `packages/shared/src/collection-contract.ts` | 01 | sửa |
| `packages/shared/src/revalidate-contract.ts` | 01 | sửa |
| `packages/shared/src/index.ts` | 01 | sửa |
| `apps/api/src/models/outfit-model.ts` | 02 | sửa |
| `apps/api/src/models/collection-model.ts` | 02 | sửa |
| `apps/api/src/lib/mongo-query-helpers.ts` | 02 | sửa |
| `apps/api/src/services/outfit-service.ts` | 02 | sửa |
| `apps/api/src/services/sheet-import/mapping-outfit-write.ts` | 02 | sửa |
| `apps/api/src/services/collection-service.ts` | 02 | sửa |
| `apps/api/src/services/public-outfit-service.ts` | 02 | sửa |
| `apps/api/src/services/public-collection-service.ts` | 02 | sửa |
| `apps/api/src/routes/public-outfit-routes.ts` | 02 | sửa |
| `apps/api/src/services/search-text-backfill-service.ts` | 02 | tạo |
| `apps/api/src/scripts/backfill-search-text.ts` | 02 | tạo |
| `apps/api/package.json` | 02 | sửa |
| `apps/api/test/public-outfit-search.test.ts` | 02 | tạo |
| `apps/api/test/search-text-write-paths.test.ts` | 02 | tạo |
| `apps/api/test/search-text-backfill.test.ts` | 02 | tạo |
| `apps/api/test/collections-public.test.ts` | 02 | sửa (chỉ thêm ca) |
| `apps/web/src/components/public/public-search-form.tsx` (+ `.module.css`, đổi tên từ `collection-search.*`) | 03 | đổi tên + sửa |
| `apps/web/src/components/public/parse-search-query-param.ts` (đổi tên) | 03 | đổi tên + sửa |
| `apps/web/src/components/public/search-page-header.tsx` (+ `.module.css`) | 03 | tạo |
| `apps/web/src/components/public/search-results.tsx` | 03 | tạo |
| `apps/web/src/components/public/search-copy.ts` | 03 | tạo |
| `apps/web/src/components/public/collection-copy.ts` | 03 | sửa |
| `apps/web/src/components/public/site-header.tsx` | 03 | sửa |
| `apps/web/src/app/(public)/collections/page.tsx` | 03 | sửa |
| `apps/web/src/app/(public)/collections/collections-page.module.css` | 03 | xoá |
| `apps/web/src/app/(public)/search/page.tsx` | 03 | tạo |
| `apps/web/src/lib/seo/absolute-url.ts` | 03 | sửa |
| `apps/web/src/lib/seo/public-data-loaders.ts` | 03 | sửa |
| `apps/web/src/lib/seo/build-search-metadata.ts` | 03 | tạo |
| `apps/web/test/app/search-page.test.tsx` | 03 | tạo |
| `apps/web/test/public/site-header.test.tsx` | 03 | sửa |
| `apps/web/test/public/parse-search-query-param.test.ts` (đổi tên) | 03 | đổi tên + sửa |
| `e2e/public-search.spec.ts` | 04 | tạo |
| `e2e/support/collection-fixtures.ts` | 04 | sửa |
| `docs/system-architecture.md`, `docs/deployment-guide.md`, `docs/code-standards.md`, `docs/project-changelog.md`, `docs/development-roadmap.md` | 04 | sửa |

## Kết quả rà trùng

- Không file nào thuộc hai phase.
- Các hub dùng chung (`packages/shared/src/index.ts`, `collection-contract.ts`, `revalidate-contract.ts`) chỉ phase 01 sửa.
- `site-header.tsx` chỉ phase 03 sửa. `create-app.ts` và settings model/form không phase nào đụng.
- `MAX_COLLECTION_SEARCH_LENGTH` được giữ làm alias, nên web vẫn build trong lúc 02 và 03 chạy song song.
