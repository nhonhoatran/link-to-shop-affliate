# Phase 9 — Tài liệu quy tắc Sheet, test, docs, bật thật

## Context Links

- `docs/sop-ops-workflow.md` (mục "Nhập từ Google Sheet", "Đồng bộ trực tiếp từ Google Sheet", "Kiểm tra đích đến")
- `docs/system-architecture.md` (mục "Đồng bộ Google Sheet", bảng route admin), `docs/deployment-guide.md` (mục "Đồng bộ Google Sheet", cron), `docs/project-changelog.md`, `docs/development-roadmap.md`, `docs/code-standards.md` (bảng test)
- `e2e/`, `playwright.config.ts`; memory vận hành: tài khoản e2e riêng, giới hạn 20 lần đăng nhập/15 phút

## Overview

- Priority: P1. Status: Hoàn thành (local) — chờ triển khai server. Phụ thuộc: P1–P8.
- Viết tài liệu cho đội nhập liệu, hoàn tất test, cập nhật docs, bật trên server theo từng bước an toàn.

## Key Insights

- Đội nhập liệu không đọc code → tài liệu quy tắc phải theo từng tab, từng cột, ví dụ đúng/sai, và giải thích từng loại cảnh báo + cách sửa.
- Bật thật phải có lượt chạy thử trước: liên kết outfit có sẵn (#14) và gỡ đăng là hai chỗ dễ sai nhất.

## Requirements

1. `docs/google-sheet-data-rules.md` (tiếng Việt): mỗi tab — cột bắt buộc/tuỳ chọn, định dạng (Mã outfit "#14" hoặc "14"; X/Y dạng "50.3%"; ảnh mẫu là link Drive đã chia sẻ "Bất kỳ ai có đường liên kết"; ảnh SP dạng `=IMAGE("https://…")`), cột chỉ để tự đếm/tự tra (hệ thống chỉ dùng để đối chiếu), cột bị bỏ qua ("Bản HTML"); chữ trạng thái (khớp chính xác sau khi bỏ dấu; khuyến nghị dropdown data validation, liệt kê cách tạo); quy tắc ảnh bìa BST; điều gì xảy ra khi xoá dòng; bảng mọi loại cảnh báo: ý nghĩa, mức, cách sửa; giới hạn (TikTok chặn bot, hoa hồng tiềm năng, tồn kho ảo).
2. Docs: `system-architecture.md` (luồng scheduler/lease, model mới, route mới, quyền sở hữu trường), `sop-ops-workflow.md` (đồng bộ tự động thay cho bấm tay; trang nhập tay vẫn còn), `deployment-guide.md` (gỡ cron `sync-sheet-products` nếu đã đặt; scheduler trong api; kiểm quota Sheets API), `code-standards.md` (số test), `project-changelog.md`, `development-roadmap.md`.
3. E2E `e2e/admin-alerts-and-automation.spec.ts`: lưu settings tab mới (rồi khôi phục), mở trang cảnh báo, lọc theo nhóm bằng URL, chuyển 3 chế độ xem, trạng thái trống, dải "đang tắt tự động". Không gọi Google thật và không thêm route chỉ-cho-test; hiển thị dòng cảnh báo/badge có dữ liệu đã phủ bằng test web (P8) và test tích hợp api (P6).
4. Kiểm tra toàn bộ: `pnpm -r typecheck`, `pnpm -r test`, `pnpm e2e` (một lần, tránh giới hạn đăng nhập).
5. Compose prod: đặt `stop_grace_period: 60s` cho service `api` (`infra/docker-compose.prod.yml`). Bắt buộc: `SHUTDOWN_WAIT_MS` (45 s, `automation-lifecycle.ts`) phải nhỏ hơn giá trị này, để lượt đang chạy kịp ghi trạng thái "dừng do khởi động lại server" trước khi Docker giết tiến trình.
6. Bật thật (sau deploy, theo thứ tự): (a0) xoá index thừa nếu có (lệnh không đổi kết quả khi chạy lại; bỏ qua lỗi `IndexNotFound`, code 27): `db.ops_alerts.dropIndex('resolvedAt_1_severityRank_1_lastSeenAt_-1')`, `db.sheet_sync_runs.dropIndex('kind_1_startedAt_-1')`. Hai index này đã có bản thay thế (thêm `_id`) từ P6; (a) nhập 3 tên tab mới; (b) "Chạy thử" → đọc lịch sử lượt chạy: số tạo/sửa/liên kết, issue; (c) xác nhận với chủ repo các outfit sẽ được liên kết và chữ trạng thái; (d) "Chạy ngay" 1 lần; (e0) gỡ cron cũ (script cũ không lấy lease, để lại sẽ chạy chồng lượt); (e) bật `autoSyncEnabled`; (e2) bật "Bật báo cáo & cảnh báo hằng ngày" (`dailyReportEnabled`, mặc định tắt; độc lập với `autoSyncEnabled`) ở Cài đặt › Tự động & cảnh báo › Báo cáo hằng ngày — không bật thì job ngày không tự chạy; (f) theo dõi 24 giờ: RAM (`docker stats`), thời lượng lượt, báo cáo ngày đầu tiên.

## Architecture

Không thêm thành phần; phase hoàn tất và kiểm chứng.

## Test matrix

| Lớp | Nội dung | Vị trí |
|---|---|---|
| Unit shared | chữ trạng thái, schema settings | `packages/shared/src/*.test.ts` (P1) |
| Unit api | Drive link, luật outfit/BST, kế hoạch, tồn kho ảo, chênh lệch, hoa hồng | P3–P5 |
| Tích hợp api | lease tranh chấp, scheduler, đủ 5 tab bằng fixture thật, idempotent, quyền sở hữu ảnh/món, chốt gỡ đăng, reconcile cảnh báo, kiểm link với `io` giả, route 401/409/lọc | P2–P6 |
| Web | tab settings, xem trước chữ trạng thái, dòng cảnh báo, bảng báo cáo, banner, badge | P7–P8 |
| E2E | settings + trang cảnh báo + badge | P9 |
| Thật trên server | chạy thử, chạy ngay, 24 giờ tự động, RAM | P9 bước 5 |

## Related Code Files

Tạo: `docs/google-sheet-data-rules.md`, `e2e/admin-alerts-and-automation.spec.ts`.
Sửa: `docs/{system-architecture,sop-ops-workflow,deployment-guide,code-standards,project-changelog,development-roadmap}.md`, `playwright.config.ts` (thêm project nếu cần thứ tự).

## Implementation Steps

1. Viết tài liệu quy tắc (lấy thông điệp issue/cảnh báo thật từ code để khớp chữ).
2. Cập nhật 6 docs.
3. E2E + chạy toàn bộ test.
4. Deploy, bật theo bước 5; ghi kết quả đo vào `reports/`.

## Todo List

- [x] Tài liệu quy tắc Sheet
- [x] Cập nhật docs
- [x] E2E + toàn bộ test xanh
- [ ] Bật thật theo bước, đo RAM/thời lượng
- [ ] Gỡ cron cũ

## Success Criteria

- Mọi loại cảnh báo trong code có dòng tương ứng trong tài liệu quy tắc (rà bằng grep mã loại).
- 24 giờ đầu: mọi lượt `ok`/`partial` có lý do rõ, không lượt chồng nhau, không cần bấm nút; báo cáo ngày đầu tiên có trên trang.
- RAM api tăng không quá vài chục MB lúc chạy lượt (đo `docker stats`, ghi số thật).

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Lượt thật đầu tiên ghi đè outfit thủ công | Trung bình × Cao | Chạy thử + xác nhận trước khi bật; backup Mongo trước (script sẵn có) |
| E2E chạm giới hạn đăng nhập | Thấp × Thấp | Chạy một lần, dùng tài khoản e2e riêng |

Rollback: tắt `autoSyncEnabled` trên Settings; khôi phục Mongo từ backup nếu dữ liệu sai hàng loạt.

## Security Considerations

- Tài liệu không chứa API key, ID Sheet thật hay mật khẩu e2e.

## Next Steps

Câu hỏi mở trong `plan.md` (thứ tự trong BST, "Ngày đăng", nút bỏ qua cảnh báo) → plan riêng nếu được chốt.

## Kết quả (2026-12-05, local)

Trạng thái: code, test local và docs xong trên branch `feat/sheet-auto-sync` (3 commit: fix(web) khoảng cách khối checkbox/danh sách chữ ở tab Tự động; test(e2e) thêm `e2e/admin-alerts-and-automation.spec.ts` và chống hydration cho `e2e/admin-shell-theme-and-drawer.spec.ts`; docs). Chưa triển khai server.

Số liệu test:
- Web unit: 1121/1121 pass
- Shared unit: 350/350 pass
- Typecheck api/web: sạch
- E2E `admin-alerts` (project `admin-alerts`, chỉ đọc): 7/7 pass, chạy trên `http://localhost:3000`
- E2E `admin-shell-theme-and-drawer`: 18/18 pass
- API unit (sau rebase lên 627ab38): 87/89 file qua trong lượt chạy đủ; 2 file bị worker vitest trên Windows thoát giữa chừng (mã 3221226505, lỗi đã biết), chạy lại riêng thì 29/29 qua

Kiểm tra tay (Playwright): trang cảnh báo desktop và mobile 390px; tab Settings › Tự động; chạy thử trả 409 "chưa cấu hình" đúng như thiết kế.

Thay đổi so với kế hoạch:
- Bỏ loại cảnh báo `sheet-stale`. Trạng thái cũ chỉ hiện ở dải trạng thái đỏ, đúng thiết kế phase 06/08.
- `infra/docker-compose.prod.yml`: service `api` thêm `stop_grace_period: 60s` (lớn hơn `SHUTDOWN_WAIT_MS` 45 s).
- Thứ tự bật thật đổi: gỡ cron cũ (bước e0) đặt TRƯỚC khi bật `autoSyncEnabled`, vì script cũ không có lease và có thể chạy chồng lượt. Đã chấp nhận, ghi trong docs.

Việc còn lại:
- [ ] API unit suite sau rebase: chạy, ghi số pass/fail vào dòng trên. Người làm: controller. DoD: 0 fail hoặc có lý do ghi rõ.
- [ ] Triển khai và bật thật theo bước a0 → a → b → c → d → e0 → e → e2 → f → g (mục 6 ở trên). Chờ chủ repo xác nhận bước c (outfit sẽ được liên kết, chữ trạng thái). DoD: lượt chạy thử đầu tiên được duyệt, 24 giờ không lượt chồng nhau, báo cáo ngày đầu tiên có trên trang.

Follow-up chưa làm (không chặn bật):
1. Trang BST public xếp outfit theo `updatedAt`, chưa theo cột "Thứ tự trong collection" của Sheet. Cần field thứ tự riêng và đụng trình sửa BST thủ công. Xem câu hỏi #4 trong `plan.md`.
2. Cột "Ngày đăng" chưa được đọc và chưa kiểm định dạng. Xem câu hỏi #6 trong `plan.md`.
