# Đồng bộ giá, đã bán và tồn kho từ affiliate

Công cụ đọc **tab đầu tiên theo thứ tự trong Google Sheet**, lấy URL ở `Link affiliate`, rồi cập nhật `Giá (đ)`, `Đã bán`, `Tồn kho`. Hiện hỗ trợ link sản phẩm TikTok và link rút gọn TikTok. Giá trị thiếu hoặc nguồn chưa hỗ trợ được bỏ qua và ghi lý do trong báo cáo.

## Cấu hình Google Editor

1. Bật Google Sheets API trong project của tài khoản dịch vụ.
2. Mở **Share / Chia sẻ** trên Sheet, thêm `client_email` trong file JSON với quyền **Editor / Người chỉnh sửa**. Tài khoản hiện dùng: `affiliate-sheet-sync@gen-lang-client-0146646027.iam.gserviceaccount.com`.
3. Đặt cấu hình vào `apps/api/.env` trên máy chạy công cụ:

```dotenv
GOOGLE_SHEETS_SPREADSHEET_ID=1qU4_7RxOksQ9hmcR1pMUZhPiDPNgTsyW-mi6tXni9TM
GOOGLE_SERVICE_ACCOUNT_JSON_PATH=C:/Users/Midomax/Desktop/gen-lang-client-0146646027-cf3e7e9e6d8e.json.txt
```

File có đuôi `.json.txt` dùng được nếu nội dung là JSON tài khoản dịch vụ hợp lệ. Giữ file gốc ở đường dẫn đã cấu hình; không cần chép private key vào mã nguồn. `.env` và thư mục báo cáo đã được Git bỏ qua.

Thay cho đường dẫn JSON, có thể đặt đồng thời `GOOGLE_SERVICE_ACCOUNT_EMAIL` và `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` cùng ID Sheet. CLI này không cần MongoDB hoặc S3. Biến môi trường của tiến trình có ưu tiên hơn `.env`.

Tab đầu tiên cần có đúng một cột cho mỗi tiêu đề: `Mã SP`, `Link affiliate`, `Giá (đ)`, `Đã bán`, `Tồn kho`. Dòng 1 là tiêu đề. Cột có thể đổi vị trí trước khi chạy; công cụ dò theo tên cột. Vùng đọc tối đa 5.000 hàng, 60 cột. `GOOGLE_SHEETS_PRODUCT_RANGE` của lệnh import cũ không quyết định tab cho công cụ này.

## Cấu hình OpenRouter hoặc DeepSeek

AI là tùy chọn, dùng để chuẩn hóa tiêu đề và ghi chú trong **báo cáo**. Ba số liệu ghi vào Sheet luôn lấy từ dữ liệu sản phẩm đã kiểm tra. Tiêu đề và ghi chú do AI tạo không ghi đè lên Sheet.

Ví dụ cấu hình đã thử thành công trong `apps/api/.env`:

```dotenv
AFFILIATE_AI_PROVIDER=openrouter
AFFILIATE_AI_MODEL=deepseek/deepseek-v3.2
AFFILIATE_AI_API_KEY=
AFFILIATE_AI_BASE_URL=
```

Điền key của chính nhà cung cấp đã chọn. Với DeepSeek trực tiếp, đổi provider thành `deepseek`, đặt key DeepSeek và model được tài khoản đó hỗ trợ. Để `AFFILIATE_AI_BASE_URL` trống; chỉ endpoint chính thức của OpenRouter hoặc DeepSeek được chấp nhận. Muốn tắt AI, bỏ cả `AFFILIATE_AI_API_KEY` và `AFFILIATE_AI_MODEL`.

AI lỗi hoặc trả sai cấu trúc vẫn giữ số liệu trích xuất trực tiếp. `ai.verified: true` trong báo cáo chỉ xác nhận phản hồi đúng cấu trúc, không xác nhận tồn kho vật lý của shop. Các lần chạy có bật AI sử dụng quota của key đã cấu hình.

Kiểm tra trên VPS ngày **10/12/2026**: OpenRouter xác thực key thành công (`200`), nhưng yêu cầu tạo phản hồi trả `403` do ngân sách workspace **2 USD/ngày** đã dùng **2,04 USD**. Thời điểm reset được nhà cung cấp báo là `2026-12-11T00:00:00Z` (**07:00 ngày 11/12 giờ Bangkok**). Chưa xác nhận quota đã phục hồi; cần thử lại sau reset hoặc điều chỉnh ngân sách trong OpenRouter. Việc lấy số liệu và ghi Sheet vẫn hoạt động khi AI bị giới hạn.

## Chạy thủ công

Cần Node.js, pnpm và các dependency của repo đã cài. Mở PowerShell tại thư mục repo:

```powershell
# Chạy thử: chỉ đọc và tạo báo cáo
pnpm --filter @under30ss/api sheet:sync-affiliate-metrics

# Ghi các ô số liệu hợp lệ và đọc lại để xác minh
pnpm --filter @under30ss/api sheet:sync-affiliate-metrics --apply
```

Có thể dùng runner Windows tương ứng:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\ops\sync-affiliate-metrics.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\ops\sync-affiliate-metrics.ps1 -Apply
```

Mã thoát trực tiếp của CLI: `0` hoàn tất; `2` có dòng lỗi hoặc xung đột, các dòng hợp lệ vẫn được xử lý; `1` lỗi làm dừng lần chạy. pnpm có thể trả mã `1` khi lệnh con trả `2`; kiểm tra báo cáo để phân biệt cập nhật một phần với lỗi toàn bộ.

## Chạy tự động trên VPS Linux

Worker server đã được chạy và xác minh ngày **10/12/2026**, dùng image `under30ss-api:affiliate-261210` và lệnh JavaScript đã build trong Docker; host không cần Node.js hoặc pnpm. Dữ liệu vận hành nằm ở `/opt/under30ss-affiliate`, tách khỏi `.env.prod` và dữ liệu website. Timer server đã **enabled/active**; lịch Windows đã **Disabled** để chỉ còn một lịch ghi.

Dry-run trên VPS đọc được 21 sản phẩm TikTok, bỏ qua 1 nguồn Routine. Lượt ghi lúc **13:48:38 giờ Bangkok** cập nhật 5 dòng, 16 dòng đã khớp, ghi **7 ô**. Đối chiếu toàn bộ lưới sau ghi xác nhận đúng 7 thay đổi, giữ nguyên 35 ô công thức, không có ô ngoài phạm vi thay đổi hoặc số liệu không khớp.

| Đường dẫn trên VPS | Vai trò |
| --- | --- |
| `/opt/under30ss-affiliate/image` | Tag image được runner dùng cho lần chạy tiếp theo. |
| `/opt/under30ss-affiliate/worker.env` | ID Sheet và cấu hình AI riêng của worker; chỉ tài khoản quản trị host đọc. |
| `/opt/under30ss-affiliate/service-account.json` | JSON Google được mount chỉ đọc tại `/run/secrets/google.json`. |
| `/opt/under30ss-affiliate/reports/` | Báo cáo và bản chụp được giữ trên host sau khi container kết thúc. |
| `/opt/under30ss-affiliate/run-affiliate-metrics.sh` | Runner có `flock` để ngăn hai lượt chạy chồng nhau trên VPS. |

Container chạy UID/GID `1000:1000`, filesystem chỉ đọc, bỏ Linux capabilities, giới hạn 384 MB RAM và 1 CPU; chỉ thư mục báo cáo và `/tmp` được ghi. Không mở cổng truy cập vào worker. File JSON phải đọc được bởi UID 1000; thư mục báo cáo phải ghi được bởi UID này. Secret không được đưa vào image hoặc repo.

Các lệnh vận hành sau khi cài runner và unit:

```bash
# Chạy thử: đọc Sheet và lưu báo cáo trên VPS
sudo /opt/under30ss-affiliate/run-affiliate-metrics.sh

# Chạy một lượt ghi qua service, rồi xem kết quả và log
sudo systemctl start under30ss-affiliate.service
sudo systemctl show under30ss-affiliate.service -p Result -p ExecMainStatus
sudo journalctl -u under30ss-affiliate.service -n 60 --no-pager

# Xem lịch; bật hoặc dừng lịch mỗi giờ
sudo systemctl list-timers --all under30ss-affiliate.timer
sudo systemctl enable --now under30ss-affiliate.timer
sudo systemctl disable --now under30ss-affiliate.timer
```

Unit dùng `--apply`; timer `OnCalendar=hourly`, có độ trễ ngẫu nhiên tối đa 120 giây và `Persistent=true` để chạy bù một lượt khi server hoạt động lại. Lần kiểm tra sau triển khai hiển thị lượt tiếp theo lúc **14:00:52 ngày 10/12/2026, UTC+07**. Không cần máy Windows bật. CLI trả `2` khi có dòng bị bỏ qua; service chấp nhận `2` là lượt hoàn tất, còn lý do từng dòng vẫn nằm trong báo cáo. Lỗi nghiêm trọng vẫn làm service thất bại.

Chỉ bật một lịch ghi cho cùng Sheet. Trước khi dùng lịch VPS, tắt tác vụ Windows ở mục bên dưới; khóa trên VPS không ngăn một máy Windows khác ghi cùng lúc. Worker chỉ cập nhật Sheet. Lịch nhập Sheet vào website vẫn do Cài đặt của website điều khiển và không được tự bật bởi worker.

Hướng dẫn cài đặt, kiểm tra website/DNS và rollback: [Vận hành triển khai affiliate](./deployment.md).

## Chạy tự động trên Windows

Tác vụ **Under30ss Affiliate Sheet Metrics** đã được thử chạy **mỗi giờ** và có `-Apply` trên máy Windows, sau đó chuyển sang **Disabled** khi timer VPS được bật ngày 10/12/2026. Chỉ bật lại lịch này khi đã dừng lịch VPS. Máy cần đang bật, có mạng, tài khoản Windows đã đăng nhập và truy cập được file JSON cùng repo. Tác vụ chạy ẩn; không phải dịch vụ chạy khi đã đăng xuất.

Đã thử kích hoạt trực tiếp qua Task Scheduler ngày 10/12/2026 lúc 12:12–12:13 giờ Bangkok. Tác vụ hoàn tất, trở về `Ready`, chu kỳ `PT1H`; kết quả `2` là cập nhật một phần do dòng Routine chưa hỗ trợ. Lần này có 3 dòng thay đổi, 18 dòng đã khớp, ghi 3 ô. Có 1 phản hồi AI lỗi; số liệu nguồn vẫn được ghi và xác minh bình thường.

Đăng ký lại hoặc đổi tần suất từ thư mục repo:

```powershell
# Mỗi giờ hoặc mỗi 4 giờ; lần đầu sau khi đăng ký khoảng 5 phút
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\ops\register-affiliate-metrics-task.ps1 -EveryHours 1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\ops\register-affiliate-metrics-task.ps1 -EveryHours 4

# Mỗi ngày 08:00 theo giờ trên máy Windows
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\ops\register-affiliate-metrics-task.ps1 -EveryHours 24 -DailyAt 08:00
```

Script giữ đường dẫn Node và pnpm tại thời điểm đăng ký. Nếu đổi vị trí repo hoặc công cụ, xem và gỡ tác vụ cũ trước khi đăng ký lại; script từ chối ghi đè tác vụ cùng tên có lệnh khác.

```powershell
# Xem lịch và kết quả lần chạy gần nhất
Get-ScheduledTaskInfo -TaskName 'Under30ss Affiliate Sheet Metrics'

# Tạm dừng / bật lại
Disable-ScheduledTask -TaskName 'Under30ss Affiliate Sheet Metrics'
Enable-ScheduledTask -TaskName 'Under30ss Affiliate Sheet Metrics'

# Xóa lịch tự động, giữ nguyên công cụ và báo cáo
Unregister-ScheduledTask -TaskName 'Under30ss Affiliate Sheet Metrics' -Confirm:$false
```

Task Scheduler bỏ qua lần kích hoạt mới nếu lần trước còn chạy. CLI cũng có khóa theo ID Sheet trên máy này, tự thu hồi khóa của tiến trình đã kết thúc. Không xóa khóa thủ công khi vẫn có lần đồng bộ đang chạy.

## Báo cáo và kiểm tra kết quả

Mỗi lần chạy cục bộ lưu vào `test-results/affiliate-metrics/<thời-gian-UTC>-<PID>/`. Runner Linux lưu cùng cấu trúc trong `/opt/under30ss-affiliate/reports/` trên host. Console in đường dẫn trong container là `/reports/...`; đối chiếu với thư mục host này. Có thể đổi thư mục gốc của CLI bằng `AFFILIATE_METRICS_REPORT_DIR`. Báo cáo không tự xóa theo tuổi; quản trị viên theo dõi dung lượng và giữ các bản cần đối chiếu.

| File | Nội dung |
| --- | --- |
| `before.json` | Bản chụp tab trước khi cập nhật, gồm giá trị gốc và công thức. |
| `writes.json` | Danh sách ô và số định ghi, lưu trước khi gửi lệnh ghi. Chỉ có khi phát sinh ghi. |
| `report.json` | Kết quả từng dòng, số đã lấy, nguồn, cảnh báo, từng SKU và phản hồi AI nếu bật. |
| `failure.json` | Lý do dừng khi gặp lỗi nghiêm trọng sau khi bắt đầu tạo báo cáo. |

Trong `report.json`, xem `rows[].metrics.skus[]` để đối chiếu size/màu, giá và tồn từng SKU. `metrics.stock` là tổng ghi vào cột `Tồn kho`. Dòng `error` hoặc `conflict` có lý do trong `messages`; dòng không có link không được đưa vào danh sách quét. Dry-run dùng trạng thái `ready` hoặc `partial` cho dữ liệu đã lấy, trong đó `partial` có thể là cảnh báo về khoảng giá SKU.

Trước khi ghi, công cụ kiểm tra lại tab, tiêu đề, mã SP, link và giá trị cũ. Nếu ô đích có công thức hoặc đã bị sửa trong lúc quét, bỏ qua cả dòng. Sau khi ghi, đọc lại số gốc và danh tính dòng. Công cụ chỉ thay đổi ba cột số liệu; giữ công thức, định dạng, hoa hồng và ghi chú hiện có. Đây là kiểm tra trước/sau ghi, không khóa chỉnh sửa của người dùng trên Google Sheets; nên tránh sửa hoặc sắp xếp tab trong lúc đồng bộ.

Nếu lỗi mạng xảy ra sau yêu cầu ghi, một số ô có thể đã cập nhật. Đối chiếu `before.json`, `writes.json` và Sheet trước khi quyết định phục hồi; không chép đè toàn bộ bản chụp lên các chỉnh sửa mới của người dùng.

## Quy tắc dữ liệu

- **Giá:** giá VND thấp nhất trong toàn bộ SKU hợp lệ, có thể gồm SKU hết hàng. Báo cáo giữ giá cao nhất và giá từng SKU. Không tính voucher cá nhân, phí vận chuyển hay giá cuối ở bước thanh toán.
- **Đã bán:** số nguyên trong dữ liệu sản phẩm. Không đổi số rút gọn như `1,2K` thành số lượng chính xác.
- **Tồn kho:** cộng tồn từ danh sách đầy đủ các tổ hợp size/màu, mỗi SKU duy nhất một lần. Giá trị `0` hợp lệ; thiếu dữ liệu không được đổi thành `0`.
- **Xác thực nguồn:** URL cuối phải là TikTok HTTPS, `product_id` khớp, trạng thái sản phẩm hợp lệ, SKU đủ tổ hợp, không trùng mâu thuẫn, số nguyên không âm và giá đúng VND. Không đủ điều kiện thì bỏ qua cả dòng.
- **Giới hạn:** đây là số tồn **do TikTok công bố tại thời điểm quét**, không phải xác nhận tồn kho vật lý của shop. Shop có thể công bố lượng tồn rất lớn; muốn xác nhận kho thực tế cần nguồn được shop cấp quyền. Cấu trúc trang thay đổi hoặc truy cập bị chặn cũng có thể làm một dòng không đọc được.

## Kết quả chạy thực tế ngày 10/12/2026

Lần ghi lúc khoảng **12:09 giờ Bangkok** trên tab `0. product`: có 23 dòng sản phẩm, 22 dòng có link. Đọc được 21 sản phẩm TikTok; cập nhật 20 dòng và giữ 1 dòng đã khớp, tổng cộng **48 ô số liệu**. P15 chưa có link; P23 là nguồn Routine chưa hỗ trợ. Cả 21 phản hồi OpenRouter/DeepSeek đều đúng cấu trúc.

Đối chiếu độc lập sau ghi xác nhận đúng 48 ô thay đổi, không có ô ngoài phạm vi bị sửa và giữ nguyên 35 ô công thức. Lần đối chiếu này lưu thêm `after.json` và `verification.json`; hai file này không phải đầu ra mặc định của các lần chạy định kỳ.

Ví dụ P01 có giá `370.000`, đã bán `2.312`, tồn công bố `2.097.685` tại thời điểm đó. Con số tồn lớn này cần được hiểu theo giới hạn nguồn phía trên, không dùng như cam kết kho thực tế.

## Tham chiếu

- CLI: [sync-affiliate-metrics.ts](../apps/api/src/scripts/sync-affiliate-metrics.ts).
- Lịch Windows: [register-affiliate-metrics-task.ps1](../scripts/ops/register-affiliate-metrics-task.ps1).
- Định dạng AI: [OpenRouter structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs), [DeepSeek JSON Output](https://api-docs.deepseek.com/guides/json_mode).
