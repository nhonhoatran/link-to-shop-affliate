# Đồng bộ Google Sheet tự động và thống kê, cảnh báo hằng ngày

Ngày: 2026-12-05. Thành phần: `apps/api` (scheduler, sync, snapshot, báo cáo), `apps/web` (Settings › Tự động, trang "Thống kê & cảnh báo"), shared contracts, e2e. Kế hoạch: `plans/261205-1104-sheet-full-auto-sync-and-alerts/plan.md`.

## Bối cảnh và thay đổi

Đội vẫn nhập liệu trên Sheet. Hệ thống đọc đủ 5 tab theo lịch, tạo và cập nhật sản phẩm, outfit, món, bộ sưu tập; đăng hay nháp theo cột "Trạng thái". Mỗi ngày chụp số liệu sản phẩm, kiểm link/ảnh, sinh cảnh báo; tất cả hiện trên một trang admin. Không cần bấm nút khi vận hành.

## Quyết định đáng giữ

- Scheduler nằm trong tiến trình api (tick 60 s), không dùng cron. Lịch đọc từ settings mỗi tick nên đổi chu kỳ có hiệu lực ngay. Chống chạy chồng bằng lease Mongo `job_leases` dùng chung cho đồng bộ và việc hằng ngày.
- Sheet chỉ sở hữu các trường nó có. Trường ngoài Sheet (SOP vận hành, SEO, featured, món thêm tay, ảnh thay tay) không bị ghi đè.
- Định danh bằng `sheetSource.key`, không dùng `importReference`. Trường đó là danh tính phiên nhập desktop; ghi đè sẽ phá reconcile.
- Chốt an toàn: một lượt gỡ đăng quá `maxUnpublishPerRun` thì bỏ toàn bộ thao tác gỡ đăng của lượt đó và báo cảnh báo nghiêm trọng (all-or-nothing).
- Đọc lỗi, tab rỗng, thiếu cột bắt buộc đều coi là đọc thất bại. Không bao giờ suy ra "dòng bị xóa" từ đó.
- Link chỉ "chết" khi 404/410/ENOTFOUND. Timeout và 403/429 là "chưa xác minh".
- Mọi ngưỡng và chữ nghiệp vụ nằm trên `/settings`. Env chỉ giữ guard kỹ thuật có lý do (tick 60 s, lease 10 phút).
- Báo cáo ngày độc lập với auto-sync và mặc định tắt. `autoSyncEnabled` mặc định tắt, bật sau lượt chạy thử đầu tiên.
- Bỏ loại cảnh báo `sheet-stale`. Trạng thái cũ chỉ hiện ở dải đỏ trên trang, không tạo cảnh báo riêng.

## Review và bài học

Qua nhiều vòng review, reviewer tìm ra các lỗi thật. Đáng nhớ nhất:

- Mất lease giữa chừng nhưng run vẫn đi tiếp và ghi dữ liệu. Sau sửa, `renew()` ném `LeaseLostError` và run kết thúc `failed` (phase-02, phase-03).
- Một ô code lỗi có thể gỡ đăng trang đang sống. Sửa ở phase-03: chặn đăng trang rỗng và kiểm lại bằng `recheckPublish` trước khi đăng.
- Badge 404 làm các trang admin rơi vào not-found. Lỗi badge không được phép làm sập trang; phần side panel lỗi (kể cả 404) nay trả `null` (`phase-08`).
- Ô số ở tab Tự động dùng `type="number"` làm mất chuỗi "2.000.000". Đổi sang `type="text" inputMode="numeric"` và parse bằng helper chung (phase-07).
- Hai e2e admin shell click hụt vì dev-mode hydration chậm hơn khi form settings dài ra. Đã thay bằng `expect(...).toPass()` (`e2e/admin-shell-theme-and-drawer.spec.ts:67-99`).
- Một phiên khác cùng sửa settings và nav, phải rebase phối hợp nhiều lần. Bài học: khi hai nhánh chạm chung `server.ts`, `admin-nav.tsx`, `admin-paths.ts`, phải chốt thứ tự merge trước khi code.

## Bằng chứng và giới hạn

- Web unit 1121/1121, shared 350/350, typecheck api/web sạch (phase-09, mục Kết quả).
- E2E `admin-alerts` 7/7 và `admin-shell-theme-and-drawer` 18/18 trên `localhost:3000`, chỉ đọc.
- API unit sau rebase lên `627ab38`: 87/89 file qua. Hai file bị worker vitest trên Windows thoát với mã `3221226505` (`0xC0000409`). Chạy riêng từng file thì 29/29 qua. Đây là lỗi hạ tầng đã biết, chưa phải kết quả sạch hoàn toàn.
- Chưa triển khai lên server. Chưa có lượt chạy thật trên dữ liệu production.

## Việc còn mở

1. Trang BST public xếp outfit theo `updatedAt` (`public-collection-service.ts:59`), không theo cột "Thứ tự trong collection" của Sheet. Cần field thứ tự riêng và đụng trình sửa BST thủ công. Chưa làm.
2. Cột "Ngày đăng" chưa được đọc, chưa kiểm định dạng. Chưa quyết có map vào `ops.content.postedAt` không.
3. Quyết định chữ "đã đăng" nằm ở mục "Quyết định đã chốt" trong plan.md. Mặc định hiện tại là danh sách chung `["Đã đăng"]`, cần Sheet dùng dropdown (data validation) để tránh sai chữ.

## Bước tiếp theo

- Triển khai và bật thật theo thứ tự trong phase-09 (gỡ cron cũ trước khi bật `autoSyncEnabled`). Bắt đầu bằng chạy thử (dry run), không ghi dữ liệu.
- Trước khi bật, chủ repo phải xác nhận hai điểm rủi ro nhất: liên kết outfit có sẵn (ví dụ #14 tạo tay) và việc gỡ đăng. Chờ xác nhận, chưa làm.
- Điều kiện xong: lượt chạy thử đầu tiên được duyệt, 24 giờ không có lượt chồng nhau, báo cáo ngày đầu tiên hiện trên trang.
- Chạy `vitest` từng file trên Windows khi gặp mã thoát `3221226505`, ghi rõ trong báo cáo là rerun từng file.
