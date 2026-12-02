# Phase 04: E2E, tài liệu và triển khai

## Context Links

- `e2e/support/collection-fixtures.ts:33-40` (`createPublishedOutfit`), `CONTENT_SLUG_PREFIX`, `deleteContentFixtures`
- `e2e/support/admin-api.ts` (`adminApi`)
- `docs/system-architecture.md:81-97` (bảng route public), `:127-140` (API đọc), `:146` (Outfit)
- `docs/deployment-guide.md:299-308` (cập nhật phiên bản), `:343` (khôi phục)
- `docs/code-standards.md`, `docs/project-changelog.md`, `docs/development-roadmap.md`

## Overview

- Priority: P2. Status: pending. Phụ thuộc phase 02 + 03.
- Phase này viết một spec Playwright, cập nhật tài liệu, và thêm bước backfill vào quy trình deploy.

## Key Insights

- E2E cần stack local: mongo + rustfs (WSL docker), `pnpm dev`, tài khoản e2e admin. Login có giới hạn tần suất, nên dùng `adminApi()` một lần cho cả file.
- `number` là unique, nên fixture phải chọn số khó trùng (ví dụ 900000 + ngẫu nhiên, thử lại khi API trả 409) và xoá outfit sau test.

## Requirements

- `e2e/public-search.spec.ts`, 3 ca:
  1. Gõ `ao so mi lua <rand>` vào ô header ở `/`, Enter. URL là `/search?q=...`, thấy card có tiêu đề `Áo sơ mi lụa e2e <rand>`.
  2. Gõ `#<number>`. URL là `/look/<slug>`.
  3. Gõ `zzqx<rand>`. Thấy "Không tìm thấy kết quả" và link "Xoá tìm kiếm".
- Tài liệu:
  - Thêm route `/search` vào bảng route.
  - Ghi `q` cho `GET /api/public/outfits`, và việc tìm collection đã không dấu.
  - Mô tả trường `searchText` + quy tắc ghi.
  - Thêm bước backfill khi deploy và sau khi khôi phục backup.
  - Thêm mục changelog.

## Architecture

- Fixture: `createPublishedOutfit(api, slug, title, extra?: { number?: number })` gộp `extra` vào body, không đổi chữ ký cho caller cũ.
- `docs/code-standards.md` thêm quy tắc: "Ghi `title`/`items`/`seoDescription` của outfit, hoặc `name`/`slug` của collection, thì phải `$set searchText` bằng `buildOutfitSearchText`/`buildCollectionSearchText`".
- Deploy (`deployment-guide.md` §7, ngay sau `up -d --build`):

```bash
docker compose -f infra/docker-compose.yml -f infra/docker-compose.prod.yml --env-file .env.prod exec -T api node dist/scripts/backfill-search-text.js
```

  Server hiện tại chạy qua wrapper compose của server với cùng tham số `exec -T api node dist/scripts/backfill-search-text.js`. Script chạy lại an toàn: chỉ ghi bản khác và không đổi `updatedAt`. Chạy thêm một lần sau mỗi lần khôi phục backup cũ.
- Local: `pnpm --filter @under30ss/api search:backfill`.

## Related Code Files

- Tạo: `e2e/public-search.spec.ts`
- Sửa: `e2e/support/collection-fixtures.ts`, `docs/system-architecture.md`, `docs/deployment-guide.md`, `docs/code-standards.md`, `docs/project-changelog.md`, `docs/development-roadmap.md`

## Implementation Steps

1. Mở rộng fixture, viết spec (cleanup trong `afterAll`).
2. Chạy backfill trên DB local, rồi `pnpm e2e -- public-search.spec.ts`, `public-responsive-viewports.spec.ts`, `public-viewport-and-no-js.spec.ts`.
3. Cập nhật tài liệu. Grep `docs/` tìm chữ "Tìm bộ sưu tập" và "tìm theo tên/slug" để sửa mô tả cũ.
4. Kiểm tra sau deploy: tìm một tiêu đề có dấu bằng chữ không dấu trên site thật.

## Todo List

- [x] Fixture `number` (`createNumberedOutfit`: số 900000+ ngẫu nhiên, thử lại khi 409)
- [x] Spec 3 ca (+ ca header ở 360px)
- [x] Chạy e2e liên quan
- [ ] Docs: kiến trúc, deploy, code standards, changelog, roadmap

## Success Criteria

- 3 ca e2e xanh trên stack local. Spec responsive/no-JS cũ vẫn xanh.
- `deployment-guide.md` có lệnh backfill. Changelog có mục mới.
- Docs vừa sửa viết giọng trung lập, không có xưng hô riêng.

## Risk Assessment

| Rủi ro | K × A | Giảm thiểu |
|---|---|---|
| Quên backfill khi deploy | Trung bình × Trung bình | Lệnh nằm trong §7 + bước kiểm tra sau deploy; cân nhắc tự chạy lúc khởi động (câu hỏi mở 1) |
| Trùng `number` với dữ liệu thật | Thấp × Thấp | Số cao + thử lại khi 409 + xoá sau test |
| E2E chạy lên DB không mong muốn | Thấp × Cao | Chỉ chạy trên stack local. Xác nhận host/DB trước khi chạy backfill |

## Security Considerations

- Không commit `.env`, mật khẩu e2e. Docs repo public nên không ghi IP hay secret.

## Next Steps

- Báo docs impact: minor. Cập nhật roadmap/changelog.
- Rollback: revert commit tài liệu/e2e. Không ảnh hưởng runtime.

## Câu hỏi còn mở

1. Có muốn API **tự chạy backfill lúc khởi động** (giống `ensureContentIndexes`) để khỏi lo quên bước deploy không? Được: không quên được. Mất: mỗi lần boot quét toàn bộ dữ liệu (hiện nhỏ). Mặc định của plan: script chạy tay.
2. Có cần nút bật/tắt ô tìm trên header ở `/settings` không? Plan hiện luôn hiện ô tìm, giống ô cũ.
3. Có cần rate limit cho GET public không? Hiện không có limiter. Nếu cần thì ngưỡng đặt trên `/settings`.
4. Kết quả outfit sắp theo "mới nhất" (giống `/looks`), không xếp theo độ liên quan. Như vậy có chấp nhận được không?
