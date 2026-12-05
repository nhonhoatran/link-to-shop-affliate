# Phase 9 — Tài liệu quy tắc Sheet, test, docs, bật thật

## Context Links

- `docs/sop-ops-workflow.md` (mục "Nhập từ Google Sheet", "Đồng bộ trực tiếp từ Google Sheet", "Kiểm tra đích đến")
- `docs/system-architecture.md` (mục "Đồng bộ Google Sheet", bảng route admin), `docs/deployment-guide.md` (mục "Đồng bộ Google Sheet", cron), `docs/project-changelog.md`, `docs/development-roadmap.md`, `docs/code-standards.md` (bảng test)
- `e2e/`, `playwright.config.ts`; memory vận hành: tài khoản e2e riêng, giới hạn 20 lần đăng nhập/15 phút

## Overview

- Priority: P1. Status: Pending. Phụ thuộc: P1–P8.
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
6. Bật thật (sau deploy, theo thứ tự): (a0) xoá index thừa nếu có (lệnh không đổi kết quả khi chạy lại; bỏ qua lỗi `IndexNotFound`, code 27): `db.ops_alerts.dropIndex('resolvedAt_1_severityRank_1_lastSeenAt_-1')`, `db.sheet_sync_runs.dropIndex('kind_1_startedAt_-1')`. Hai index này đã có bản thay thế (thêm `_id`) từ P6; (a) nhập 3 tên tab mới; (b) "Chạy thử" → đọc lịch sử lượt chạy: số tạo/sửa/liên kết, issue; (c) xác nhận với chủ repo các outfit sẽ được liên kết và chữ trạng thái; (d) "Chạy ngay" 1 lần; (e) bật `autoSyncEnabled`; (e2) bật "Bật báo cáo & cảnh báo hằng ngày" (`dailyReportEnabled`, mặc định tắt; độc lập với `autoSyncEnabled`) ở Cài đặt › Tự động & cảnh báo › Báo cáo hằng ngày — không bật thì job ngày không tự chạy; (f) theo dõi 24 giờ: RAM (`docker stats`), thời lượng lượt, báo cáo ngày đầu tiên; (g) gỡ cron cũ.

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

- [ ] Tài liệu quy tắc Sheet
- [ ] Cập nhật docs
- [ ] E2E + toàn bộ test xanh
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
