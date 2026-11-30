---
title: "Hỗ trợ SOP vận hành Under30ss trên website và admin"
description: "Số outfit + link /<số>, thẻ món theo SOP (mã SP, biến thể, giá, flash sale, ẩn), xuất PNG 1080×1920, tiến độ 6 bước/3 duyệt, danh mục sản phẩm và nhập từ Google Sheet."
status: completed
priority: P1
effort: 40h
issue:
branch: main
tags: [feature, frontend, backend, database, api]
blockedBy: []
blocks: []
created: 2026-11-30
---

# Hỗ trợ SOP vận hành Under30ss

## Overview

SOP: TikTok → comment ghim → `under30ss.vn/<số outfit>` → thẻ sản phẩm → trang bán. Website hiện chỉ có `/look/<slug>`, món không có mã SP/giá, không có xuất PNG, trạng thái chỉ draft/published. Chủ repo chọn làm cả 4 nhóm (2026-11-30): link `/<số>` + thẻ món, xuất PNG, theo dõi 6 bước/3 duyệt, danh mục SP + nhập từ Sheet.

## Phases

| Phase | Name | Owner | Status |
|-------|------|-------|--------|
| 1 | [Hợp đồng shared + nối dây](./phase-01-shared-contracts-and-wiring.md) | main | Done |
| 2 | [API: số outfit, public theo số, tiến độ, thống kê](./phase-02-api-outfit-number-and-ops.md) | agent A | Done (API 293/293) |
| 3 | [API: danh mục SP, nhập Sheet, tải ảnh từ link](./phase-03-api-products-and-sheet-import.md) | agent B | Done (API 423/423) |
| 4 | [Web: `/<số>`, thẻ món, editor outfit](./phase-04-web-public-and-outfit-editor.md) | agent C | Done |
| 5 | [Web: trang vận hành, xuất PNG, tổng quan](./phase-05-web-ops-and-poster-export.md) | agent D | Done |
| 6 | [Web: sản phẩm và nhập Sheet](./phase-06-web-products-and-sheet-import.md) | agent E | Done |
| 7 | [Tích hợp, kiểm thử, review, tài liệu](./phase-07-integration-tests-docs.md) | main | Done |
| 8 | [Tự động hoá: đồng bộ Google Sheet, kiểm tra đích đến, tự kiểm mốc](./phase-08-automation.md) | agent F, G | Done |

Kiểm chứng cuối (2026-11-30): lint 0 lỗi; typecheck sạch; shared 244, API 486, web 1009, desktop 98 test đạt; build Docker api/web đạt; e2e 136/136 (có `e2e/sop-ops-workflow.spec.ts`); PNG poster 3+3 thật đã xem bằng mắt. Review độc lập 8/10 → 9/10 sau sửa; kiểm tra UI 3 nhóm trang (có hiệu chỉnh 3/3 chỗ cài sẵn) và kiểm lại sau sửa. Chưa commit.

## Phụ thuộc

P1 → (P2, P3, P4, P5, P6 song song) → P8 (API sau P3; web sau P5) → P7. Web dùng API qua hợp đồng P1; unit test web mock fetch nên không chờ API.

## Quyết định (D)

- D1 `number` (số outfit) tuỳ chọn, 1–999999, unique. PUT: `null` = xoá, thiếu = giữ.
- D2 `/<số>` render cùng trang lookbook (không redirect), canonical về `/look/<slug>`. Chỉ nhận `^[1-9]\d{0,5}$`.
- D3 Món thêm `productCode`, `variant`, `price` (VND nguyên), `isFlashSale`, `hidden`, `promptHint`. Public chỉ lộ thêm `price`; món `hidden` bị loại; món ẩn không cần anchor khi đăng.
- D4 Thẻ lookbook và sheet "Mua đồ" hiện giá `289.000đ`. Ảnh thẻ nền trắng.
- D5 Tối đa 3 thẻ hiển thị mỗi bên là ràng buộc của poster: editor cảnh báo, xuất PNG chặn. Không chặn đăng (outfit cũ nhiều món vẫn hợp lệ).
- D6 Tiến độ 8 mốc tuần tự (B1, Duyệt 1, Duyệt 2, B4, Duyệt 3, URL thật = Sẵn sàng đăng, Đã đăng, Đã xem số liệu). Bỏ tick thì xoá các mốc sau. Ghi vào outfit không đổi `updatedAt` (giữ thứ tự feed).
- D7 PNG dựng bằng Canvas 2D trong admin từ dữ liệu đã lưu; luôn vẽ đường nối + vòng tròn, đầu mũi tên theo `showArrows`.
- D8 Danh mục SP: mã unique (in hoa), link affiliate unique khi khác rỗng. Sửa SP lan giá/flash sale/link (khác rỗng) sang món cùng mã, không đổi `updatedAt`, revalidate outfit đã đăng.
- D9 Nhập Sheet: dán TSV (bật "Hiện công thức" để giữ link `IMAGE()`) hoặc tệp CSV/TSV; nhận cột theo tên tiêu đề (bỏ dấu); xem trước rồi áp dụng. Hỗ trợ tab `0. product` và `2. outfit_product` (theo một số outfit). Không nhập `1. outfit`, collection.
- D10 Tải ảnh từ link: chỉ admin, https, chặn IP nội bộ lúc kết nối, tối đa 3 redirect, giới hạn thời gian/dung lượng, qua pipeline sharp sẵn có.
- D11 Không thêm dependency.

## Rủi ro chính

- Không đọc được Sheet/template thật (Google Drive chưa kết nối) → alias tiêu đề có thể lệch; preview hiện cột nhận được.
- Font/ảnh trên canvas: ảnh khác origin làm bẩn canvas (chỉ khi `pnpm dev`); báo lỗi rõ.
- 5 agent song song: ranh giới file trong từng phase; P1 dựng sẵn file dùng chung.
