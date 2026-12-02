# Phase 04 — E2E tìm kiếm public

Ngày: 2026-12-02. Stack: Docker local `http://localhost:8080`.

## Đã làm

- `e2e/support/collection-fixtures.ts`: thêm `createNumberedOutfit(api, slug, title)` (số 900000 + ngẫu nhiên, thử lại tối đa 5 lần khi API trả 409). `createPublishedOutfit` giữ nguyên chữ ký, dùng chung hàm POST nội bộ.
  - Lệch plan: plan ghi thêm tham số `extra` vào `createPublishedOutfit`. Không làm vì không caller nào cần; việc thử lại khi 409 cần đọc status nên nằm trong hàm riêng.
- `e2e/public-search.spec.ts` (project `public`, serial, tạo 1 outfit `Áo sơ mi lụa e2e <stamp>` có số, xoá trong `afterAll`):
  1. Gõ `ao so mi lua <stamp>` vào ô header ở `/` + Enter → `/search?q=...`, có card tiêu đề có dấu, link `/look/<slug>`.
  2. Gõ `#<number>` → `/look/<slug>`, thấy h1 đúng tiêu đề.
  3. Gõ `zzqx<stamp>` → "Không tìm thấy kết quả" + link "Xoá tìm kiếm" (`href=/search`).
  4. Viewport 360px: ô tìm header nằm trọn trong màn hình, bấm nút "Tìm kiếm" ra kết quả, `/search` không cuộn ngang.
- `tsc -p tsconfig.json` và `eslint` cho 2 file: sạch.

## Kết quả chạy

- `playwright test --project=public public-search public-responsive-viewports public-viewport-and-no-js public-looks-and-navigation` (kèm admin-flow + cleanup): **48 passed (1.6m)**.
- `playwright test --project=content-collections --no-deps`: **4 passed (11.0s)**.
- Sau chạy: `GET /api/public/outfits?q=ao so mi lua e2e` → `total=0` (fixture đã xoá). Settings `homeMode=feed`, `looksPageSize=12` không đổi.

## Ghi chú

- Không chạy backfill trên DB local trong phiên này; outfit fixture tạo qua API admin nên có `searchText` lúc ghi. Dữ liệu cũ đã tìm được (`ao so mi` → 3 kết quả) trước khi chạy.
- Chưa có e2e nào phủ `/collections?q=` không dấu (spec collections hiện có không tìm kiếm). Unit test API đã phủ phần này.
- Không sửa `apps/`, `packages/`, `docs/`. Không commit.

## Câu hỏi còn mở

- Có cần thêm ca e2e cho `/collections?q=` không dấu không?
