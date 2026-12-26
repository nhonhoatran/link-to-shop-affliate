# Hỗ trợ SOP vận hành

Tài liệu chi tiết cho phần vận hành theo SOP: số outfit và link `/<số>`, thẻ món (mã SP, biến thể, giá), tiến độ 8 mốc, danh mục sản phẩm, nhập từ Google Sheet, tải ảnh từ link và xuất PNG 1080×1920. Tổng quan kiến trúc, bảng route và mô hình dữ liệu nằm ở [Kiến trúc](./system-architecture.md#hỗ-trợ-sop-vận-hành).

Plan: `plans/261130-0921-sop-ops-workflow-support/`. Trạng thái: tất cả phase (01–08) đã xong (2026-11-30), gồm rà soát độc lập, kiểm tra giao diện, e2e 136/136 và PNG thật đã kiểm.

Liên quan: [Kiến trúc](./system-architecture.md) · [Lịch sử thay đổi](./project-changelog.md) · [Roadmap](./development-roadmap.md) · [Triển khai](./deployment-guide.md)

## Contents
- [Luồng SOP](#luồng-sop)
- [Số outfit và link /<số>](#số-outfit-và-link-số)
- [Thẻ món](#thẻ-món)
- [Tiến độ 8 mốc](#tiến-độ-8-mốc)
- [Prompt ảnh và checklist duyệt ảnh](#prompt-ảnh-và-checklist-duyệt-ảnh)
- [Danh mục sản phẩm](#danh-mục-sản-phẩm)
- [Nhập từ Google Sheet](#nhập-từ-google-sheet)
- [Lưu ảnh sản phẩm lên Google Drive](#lưu-ảnh-sản-phẩm-lên-google-drive)
- [Tải ảnh từ link](#tải-ảnh-từ-link)
- [Xuất PNG](#xuất-png)
- [Kiểm tra đích đến](#kiểm-tra-đích-đến)
- [Tự kiểm và thao tác hỗ trợ](#tự-kiểm-và-thao-tác-hỗ-trợ)
- [Việc không tự động hoá](#việc-không-tự-động-hoá)
- [Kiểm thử đã báo cáo](#kiểm-thử-đã-báo-cáo)
- [Giới hạn đã biết](#giới-hạn-đã-biết)

## Luồng SOP

TikTok → comment ghim `under30ss.vn/<số outfit>` → thẻ sản phẩm → trang bán. Trên admin, mỗi outfit đi qua: số outfit → thẻ món (mã SP, giá) → tiến độ 8 mốc → xuất PNG → đăng → xem số liệu.

## Số outfit và link /<số>

| Quy tắc | Nội dung | Nơi kiểm |
|---------|----------|----------|
| Trường `number` | Số nguyên 1–999999, tuỳ chọn, duy nhất. Index unique partial (chỉ outfit có số) | `apps/api/src/models/outfit-model.ts`, `outfitNumberSchema` trong `packages/shared/src/outfit-schemas.ts` |
| Ghi | `PUT` với `number: null` xoá số. Thiếu field thì giữ số đã lưu | `apps/api/src/services/outfit-service.ts` |
| Trùng | 409 `CONFLICT`, `fields.number` = "Mã outfit #n đã dùng cho outfit khác" (tạo và sửa) | như trên |
| API public | `GET /api/public/outfits/number/:number`. Chỉ outfit `published`. Sai dạng (`^[1-9]\d{0,5}$`, ví dụ `015`), draft hoặc không tồn tại đều 404 | `apps/api/src/routes/public-outfit-routes.ts` |
| Web | `/<số>` (`apps/web/src/app/(public)/[number]/page.tsx`) render cùng trang với `/look/<slug>`, không redirect. Canonical là `/look/<slug>`. Sai dạng hoặc API 404 thì `notFound()` | `apps/web/src/components/public/look-page-body.tsx` |
| Editor | Ô "Mã outfit" (hiện dạng `#n`). Ô trống khi đã có số đã lưu thì gửi `number: null`. Link `SITE_URL/<số>` và nút "Sao chép link" chỉ hiện theo số đã lưu; trang vận hành dùng cùng component | `apps/web/src/components/admin/outfit-short-link.tsx` |
| Danh sách admin | `q` nhận `15` hoặc `#15` (tìm cả theo số). Lọc `stage` | `outfit-service.ts` |
| Revalidate | Đổi số làm mới `/<số mới>` và `/<số cũ>` | [Kiến trúc, revalidate](./system-architecture.md#luồng-revalidate-api--web) |

## Thẻ món

Các trường dưới đây là dữ liệu vận hành, nằm trong `items[]` của outfit:

| Trường | Kiểu và ràng buộc | Khách thấy |
|--------|-------------------|------------|
| `productCode` | Mã SP, tự viết hoa, `^[A-Z0-9][A-Z0-9._-]{0,31}$` | Không |
| `variant` | Chuỗi tối đa 80 ký tự | Không |
| `price` | Số nguyên VND, 1 đến 1.000.000.000 | Có. Hiện trên thẻ và dòng sheet "Mua đồ" dạng `289.000đ`. Không có giá thì không hiện dòng giá |
| `isFlashSale` | boolean | Không. Chỉ dùng trong editor và cảnh báo xuất PNG |
| `hidden` | boolean | Món ẩn không đi ra public và không vẽ lên PNG. Món ẩn không cần `anchor` khi đăng |
| `promptHint` | Chuỗi tối đa 200 ký tự | Không. Dùng cho prompt ảnh của admin |

Quy tắc:
- DTO public (`packages/shared/src/public-outfit-dto.ts`) chọn từng trường, không spread. Trường vận hành duy nhất đi ra ngoài là `price`. Món `hidden` và món không có `anchor` bị loại.
- Món không ẩn của outfit `published` vẫn phải có `anchor`, như trước.
- Thẻ có ảnh nền trắng (token `--lookbook-card-image-bg`). Món không có giá không làm đổi bố cục thẻ.
- Editor có nút "Điền từ danh mục" (tra theo mã SP, điền link, giá, flash sale, và tên khi tên còn trống hoặc là "Món N"). Giá và flash sale theo cùng quy tắc `catalogueItemFields` như lan dữ liệu, nên SP không có giá thì giá món bị xoá.
- Ô giá trong editor và form SP chỉ nhận số nguyên VND, có nhóm nghìn: `289.000`, `289,000`, `289000`. Số lẻ như `289.5` bị từ chối (`apps/web/src/lib/parse-whole-vnd-text.ts`). Hoa hồng vẫn nhận số thập phân.
- Tên hiển thị trên giao diện: "Mã outfit" (số outfit), "Giá flash sale", và nhãn trạng thái "Đã đăng TikTok" (mốc 7) và "Đã xem số liệu" (mốc 8). Nút "Dùng ảnh shop" chỉ hiện sau khi tra cứu có `imageUrl`. Cảnh báo "quá 3 thẻ mỗi bên" chỉ là cảnh báo, không chặn đăng.

## Tiến độ 8 mốc

Định nghĩa trong `packages/shared/src/outfit-ops-contract.ts` (`OPS_STEP_KEYS`), nhãn hiển thị trong `apps/web/src/components/admin/ops/ops-copy.ts`.

| # | Key | Nhãn hiển thị |
|---|-----|---------------|
| 1 | `productsChecked` | Bước 1 · Nhập và kiểm tra sản phẩm |
| 2 | `outfitApproved` | Duyệt 1 · Chốt outfit |
| 3 | `imagesApproved` | Duyệt 2 · Duyệt ảnh |
| 4 | `lookbookChecked` | Bước 4 · Dựng và kiểm tra lookbook |
| 5 | `contentApproved` | Duyệt 3 · Duyệt bộ nội dung |
| 6 | `urlVerified` | Bước 5 · Đã kiểm URL thật |
| 7 | `posted` | Bước 5 · Đã đăng TikTok |
| 8 | `metricsReviewed` | Bước 6 · Xác nhận sau khi đăng |

### Quy tắc nghiệp vụ

- Tuần tự: chỉ tick được mốc khi mọi mốc trước đã có dấu thời gian.
- Bỏ tick một mốc sẽ xoá mốc đó và mọi mốc sau. Hộp thoại liệt kê các mốc sẽ bị xoá.
- Cổng (gate), trả về 409 với thông điệp từ `OPS_GATE_MESSAGES`:

| Lý do | Điều kiện |
|-------|-----------|
| `PREVIOUS_STEP` | Mốc trước chưa hoàn tất |
| `NOT_PUBLISHED` | Mốc `urlVerified` cần outfit đang `published` |
| `POST_DETAILS_MISSING` | Mốc `posted` cần link TikTok (`https://…tiktok.com`) và ngày đăng (`YYYY-MM-DD`) |
| `POSTED_NEEDS_DETAILS` | Outfit đã đánh dấu `posted` thì không được xoá link TikTok hoặc ngày đăng (ghi nội dung) |

- `stage` là mốc xa nhất đạt được liên tiếp từ đầu, `new` khi chưa có mốc nào. `by` của mỗi mốc là email admin thực hiện.
- Mốc `urlVerified` và `posted` tính trên nội dung đã lưu, không tính ô đang nhập chưa lưu. Trang ops báo người dùng lưu trước.

### Nội dung bộ (`ops.content`)

| Trường | Giới hạn |
|--------|----------|
| `caption` | 4000 ký tự |
| `hashtags` | 500 ký tự |
| `pinnedComment` | 500 ký tự |
| `tiktokUrl` | `https://…tiktok.com` hoặc chuỗi rỗng |
| `postedAt` | `YYYY-MM-DD` hoặc chuỗi rỗng (ngày theo `ADMIN_TIME_ZONE`) |
| `handoffNote` | 4000 ký tự |

`PUT /api/admin/outfits/:id/ops/content` thay toàn bộ bộ nội dung. Chuỗi rỗng bị bỏ khi lưu.

### Ghi dữ liệu và đồng thời

Tiến độ và nội dung nằm trong sub-document `ops` của outfit (`apps/api/src/services/outfit-ops-service.ts`).

| Việc | Cách làm | Hệ quả |
|------|----------|--------|
| Chống ghi đè | Mỗi lần ghi tăng `ops.revision`. Ghi có điều kiện theo revision (hoặc `ops` chưa tồn tại) | Lệch thì đọc lại và thử thêm 1 lần. Vẫn lệch thì 409 `CONFLICT`: "Tiến độ vừa được cập nhật ở nơi khác, vui lòng tải lại và thử lại" |
| Dấu thời gian | `timestamps: false` | `updatedAt` của outfit không đổi, thứ tự feed giữ nguyên |
| Revalidate | Không gọi | Ghi tiến độ không làm mới trang public |

Route: `GET /api/admin/outfits/:id/ops`, `PUT /api/admin/outfits/:id/ops/steps/:step`, `PUT /api/admin/outfits/:id/ops/content`. Trang web: `apps/web/src/app/admin/(protected)/outfits/[id]/ops/page.tsx`.

### Cần xem số liệu

| Thành phần | Quy tắc |
|------------|---------|
| `OPS_METRICS_REVIEW_AFTER_DAYS` (mặc định 3) | Số ngày từ ngày đăng đến khi xem số liệu |
| `OPS_METRICS_REVIEW_OVERDUE_DAYS` (mặc định 5) | Ngưỡng quá hạn. Không được nhỏ hơn `OPS_METRICS_REVIEW_AFTER_DAYS` (schema kiểm khi khởi động) |
| `metricsDueOn` (trong `OutfitOpsDto`) | Ngày đăng + `OPS_METRICS_REVIEW_AFTER_DAYS`. Chỉ có khi `stage` là `posted` |
| `metricsDue` (`GET /api/admin/stats`) | Outfit có `stage` = `posted` và ngày đăng <= hôm nay − `OPS_METRICS_REVIEW_AFTER_DAYS`. Sắp xếp ngày đăng cũ trước, tối đa 20. `overdue` khi ngày đăng <= hôm nay − `OPS_METRICS_REVIEW_OVERDUE_DAYS` |
| "Hôm nay" | Tính trong `ADMIN_TIME_ZONE` (`apps/api/src/lib/calendar-date.ts`) |
| Tổng quan admin | Panel "Cần xem số liệu", ẩn khi rỗng, có nhãn "Quá hạn" |
| Trang ops | Hiện "đã đến hạn" khi hôm nay >= `metricsDueOn`. Chưa hiện "quá hạn" trên trang này |

Biến môi trường: [Triển khai, bảng biến môi trường](./deployment-guide.md#tham-chiếu-biến-môi-trường).

## Prompt ảnh và checklist duyệt ảnh

- `apps/web/src/lib/ops/image-prompts.ts` giữ nguyên câu prompt mẫu tiếng Anh của SOP: Prompt 1 (toàn thân), Prompt 2 (nửa thân), Prompt 3 (cận giày), prompt sửa một món và prompt tách nền trắng. Mỗi prompt có nút sao chép (`CopyTextButton`).
- Danh sách "Luôn đính kèm": ảnh người mẫu gốc và một ảnh đã duyệt. Ảnh shop của từng món đúng màu (mã SP, biến thể).
- Ô "Scene" và các ô nhập prompt không được lưu, theo SOP.
- Checklist 6 mục khi duyệt ảnh (Duyệt 2) nằm trong `IMAGE_CHECK_ITEMS` (`ops-copy.ts`): màu món, cổ/tay/độ dài áo, kiểu quần và cạp, màu dây và khoá thắt lưng, form rộng hay ôm, không có chữ hay watermark lạ.

## Danh mục sản phẩm

Model `Product` (`apps/api/src/models/product-model.ts`, collection `products`):

| Trường | Ghi chú |
|--------|---------|
| `code` | Mã SP, duy nhất (index unique) |
| `name` | Bắt buộc |
| `affiliateUrl` | Chuỗi rỗng hoặc `https://` |
| `affiliateUrlKey` | Khoá so trùng của link, chỉ lưu khi link khác rỗng |
| `imageUrl`, `price`, `isFlashSale`, `soldCount`, `stock`, `variants`, `note` | Thông tin SP |
| `commissionValue`, `commissionUnit` | `commissionUnit` là `percent` hoặc `vnd` |

Index:

| Index | Mục đích |
|-------|----------|
| `code` unique | Một dòng cho mỗi mã |
| `affiliateUrlKey` unique, partial (chỉ khi là chuỗi) | Một link affiliate chỉ thuộc một SP |
| `updatedAt` giảm dần | Danh sách admin |

Quy tắc:
- Mã SP được viết hoa. Link trùng với SP khác trả 409 kèm `fields.affiliateUrl`.
- **Mã SP không đổi sau khi tạo.** `PUT` với mã khác trả 400, `fields.code` ("Không đổi mã SP sau khi tạo; hãy tạo mã mới"). Trên form sửa, ô mã bị khoá chỉ đọc. Lý do: món trong outfit tham chiếu theo mã.
- **Một quy tắc "món theo danh mục"** cho cả ba nơi: lan dữ liệu khi lưu SP, nhập mapping từ Sheet, và "Điền từ danh mục" trong editor. Hàm dùng chung `catalogueItemFields` (`packages/shared/src/product-contract.ts`):
  - Giá và cờ flash sale theo danh mục. Danh mục không có giá thì **giá món bị xoá**, để thẻ không hiện giá chưa xác minh.
  - Link chỉ được copy khi SP có link. Không có link thì giữ link của món.
  - Tên, biến thể và ảnh món không đổi.
- Lan dữ liệu (`apps/api/src/services/product-propagation-service.ts`) chỉ ghi outfit thực sự thay đổi, với `timestamps: false`. Outfit `published` được revalidate một lần khi kết thúc, theo lô 10 outfit, sau khi đã gom và bỏ trùng theo slug. Phản hồi ghi trả `propagatedOutfits`.
- `DELETE` chỉ xoá bản ghi SP (204). Món trong outfit giữ nguyên. Dialog xoá trên web hiện số outfit đang dùng mã.
- Hoa hồng: đơn vị `percent` (%) hoặc `vnd`. Số trơn không có đơn vị được giữ giá trị nhưng cảnh báo "chưa xác minh đơn vị hoa hồng".

Trang web: `/admin/products`, `/admin/products/new`, `/admin/products/[id]`. Route API: [Kiến trúc, bảng route](./system-architecture.md#api-vận-hành-admin).

## Nhập từ Google Sheet

1. Trong Cài đặt → Google Sheet, cấu hình liên kết Sheet, API key, lịch chạy và tên ba tab outfit, collection, collection_outfit.
2. Kiểm tra ảnh và liên kết mua trước khi đưa lên Sheet. Chia sẻ file HTML với quyền xem qua liên kết. Dán link Drive vào cột **Bản HTML** của tab outfit, cùng dòng với **Mã outfit**, **Tên outfit** và **Ảnh mẫu**.
3. Chờ cron hoặc chọn Outfit → Làm mới. Outfit mới mặc định được đăng ngay sau khi đồng bộ thành công. Đặt biến môi trường API `SHEET_NEW_OUTFIT_STATUS=draft` nếu cần duyệt trước khi đăng.
4. Để cập nhật, thay nội dung file hoặc đổi link trong Sheet. Outfit được nhận theo cột **Mã outfit**. Chỉ đổi Tên outfit hoặc Ảnh mẫu mà không đổi file HTML thì web chưa cập nhật. Trạng thái đăng và slug hiện có được giữ nguyên.

HTML gốc hiển thị nguyên trạng trong khung cách ly. Chỉ admin đã đăng nhập xem được bản nháp. **Không có yêu cầu nào về cấu trúc file.** Thông tin quanh file lấy như sau:

- **Mã outfit**: cột Mã outfit. Ô trống thì tìm `Outfit #<số>` trong thẻ `<title>`. Không có cả hai thì báo lỗi.
- **Ảnh đại diện** (thẻ outfit, bộ sưu tập, ảnh chia sẻ): ảnh nhúng `data:image/...;base64` lớn nhất ở bất kỳ đâu trong file, rồi cột Ảnh mẫu, rồi ảnh đang có trên web. Outfit mới không có nguồn nào thì báo lỗi.
- **Tên outfit**: chữ trực tiếp trong `<h1>`, phần tiêu đề sau mã số, cột Tên outfit, tên đang có trên web, rồi `Outfit #<số>`.

Link phải trả về đúng file HTML: file Drive chưa chia sẻ hoặc link trỏ tới ảnh sẽ báo lỗi. Khung cách ly chỉ hiện ảnh nhúng, không tải ảnh từ link ngoài. Tỷ lệ khung lấy từ `.stage` (width/height px) hoặc `aspect-ratio` đầu tiên trong CSS.

File theo mẫu lookbook (#14: khung ảnh `.photo`, danh sách `const items`, bảng ảnh nhúng `const IM`) còn được trích ảnh, tên, link và điểm neo của từng món cho danh sách, tìm kiếm và công cụ quản trị. Danh sách không đọc được thì file vẫn lên web như file kiểu khác: không có danh sách món trong admin; link mua nằm sẵn trong HTML.

Một link Drive lặp lại chỉ được xử lý một lần mỗi lượt. Hai file khác nhau cùng mã sẽ báo trùng ở file sau. Dòng trống hoặc file lỗi không xóa outfit. Cron ghép bộ sưu tập theo mã trong file qua hai tab collection và collection_outfit.

Bộ sưu tập trong Sheet mặc định được đăng ngay khi có ảnh bìa và ít nhất một outfit đã đăng; cột Trạng thái của tab collection không được xét. Xoá dòng khỏi tab collection để gỡ đăng (theo cài đặt xử lý dòng bị xoá). Muốn duyệt bằng cột Trạng thái như trước, tắt **Tự đăng bộ sưu tập khi đồng bộ** trong Cài đặt → Google Sheet → Lịch đồng bộ; khi đó chỉ dòng ghi từ báo đã đăng (mặc định “Đã đăng”) mới lên web.

Ảnh đại diện outfit có thể lấy từ Drive: dán link thư mục chứa các thư mục outfit (#15, #16…) vào Cài đặt → Google Sheet → **Thư mục Drive ảnh đại diện**. Web lấy ảnh trong thư mục con có tên chứa chữ ở ô **Tên thư mục con chứa ảnh** (mặc định `tiktok`). Để trống ô thư mục để tắt.

## Lưu ảnh sản phẩm lên Google Drive

Trang Sản phẩm → **Lưu ảnh lên Drive**. Web đọc tab sản phẩm trong Sheet, tải ảnh ở cột "Hình ảnh từ link", lưu ảnh còn thiếu vào thư mục Drive với tên `<Mã SP>.jpg`. Không sửa Sheet, không ghi đè file trên Drive. Lượt chạy tiếp tục khi đóng trang; mở lại trang sẽ thấy tiến độ.

### Kết nối một lần

Cài đặt → Google Sheet → **Lưu ảnh sản phẩm lên Google Drive**, làm theo 4 bước trên màn hình:

1. Tạo ứng dụng Google ở chế độ cá nhân (Personal mode), loại Web application, dán địa chỉ callback mà trang hiển thị. Dùng đúng tài khoản Google đang giữ thư mục ảnh: ứng dụng chế độ này chỉ nhận tài khoản đã tạo ra nó.
2. Bật Google Drive API và Google Picker API cho project đó.
3. Dán Client ID và Client secret. Hai ô này chỉ được lưu khi bấm nút kết nối ở bước 4, không lưu theo nút Lưu của trang.
4. Bấm **Kết nối Google Drive**, đăng nhập và chọn thư mục ảnh. Thư mục cần chia sẻ "Bất kỳ ai có đường liên kết" (Người xem).

Đổi biến `SESSION_SECRET` trên máy chủ hoặc gỡ quyền ứng dụng trong tài khoản Google thì phải kết nối lại.

### Đọc kết quả

| Kết quả | Nghĩa | Cần làm |
|---------|-------|---------|
| Đã tải lên | Ảnh mới, vừa lưu lên Drive | Không |
| Đã có | Drive đã có đúng hình này | Không |
| Trùng tên, khác hình | Drive có file cùng tên nhưng hình khác | Muốn lấy hình trong Sheet thì xoá file trên Drive rồi chạy lại |
| Cần kiểm tra | Có nhiều file cùng tên, web không mở được file để so, hoặc file vừa lưu không khớp ảnh gửi lên | Giữ một file, hoặc mở file xem lại |
| Lỗi | Thiếu link, link hỏng, nguồn ảnh chưa được phép, mã trùng dòng | Sửa theo dòng thông báo rồi chạy lại |

Tên cột ảnh, nguồn ảnh được phép, chất lượng JPG và số ảnh xử lý cùng lúc sửa ở Cài đặt → Google Sheet → **Cách lấy ảnh sản phẩm**.

## Tải ảnh từ link

`POST /api/admin/media/from-url` với body `{ url, kind }` (`kind` là `model` hoặc `item`). Chỉ admin. Mã: `apps/api/src/services/remote-image-fetch-service.ts`, `apps/api/src/services/guarded-https.ts`.

| Lớp kiểm | Quy tắc |
|----------|---------|
| Giao thức và URL | Chỉ `https:`. Không có user/password. Cổng chỉ 443 hoặc mặc định. IP viết thẳng trong URL bị kiểm trước khi kết nối |
| Địa chỉ đích | Phân giải DNS lúc kết nối (`lookup` tuỳ biến). Mọi địa chỉ trả về phải là public, chống DNS rebinding |
| Dải bị chặn (IPv4) | 0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.0.0/24, 192.0.2/24, 192.168/16, 198.18/15, 198.51.100/24, 203.0.113/24, 224/4, 240/4 |
| Dải bị chặn (IPv6) | `::/96` (gồm dạng IPv4 tương thích), `::ffff:0:0:0/96`, `100::/64`, `fc00::/7`, `fe80::/10`, `fec0::/10` (site-local), `ff00::/8`, `2001::/32` (Teredo), `2001:10::/28` và `2001:20::/28` (ORCHID), `2001:db8::/32`, `2002::/16` (6to4), `64:ff9b::/96`, `64:ff9b:1::/48` (NAT64 nội bộ). IPv4 ánh xạ (`::ffff:`) được kiểm như IPv4 |
| Redirect | Tối đa 3. Mỗi bước được kiểm lại từ đầu. Khi chuyển bước, kết nối của bước trước bị huỷ, không để giữ socket |
| Thời gian | `REMOTE_IMAGE_FETCH_TIMEOUT_MS` (mặc định 10000 ms) bao cả redirect và đọc body |
| Phản hồi | Phải HTTP 200, `content-type` bắt đầu bằng `image/`, dung lượng không vượt giới hạn upload hiện hành |
| Sau tải | Đi qua pipeline ảnh sẵn có (`storeImage`), như mục [Pipeline ảnh](./system-architecture.md#pipeline-ảnh-và-media) |

Lỗi trả 400 với `fields.url` tiếng Việt: link không phải https, không tải được, không trỏ tới ảnh, hoặc ảnh quá lớn. Nếu pipeline ảnh từ chối dữ liệu (400), API báo "Link không trỏ tới ảnh" ở `fields.url`.

Test dùng `lookup` và `request` giả, không gọi mạng thật.

## Xuất PNG

Canvas 1080×1920. Trang: `/admin/outfits/[id]/poster`. Vẽ bằng Canvas 2D trong trình duyệt admin từ dữ liệu đã lưu. Không có API render ảnh. Tên tệp: `under30ss-<số hoặc slug>-1080x1920.png` (`apps/web/src/lib/poster/poster-file-name.ts`).

Hằng số bố cục gom tại `apps/web/src/lib/poster/poster-layout-constants.ts`, chỉnh ở một chỗ:

| Nhóm | Giá trị mặc định |
|------|------------------|
| Lề | Trái/phải 20, trên và dưới 60 |
| Thẻ | Rộng 260, ô ảnh vuông nền trắng, ảnh kiểu contain |
| Vùng người mẫu | Nằm giữa hai cột, cách mỗi cột 12 px (`columnGap`): x = 20 + 260 + 12 = 292, rộng 496. Cắt kiểu cover, căn giữa. Chữ của thẻ không bao giờ nằm trên ảnh (bản đầu cho cột đè 40 px lên ảnh, làm mất chữ số đầu của giá trên nền tối) |
| Chữ | Tên 28px, 3 dòng tối đa, cắt "…"; phụ đề nghiêng 24px, 1 dòng; giá 30px đậm |
| Đường nối | `curveRatio` 0.45 (cùng toán học với lookbook web), viền trắng 9 px dưới nét 4 px, vòng tròn anchor bán kính 11, mũi tên dài 26 px |

Quy tắc:
- Mỗi bên tối đa `POSTER_MAX_CARDS_PER_SIDE` = 3 thẻ (`apps/web/src/lib/poster/poster-constants.ts`). Slot chia đều chiều cao.
- Đường nối luôn được vẽ. Đầu mũi tên chỉ vẽ khi `showArrows` bật.
- Font: biến CSS `--font-be-vietnam-pro`. `document.fonts.load` cho 400 và 700 với timeout 3 giây. Thiếu font thì dùng font hệ thống và hiện cảnh báo.
- Kiểm tra trước khi xuất (`apps/web/src/lib/poster/poster-checks.ts`, hàm thuần):

| Mức | Điều kiện |
|-----|-----------|
| Chặn | Không có món hiển thị. Một bên có trên 3 món. Món hiển thị thiếu anchor. Anchor nằm ngoài vùng ảnh sau khi cắt. Ảnh người mẫu hoặc ảnh món không tải được |
| Cảnh báo | Đường nối giao nhau (lấy mẫu 24 đoạn, báo cặp món). Món thiếu giá. Món thiếu link. Outfit chưa đăng |
| Xác nhận | Món flash sale hiển thị: phải tick "Đã báo admin về giá flash sale" thì nút tải mới bật |

- Canvas bị "bẩn" (ảnh khác origin; theo báo cáo chỉ xảy ra khi chạy `pnpm dev`) hoặc lỗi mã hoá: báo lỗi tiếng Việt rõ ràng.
- Điểm anchor được ánh xạ sang toạ độ poster theo phần ảnh đã cắt.

Đã kiểm: dựng poster trong Chromium headless bằng bản bundle của đúng hàm vẽ, với 3 + 3 thẻ và ảnh người mẫu mẫu. Bố cục, xuống dòng, cắt chữ, phụ đề nghiêng, định dạng giá, viền và mũi tên đúng. Font khi đó là font dự phòng và ảnh món là ảnh màu giả.

Đã kiểm trên dữ liệu thật (phase 07): PNG 3 + 3 thẻ với ảnh món thật và font Be Vietnam Pro, render trong Chromium và xem bằng mắt. Sau khi đổi bố cục thành thẻ 260 px và khe 12 px, chữ thẻ không đè lên ảnh người mẫu.

## Kiểm tra đích đến

`POST /api/admin/outfits/:id/link-check` (admin). Chỉ đọc đích, không đổi nội dung outfit và không tick mốc nào. Mã: `apps/api/src/services/outfit-link-check-service.ts`.

Phạm vi kiểm:
- **Trang khách**: origin của `WEB_REVALIDATE_URL` cộng `/<số>` (hoặc `/look/<slug>` khi chưa có số). HTTP 200 là `ok`, khác là `error`. Outfit nháp là `skipped`. Lời gọi này tới web nội bộ của hệ thống nên không đi qua lớp chặn SSRF.
- **Từng link**: mỗi món hiển thị (không ẩn) có `affiliateUrl`. Mỗi link được GET qua `guardedGet` (cùng lớp chặn với tải ảnh): tối đa 5 redirect, chỉ https, body đọc tối đa 64 KB (chỉ để kết thúc kết nối), timeout 8 giây mỗi link, tối đa 4 link song song.

| Trạng thái | Điều kiện | Ý nghĩa |
|------------|-----------|---------|
| `ok` | 2xx sau redirect | Link hoạt động |
| `unverified` | 403, 429, hoặc timeout | Shop chặn bot hoặc phản hồi chậm. Cần người mở link bằng tay |
| `error` | Mã 4xx khác, 5xx, lỗi DNS hoặc kết nối, redirect sang http hoặc host nội bộ, quá 5 redirect | Link hỏng hoặc không an toàn |

Mỗi món có `httpStatus`, `finalHost` (host sau redirect) và message tiếng Việt khi không ok.

- Kết quả lần chạy gần nhất lưu ở `ops.linkCheck` (`checkedAt`, `page`, `items`). Chạy lại thì thay kết quả cũ. Ghi qua cùng cơ chế `ops.revision` và `timestamps: false`, nên `updatedAt` không đổi.
- Các ghi tiến độ và nội dung khác giữ nguyên `linkCheck` đã lưu.
- Route trả `OutfitOpsDto` đầy đủ, có `linkCheck`. Outfit không tồn tại trả 404.
- Thời gian chạy: tối đa khoảng `ceil(số link / 4) × 8` giây.
- Giao diện: mốc "Đã kiểm URL thật" có dòng tóm tắt lần chạy gần nhất (thời gian, trạng thái trang, số ok/lỗi/chưa xác minh), nút "Chạy kiểm tra đích đến", và bảng kết quả từng món.

Chưa kiểm chứng: nhánh timeout 8 giây của link chưa có test đơn vị. Kết quả thực tế phụ thuộc từng shop; nhiều `unverified` là bình thường.

## Tự kiểm và thao tác hỗ trợ

### "Tự kiểm" theo mốc

Dòng thông tin tự động dưới mỗi mốc, tính từ dữ liệu đang có trên trang (`apps/web/src/lib/ops/ops-facts.ts`). Không đổi điều kiện tick.

| Mốc | Nội dung dòng "Tự kiểm" |
|-----|-------------------------|
| Bước 1 · Nhập và kiểm SP | Số món hiển thị có mã SP trên tổng số; số món thiếu giá |
| Duyệt 1 · Chốt outfit | Số thẻ mỗi cột; danh sách món ẩn |
| Duyệt 2 · Duyệt ảnh | Không có dòng tự động. Checklist 6 mục nằm ở đây ([xem mục trên](#prompt-ảnh-và-checklist-duyệt-ảnh)) |
| Bước 4 · Lookbook | Số lỗi chặn và cảnh báo của kiểm tra poster (chưa tính ảnh tải lỗi). Kèm link tới trang poster |
| Duyệt 3 · Bộ nội dung | Có hoặc thiếu caption, hashtag, comment ghim |
| Bước 5 · URL thật | Kết quả [kiểm tra đích đến](#kiểm-tra-đích-đến) gần nhất, và nút chạy lại |
| Bước 5 · Đã đăng | Có hoặc thiếu link TikTok, ngày đăng |
| Bước 6 · Số liệu | Hạn xem số liệu (dd/mm/yyyy), hoặc thông báo chưa có hạn |

### Ngày đăng tự điền

Ở trang vận hành, khi ô link TikTok đổi từ trống sang có giá trị và ô ngày đăng còn trống, ngày được điền là hôm nay theo `ADMIN_TIME_ZONE` (web tính từ biến này). Có thể sửa lại. Các lần sửa link sau đó không đổi ngày.

## Việc không tự động hoá

| Việc | Lý do |
|------|-------|
| Đăng TikTok | Theo tài liệu [TikTok Direct Post](https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post): nội dung từ client chưa qua audit chỉ được đăng ở chế độ riêng tư, và lệnh publish bị chặn. Đăng công khai cần client đã được audit |
| Comment ghim | Tài liệu Direct Post không đề cập. Làm tay |
| Nhãn AI | Direct Post có trường `is_aigc`, nhưng đăng công khai bị chặn như trên, nên vẫn làm tay |
| Số liệu TikTok, Metricool | Cần API trả phí hoặc phải được duyệt. Ngoài phạm vi |
| Tạo ảnh bằng AI | SOP dùng ChatGPT. Cần key và chi phí. Chọn công cụ là quyết định của chủ repo |
| Tách nền bằng AI | Cần model, chưa chọn |
| Cào giá shop | Dễ vi phạm điều khoản của shop và dễ vỡ khi giao diện đổi |
| Ghi ngược X/Y hoặc trạng thái vào Sheet | Cần quyền ghi. Chỉ làm khi chủ repo yêu cầu |

## Kiểm thử đã báo cáo

Số liệu lấy từ báo cáo phase trong `plans/reports/`.

| Phạm vi | Kết quả | Nguồn |
|---------|---------|-------|
| API sau phase 02 | 46 file, 293 test, đạt | `fullstack-developer-261130-1005-phase-02-*.md` |
| API sau phase 03 | 52 file, 423 test, đạt (phase 03 thêm 6 file, 130 test) | `fullstack-developer-261130-1005-phase-03-*.md` |
| Web phase 04 | Toàn bộ web: 833 đạt, 3 lỗi trong `admin-overview-page.test.tsx` (fixture thiếu `metricsDue`, sửa ở phase 05). Typecheck và eslint các file của phase đạt | `fullstack-developer-261130-1005-phase-04-*.md` |
| Web phase 05 | 88 test trong 10 file đạt (poster 27 + 6, ops lib 15, component ops 23, panel poster 10, tổng quan 7). Toàn bộ web chưa có số trong báo cáo | `fullstack-developer-261130-1005-phase-05-*.md` |
| Web phase 06 | 26 test đạt (trang sản phẩm 6, form SP 9, nhập sheet 11). Chưa chạy toàn bộ web | `fullstack-developer-261130-1005-phase-06-*.md` |
| Shared sau phase 08 | 243 test đạt | `fullstack-developer-261130-1030-phase-08-api-automation.md` |
| API sau phase 08 | 54 file, 443 test đạt (phase 08 thêm 20 test: client Google, JWT, cache, lỗi, route; link check) | như trên |
| Web sau phase 08 | 943 test. Số này do điều phối cung cấp; báo cáo web phase 08 không ghi số toàn bộ | `fullstack-developer-261130-1035-phase-08-web-automation.md` (focused test đạt) |
| Rà soát độc lập (code review) | Điểm 8/10 lúc đầu, 9/10 sau khi sửa. Các mục High và Medium đã sửa và có test. L16 (editor gửi giá cũ) và phần còn lại của M1 (giá danh mục trong lúc tải ảnh) được ghi ở [giới hạn](#giới-hạn-đã-biết) | `code-reviewer-261130-1045-sop-ops-workflow.md` |
| Kiểm tra giao diện (ui-consistency) | Ba phần: ops và poster, sản phẩm và nhập Sheet, public và editor. Đã sửa và kiểm lại. Còn một số lệch nhỏ về nhãn và khoảng cách | `ui-consistency-verifying-261130-1055-*.md` |
| Số test cuối (2026-11-30, trên code cuối) | Shared 244/244. API 486/486 (56 file). Web 1009/1009 (140 file, chạy trên máy rảnh). Desktop 98/98. Lint 0 lỗi; typecheck sạch | Báo cáo điều phối, cùng ngày |
| E2E (phase 07) | 136/136 trên stack compose đã dựng lại, gồm `e2e/sop-ops-workflow.spec.ts` (4 test) | Báo cáo điều phối, cùng ngày |

## Giới hạn đã biết

- Mã SP không đổi được sau khi tạo. Để đổi mã, phải tạo SP mới và chuyển các món thủ công. Chưa có công cụ làm việc này.
- Editor mở trước khi danh mục đổi sẽ gửi lại giá và flash sale cũ của món khi lưu (L16 trong rà soát). Cần tải lại trang sau khi đổi danh mục. Chưa có cơ chế áp lại danh mục phía server khi lưu.
- Chưa có index cho `ops.stage` và `ops.content.postedAt`. Chấp nhận được ở quy mô hiện tại.
- Trang ops không hiện "quá hạn". Ngưỡng quá hạn chỉ dùng trong panel tổng quan.
- Poster chỉ hiện phụ đề, không hiện biến thể. Vùng ảnh hẹp hơn ảnh 9:16 nên hai bên ảnh bị cắt; món ở sát mép ảnh (túi cầm xa người) có thể rơi ra ngoài và chặn xuất.
- Mốc `urlVerified` và `posted` tính trên nội dung đã lưu. Form chưa lưu không được tính.
- Kiểm đích đến: shop chặn bot cho ra `unverified`. Kết quả không tự tick mốc.
- E2E của feed giả định `homeMode` = `feed`. DB dev đang ở `sections`, nên lần chạy e2e đặt tạm `feed` bằng `$set` rồi khôi phục `sections`. Khi chạy e2e trên DB dev, làm tương tự hoặc dùng DB riêng.
- Visual baseline `/look/dramatic` và `/look/mesh-84` ở 390px đã chụp lại từ 2026-11-30, sau khi mũi tên nối đã tắt mặc định (2026-11-18).
- Lịch sử thay đổi và các việc còn mở: [Lịch sử thay đổi](./project-changelog.md), [Roadmap](./development-roadmap.md).
