# Docs: tìm kiếm outfit public (2026-12-02)

## Đã sửa (chỉ trong docs/)

- `docs/system-architecture.md` (782 dòng): Contents; bảng route thêm `/search`, `/collections?q=` đổi cách khớp; API `GET /api/public/outfits` thêm `q`; bảng Outfit và Collection thêm `searchText`; API collections `q`; mục mới "Tìm kiếm public"; mục form header đổi đích sang `/search`.
- `docs/code-standards.md` (401): mục "Danh sách lọc, tìm kiếm, phân trang" thêm quy tắc ghi `searchText` và quy tắc khớp public.
- `docs/deployment-guide.md` (540): mục 7 thêm log kiểm tra backfill (không có bước thủ công); mục Khôi phục thêm việc khởi động lại api sau khi restore; "Kiểm tra sau triển khai" thêm bước 8.
- `docs/project-changelog.md` (471): mục mới 2026-12-02 ở đầu.
- `docs/development-roadmap.md` (322): mục "Tìm kiếm outfit public" (phase 01–04, việc còn mở), dòng cột mốc 2026-12-02, Contents.

## Kiểm chứng

- Route `/search`, `robots: { index: false, follow: true }`, redirect số outfit: `apps/web/src/app/(public)/search/page.tsx`, `apps/web/src/lib/seo/build-search-metadata.ts`.
- Log backfill: `apps/api/src/server.ts:20-22`, `apps/api/src/services/search-text-backfill-service.ts:83-84`.
- `searchText` có `select: false`: `apps/api/src/models/outfit-model.ts:94`, `collection-model.ts:31`.
- Hàm builder và `searchTextFilter` tồn tại như mô tả.
- Không còn `search:backfill` trong docs. Đã grep `docs/`: không có xưng hô cá nhân.
- Không chạy `validate-docs.cjs`: Bash không chạy trong phiên này.

## Chưa làm / cần chú ý

- E2E `e2e/public-search.spec.ts` chưa tồn tại (phase 04). Docs ghi rõ là còn mở, không ghi là đã pass.
- Header 360px và 768–1024px chưa kiểm trên trình duyệt thật.
- Chưa kiểm log backfill trên server thật. Chỉ có bằng chứng từ stack local.
- Không sửa PDF và không sửa file ngoài `docs/`.

**Status:** DONE_WITH_CONCERNS
**Summary:** Cập nhật 5 file trong `docs/` (kiến trúc, quy chuẩn code, triển khai, changelog, roadmap) theo tính năng tìm kiếm public. Không có bước backfill thủ công.
**Concerns/Blockers:** E2E phase 04 chưa viết nên tài liệu ghi là còn mở. Kiểm header trên trình duyệt thật và log backfill trên server thật còn chờ.
