# Triển khai website và worker affiliate trên VPS

Tài liệu vận hành cho bản cập nhật affiliate ngày 10/12/2026. Quy trình Docker, cấu hình production, backup và restore đầy đủ nằm ở [Hướng dẫn triển khai](./deployment-guide.md); quyền Google, quy tắc số liệu và báo cáo ở [Đồng bộ affiliate](./affiliate-metrics-sync.md). Không chép cấu hình dev lên production.

## Phạm vi và trạng thái kiểm chứng

Bản triển khai được ghép từ mã production đang chạy, giữ các chức năng AI/poster, dữ liệu và cấu hình hiện có. Ngày **10/12/2026**, API/web đã được thay bằng `under30ss-api:affiliate-261210` và `under30ss-web:affiliate-261210`; cả hai healthy. Worker đã chạy dry-run, apply và đối chiếu lại Sheet; timer đã enabled/active. Lịch Windows cũ đã Disabled.

Website giữ domain `under30ss.com`. Sau cập nhật, kiểm tra trực tiếp vào VPS với đúng Host/SNI trả HTTP 200 và TLS xác minh thành công. **Truy cập qua DNS công khai vẫn bị chặn**: Google/Cloudflare trả NXDOMAIN; RDAP báo domain có trạng thái `clientHold`, nameserver thuộc Tenten. Đây là vấn đề đã có trước bản cập nhật; chưa gỡ hold hoặc thay đổi domain.

| Thành phần | Cấu hình |
| --- | --- |
| Website/API | `under30ss-{api,web}:affiliate-261210`; stack production hiện có. |
| Source artifact đã triển khai | `/opt/under30ss-deploy/releases/261210-affiliate`. |
| Wrapper compose | `/opt/under30ss-deploy/compose.sh`. |
| Worker affiliate | Container chạy một lượt từ `under30ss-api:affiliate-261210`. |
| Thư mục worker trên host | `/opt/under30ss-affiliate`. |
| Lịch | `under30ss-affiliate.timer` gọi `under30ss-affiliate.service` mỗi giờ. |
| Báo cáo | `/opt/under30ss-affiliate/reports/<thời-gian-UTC>-<PID>/`. |
| Backup trước cập nhật | `/var/backups/under30ss/20261210-132935`. |
| Image rollback đã giữ | `under30ss-api:rollback-261210`, `under30ss-web:rollback-261210`. |

Checksum `.env.prod` không đổi; container ID của Mongo, RustFS và Caddy không đổi qua đợt triển khai này.

Luồng nhập Google Sheet sẵn có trên website vẫn dùng API key và Sheet chia sẻ công khai, cấu hình trong Cài đặt. Client `google-sheets-client.ts` của luồng này được giữ nguyên. Worker có client riêng `google-service-account-client.ts`, dùng tài khoản dịch vụ được cấp Editor để ghi Sheet. Không cần thay key hoặc cấu hình nhập Sheet trên website để chạy worker.

Worker ghi ba cột giá, đã bán và tồn công bố vào Sheet; không tự ghi MongoDB hoặc bật scheduler nhập liệu của API. Việc đưa số liệu mới từ Sheet lên website tuân theo lịch đồng bộ đã cấu hình trên website.

## Cài worker Linux

Host cần Docker Engine, systemd, Bash và `flock`. Runtime Node 24 nằm trong image, không cài Node/pnpm lên Ubuntu host. Dùng artifact đã ghép từ production và giữ tag image phiên bản trước để rollback.

Chuẩn bị các file sau bằng kênh truyền riêng có xác thực:

| File/thư mục | Quyền trên host |
| --- | --- |
| `/opt/under30ss-affiliate/` | `root:root`, mode `700`. |
| `worker.env` | `root:root`, mode `600`. |
| `service-account.json` | UID/GID `1000:1000`, mode `400`; mount chỉ đọc. |
| `reports/` | UID/GID `1000:1000`, mode `700`; lưu bền vững trên host. |
| `image`, `run-affiliate-metrics.sh` | Quản trị viên host quản lý; runner không nhận image từ nội dung Sheet. |

`worker.env` chỉ cần cấu hình worker, không sao chép `.env.prod`:

```dotenv
GOOGLE_SHEETS_SPREADSHEET_ID=1qU4_7RxOksQ9hmcR1pMUZhPiDPNgTsyW-mi6tXni9TM
AFFILIATE_AI_PROVIDER=openrouter
AFFILIATE_AI_MODEL=deepseek/deepseek-v3.2
AFFILIATE_AI_API_KEY=
```

Điền key qua trình soạn thảo riêng trên server. Nếu không bật AI, bỏ cả model và key. Runner tự đặt đường dẫn JSON trong container là `/run/secrets/google.json`, và thư mục báo cáo là `/reports`; không dùng đường dẫn Windows trong cấu hình server. Không đưa JSON hoặc key vào source archive, image, log hoặc commit.

Từ thư mục source artifact đã được kiểm tra trên server, cài runner và unit:

```bash
sudo install -d -o root -g root -m 700 /opt/under30ss-affiliate
sudo install -d -o 1000 -g 1000 -m 700 /opt/under30ss-affiliate/reports
sudo install -m 700 scripts/ops/run-affiliate-metrics.sh /opt/under30ss-affiliate/run-affiliate-metrics.sh
sudo install -m 644 infra/systemd/under30ss-affiliate.service /etc/systemd/system/under30ss-affiliate.service
sudo install -m 644 infra/systemd/under30ss-affiliate.timer /etc/systemd/system/under30ss-affiliate.timer
printf '%s\n' 'under30ss-api:affiliate-261210' | sudo tee /opt/under30ss-affiliate/image >/dev/null
sudo systemctl daemon-reload
```

Trước khi chạy, kiểm tra `worker.env` và JSON đã được chuyển đúng quyền, image đã có trên host. Không in nội dung secret ra terminal để kiểm tra.

## Chạy thử và bật lịch

```bash
# Không ghi Sheet; kiểm tra báo cáo được lưu trên host
sudo /opt/under30ss-affiliate/run-affiliate-metrics.sh

# Một lượt có ghi, đọc lại số gốc và danh tính dòng
sudo systemctl start under30ss-affiliate.service
sudo systemctl show under30ss-affiliate.service -p Result -p ExecMainStatus
sudo journalctl -u under30ss-affiliate.service -n 60 --no-pager
```

Runner dùng `flock` theo thư mục host và tên container riêng `under30ss-affiliate-run`, dọn container khi kết thúc hoặc bị ngắt. Container chạy UID 1000, filesystem chỉ đọc, `cap-drop ALL`, `no-new-privileges`, 384 MB RAM, 1 CPU và tối đa 128 tiến trình; `/tmp` là tmpfs 64 MB, không publish cổng. Runner host do systemd khởi chạy để dùng Docker; tiến trình Node trong container không chạy root.

CLI trả `0` khi mọi dòng hợp lệ, `2` nếu có dòng lỗi/xung đột nhưng vẫn xử lý dòng hợp lệ, `1` khi lỗi nghiêm trọng. Service có `SuccessExitStatus=2`, nên `Result=success` với `ExecMainStatus=2` có thể là lượt cập nhật một phần. Xem `report.json` để biết dòng nào bị bỏ qua; Routine hiện chưa được hỗ trợ. AI lỗi riêng không làm mất số liệu đã trích xuất.

Lịch Windows **Under30ss Affiliate Sheet Metrics** đã tắt sau khi lượt ghi trên VPS được xác minh và timer server được bật; không có lượt chạy chồng nhau trong lần chuyển này. Khóa host không điều phối giữa hai máy; giữ nguyên nguyên tắc chỉ có một lịch ghi khi chuyển máy chạy. Khi cài lại, chỉ bật timer sau khi lượt ghi trên VPS được xác minh:

```bash
sudo systemctl enable --now under30ss-affiliate.timer
sudo systemctl list-timers --all under30ss-affiliate.timer
sudo systemctl is-enabled under30ss-affiliate.timer
```

Timer chạy mỗi giờ theo múi giờ systemd của host, có trễ ngẫu nhiên tối đa 120 giây và `Persistent=true`. Lượt service có thời hạn 20 phút. Tắt timer ngăn các lượt tương lai; muốn dừng cả lượt hiện tại, dừng thêm service.

```bash
sudo systemctl disable --now under30ss-affiliate.timer
sudo systemctl stop under30ss-affiliate.service
```

## Kiểm tra website và DNS

Sau khi thay image API/web, dùng wrapper compose production đã có trên server để kiểm tra container, API health nội bộ, trang chủ, trang đăng nhập admin và một ảnh thật:

```bash
/opt/under30ss-deploy/compose.sh ps
/opt/under30ss-deploy/compose.sh logs --tail 60 api web
```

Đợt 10/12/2026 xác nhận API health nội bộ trả `200`; `/`, `/admin/login`, `/api/public/settings` và `/media/public/model/seed/65b22f8fe07646ffc2d89266.webp` đều trả `200`. Kiểm từ Windows bên ngoài bằng `curl --resolve` cũng đạt, gồm xác minh chứng chỉ TLS (`ssl_verify_result=0`). Các kiểm tra này không phải đăng nhập admin hoặc thử toàn bộ giao diện. Mongo, kho ảnh và Caddy không bị recreate; `.env.prod`, volume và cấu hình domain được giữ nguyên.

Hai bước DNS và website cần được kiểm riêng:

```bash
dig @1.1.1.1 under30ss.com A
dig @8.8.8.8 under30ss.com A

# Thay placeholder bằng IP server đã xác minh riêng; giữ domain cho Host và SNI
curl --resolve 'under30ss.com:443:<server-ip>' -I https://under30ss.com/
```

HTTP 200 khi dùng `--resolve` chứng minh đường phục vụ trực tiếp của VPS, không chứng minh DNS công khai đã hoạt động. Với trạng thái `clientHold` đã ghi nhận, chủ domain cần kiểm tra yêu cầu xác thực và liên hệ nhà đăng ký Tenten để xử lý hold. Sau khi gỡ, kiểm tra nameserver, zone, bản ghi A/AAAA và truy cập HTTPS công khai. Không khẳng định chỉ thêm bản ghi A sẽ xử lý được hold. Giữ `under30ss.com` theo lựa chọn của chủ site.

## Giới hạn OpenRouter tại thời điểm triển khai

Ngày 10/12/2026, endpoint xác thực OpenRouter trả `200`, nhưng completions trả `403`: ngân sách workspace **2 USD/ngày** đã dùng **2,04 USD**. Nhà cung cấp báo reset lúc **00:00 UTC ngày 11/12/2026** (**07:00 giờ Bangkok**). Chưa có bằng chứng quota đã phục hồi; kiểm tra lại sau thời điểm đó hoặc điều chỉnh ngân sách trên OpenRouter.

Worker vẫn lấy, kiểm tra và ghi số liệu nguồn khi AI bị giới hạn. Cảnh báo AI nằm trong báo cáo; không dùng kết quả AI thay thế giá, đã bán hoặc tồn kho chưa đọc được.

## Cập nhật và rollback

Trước thay API/web, tạo backup Mongo/bucket và ghi lại image ID/tag đang chạy cùng cấu hình compose. Đợt này đã giữ backup `/var/backups/under30ss/20261210-132935` và hai tag `under30ss-api:rollback-261210`, `under30ss-web:rollback-261210`. Chỉ recreate các container ứng dụng bằng cấu hình production hiện có, sau đó kiểm tra runtime. Nếu không đạt, khôi phục image ứng dụng đã lưu; không phục hồi DB hoặc xóa volume để rollback một thay đổi image.

Worker dùng tag trong `/opt/under30ss-affiliate/image`. Để đổi phiên bản, dừng timer/service, sửa file này thành tag `under30ss-api:<phiên-bản-đã-kiểm-tra>`, chạy dry-run, rồi một lượt service có ghi và bật lại timer sau khi xác minh. Cập nhật con trỏ worker không thay image của website.

Báo cáo trước ghi và danh sách ô dự định ghi nằm trong `before.json` và `writes.json`. Nếu kết quả dữ liệu sai, dừng lịch và so sánh từng ô với giá trị hiện tại trước khi phục hồi; không chép đè toàn bộ snapshot lên chỉnh sửa mới. Tồn kho là số SKU do sàn công bố, không phải xác nhận kho vật lý. Báo cáo trên host không tự dọn theo tuổi.

## Bằng chứng nghiệm thu

- API/web phiên bản `affiliate-261210`: healthy; health nội bộ và các URL nêu trên trả `200`, TLS xác minh thành công khi kiểm trực tiếp Host/SNI từ ngoài VPS.
- `.env.prod` giữ checksum; Mongo/RustFS/Caddy giữ container ID; backup và tag rollback đã có trước cập nhật.
- Dry-run VPS: 21 sản phẩm TikTok hợp lệ, 1 nguồn Routine chưa hỗ trợ.
- Apply lúc `2026-12-10T06:48:38Z`: 5 dòng cập nhật, 16 dòng đã khớp, 1 nguồn bỏ qua, ghi 7 ô. Đối chiếu toàn bộ lưới: đúng 7 thay đổi, giữ 35 ô công thức, không thay đổi ngoài phạm vi hoặc số liệu không khớp.
- Timer enabled/active, hourly, persistent, trễ tối đa 120 giây; lượt kế tiếp tại lần kiểm tra là `2026-12-10 14:00:52 +07`. Tác vụ Windows đã Disabled.
- Còn giới hạn bên ngoài: domain `clientHold`/NXDOMAIN và OpenRouter hết ngân sách ngày. Không ghi nhận hai vấn đề này đã được khắc phục.
