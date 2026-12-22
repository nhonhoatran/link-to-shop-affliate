# Tự động đồng bộ Google Sheet và cảnh báo: kiến trúc

Tài liệu kỹ thuật cho luồng lập lịch, lease, mô hình dữ liệu, route admin và quyền sở hữu trường. Quy tắc nhập liệu cho đội Sheet nằm ở [quy tắc nhập liệu](./google-sheet-data-rules.md). Cách vận hành nằm ở [SOP](./sop-ops-workflow.md#đồng-bộ-trực-tiếp-từ-google-sheet) và [triển khai](./deployment-guide.md#đồng-bộ-google-sheet).

Cập nhật: 2026-12-05. Đã có trên nhánh `feat/sheet-auto-sync`. Chưa bật trên server.

## Contents

- [Tổng quan](#tổng-quan)
- [Scheduler và lease](#scheduler-và-lease)
- [Lượt đồng bộ Sheet](#lượt-đồng-bộ-sheet)
- [Job báo cáo ngày](#job-báo-cáo-ngày)
- [Dừng và khởi động lại](#dừng-và-khởi-động-lại)
- [Mô hình dữ liệu](#mô-hình-dữ-liệu)
- [Route admin](#route-admin)
- [Quyền sở hữu trường](#quyền-sở-hữu-trường)
- [Kiểm link và ảnh](#kiểm-link-và-ảnh)
- [Quota Google Sheets API](#quota-google-sheets-api)

## Tổng quan

- Scheduler chạy trong tiến trình `api`, không cần cron. Mỗi **60 giây** (`TICK_INTERVAL_MS`, `apps/api/src/services/automation/sheet-automation-scheduler.ts`) hệ thống đọc lại Cài đặt, nên đổi chu kỳ hoặc giờ báo cáo có hiệu lực ngay, không cần khởi động lại.
- Một lease Mongo duy nhất (`job_leases`, tên `sheet-automation`, TTL **10 phút**) bảo vệ cả đồng bộ Sheet và job báo cáo ngày. Hai việc không bao giờ chạy song song.
- Lượt chạy tay từ trang cảnh báo cũng lấy đúng lease này. Lease đang bận thì trả 409.
- Hệ thống có ba đường ghi: lượt tự động, lượt chạy tay, và các route nhập tay cũ (không đi qua lease).

## Scheduler và lease

Thứ tự khi server khởi động (`apps/api/src/server.ts`):

1. `startSheetAutomation(ctx, [createDailyJob(ctx.env)])` đặt timer 60 giây (`unref`), xoá cờ dừng, và đánh dấu `failed` các lượt `running` đã quá TTL.
2. Mỗi tick chạy `runAutomationTick`:

| Bước | Việc làm |
|------|----------|
| 1 | Đọc `settings.sheetSync` và `settings.googleSheet` |
| 2 | Tính việc đến hạn: đồng bộ đến hạn khi `autoSyncEnabled` bật **và** lượt `apply` gần nhất đã cách đủ `syncIntervalMinutes`. Lượt chạy thử không tính. Job ngày đến hạn khi `isDue` đúng |
| 3 | Không việc nào đến hạn: trả `disabled` (cả hai công tắc tắt) hoặc `not-due` |
| 4 | Lấy lease `sheet-automation`. Không lấy được thì trả `busy` |
| 5 | Dưới lease: đánh dấu run mồ côi, tính lại việc đến hạn (tiến trình khác có thể đã làm), rồi chạy |
| 6 | Chạy đồng bộ Sheet (nếu đến hạn), rồi chạy các job đến hạn. Lỗi một bước không dừng bước khác |

- Mỗi bước gọi `renew()` để gia hạn lease. Khi mất lease (`LeaseLostError`) hoặc server đang dừng (`ServerStoppingError`), lượt dừng ở bước kế, ghi `failed`, và không mở hay đóng cảnh báo.
- Cờ trong tiến trình (`ticking`) chặn tick chồng nhau. Lease chặn tiến trình khác.
- Kết quả tick: `ran`, `busy`, `not-due`, `disabled`.

Hook cho job khác: `AutomationJob { name, isDue(settings, now), run(ctx, renew) }`.

## Lượt đồng bộ Sheet

`runSheetSync` (`apps/api/src/services/sheet-sync/sheet-sync-run-service.ts`) chạy các bước theo thứ tự:

| Bước | Tab đọc | Ghi gì |
|------|---------|--------|
| `product` (`sheet-sync-product-step.ts`) | 0. product | SP (tạo hoặc cập nhật theo mã) |
| `outfit` (`sheet-sync-outfit-step.ts`) | 1. outfit, 2. outfit_product | Outfit và món. Ảnh mẫu, ảnh món tải tuần tự |
| `collection` (`sheet-sync-collection-step.ts`) | 3. collection, 4. collection_outfit | BST và thành viên. Phụ thuộc `outfit`: nếu tab outfit không đọc được thì bước này bị bỏ qua |

- Mỗi lượt tạo **một** bản ghi `sheet_sync_runs`: thời điểm bắt đầu và kết thúc, trạng thái, số liệu theo tab, tối đa `MAX_SYNC_RUN_ISSUES` vấn đề đầu tiên, các chữ trạng thái đã gặp, và `sheetLinks` (gid của từng tab, đọc một lần bằng `readTabIds`).
- Trạng thái lượt: `ok`, `partial` (có bước lỗi hoặc có dòng bị bỏ qua), `failed`, `dry-run` (chạy thử, không ghi), `running`.
- Dòng không ghi được giữ nguyên trạng thái cũ trên web. Lỗi đọc cả tab thì không làm gì với tab đó.
- Chốt gỡ đăng dùng chung một `unpublishBudget` cho cả lượt (`maxUnpublishPerRun`). Bước nào vượt giới hạn thì không gỡ gì ở bước đó, và báo `sheet-unpublish-blocked`.
- Cảnh báo thuộc phạm vi `sheet:*` (ví dụ `sheet:outfit`, `sheet:run`). Khi một phạm vi chạy được, các cảnh báo không còn đúng trong phạm vi đó sẽ tự đóng. Phạm vi không chạy được thì không đóng cảnh báo cũ.

Chạy thử (`apply: false`) đọc Sheet và ghi bản ghi lượt, không ghi dữ liệu, không đóng mở cảnh báo, và không đẩy lịch đồng bộ lùi lại.

## Job báo cáo ngày

`createDailyJob` (`apps/api/src/services/daily/daily-job-service.ts`):

- **Đến hạn** khi `dailyReportEnabled` bật, giờ địa phương (`ADMIN_TIME_ZONE`, mặc định `Asia/Ho_Chi_Minh`) đã tới `dailyReportHour`, và chưa có báo cáo của hôm nay. Không phụ thuộc `autoSyncEnabled`.
- **Các bước**: chụp số liệu SP (`product_snapshots`) → tính chênh lệch → cảnh báo giá và tồn kho (`daily:price`, `daily:stock`) → kiểm link và ảnh (`daily:links`) → lưu `daily_reports`.
- `daily_reports` được lưu **cuối cùng**. Có báo cáo nghĩa là job đã chạy xong.
- Job bị ngắt (lease mất, server dừng): không có báo cáo, lượt sau làm lại cả ngày.
- Job chạy xong một phần (một bước lỗi): không có báo cáo, và lượt tự động không chạy lại trong ngày. Chạy tay thì được.
- Chạy lại cùng ngày thì ghi đè, không nhân đôi.
- Lượt ghi `kind: daily` có trạng thái `ok`, `partial` hoặc `failed`.

## Dừng và khởi động lại

Khi nhận `SIGTERM` hoặc `SIGINT` (`apps/api/src/server.ts`):

1. `stopSheetAutomation()` huỷ timer và đặt cờ dừng.
2. Lượt đang chạy gặp `renew()` ở bước kế tiếp thì ném `ServerStoppingError`. Lượt ghi `failed` với lý do "dừng do khởi động lại server", và nhả lease.
3. `drainActiveWork()` chờ tối đa **45 giây** (`SHUTDOWN_WAIT_MS`, `apps/api/src/services/automation/automation-lifecycle.ts`).
4. Service `api` có `stop_grace_period: 60s` trong `infra/docker-compose.prod.yml`. Vì 45 giây < 60 giây, lượt đang chạy kịp ghi trạng thái trước khi Docker dừng tiến trình.

Nếu tiến trình bị giết giữa chừng, lượt còn `running` sẽ được đánh `failed` ở lần giữ lease kế tiếp (tick hoặc chạy tay), và một lần dọn khi khởi động.

## Mô hình dữ liệu

Collection mới:

| Collection | Model (file) | Vai trò | Ghi chú |
|------------|--------------|---------|---------|
| `sheet_sync_runs` | `sheet-sync-run-model.ts` | Lịch sử lượt chạy (đồng bộ và báo cáo ngày) | Index `{kind, startedAt, _id}`, `{startedAt, _id}`, và partial `{startedAt}` khi `status: running` |
| `ops_alerts` | `ops-alert-model.ts` | Cảnh báo đang mở và đã tự hết | `fingerprint`, `severityRank` (0 nghiêm trọng, 1 cảnh báo, 2 thông tin), `searchText` (`select: false`), index `{resolvedAt, severityRank, lastSeenAt, _id}` |
| `daily_reports` | `daily-report-model.ts` | Báo cáo ngày | Một bản ghi mỗi ngày, không có retention riêng. Dọn theo `snapshotRetentionDays` |
| `product_snapshots` | `product-snapshot-model.ts` | Số liệu SP mỗi ngày | Unique `{date, code}` |
| `link_health` | `link-health-model.ts` | Số ngày lỗi liên tiếp của từng link | Đếm theo ngày lịch, chạy lại trong ngày không cộng thêm |
| `sheet_image_failures` | `sheet-image-failure-model.ts` | Ảnh tải lỗi, chờ thử lại | `_id` là SHA-256 của URL. Thử lại sau `imageRetryHours` |
| `job_leases` | `job-lease-model.ts` | Khoá lượt chạy | Một bản ghi `sheet-automation` |

Trường mới trên tài liệu có sẵn:

| Tài liệu | Trường | Nội dung |
|----------|--------|----------|
| `outfits` | `sheetSource` | `key` (`sheet:outfit:<số>`), `lastSeenAt`, `missingSince`, `modelImage` (URL nguồn và key ảnh tạo ra), `items` (mã SP, id món, URL và key ảnh món) |
| `collections` | `sheetSource` | `key` (`sheet:collection:<mã>`), `lastSeenAt`, `missingSince`, `cover`, `pagePath`, `memberOutfitIds` |
| `settings` | `sheetSync` | 20 trường, mặc định trong `packages/shared/src/sheet-sync-settings-schema.ts` |
| `settings` | `googleSheet` | Link Sheet, API key (chỉ ghi), 5 tên tab |

- Định danh đồng bộ là `sheetSource.key`, **không** dùng `importReference`. Trường này là danh tính của phiên nhập desktop, ghi đè sẽ phá đối chiếu cũ.
- SP định danh bằng `code`, như trước.

## Route admin

Mount tại `/api/admin`, sau `requireAdmin` (`apps/api/src/create-app.ts`). Đường dẫn khai báo trong `packages/shared` (`API_PATHS`).

| Phương thức, đường dẫn | Nội dung | Mã lỗi đáng chú ý |
|------------------------|----------|-------------------|
| `GET /automation/status` | Trạng thái tự động, lượt gần nhất, lượt tiếp theo, `running`, `staleSync`, `sheetLinks` | |
| `POST /automation/sync-runs` | Body `{apply: boolean}`. Trả `202 {runId}` | 409 khi lease bận, chưa cấu hình Sheet, hoặc server đang dừng |
| `POST /automation/daily-runs` | Không có body. Trả `202 {runId}` | 409 như trên |
| `GET /automation/sync-runs` | Danh sách lượt, lọc `kind`, phân trang `page`, `size` | |
| `GET /automation/sync-runs/:id` | Chi tiết lượt, lọc `tab`, `severity` | |
| `GET /alerts` | Danh sách cảnh báo: `group`, `severity`, `state`, `q`, `page`, `size` | |
| `GET /alerts/counts` | Số cảnh báo đang mở theo mức và nhóm | |
| `GET /daily-reports` | Bảng báo cáo ngày: `date`, `sort`, `page`, `size` | |

Route nhập tay vẫn còn, không đổi:

| Đường dẫn | Dùng để |
|-----------|---------|
| `/sheet-import/products/{preview,apply}`, `/sheet-import/mapping/{preview,apply}` | Dán TSV |
| `/sheet-import/google/…` | Nút "Lấy từ Google Sheet" trên trang nhập |

Cảnh báo có `href` (trang sửa SP, outfit hoặc BST) và `sheetRowHref` (mở đúng tab và dòng Sheet). Mọi link đi qua `isSafeHref`.

## Quyền sở hữu trường

Sheet ghi đè các trường nó có ở mỗi lượt. Trường không có trong Sheet giữ nguyên.

| Đối tượng | Sheet sở hữu | Giữ nguyên |
|-----------|--------------|------------|
| SP | Các trường có cột trong tab 0 (tên, link, ảnh, giá, đã bán, tồn kho, biến thể, hoa hồng, ghi chú, flash sale) | Các trường không có trong Sheet |
| Outfit | Tên, trạng thái (đăng hoặc nháp), ảnh mẫu, món do sync tạo (tên, biến thể, bên, thứ tự, điểm neo X/Y, ẩn/hiện, giá, flash sale, link) | `slug` (đặt lúc tạo), `seoDescription`, `featured`, `showArrows`, món thêm tay, ảnh thay tay, trường ops (SOP) |
| BST | Tên, mô tả, trạng thái (khi `publishCollectionsOnSync` bật, mặc định: đăng ngay khi có ảnh bìa và một outfit đã đăng, không xét cột Trạng thái; khi tắt: theo `publishStatusWords`), ảnh bìa (khi bìa là do sync chọn), thành viên do sync gắn | `slug` (đặt lúc tạo, không đổi theo Sheet), bìa chọn tay, outfit gắn tay trước khi Sheet liệt kê |
| Cảnh báo, báo cáo, lịch sử | Chỉ hệ thống ghi | |

Ghi chú:

- Ảnh chỉ được tải lại khi URL nguồn đổi **và** key ảnh hiện tại vẫn là key do sync tạo. Ảnh do người thay tay không bị ghi đè.
- Không thay đổi thì không ghi. `updatedAt` (thứ tự feed) không nhảy. Ghi sổ sách (`lastSeenAt`, `missingSince`) dùng `timestamps: false`.
- Khớp chữ trạng thái: bỏ dấu, thường hoá, gộp khoảng trắng, rồi so khớp toàn bộ.

## Kiểm link và ảnh

Chạy trong job ngày, sau khi lưu số liệu, tuần tự, có nghỉ giữa các lần (`healthCheckDelayMs`).

| Loại đích | Cảnh báo |
|-----------|----------|
| Link affiliate SP | `link-affiliate-dead` |
| Ảnh mẫu (Drive) của outfit | `link-source-image-dead` |
| Ảnh SP ở nguồn | `link-product-image-dead` |

- Chỉ `https` là đích kiểm. Địa chỉ nội bộ bị chặn. Dùng `guarded-https.ts` chung với phần tải ảnh.
- Chỉ **404**, **410** hoặc tên miền không tồn tại (`ENOTFOUND`) được tính là lỗi. Mọi trường hợp khác (403, 429, 5xx, timeout, reset kết nối, quá số lần chuyển hướng, ảnh trả về HTML) được ghi là `unverified` và không đếm vào số ngày lỗi.
- Một link chết khi số ngày lỗi liên tiếp đạt `deadAfterFailedDays` (mặc định 2).
- Nút kiểm link tay ở trang ops giữ quy tắc cũ.

## Quota Google Sheets API

| Đại lượng | Giá trị |
|-----------|---------|
| Request mỗi lượt đồng bộ | 11: 1 metadata (`readTabIds`) và 2 `values.get` cho mỗi trong 5 tab (`FORMATTED_VALUE` và `FORMULA`) |
| Lượt mỗi ngày ở chu kỳ 30 phút | 48, tương đương khoảng 528 request mỗi ngày |
| Giới hạn đọc | 60 request mỗi phút cho mỗi người dùng trong một project, và 300 mỗi phút cho cả project (theo [tài liệu Google Sheets API](https://developers.google.com/workspace/sheets/api/limits), kiểm ngày 2026-12-05). Tài liệu này không đặt giới hạn theo ngày cho REST |
| Mức dùng | Một lượt gửi 11 request trong vài giây, không chạm giới hạn phút |

Chu kỳ tối thiểu là 5 phút (`syncIntervalMinutes`). Nếu tăng số tab hoặc đổi cách đọc, cần tính lại số request.

## Liên quan

- [Quy tắc nhập liệu Google Sheet](./google-sheet-data-rules.md): cho đội nhập liệu.
- [Kiến trúc hệ thống](./system-architecture.md#đồng-bộ-google-sheet)
- [SOP vận hành](./sop-ops-workflow.md#đồng-bộ-trực-tiếp-từ-google-sheet)
- [Triển khai](./deployment-guide.md#đồng-bộ-google-sheet)
