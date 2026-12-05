---
title: "Tự động đồng bộ Google Sheet → website + thống kê & cảnh báo hằng ngày"
description: "Quét định kỳ đủ 5 tab Sheet, tự dựng/cập nhật outfit và bộ sưu tập, chụp số liệu hằng ngày và hiện cảnh báo trên một trang admin."
status: in-progress
priority: P2
effort: 56h
branch: main
tags: [feature, backend, frontend, google-sheet, automation, alerts]
created: 2026-12-05
---

# Tự động đồng bộ Sheet + thống kê & cảnh báo

## Overview

Đội vẫn nhập liệu trên Sheet; hệ thống tự đọc đủ 5 tab theo lịch, tạo/cập nhật SP, outfit, món, bộ sưu tập. Đăng/nháp theo cột "Trạng thái" (danh sách chữ "đã đăng" sửa trên Settings). Mỗi ngày chụp số liệu SP, tính chênh lệch, kiểm link/ảnh, sinh cảnh báo 4 nhóm; tất cả chỉ hiện trên trang admin "Thống kê & cảnh báo". Không cần bấm nút khi vận hành.

## Phases

| # | Phase | Effort | Status |
|---|-------|--------|--------|
| 1 | [Contract, model, settings API](./phase-01-contracts-models-and-settings-api.md) | 6h | Hoàn thành |
| 2 | [Lease, scheduler, bản ghi lượt chạy, tab SP](./phase-02-lease-scheduler-and-sync-run.md) | 5h | Hoàn thành |
| 3 | [Đồng bộ outfit + món](./phase-03-outfit-sync-from-sheet.md) | 10h | Hoàn thành |
| 4 | [Đồng bộ bộ sưu tập](./phase-04-collection-sync-from-sheet.md) | 5h | Hoàn thành |
| 5 | [Snapshot, báo cáo ngày, cảnh báo, kiểm link/ảnh](./phase-05-alerts-snapshots-daily-report.md) | 9h | Hoàn thành |
| 6 | [API admin: cảnh báo, báo cáo, lượt chạy](./phase-06-admin-api-alerts-reports-runs.md) | 3h | Hoàn thành |
| 7 | [Settings › Tự động & cảnh báo (web)](./phase-07-settings-ui-sync-and-alerts.md) | 5h | Hoàn thành |
| 8 | [Trang "Thống kê & cảnh báo" + badge nav](./phase-08-admin-alerts-page-and-nav-badge.md) | 8h | Hoàn thành |
| 9 | [Tài liệu quy tắc Sheet, test, docs, bật thật](./phase-09-data-rules-doc-tests-docs-rollout.md) | 5h | Hoàn thành (local) — chờ triển khai server |

Tiến độ (2026-12-05): 8/9 phase hoàn thành; phase 9 xong local. Còn lại: API unit suite sau rebase, triển khai và bật thật trên server (chờ chủ repo xác nhận). Chi tiết ở phase-09 mục "Kết quả".

Sở hữu file: [file-ownership-matrix.md](./file-ownership-matrix.md).

## Phụ thuộc

P1 → P2 → P3 → P4 → P5 → P6 → P8 → P9. P7 chạy song song được sau P1 (chỉ đụng file web settings). **Chéo plan:** P1 chỉ bắt đầu khi phase 2 của `plans/261205-0957-server-codex-ai-features/` (settings AI, đang dở trong working tree) đã commit. `server.ts`, `create-app.ts`, `admin-nav.tsx`, `admin-paths.ts` cũng do phase 4/9 của plan AI sửa → không chạy đồng thời; ai sau thì làm trên bản đã commit.

## Quyết định chính

- D1 Scheduler chạy trong tiến trình api (tick kỹ thuật 60 s), đọc lịch từ Settings mỗi tick → đổi chu kỳ/giờ báo cáo trên `/settings` có hiệu lực ngay, không đụng crontab. Chống chồng lượt bằng lease Mongo `job_leases` (`sheet-automation`), gia hạn sau từng bước. Một lease cho cả đồng bộ và việc hằng ngày → không bao giờ chạy song song, giữ RAM thấp.
- D2 Thứ tự: product → outfit → outfit_product → collection → collection_outfit; mỗi lượt = 1 bản ghi `sheet_sync_runs` (bắt đầu, kết thúc, đếm theo tab, issue từng dòng, giá trị "Trạng thái" đã gặp).
- D3 Định danh bằng `sheetSource.key` (`sheet:outfit:14`, `sheet:collection:C01`), **không** dùng `importReference`: trường này là danh tính phiên nhập desktop (`import-content-service.ts:73-88` so khớp nó), ghi đè sẽ phá reconcile. SP định danh bằng `code` như hiện tại.
- D4 Sheet sở hữu trường nó có (tên, ảnh mẫu, trạng thái, món + X/Y, mô tả, thành viên BST). Trường ngoài Sheet (ops SOP, seoDescription, featured, món thêm tay, ảnh thay tay) giữ nguyên. Ảnh chỉ tải lại khi URL nguồn đổi **và** key ảnh hiện tại vẫn là key do sync tạo.
- D5 Không thay đổi thì không ghi → `updatedAt` (thứ tự feed) không nhảy. Ghi sổ sách (`lastSeenAt`) dùng `timestamps: false`.
- D6 Khớp chữ trạng thái: bỏ dấu (`foldVietnamese`), thường hoá, gộp khoảng trắng, so **bằng tuyệt đối** → "chưa đăng" không khớp "đã đăng". Khuyến nghị dropdown (data validation) trong Sheet.
- D7 Chốt an toàn: đọc tab lỗi/rỗng/thiếu cột → không xử lý "dòng bị xoá" của tab đó; một lượt muốn gỡ đăng quá `maxUnpublishPerRun` → bỏ mọi thao tác gỡ đăng lượt đó + cảnh báo nghiêm trọng.
- D8 Cảnh báo có `fingerprint`, mở/đóng tự động theo phạm vi (scope) đánh giá; phạm vi không chạy được thì không đóng cảnh báo cũ.
- D9 Mọi số và chữ nghiệp vụ nằm trong `settings.sheetSync` (Settings › Tự động & cảnh báo) và `settings.googleSheet` (tên 5 tab). Env chỉ giữ `ADMIN_TIME_ZONE` (đã có). Guard kỹ thuật cố định có lý do: tick 60 s, lease 10 phút, giới hạn đọc Sheet sẵn có, timeout link 8 s sẵn có.
- D10 Chạy thử (không ghi) + "Chạy ngay" trên trang cảnh báo; `autoSyncEnabled` mặc định tắt, bật sau khi xem lượt chạy thử đầu tiên. Tắt = rollback tức thì, không redeploy.

## Luồng dữ liệu

Tick → lease → đọc Settings → (đến hạn) đọc 5 tab tuần tự → parse + luật → ghi SP/outfit/BST (ảnh tải tuần tự, có hạn mức) → revalidate theo lô → lưu run → đối chiếu cảnh báo scope `sheet:*`. Đến giờ báo cáo → snapshot SP → báo cáo ngày → cảnh báo giá/tồn kho → kiểm link/ảnh (tuần tự, nghỉ giữa lần) → dọn dữ liệu cũ. Trang admin đọc tất cả qua API, render server.

## Rủi ro chính

- Sửa sai trạng thái hàng loạt trong Sheet → gỡ đăng hàng loạt: D7.
- TikTok chặn bot (403/429/captcha 200) → link "chưa xác minh", không tính là chết; chỉ báo chết sau N ngày lỗi liên tiếp.
- "Đã bán" là số toàn shop, không phải đơn qua link affiliate → "hoa hồng" chỉ là **tiềm năng**, ghi rõ nhãn.
- URL ảnh CDN TikTok có thể hết hạn → ảnh nguồn chết nhưng web vẫn còn bản S3; mức thông tin.
- RAM 2,9 GB: tải ảnh tuần tự, tối đa `maxImageFetchesPerRun` ảnh/lượt, không chạy song song với job AI build.

## Quyết định đã chốt (2026-12-05)

Chủ repo giao chọn theo best practice; giữ nguyên mặc định bên dưới làm quyết định chính thức.

1. Chữ trạng thái nào là "đã đăng" cho outfit và BST? Mặc định một danh sách chung `["Đã đăng"]`. Sheet hiện chỉ có "Đã làm HTML, chưa đăng", "Chưa làm HTML, chưa đăng", "Đang làm".
2. Dòng biến mất khỏi Sheet: mặc định chuyển nháp + cảnh báo (`removedRowAction`).
3. Outfit đã có sẵn cùng số (#14 tạo tay/desktop): mặc định tự liên kết, giữ ảnh hiện có, Sheet ghi đè tên/trạng thái/món từ lượt sau.
4. "Thứ tự trong collection": web hiện xếp outfit trong BST theo mới nhất (`public-collection-service.ts:59`); mặc định chỉ dùng để chọn ảnh bìa. Cần hiển thị theo thứ tự Sheet → phase riêng.
5. Đổi "Link trang" của BST sau khi đã tạo: mặc định giữ slug cũ (tránh gãy link) + cảnh báo.
6. "Ngày đăng": mặc định không ghi vào web (chỉ kiểm định dạng). Có map vào `ops.content.postedAt`?
7. Hoa hồng tiềm năng tính từ lượt bán toàn shop có hữu ích không, hay ẩn đi? → Đã chốt: giữ, nhãn "hoa hồng tiềm năng (ước tính theo số bán toàn shop)" (P8).
8. Cần nút "Bỏ qua" cảnh báo (false positive) không? Mặc định chưa có, cảnh báo chỉ tự đóng.
