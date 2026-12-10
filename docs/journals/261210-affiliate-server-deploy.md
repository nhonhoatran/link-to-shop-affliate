---
date: 2026-12-10
topic: Website and affiliate worker deployment
---

# Triển khai website và worker affiliate trên VPS

## Bối cảnh

Người dùng yêu cầu triển khai cả website và worker cập nhật Google Sheet. Checkout production `4585e84` mới hơn checkout ban đầu và có chức năng AI/poster; bản phát hành được ghép từ production trong worktree cô lập, chỉ thêm thay đổi affiliate. Client Google API key của website được giữ nguyên; worker dùng client tài khoản dịch vụ riêng để ghi Sheet.

## Kết quả đã kiểm chứng

- API/web chạy image `affiliate-261210`, healthy. API nội bộ, trang chủ, admin/login, settings và ảnh hiện có trả HTTP 200. Kiểm tra trực tiếp qua đúng Host/SNI xác minh HTTPS/TLS; checksum env production và ID container dịch vụ dữ liệu giữ nguyên.
- Backup Mongo/bucket `/var/backups/under30ss/20261210-132935` và tag image `rollback-261210` được giữ lại. Không nâng cấp OS, thay dữ liệu hoặc firewall.
- Worker dùng container UID 1000, filesystem chỉ đọc, JSON mount chỉ đọc, báo cáo lưu host, `/tmp` mới mỗi lượt và host `flock`. Cleanup của systemd dùng cùng khóa, tránh giết nhầm lượt chạy tay đang hợp lệ.
- Lượt apply trên VPS đọc được 21 sản phẩm TikTok, cập nhật 7 ô thuộc 5 dòng, giữ 16 dòng đã khớp và bỏ qua một link Routine chưa hỗ trợ. Đối chiếu độc lập xác nhận 7 thay đổi đúng dự kiến, không có thay đổi ngoài phạm vi hoặc sai lệch, giữ 35 công thức.
- Timer `under30ss-affiliate.timer` đã enabled/active, mỗi giờ, `Persistent=true`; lần kế tiếp kiểm tra là `14:00:52 +07`. Lịch Windows đã tắt để tránh hai máy cùng ghi. Chưa reboot server để thử khởi động lại.
- Bản ghép đạt 878 test API và 1.213 test web; typecheck và build đạt.

## Quyết định và giới hạn

Giữ nguyên domain `under30ss.com` theo lựa chọn người dùng. Registrar đang báo `clientHold`, DNS công khai trả NXDOMAIN; đây là lỗi tồn tại trước triển khai. Website trên VPS đã chạy và qua kiểm tra trực tiếp, nhưng truy cập domain thông thường vẫn phụ thuộc xử lý trạng thái tại Tenten. Chưa xác nhận domain được mở lại.

OpenRouter trả HTTP 403 do hết ngân sách workspace USD 2/ngày, dự kiến đặt lại lúc 00:00 UTC ngày 11/12/2026, tức 07:00 Bangkok. Phần ghi chú AI đang tạm không hoạt động; giá, đã bán và tồn công bố vẫn được trích xuất, ghi và xác minh độc lập. Không tăng ngân sách trong phạm vi triển khai.

Tồn kho là tổng SKU do sàn công bố tại thời điểm quét, có thể là số ảo của shop; không phải xác nhận kho vật lý. Routine còn bị bỏ qua. Đối chiếu trước/sau ghi giảm xung đột nhưng không khóa việc người dùng chỉnh Sheet cùng lúc.

## Bàn giao

Runtime trên VPS, lịch tự động và bàn giao source/tài liệu đã hoàn tất. Overlay gồm 22 file (4 file hiện có, 18 file mới) đã qua kiểm tra SHA-256 của archive và digest từng file; hash source runtime khớp ngữ cảnh build image. Source/tài liệu được chép vào `/opt/under30ss` và thư mục source của release đã lưu phiên bản. Production HEAD vẫn là `4585e84`, `.env.prod` không đổi, thay đổi cục bộ ngoài phạm vi không được đưa lên server.

Kế hoạch: [triển khai VPS](../../plans/261210-affiliate-server-deploy/plan.md). Vận hành và rollback: [deployment.md](../deployment.md), [đồng bộ affiliate](../affiliate-metrics-sync.md). Không còn bước triển khai chờ xử lý; trạng thái domain và hạn mức AI là các việc theo dõi bên ngoài đã ghi rõ ở trên.
