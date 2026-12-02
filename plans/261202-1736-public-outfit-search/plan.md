---
title: "Tìm outfit và bộ sưu tập cho khách (public search)"
description: "Một ô tìm trên header, trang /search render server-side: outfit trước (phân trang), bộ sưu tập sau; không dấu, nhảy thẳng theo số outfit."
status: in-progress
priority: P2
effort: 11h
branch: main
tags: [search, public, api, web, mongodb, seo]
created: 2026-12-02
---

# Tìm outfit và bộ sưu tập cho khách

## Mục tiêu

- Header public: một ô "Tìm outfit, bộ sưu tập" thay ô "Tìm bộ sưu tập", gửi GET tới `/search?q=`.
- `/search`: render phía server. Outfit khớp (phân trang theo `looksPageSize`), rồi bộ sưu tập khớp (chỉ trang 1). `noindex`.
- Tìm không dấu (`ao so mi` khớp `Áo sơ mi`, `đ`→`d`) cho cả outfit lẫn bộ sưu tập (`/collections?q=` cũng đổi theo).
- `15` hoặc `#15` là số outfit đã đăng thì chuyển thẳng tới `/look/<slug>`; không có thì tìm chữ như thường.
- Trường được tìm: `title`, `seoDescription`, `name` + `subtitle` của món đang hiện. Không tìm/không lộ `productCode`, `variant`, `isFlashSale`, `ops`, ghi chú.

## Quyết định kiến trúc (tóm tắt)

| Vấn đề | Chọn | Lý do ngắn |
|---|---|---|
| Chuẩn hoá | Trường `searchText` lưu sẵn, tính bởi 1 hàm shared | Một nguồn sự thật cho ghi và cho truy vấn |
| Đồng bộ khi ghi | Gọi tường minh ở 6 chỗ ghi, không dùng middleware | Chỗ ghi dùng `findOneAndUpdate` với `$set` một phần + `.lean()`; query middleware không có tài liệu đầy đủ |
| Khớp | Mỗi từ (tối đa 8) phải xuất hiện ở đầu một từ trong `searchText` (AND) | Gõ thiếu chữ vẫn ra (`ao so`), không khớp giữa từ (`ao` không khớp `bao`) |
| `$text` của Mongo | Không dùng | Chỉ khớp nguyên từ đã stem, không khớp tiền tố; `đ` là chữ riêng, không phải dấu |
| API | Thêm `q` vào `GET /api/public/outfits`; dùng lại `/collections?q=` và `/outfits/number/:n` | Không thêm endpoint mới |
| Đường dẫn | `/search` (`SEARCH_PAGE_PATH`) | Cùng kiểu `/looks`, `/collections` |

## Các phase

| # | Phase | Phụ thuộc | Ước lượng | Trạng thái |
|---|---|---|---|---|
| 01 | [Hợp đồng shared + hàm chuẩn hoá](./phase-01-shared-search-contract.md) | — | 1.5h | completed |
| 02 | [API: searchText, lọc, backfill](./phase-02-api-search-text-and-filters.md) | 01 | 4h | completed |
| 03 | [Web: header, /search, form dùng chung](./phase-03-web-search-page-and-header.md) | 01 | 3.5h | completed |
| 04 | [E2E + tài liệu + triển khai](./phase-04-e2e-docs-and-deploy.md) | 02, 03 | 2h | pending |

02 và 03 chạy song song được sau 01. Chủ sở hữu từng file: [file-ownership-matrix.md](./file-ownership-matrix.md).

## Luồng dữ liệu

```
Header form (GET /search?q=)  ->  search/page.tsx (Server Component)
  q rỗng            -> lời nhắc, không gọi API
  q = số/#số        -> findOutfitByNumberFresh (không cache) -> có: redirect /look/<slug> | không: đi tiếp
  q chữ             -> GET /api/public/outfits?q&page&size  +  (trang 1) GET /api/public/collections?q&size
API: toSearchTokens(q) -> $and[{searchText: /(?:^|[^a-z0-9])<token>/}] + status published -> sort updatedAt -> card DTO
Ghi: create/update/upsert outfit, ghi món từ sheet, create/update collection -> buildXSearchText() -> $set searchText
```

## Tiêu chí xong (đo được)

- `pnpm typecheck`, `pnpm lint`, `pnpm test` xanh; test cũ `collections-public.test.ts` không phải sửa vẫn xanh.
- `e2e/public-search.spec.ts` xanh trên stack local (3 ca: không dấu, nhảy số, không có kết quả).
- Backfill chạy 2 lần liên tiếp: lần 2 báo `0 updated`.
- File mới/sửa đều dưới 200 dòng.

## Câu hỏi còn mở

Xem cuối [phase-04](./phase-04-e2e-docs-and-deploy.md#câu-hỏi-còn-mở).
