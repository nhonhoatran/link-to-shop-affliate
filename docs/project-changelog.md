# Lịch sử thay đổi

Ghi lại các thay đổi đáng kể theo phiên bản. Mỗi mục ghi ngày, phạm vi và tác động. Số phiên bản trong `package.json` vẫn là `0.1.0`. Nhãn "v1" là tên của bản phát hành này trong tài liệu.

Liên quan: [Roadmap](./development-roadmap.md) · [Kiến trúc](./system-architecture.md) · [Triển khai](./deployment-guide.md)

## Trang "Tất cả outfit" vuốt ngang như bộ sưu tập (2026-12-26)

Phạm vi: `apps/web` (`/looks`).

- `/looks` vuốt ngang, có dải chấm, nút ◀▶ và phím ← → giống trang bộ sưu tập. Cuối danh sách không còn footer. Trang chủ ở chế độ feed vẫn lướt dọc.
- Đã lên web thật ngày 2026-12-26, kiểm bằng trình duyệt giả lập cảm ứng: mỗi lần vuốt qua đúng một outfit, Back về đúng outfit đang xem. Chưa kiểm trên điện thoại thật.

## Bộ sưu tập vuốt ngang trở lại, thẻ outfit dùng ảnh TikTok (2026-12-26)

Phạm vi: `apps/web` (feed bộ sưu tập, thẻ outfit), `apps/api` và `packages/shared` (`posterImage` trong dữ liệu thẻ outfit).

- Trang bộ sưu tập vuốt ngang như trước 2026-12-26; bản sáng cùng ngày đổi nhầm sang lướt dọc. Giữ nguyên các phần đã sửa: outfit trọn màn hình, ảnh hiện trước, nhớ outfit đang xem, không bị thanh dưới của Chrome che.
- Dải chấm nằm dưới outfit cho biết đang ở outfit thứ mấy. Từ 768px có nút ◀▶ hai bên, phím ← → dùng được. `/looks` vẫn lướt dọc.
- Thẻ outfit ở "Outfit mới", trang tìm kiếm và "Outfit khác" lấy ảnh trong thư mục TikTok như bìa bộ sưu tập. Trước đó chỉ bìa bộ sưu tập dùng ảnh này. Outfit #14 chưa có thư mục TikTok trên Drive nên còn ảnh cũ.
- Đã lên web thật ngày 2026-12-26. Kiểm trên web thật bằng trình duyệt giả lập cảm ứng: mỗi lần vuốt ngang qua đúng một outfit, vuốt dọc không làm trang chạy, Back về đúng outfit đang xem, thẻ #15 đến #18 dùng ảnh TikTok. Chưa kiểm trên điện thoại thật.

## Outfit không còn bị thanh dưới của Chrome che (2026-12-26)

Phạm vi: `apps/web` (khung trang có feed, `public-shell.module.css`).

- Lỗi: vào bộ sưu tập từ một trang đang cuộn dở rồi vuốt, thanh địa chỉ và thanh nút dưới của Chrome Android hiện lại nhưng `100dvh` chưa kịp cập nhật. Đáy outfit nằm dưới thanh nút, sau đó khung co lại làm outfit giật.
- Sửa: feed luôn cao `100svh` (chiều cao khi mọi thanh đang hiện), không đổi cỡ giữa lúc vuốt. Khi các thanh đang thụt, đáy màn hình có một dải trống cùng màu nền cho tới lần vuốt đầu.
- Kiểm chứng trên máy ảo Android với Chromium 162 (có thanh nút dưới) và Chrome 145: trang thật được chèn đúng dòng CSS này. Trước khi sửa, khung cao 862px trong khi vùng nhìn thấy là 726px; sau khi sửa, khung giữ 726px suốt lúc vuốt.
- Đã lên web thật ngày 2026-12-26, đo lại trên máy ảo: khung giữ 726px trước, trong và sau lúc vuốt. Chưa kiểm trên điện thoại đã báo lỗi và trên iOS Safari.

## Sửa 6 lỗi khi lướt outfit (2026-12-26)

Phạm vi: `apps/web` (feed, khung outfit HTML, menu trên điện thoại).

- Vuốt sớm sang outfit 2 không còn phải đợi ảnh: ảnh của outfit kế tiếp tải trước mọi bản HTML nặng.
- Bản HTML đang xem không còn giành đường truyền với bản kế bên. Đo ở 1,6 Mbps, CPU chậm 4 lần: outfit đầu bấm được sau khoảng 6,9 giây (trước là khoảng 9 giây), ảnh hiện sau khoảng 3,4 giây.
- Trong lúc chờ có vạch chạy; bấm sớm thì có câu báo thay vì im lặng.
- Quay lại từ trang khác thì mở đúng outfit đang xem, kể cả outfit thuộc đợt tải sau.
- Điện thoại xoay ngang: nhắc "Vuốt lên" không còn che giá và link. Nhắc nhún 3 lần rồi dừng.
- Menu trên điện thoại: phím Tab không lọt ra sau menu, Esc trả tiêu điểm về nút.
- Đã lên web thật ngày 2026-12-26 cùng phần lướt outfit và nút lưu ảnh. Đo trên web thật, trang bộ sưu tập, cùng điều kiện mạng: outfit đầu hiện sau 4,2 giây (trước đó 13 giây), bấm được sau 8 giây, vào lại thì hiện sau 0,4 giây (trước đó 10 giây).
- Đã khai báo thư mục ảnh đại diện trên web thật: #15 đến #18 dùng ảnh trong thư mục TikTok. #14 chưa có thư mục này trên Drive.

## Nút lưu ảnh sản phẩm lên Google Drive (2026-12-26)

Phạm vi: `apps/api` (kết nối Google Drive, lượt lưu ảnh), `apps/web` (trang Sản phẩm, Cài đặt → Google Sheet), `packages/shared`.

- Trang Sản phẩm có nút **Lưu ảnh lên Drive**, thay cho script chạy tay: đọc Sheet, tải ảnh còn thiếu lên thư mục Drive với tên theo Mã SP, báo kết quả từng mã. Không ghi đè file, không sửa Sheet.
- Cài đặt có phần kết nối Google Drive (4 bước, làm một lần) và các tuỳ chọn: tên cột ảnh, nguồn ảnh được phép, chất lượng JPG, số ảnh xử lý cùng lúc.
- Cần thao tác một lần: chủ tài khoản Google tạo ứng dụng ở Personal mode rồi kết nối. Xem [SOP](./sop-ops-workflow.md#lưu-ảnh-sản-phẩm-lên-google-drive).
- Kiểm chứng: 38/38 sản phẩm thật được nhận đúng là "Đã có". Chưa thử tải lên bằng tài khoản Google thật.

## Lướt outfit như TikTok: hiện ngay, trọn màn hình, vuốt dọc (2026-12-26)

Phạm vi: `apps/web` (feed, header trên điện thoại), `apps/api` (đồng bộ ảnh đại diện, cache bản HTML), `packages/shared` (`posterImage`, `htmlVersion`, cài đặt thư mục ảnh).

- Phản hồi của khách: outfit tải lâu nên thoát sớm; khung outfit nhỏ, thừa viền và dải đen; chưa giống TikTok.
- Tốc độ: ảnh đại diện hiện trước, bản HTML tải sau và thay vào đúng chỗ. Chỉ outfit đang xem và outfit liền kề được tải. Trình duyệt nhớ bản HTML theo phiên bản (trước đó tải lại mỗi lần xem).
- Kích thước: trên điện thoại outfit 9:16 chiếm trọn màn hình, header gập vào nút menu, bỏ dải chữ đen dưới outfit HTML.
- Bộ sưu tập lướt dọc như các feed khác. Bỏ vuốt ngang, chấm và mũi tên thêm ngày 2026-12-23 (`collection-nav.tsx`).
- Ảnh đại diện lấy tự động từ thư mục TikTok trên Drive. Cài đặt mới ở Cài đặt → Google Sheet: "Thư mục Drive ảnh đại diện" và "Tên thư mục con chứa ảnh". Để trống thì tắt.

## Khung outfit HTML hết giật khi đổi cỡ cửa sổ (2026-12-25)

Phạm vi: `apps/web` (khung lookbook HTML), `apps/api`, `packages/shared` (trường `htmlScrolls`).

- Lỗi: ở một số cỡ cửa sổ, chiều cao khung lẻ dưới một pixel làm thanh cuộn hiện ra trong khung. Trang HTML tự co theo bề ngang nên thu nhỏ lại, thanh cuộn mất, trang nở ra và lặp lại liên tục.
- Sửa: file có khai báo kích thước (`.stage` hoặc `aspect-ratio`) thì khung không có thanh cuộn. File không khai báo kích thước vẫn cuộn được (`htmlScrolls`) để không bị cắt nội dung. File HTML không bị sửa.

## Bản HTML lấy nguyên trạng, không kiểm tra cấu trúc (2026-12-25)

Phạm vi: `apps/api` (bước đồng bộ outfit) và [SOP vận hành](./sop-ops-workflow.md#nhập-từ-google-sheet).

- Lỗi: file #15–#18 được thay bằng mẫu mới, trong đó mã, tên và ảnh nằm trong `const DATA` và do script gắn vào trang. Bộ đọc đòi `<title>` có `Outfit #<số>` và ảnh trong thẻ `<img>`, nên từ chối cả bốn file. Web giữ bản cũ.
- Sửa: cấu trúc file không còn là lý do từ chối. Mã outfit lấy từ cột Mã outfit, ảnh đại diện là ảnh nhúng lớn nhất ở bất kỳ đâu trong file rồi tới cột Ảnh mẫu, tên thiếu thì lấy cột Tên outfit. Danh sách món theo mẫu #14 vẫn được trích khi đọc được; không đọc được thì bỏ qua, không chặn.
- Chỉ còn báo lỗi khi: không tải được file, link không phải file HTML, thiếu hoặc trùng mã, outfit mới không có ảnh đại diện nào, hoặc lưu thất bại.
- Drive trả trang đăng nhập hay cảnh báo thay cho file thì báo lỗi tải, không đăng trang đó lên web.

## Feed chỉ lướt dọc, một ô tìm kiếm duy nhất (2026-12-22)

Phạm vi: `apps/web` (feed ở `/`, `/looks`, `/collections/[slug]`; header; `/search`; `/collections`).

- Feed: mỗi outfit chỉ còn một tấm là lookbook. Bỏ dải ảnh vuốt ngang (ảnh người mẫu, ảnh từng món), chấm, mũi tên và phím ← →. Xoá `feed-photo-track.tsx`, `feed-photo-nav.tsx`, `feed-item-photo.tsx`, `feed-photo-scroll.ts` cùng các token `--feed-dot-*`, `--feed-photo-arrow-size`, `--feed-item-photo-max-height`. Danh sách món và link mua vẫn nằm trong nút "Mua đồ".
- Tìm kiếm: trang `/collections` và `/search` trước đó có thêm một ô tìm riêng ngay dưới ô tìm trên header, nên người dùng thấy hai ô. Bỏ ô riêng của trang; ô trên header là ô duy nhất và giữ từ khoá đang tìm ở trang `/search`. `/collections?q=` vẫn lọc phía server (dùng cho link "Xem tất cả" từ kết quả tìm), hiện số kết quả và link "Xoá tìm kiếm".
- Kiểm chứng: typecheck sạch; test web 1049/1049; eslint 0 lỗi trên `apps/web` và `e2e`. E2E Playwright đã sửa theo nhưng chưa chạy lại.

## Bộ sưu tập tự đăng khi đồng bộ, trang bộ sưu tập trở lại feed (2026-12-22)

Phạm vi: `apps/api` (bước đồng bộ collection), `packages/shared` (cài đặt `sheetSync`), `apps/web` (`/collections/[slug]`, trang Cài đặt).

- Hiện tượng: ba bộ sưu tập C01–C03 đã đồng bộ nhưng không hiện trên web. Nguyên nhân: cột Trạng thái của tab collection ghi "Đang làm", trong khi chỉ từ "Đã đăng" mới được đăng. Outfit HTML thì tự đăng từ 2026-12-19, nên hai loại không nhất quán.
- Cài đặt mới `sheetSync.publishCollectionsOnSync` (mặc định bật), chỉnh ở Cài đặt → Google Sheet → Lịch đồng bộ, mục "Tự đăng bộ sưu tập khi đồng bộ". Khi bật, bộ sưu tập trong Sheet được đăng ngay khi có ảnh bìa và ít nhất một outfit đã đăng; cột Trạng thái không được xét và cột trống không còn chặn lượt chạy. Khi tắt, hành vi như trước.
- Bộ sưu tập thiếu ảnh bìa hoặc chưa có outfit đã đăng vẫn là nháp và có cảnh báo trong lượt chạy. Xoá dòng khỏi Sheet vẫn gỡ đăng theo `removedRowAction`.
- `/collections/[slug]` trở lại [feed outfit](./system-architecture.md#feed-outfit) lướt dọc lọc theo bộ sưu tập, như giai đoạn 2026-11-11 đến 2026-12-21. Bỏ lưới ba cột và phần đầu trang (ảnh bìa, mô tả, breadcrumb). Thẻ bộ sưu tập ở `/collections` vẫn hiện trọn ảnh bìa (`object-fit: contain`).
- Kiểm chứng: typecheck sạch; test shared 24/24 (file schema cài đặt), web 25/25 (trang bộ sưu tập, form cài đặt), API 72/72 trên 6 file đồng bộ Sheet (một file phải chạy lại do crash worker đã biết trên Windows).

## Trang bộ sưu tập dạng lưới (2026-12-21)

Phạm vi: `apps/web` (`/collections/[slug]`). Một bộ sưu tập gồm nhiều outfit. Trang bộ sưu tập trước đó là feed lướt dọc, mỗi màn hình một outfit kèm món, dễ hiểu nhầm thành "một outfit và sản phẩm".

- Khôi phục bố cục trước 2026-11-11: breadcrumb, ảnh bìa, tên, mô tả, lưới thẻ outfit, phân trang phía server. Bấm thẻ mở trang outfit.
- `/` và `/looks` giữ feed.

## Nới điều kiện đọc Bản HTML (2026-12-21)

Phạm vi: `apps/api` (bộ đọc HTML của đồng bộ outfit) và [SOP vận hành](./sop-ops-workflow.md#nhập-từ-google-sheet).

- Lỗi: file HTML không theo đúng cấu trúc mẫu #14 bị bỏ qua và báo "Bản HTML không đúng mẫu", dù vẫn hiển thị được. Trên server có 4 file #15–#18 bị bỏ qua, kéo theo 4 dòng bộ sưu tập C03 lỗi.
- Sửa: chỉ còn bắt buộc tiêu đề có `Outfit #<số>` và ít nhất một ảnh nhúng. Ảnh lớn nhất làm ảnh đại diện. File theo mẫu #14 vẫn được trích danh sách món như cũ. File có `const items` hỏng vẫn báo lỗi.

## Tự động đồng bộ Google Sheet và cảnh báo (2026-12-05)

Phạm vi: `packages/shared`, `apps/api`, `apps/web`, `infra/docker-compose.prod.yml` và tài liệu. Trạng thái: đã có trên nhánh `feat/sheet-auto-sync`, **chưa bật trên server**. Chi tiết: [Kiến trúc tự động đồng bộ](./sheet-automation-architecture.md), [Quy tắc nhập liệu](./google-sheet-data-rules.md).

### Tính năng

- Đồng bộ tự động đủ 5 tab Sheet (SP, outfit, món, BST, món trong BST), mặc định mỗi 30 phút, công tắc "Tự động đồng bộ từ Sheet" (mặc định tắt). Thay cho bấm tay và cron.
- Trang **Thống kê & cảnh báo** (`/admin/alerts`) với ba chế độ xem: cảnh báo, báo cáo ngày, lịch sử đồng bộ. Huy hiệu trên menu đếm cảnh báo đang mở.
- Báo cáo ngày (số liệu SP, chênh lệch giá, tồn kho, hoa hồng tiềm năng, kiểm link và ảnh). Công tắc riêng, mặc định tắt.
- Cài đặt mới: tab **Tự động & cảnh báo** (chu kỳ, chữ trạng thái "đã đăng", giới hạn gỡ đăng, ngưỡng cảnh báo). Tab **Google Sheet** có đủ 5 tên tab.
- Chạy thử (không ghi), Chạy ngay, Chạy báo cáo ngày ngay.

### Thay đổi kỹ thuật

- Scheduler trong tiến trình `api` (tick 60 giây), một lease Mongo `job_leases` cho cả đồng bộ và báo cáo ngày.
- Collection mới: `sheet_sync_runs`, `ops_alerts`, `daily_reports`, `product_snapshots`, `link_health`, `sheet_image_failures`, `job_leases`.
- Trường mới: `sheetSource` trên outfit và BST (định danh bằng `sheet:outfit:<số>`, `sheet:collection:<mã>`, không dùng `importReference`).
- Route mới dưới `/api/admin`: `automation/*`, `alerts`, `alerts/counts`, `daily-reports`.
- Dừng server: lượt đang chạy ghi `failed` với lý do "dừng do khởi động lại server" trong tối đa 45 giây. Service `api` có `stop_grace_period: 60s`.
- Route nhập tay (`sheet-import/*`) không đổi.

### Không đổi

- Script `sync-sheet-products` vẫn có trong code. Không còn là cách đồng bộ chính, và nên gỡ khỏi cron.
- Phần nhập TSV và "Lấy từ Google Sheet" trên trang nhập vẫn dùng như cũ.

### Lưu ý khi nâng cấp

- Chạy `db.ops_alerts.dropIndex('resolvedAt_1_severityRank_1_lastSeenAt_-1')` và `db.sheet_sync_runs.dropIndex('kind_1_startedAt_-1')` (bỏ qua lỗi `IndexNotFound`). Đây là index của bản thử trước, đã có bản thay thế.
- Gỡ cron `sync-sheet-products` trước khi bật tự động. Các bước bật đầy đủ: [Triển khai](./deployment-guide.md#đồng-bộ-google-sheet).

### Kiểm chứng

- Chưa chạy lại toàn bộ test trong đợt này. Số lượng test đếm bằng `vitest list` và `playwright test --list`, không phải kết quả chạy: shared 186, api 671, web 987, e2e 140 (danh sách).
- Chưa kiểm chứng: Google Sheet thật, cron trên VPS, RAM và thời lượng lượt thật, báo cáo ngày đầu tiên.

### Đã biết (chưa xử lý)

- Trang BST trên web xếp outfit theo ngày cập nhật, chưa theo cột Thứ tự trong Sheet.
- Cột "Ngày đăng" chưa được kiểm định dạng.
- Chưa có nút "Bỏ qua" cảnh báo sai.

## Trang Cài đặt chia tab (2026-12-04)

Phạm vi: `apps/web`. Chi tiết: [Kiến trúc, bảng route admin](./system-architecture.md).

- `/admin/settings` chia 5 tab: Chung, Hiển thị, Bản tin, Chân trang, Google Sheet. Vẫn một form và một nút Lưu: sửa nhiều tab rồi lưu một lần, chuyển tab không mất phần đang sửa.
- Tab đang mở nằm trên URL (`?tab=`), tải lại hoặc mở link vẫn đúng tab. Trang Nhập Sheet dẫn tới `?tab=google`.
- Lưu lỗi: tab có lỗi hiện chấm đỏ, form mở tab lỗi đầu tiên và focus ô lỗi.
- Dùng lại `EditorTabs` với chế độ `persistent` (tab hiện ở mọi chiều rộng, cuộn ngang trên màn hẹp, tự cuộn tới tab đang mở). Editor outfit và trang chủ không đổi.
- Kiểm chứng: web 1031/1031 test, typecheck và eslint sạch. Mở thật trên Chromium 1280px và 375px: bắt và sửa lỗi panel ẩn vẫn hiện (class `stack` đè thuộc tính `hidden`).

## Đồng bộ Google Sheet: API key, cấu hình trên trang Cài đặt (2026-12-04)

Phạm vi: `packages/shared`, `apps/api`, `apps/web`, `infra/docker-compose.yml`, `.env.example` và tài liệu. Chi tiết: [SOP, đồng bộ Google Sheet](./sop-ops-workflow.md#đồng-bộ-trực-tiếp-từ-google-sheet).

- Bỏ tài khoản dịch vụ. Sheet chia sẻ "Bất kỳ ai có đường liên kết" (Người xem), API đọc bằng API key gửi trong header `x-goog-api-key`.
- Cấu hình chuyển lên **Cài đặt > Đồng bộ Google Sheet**: link Sheet (tự tách ID), API key (chỉ ghi, chỉ hiện 4 ký tự cuối, có nút xoá), hai tên tab. Lưu xong có hiệu lực ngay, không cần khởi động lại.
- **Breaking:** xoá mọi biến `GOOGLE_*` (`GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `GOOGLE_SHEETS_PRODUCT_RANGE`, `GOOGLE_SHEETS_MAPPING_RANGE`). API bỏ qua nếu còn trong env. Server production chưa đặt biến nào nên không phải chuyển.
- `PUT /api/admin/settings` nhận thêm `googleSheet` (vắng thì giữ nguyên; `apiKey` vắng thì giữ key, `null` thì xoá). Script cron `sync-sheet-products` đọc cấu hình từ DB.
- Key sai (400 `API_KEY_INVALID`) có câu báo lỗi riêng, không lẫn với sai tên tab. Trang Nhập Sheet khi chưa cấu hình có link sang Cài đặt.
- Kiểm chứng: API 502/502, shared 276/276, web 1028/1028 test; typecheck và eslint sạch. Đọc Sheet thật bằng API key qua client mới (tab SP 24 hàng, 22 ô `=IMAGE`; tab món 13 hàng). Giao diện Cài đặt chưa mở trên trình duyệt thật.

## Tìm kiếm outfit và bộ sưu tập public (2026-12-02)

Phạm vi: `packages/shared`, `apps/api`, `apps/web` và tài liệu. Kế hoạch: `plans/261202-1736-public-outfit-search/plan.md`. Chi tiết: [Kiến trúc, Tìm kiếm public](./system-architecture.md#tìm-kiếm-public).

Trạng thái: code xong (phase 01–03). E2E (phase 04) chưa viết.

- Ô tìm trên header public chuyển sang `/search?q=`: outfit trước, bộ sưu tập khớp ở trang 1 kèm link "Xem tất cả". Gõ `15` hoặc `#15` chuyển tới outfit số 15 nếu đã đăng.
- Tìm không dấu, khớp đầu từ trên trường `searchText` mới của outfit và bộ sưu tập. `GET /api/public/outfits` nhận `q` (tối đa 100 ký tự, 8 từ). `/collections?q=` dùng cùng cách khớp.
- `searchText` được tính khi ghi: tạo, sửa, upsert, lưu thứ tự món, nhập Google Sheet, và tạo/sửa bộ sưu tập. API tự điền dữ liệu cũ khi khởi động. Không có lệnh backfill thủ công.
- Form tìm dùng chung `PublicSearchForm`. Đổi tên file `collection-search*` thành `public-search-form*` và `parse-collection-search-param` thành `parse-search-query-param`.
- DTO public không đổi. `searchText` không ra ngoài.
- Kiểm chứng (số từ báo cáo phase trong `plans/reports/`): shared 267/267 test; API 498/498 test sau khi chạy lại một lần bị crash worker đã biết; web 1021/1021 test; typecheck và eslint sạch. Stack local: backfill ghi `18/18 outfits, 5/5 collections updated`.
- Chưa làm: E2E `e2e/public-search.spec.ts`. Kiểm header 360px và 768–1024px trên trình duyệt thật. Build production của web.

## Hỗ trợ SOP vận hành (2026-11-30)

Phạm vi: `packages/shared`, `apps/api`, `apps/web` và tài liệu. Kế hoạch: `plans/261130-0921-sop-ops-workflow-support/plan.md`. Chi tiết: [SOP vận hành](./sop-ops-workflow.md).

Trạng thái: tất cả phase (01–08) đã xong. Rà soát độc lập, kiểm tra giao diện, e2e 136/136 và PNG thật đã kiểm.

- Số outfit `number` (1–999999, duy nhất) và trang `/<số>` cùng nội dung với `/look/<slug>`, canonical về slug. API công khai `GET /api/public/outfits/number/:number`. Đổi số làm mới cả số cũ và số mới.
- Thẻ món thêm mã SP, biến thể, giá VND, flash sale, ẩn món và gợi ý prompt. Khách chỉ thấy giá (`289.000đ`) trên thẻ và trong sheet "Mua đồ".
- Tiến độ 8 mốc tuần tự (6 bước, 3 duyệt) cho mỗi outfit, có cổng xuất bản và cổng link/ngày TikTok. Bỏ tick xoá các mốc sau. Panel "Cần xem số liệu" trên Tổng quan. Ghi tiến độ không đổi `updatedAt`.
- Trang vận hành: nội dung bài đăng, prompt ảnh (P1–P3, sửa món, tách nền), checklist duyệt ảnh.
- Danh mục sản phẩm (mã duy nhất, link affiliate duy nhất). Lan giá, flash sale và link sang món cùng mã. Trang `/admin/products`.
- Nhập Google Sheet: tab `0. product` và `2. outfit_product`. Dán TSV hoặc chọn tệp CSV/TSV, nhận cột theo tên tiêu đề, xem trước rồi áp dụng.
- Tải ảnh shop từ link (`POST /api/admin/media/from-url`), có chống SSRF.
- Xuất PNG 1080×1920 bằng Canvas 2D trong admin, có kiểm tra trước khi xuất.
- Cấu hình: thêm `OPS_METRICS_REVIEW_AFTER_DAYS`, `OPS_METRICS_REVIEW_OVERDUE_DAYS`, `REMOTE_IMAGE_FETCH_TIMEOUT_MS`. API đọc thêm `ADMIN_TIME_ZONE`. Không thêm dependency.
- Mongo: API tạo khi khởi động các index mới cho `outfits.number`, `outfits.items.productCode` và `products` (`code`, `affiliateUrlKey`). Nếu dữ liệu đang có số outfit hoặc link SP trùng, API không khởi động.
- Phase 08, tự động hoá:
  - Đồng bộ trực tiếp từ Google Sheet bằng tài khoản dịch vụ, chỉ đọc. Endpoint `GET /api/admin/sheet-import/google` và preview/apply cho SP và món outfit. Chưa cấu hình trả 409, lỗi Google trả 502 kèm câu tiếng Việt. Ba biến `GOOGLE_*` và hai biến tên tab.
  - Script cron `sync-sheet-products` (tab SP), mã thoát `1` khi lỗi hoặc có hàng lỗi.
  - Kiểm tra đích đến: `POST /api/admin/outfits/:id/link-check` kiểm trang khách và từng link affiliate, trạng thái `ok` / `error` / `unverified`, lưu ở `ops.linkCheck` không đổi `updatedAt`. Lớp chặn SSRF tách thành `guarded-https.ts`, dùng chung với tải ảnh.
  - Trang vận hành: dòng "Tự kiểm" dưới mỗi mốc, nút "Chạy kiểm tra đích đến", "Sao chép mapping cho Sheet" (TSV, X/Y tỉ lệ 0–1, thứ tự 1..n qua cả hai cột), điền ngày đăng từ link TikTok theo `ADMIN_TIME_ZONE`.
  - Không tự động hoá: đăng TikTok (client chưa audit chỉ đăng riêng tư), comment ghim, số liệu TikTok/Metricool, tạo ảnh AI, tách nền AI, cào giá shop. Lý do chi tiết ở [SOP, việc không tự động hoá](./sop-ops-workflow.md#việc-không-tự-động-hoá).

Kiểm chứng (số từ báo cáo trong `plans/reports/`):
- Theo từng phase: API 46 file, 293/293 test sau phase 02; 52 file, 423/423 sau phase 03; 54 file, 443/443 sau phase 08. Web phase 04: 833 đạt, 3 lỗi đã sửa ở phase 05. Phase 05: 88 test. Phase 06: 26 test.
- Số test cuối (2026-11-30, trên code cuối): shared 244/244; API 486/486 (56 file); web 1009/1009 (140 file, chạy trên máy rảnh); desktop 98/98. Lint 0 lỗi (2 cảnh báo có sẵn trong `apps/web/test/admin/outfit-editor.test.tsx`). Typecheck sạch cho shared, api, web, desktop.
- E2E đầy đủ: 136/136 trên stack compose đã dựng lại từ code cuối. Image Docker api và web build thành công.
- Poster: đã render PNG 3 + 3 thẻ với ảnh món thật và font Be Vietnam Pro trong Chromium, xem bằng mắt. Chữ thẻ không đè lên ảnh sau khi đổi bố cục 260/12.

### Phase 07: kiểm thử cuối

- Spec mới `e2e/sop-ops-workflow.spec.ts` (4 test): `/<số>` hiện lookbook với giá thẻ và canonical về `/look/<slug>`; `/0<số>` trả 404; mốc vận hành mở khoá đúng thứ tự; trang poster tải được PNG 1080×1920; tab SP dán vào xem trước rồi áp dụng.
- Sửa spec cũ: `admin-outfit-flow` bấm tab "Thông tin" không còn tồn tại từ 1024px (từ 2026-11-18), nên spec chỉ bấm khi có tab. Hai baseline visual 390px (`/look/dramatic`, `/look/mesh-84`) chụp lại sau khi xem ảnh: mũi tên nối đã tắt mặc định từ 2026-11-18.
- Spec feed giả định `homeMode` = `feed`. DB dev đang ở `sections`, nên lần chạy đặt tạm `feed` bằng `$set` rồi khôi phục `sections`.

### Review và kiểm tra giao diện

- Rà soát độc lập (code review): 8/10 lúc đầu, 9/10 sau khi sửa. Các mục High và Medium đã sửa và có test. Các điểm đã sửa gồm: giá `289.000` bị đọc thành 289 (nay chỉ nhận số nguyên VND có nhóm nghìn); mapping apply ghi đè cả outfit (nay chỉ ghi `items` với guard `updatedAt`); Google mapping thiếu cột Mã outfit (nay bắt buộc); đổi mã SP làm mồ côi món (nay mã không đổi, PUT đổi mã trả 400); xuất TSV có ô công thức (nay ô bắt đầu `= + - @` có dấu `'`); quy tắc giá danh mục nằm ở ba nơi (nay một hàm `catalogueItemFields`); import SP revalidate từng dòng (nay một lần ở cuối).
- Bảo mật: danh sách chặn IPv6 mở rộng (IPv4 tương thích, NAT64 nội bộ, 6to4, Teredo, ORCHID); huỷ kết nối khi chuyển bước redirect; giới hạn vùng đọc Google (5.000 hàng, 60 cột, 8 MiB); token bị bỏ và thử lại một lần khi gặp 401.
- Google Sheet: giữ công thức `=IMAGE(` và `=HYPERLINK(`; cột chữ (tên, tên hiển thị, biến thể, ghi chú) nhận nhãn của `HYPERLINK`, không nhận công thức; cờ flash sale chỉ đổi khi ô giá hoặc ghi chú có dữ liệu.
- Kiểm tra giao diện (ui-consistency) ba phần: ops và poster; sản phẩm và nhập Sheet; public và editor. Đã sửa các lệch về nhãn ("Mã outfit", "Giá flash sale", "Đã đăng TikTok"), khoá mã SP khi sửa, khoảng cách cụm trạng thái, tên nút có nhãn, khoá React trùng, và link ngắn dùng `SITE_URL` ở cả editor và trang vận hành. Còn một số lệch nhỏ về nhãn và bố cục, ghi trong báo cáo kiểm tra.
- Poster: thẻ rộng 260 px, cách cột người mẫu 12 px, vùng người mẫu x 292–788. Chữ thẻ không nằm trên ảnh.

Quyết định và giới hạn:
- Mã SP không đổi sau khi tạo. Muốn đổi mã phải tạo SP mới và chuyển món thủ công.
- Áp dụng tab `2. outfit_product` chỉ ghi `items`, và chỉ khi outfit chưa bị sửa từ lúc đọc. Nếu bị sửa thì 409. Vẫn đổi `updatedAt` như khi lưu editor, nên outfit nhảy lên đầu feed. Anchor lệch dưới 0,05 coi như không đổi.
- Editor mở trước khi danh mục đổi sẽ gửi lại giá cũ của món khi lưu (L16). Chưa có cơ chế áp lại danh mục phía server khi lưu.
- Giá danh mục đổi trong lúc apply mapping đang tải ảnh shop không được guard `updatedAt` nhìn thấy.
- Ghi tiến độ và nội dung vận hành không revalidate trang public.
- Tiêu đề cột Google Sheet thật chưa được kiểm chứng. Drive chưa kết nối.
- Đồng bộ Google Sheet và cron trên VPS chưa chạy thật với Google và VPS. Test dùng fetch và lookup giả.
- Kiểm đích đến: shop chặn bot cho ra `unverified`, cần người mở bằng tay. Mốc URL thật vẫn do người tick.
- Đồng bộ Google Sheet thật và cron trên VPS vẫn chưa chạy (xem [Roadmap](./development-roadmap.md)).

## Chuyển site sang domain và HTTPS (2026-12-02)

Phạm vi: vận hành server và `docs/server-recovery-guide.md`. Không đổi code ứng dụng.

- `.env.prod` trên server đổi sang `under30ss.com` (`SITE_ADDRESS`, `SITE_URL`, `MEDIA_PUBLIC_BASE_URL`, `ALLOWED_ORIGIN`), bỏ file override HTTP nên cookie phiên trở lại `Secure`. Caddy tự xin chứng chỉ Let's Encrypt và tự gia hạn.
- Kiểm chứng: `https://under30ss.com/` và `/admin/login` trả 200, `http://` chuyển hướng 308 sang HTTPS, ảnh `/media` trả `image/webp`, HTML không còn link IP, đăng nhập admin qua HTTPS đạt với cookie `Secure`. `www.under30ss.com` chưa có bản ghi DNS nên chưa phục vụ.

## Triển khai VPS đầu tiên và sao lưu ra ngoài server (2026-11-22)

Phạm vi: vận hành (server, `scripts/ops/`, `docs/`). Không đổi code ứng dụng.

- Dựng stack prod trên VPS Ubuntu 18.04: Docker 24.0.2 cùng binary Compose v2.29.7/Buildx v0.17.1, 1Panel v2.5.1, `ufw`, fail2ban cho SSH, swap 4 GB. Site chạy HTTP bằng IP (chưa có domain) qua file override chỉ có trên server, đặt `SESSION_COOKIE_SECURE=false`.
- Nạp dữ liệu demo (`seed-demo.js`, không `--reset`) và bật cron sao lưu 02:30 trên server.
- Thêm `scripts/ops/pull-server-backup.ps1`: tải bản sao lưu mới nhất cùng `.env.prod` về máy Windows, kiểm tra nội dung file trước khi giữ, xoay vòng 30 bản. Chạy hằng ngày bằng Task Scheduler.
- Thêm [hướng dẫn khôi phục](./server-recovery-guide.md): các cách vào server, xử lý khi bị khoá ngoài (fail2ban, `1pctl`, ufw, console nhà cung cấp), dựng lại server từ bản sao lưu.

Kiểm chứng: `/` và `/admin/login` trả 200 từ ngoài, đăng nhập admin qua API đạt, ảnh `/media` trả `image/webp`; bản tải về đủ 77/77 ảnh, `gzip -t` của archive Mongo đạt. Chưa thử dựng lại server từ bản tải về.

## Desktop nhập bộ sưu tập bằng AI (2026-11-18)

Phạm vi: workspace `apps/desktop`, hợp đồng shared, importer API/token admin, Caddy/compose và tài liệu. Kế hoạch: `plans/261118-desktop-ai-import/plan.md`. Hướng dẫn: [Desktop nhập nháp](./desktop-import-guide.md).

- Thêm Electron/React Windows: cấu hình native Codex CLI/profile/model, prompt tiếng Việt có phiên bản và reset, chọn folder, sao chép ảnh đã xoay EXIF, checkpoint local và tiếp tục các kết quả đã hoàn tất.
- Thêm hợp đồng phân tích riêng, crop/anchor nullable, màn sửa crop/nội dung/link/thứ tự và duyệt theo revision. Số món do ảnh quyết định; crop không được coi là xóa mũi tên trên ảnh.
- Thêm token scope `import:draft`: tạo/list/phân trang/thu hồi trong admin, token rõ chỉ xuất hiện lúc tạo. Desktop mã hóa token bằng hệ điều hành; adapter Codex không nhận token website, cookie hoặc bí mật DB/S3.
- Đồng bộ qua HTTP API với media ID, operation ID/hash, intent/entity IDs cố định, lease và receipt phục hồi. Một poster tạo một collection và một outfit draft; server ép `featured=false`, `showArrows=false`; xuất bản tiếp tục trên web.
- Review sửa các rủi ro đổi token cùng origin làm lệch namespace, hai tiến trình ghi đè checkpoint và lỗi schema phản hồi echo token. Phiên gắn cả origin lẫn fingerprint token, có single-instance lock, khóa sửa khi kết quả commit chưa rõ và che lỗi tại boundary credential.
- Credential không fallback backup, tránh phục hồi token đã xóa/đổi sau lỗi file; giao diện cho nhập token mới hoặc xóa rõ ràng khi file hỏng. Đồng bộ kiểm quota operation/media trước khi gửi thêm dữ liệu.
- Root `dev`/`build` chỉ chọn shared/API/web; desktop có script riêng, đích đóng gói Windows x64 portable chưa ký số. Import upload đi qua pipeline ảnh/giới hạn Caddy hiện có; hạn mức nhập cấu hình bằng env.

Kiểm chứng cuối: shared 224/224, desktop 93/93 (31 suite), API 267/267 (102 suite), web 754/754 (287 suite), không lỗi/bỏ qua. Hai lượt Codex thật có kết quả hợp schema với một timeout ban đầu rồi retry; smoke HTTP riêng đạt 1/1 trên hai ảnh (9/8 item), tạo draft và replay không trùng. Smoke Electron Windows và package được chạy lại lúc 14:13; image Docker API/web build đạt và không chứa Electron hoặc build-only env. Chi tiết ở [hướng dẫn desktop](./desktop-import-guide.md) và các report trong `plans/reports/`. Review độc lập `9.5/10`, các High/Medium đã xác minh được sửa. Không dùng UI test hoặc storage recorder để khẳng định đã nhập website production.

Build bổ sung ngày 2026-11-18 đặt mặc định Codex là `gpt-6.1-sol`, tự nâng settings cũ và dùng model mới khi retry phiên có snapshot `gpt-6-astra`; lệnh phân tích luôn truyền model tường minh. Shared `224/224`, desktop `97/97`, lint/typecheck đạt; app trong thư mục Windows đã unpack khởi chạy thật và vượt package check. Hash portable và smoke được lưu trong [bằng chứng package](../plans/reports/desktop-ai-smoke/package.json) và [smoke model](../plans/reports/desktop-ai-smoke/packaged-model.json).

Chưa có chức năng làm sạch ảnh bằng AI, transaction chung S3/MongoDB hoặc tự dọn receipt/ảnh upload dở. Chưa commit/push hoặc triển khai production trong công việc này.

## Tìm collection, thông tin liên hệ và tuỳ chọn outfit (2026-11-18)

Phạm vi: `packages/shared`, `apps/api`, `apps/web` và kiểm thử liên quan. Kế hoạch: `plans/261118-home-search-contact-outfit-options/plan.md`. Chưa commit tại thời điểm ghi nhận.

- Thêm thanh tìm collection vào header public. Gửi form GET và lọc tên/slug, đếm, phân trang tại server; giữ từ khoá khi chuyển trang, có xoá tìm kiếm và trạng thái không có kết quả.
- Thêm email/số điện thoại trong Cài đặt → Liên hệ. Giá trị lưu động trong MongoDB, hiển thị ở footer trang thường và feed; bỏ trống thì ẩn, không tự điền dữ liệu mẫu.
- Cho đăng outfit có món không có link sản phẩm. Link được nhập vẫn phải hợp lệ với HTTPS. Món không link vẫn hiện ảnh/tên, không tạo liên kết giả và ẩn nút Mua ngay.
- Tuỳ chọn Có mũi tên/Không có mũi tên ở cấp outfit, có tại màn hình tạo, sửa và preview. Mặc định tắt cho cả bản ghi mới và bản ghi cũ thiếu trường. Khi bật, đường nối dùng nét mảnh và đầu mũi tên mở; độ dày/kích thước nằm trong token CSS.
- Không đổi quy tắc anchor khi đăng, không sửa dữ liệu DB cấu hình hay triển khai production. MongoDB nhận trường bổ sung qua schema/fallback; không dùng Prisma.

Kiểm chứng tập trung của reviewer: 4 file web, 23 tests đạt; `git diff --check` đạt. Kết quả toàn bộ suite/build/browser được phiên chính tổng hợp trong plan và báo cáo kiểm thử. Review: `plans/reports/code-reviewer-261118.md`.

## Bài Photo kiểu TikTok trong feed (2026-11-12)

Phạm vi: `apps/web` (`components/feed/`, `components/lookbook/lookbook-link-props.ts`, `components/public/public-copy.ts`, `styles/design-tokens.css`), `docs`. Kế hoạch: `plans/261112-0854-tiktok-photo-post-feed/`. Thay đổi chưa commit tại thời điểm viết mục này.

Lý do: khách phản hồi phần bộ sưu tập trông chưa giống TikTok. Mỗi outfit nay là một bài Photo: nền tối, vuốt ngang qua nhiều ảnh, chữ đè góc dưới trái, cột nút bên phải.

### Tính năng

- Dải ảnh vuốt ngang (scroll-snap). Tấm 1 là lookbook, tấm 2 là ảnh người mẫu, từ tấm 3 mỗi món một tấm kèm nút "Mua ngay". Dựng từ data có sẵn, không đổi API.
- Chấm tròn báo tấm đang xem, vùng chạm 24px. Quá 10 tấm thì đổi sang bộ đếm "i/n".
- Từ 768px có mũi tên trái/phải. Từ 1024px mũi tên và cột nút nằm ngoài ảnh.
- Chữ đè góc dưới trái: tên outfit (link tới `/look/[slug]`) và mô tả SEO tối đa 2 dòng. Tấm lookbook chừa đáy để chữ không che link món.
- Cột nút bên phải:
  - "Mua đồ" mở sheet dưới (`<dialog>`) liệt kê món, mỗi món có nút "Mua ngay".
  - "Chia sẻ" gọi menu chia sẻ của máy (`navigator.share`). Không có thì chép link và báo "Đã chép link".
- Phím ← → chuyển tấm trong outfit đang hiện. Bỏ qua khi đang gõ trong ô nhập hoặc khi focus nằm trong dialog.
- Áp dụng cho cả ba chỗ dùng feed: `/`, `/looks`, `/collections/[slug]`.
- Tắt JS: dải ảnh vẫn vuốt được và link outfit vẫn bấm được. Nút Mua đồ, Chia sẻ, chấm và mũi tên bị ẩn (`@media (scripting: none)`).

### Thay đổi kỹ thuật

- `affiliateLinkProps` thêm `tabIndex: -1` khi URL không hợp lệ, để link hỏng không nhận focus bàn phím.
- Token mới trong `design-tokens.css`: `--feed-post-*`, `--feed-rail-*`, `--feed-dot-*`, `--feed-sheet-*`, `--feed-photo-arrow-size`, `--feed-share-status-duration`. Bỏ `--feed-caption-height`.
- Chữ giao diện mới trong `FEED_COPY` (`public-copy.ts`).
- Thành phần mới trong `apps/web/src/components/feed/`: `feed-photo-track.tsx`, `feed-item-photo.tsx`, `feed-photo-nav.tsx`, `feed-post-caption.tsx`, `feed-action-rail.tsx`, `feed-shop-sheet.tsx`, `feed-share-button.tsx`, cùng CSS và helper đi kèm.
- `feed-step-buttons.tsx` thêm phím ArrowLeft/ArrowRight.

### Không đổi

- API, schema, DTO và database: không đổi.
- Thứ tự outfit, phân trang và tải thêm: không đổi.
- Trang `/look/[slug]` và lưới `/collections`: không đổi.

### Lưu ý

- Link chia sẻ dựng từ `window.location.origin`, không lấy `SITE_URL`. Vào qua tunnel hoặc host preview thì link chia sẻ trỏ về host đó. Đã chốt 2026-11-12 giữ hành vi này.

### Kiểm chứng

- Unit, e2e và snapshot: test: xem phase 02 (`plans/261112-0854-tiktok-photo-post-feed/phase-02-tests-and-docs.md`).
- Code review: `plans/reports/code-reviewer-261112-0913-tiktok-photo-post-feed.md`. Không có lỗi Critical. Đã sửa các mục High và Medium cùng một số mục Low.

## Feed outfit kiểu TikTok (2026-11-10)

Phạm vi: `packages/shared`, `apps/api`, `apps/web`, `docs`. Kế hoạch: `plans/261110-2143-tiktok-outfit-feed/` (phase 00 đến 04). Thay đổi chưa commit tại thời điểm viết mục này.

Lý do: khách phản hồi lưới outfit, ảnh bìa và mô tả bộ sưu tập quá cao so với màn hình, không giống cách người dùng lướt TikTok. Mỗi outfit nay là một khung vừa đúng màn hình; cuộn gần hết lô thì tự tải lô kế.

### Tính năng

| Phase | Nội dung |
|-------|----------|
| P00 | Hợp đồng dùng chung: `publicOutfitFeedQuerySchema`, `PublicOutfitFeedResponse`, `API_PATHS.public.outfitFeed`, `homeModeSchema` (`HOME_MODES`, `DEFAULT_HOME_MODE`), `RESERVED_OUTFIT_SLUGS` (`featured`, `slugs`, `feed`) |
| P01 | API `GET /api/public/outfits/feed?page&size&collection`. Setting `homeMode` được lưu và trả về |
| P02 | Web: feed trên `/`, `/looks`, `/collections/[slug]`; tải thêm bằng Server Action; chế độ `fill` của lookbook |
| P03 | Admin: ô "Trang chủ hiển thị" trong Cài đặt, mục "Danh sách". Trình dựng trang chủ hiện nhắc khi đang ở chế độ feed |

- Trang chủ `/` mặc định là feed: outfit nổi bật đứng đầu, rồi đến `updatedAt` giảm dần.
- Mỗi khung là một lookbook vừa màn hình, có đủ người mẫu, món đồ và mũi tên. Bấm món đồ vẫn đi thẳng tới link affiliate.
- Lướt bằng scroll-snap trên mọi thiết bị. Từ 768px trở lên có nút ▲▼; phím ↑ ↓ PageUp PageDown dùng được khi có bàn phím.
- Gần cuối lô thì tự tải lô kế. Khi chưa có JS hoặc JS lỗi, mốc tải thêm là link `?page=N+1` và vẫn sang được lô kế.
- `/looks` và `/`: lưới và phân trang được thay bằng feed. `?page=N` vẫn hoạt động; trang vượt tổng số trang trả 404.
- Lô tải thêm dùng đúng `size` của trang đầu, để lô sau không trùng hoặc sót outfit khi setting vừa đổi.
- `/collections/[slug]`: bỏ ảnh bìa, mô tả và breadcrumb hiển thị. Tên bộ sưu tập thành `h1` ẩn. Bộ sưu tập rỗng vẫn có thông báo rỗng. Slug sai định dạng trả 404 (trước đó API trả 400 nên trang lỗi 500).
- `/look/feed`, `/look/slugs`, `/look/featured` trả 404: slug dành riêng không được gửi tới API.
- Index mới `{ status, featured, updatedAt, _id }` cho thứ tự feed; API tạo khi khởi động qua `ensureOutfitIndexes()`.
- Seed (`seed-file-schema.ts`, `seed-demo-schema.ts`) cũng từ chối slug dành riêng.
- Lookbook có chế độ `fill`: người mẫu cao đúng khung, ảnh món đồ co lại, chữ giữ cỡ đọc được. Mô tả món giới hạn 2 dòng và ẩn khi một cột có từ 5 món trở lên. Phụ đề ẩn khi vùng lookbook từ 520px trở xuống.
- Khi trang có feed, khung trang cao đúng `100dvh`, feed là vùng cuộn riêng. Footer nằm ở cuối feed. Dưới 768px, header thành một dòng.
- `homeMode`: không đặt hoặc `feed` thì trang chủ là feed. `sections` thì trang chủ dựng từ bố cục section như trước.

### Sửa lỗi khi kiểm e2e (2026-11-11)

- Footer của feed nằm trong `<main>` nên mất landmark `contentinfo`; footer của khung trang bị ẩn trên trang feed. `SiteFooter` có prop `insideMain`, feed đặt `role="contentinfo"`. Có unit test và e2e `content-footer-and-nav`.
- `content.setup.ts` dùng lại `e2e/.state/content-snapshot.json` nếu file còn đó (lượt trước chưa khôi phục xong, ví dụ đăng nhập bị 429). `content.teardown.ts` khôi phục xong mới xoá file. Trước đó lượt chạy sau chụp đè trạng thái đang hư làm bản gốc, làm mất footer, thanh thông báo và mô tả SEO của DB local.

### Không đổi

- `/look/[slug]`, trang lưới `/collections`, `GET /api/public/outfits` và `GET /api/public/collections`.

### Lưu ý khi nâng cấp

- Không có migration DB và không có biến môi trường mới. Trường `homeMode` là optional.
- Trang chủ đổi sang feed ngay khi triển khai, vì không đặt `homeMode` nghĩa là `feed`. Nếu muốn giữ bố cục section, đặt `homeMode` = `sections` trong Cài đặt. Bố cục đã đăng không bị xoá.
- Slug `featured`, `slugs`, `feed` bị từ chối khi tạo outfit (`outfitSlugSchema`). Chưa kiểm dữ liệu thật: nếu DB đã có outfit dùng slug này thì phải đổi trước khi sửa.
- Feed trả link affiliate của từng món (giống `GET /api/public/outfits/:slug`). Endpoint danh sách cũ vẫn không trả link.
- Tải thêm dùng Server Action, nên web và API phải được triển khai cùng phiên bản.

### Kiểm chứng

| Hạng mục | Kết quả | Nguồn |
|----------|---------|-------|
| Đối chiếu tài liệu với code (2026-11-10): endpoint, `homeMode`, loader, CSS của feed và lookbook `fill` | Khớp với code | `apps/api/src/services/public-outfit-feed-service.ts`, `apps/api/src/routes/public-outfit-routes.ts`, `apps/web/src/components/feed/`, `apps/web/src/components/lookbook/lookbook-fill.module.css` |
| Unit web | 694/694 (2026-11-11) | `cd apps/web && npx vitest run` |
| E2E đầy đủ | 126/126 (2026-11-11), gồm `public-outfit-feed.spec.ts` mới và chuỗi content | `E2E_BASE_URL=http://localhost:3000 pnpm e2e` |
| Snapshot visual `/look/dramatic`, `/look/mesh-84` ở 1440 và 390 | Chụp lại baseline (lệch từ commit 927f6fd, f6e869c, không do feed); đã xem ảnh | `pnpm e2e --project=visual --update-snapshots` |
| Ảnh chụp khung đầu `/`, `/looks`, `/collections/streetwear-he` | 390×844, 1440×900, 360×640 | `plans/261110-2143-tiktok-outfit-feed/visuals/` |

### Đã biết (chưa xử lý)

- Feed phân trang bằng `skip`/`limit`. Nếu admin sửa hoặc đăng outfit đúng lúc khách đang lướt, lô kế có thể lặp một outfit hoặc sót một outfit. Chưa đổi sang phân trang theo con trỏ.
- Thu lookbook vừa khung bằng CSS, không đo bằng JS như plan. Không có `lookbook-fit.tsx` và `compute-fit-width.ts`.
- iOS Safari với `100dvh` và cuộn lồng nhau chưa kiểm trên thiết bị thật.
- `/collections/[slug]` gọi API hai lần cho cùng slug: một lần lấy tên và metadata (chỉ xin 1 outfit), một lần lấy feed.


Phạm vi: `packages/shared`, `apps/api`, `seed/demo`, `scripts/demo-images`, `assets-source/demo`, `docs`.

- Thêm `pnpm seed:demo` (`apps/api/src/scripts/seed-demo.ts`, service `seed-demo-service.ts` và `seed-demo-home-layout.ts`): seed settings, 5 bộ sưu tập, 16 outfit đã publish, bố cục trang chủ đủ 11 loại section và 8 người đăng ký bản tin từ một file `seed/demo/demo-seed.json`. Cờ `--reset` xoá nội dung cũ trước khi seed. Script chạy được cả trên production (mount `seed/` và `assets-source/` vào container, xem hướng dẫn triển khai).
- Schema `demoSeedFileSchema` (`packages/shared/src/seed-demo-schema.ts`); section trang chủ tham chiếu bằng slug.
- `uploadSeedImage` trong `seed-service.ts` được export để seed demo dùng chung cách đặt key theo nội dung ảnh.
- Ảnh demo lấy từ Unsplash, xử lý bằng `scripts/demo-images/prepare-demo-images.py`; anchor món đồ dò bằng `scripts/demo-images/detect-item-anchors.py`.
- Ghi nhận khi seed: Gallery nguồn `latest` bị loại khỏi trang khi mọi outfit đã hiện ở OutfitList hoặc FeaturedLookbook cùng trang (đúng thiết kế), nên bố cục demo dùng Gallery nguồn `collection`.
- Chi tiết: [Triển khai, mục Dữ liệu demo](./deployment-guide.md#dữ-liệu-demo).
- Trang `/admin/login`: panel trái có ảnh bìa đen trắng (`apps/web/public/admin/login-cover.jpg`, từ Unsplash) dưới lớp phủ tối; chữ và wordmark giữ nguyên vị trí.
- Trang chủ: bỏ nút tạm dừng của banner trượt và của dải chữ chạy (chủ repo chốt 2026-11-08, "mặc định luôn play"). Banner vẫn dừng khi rê chuột hoặc focus bên trong, dải chữ dừng khi rê chuột, cả hai tắt dưới reduced motion. Chỉ báo slide đổi từ chấm sang vạch ngang trắng đặt thẳng trên ảnh (token `--client-slider-mark-*`), bỏ bộ đếm và nền đen; mũi tên trước/sau thành nút tròn kính mờ (`--client-slider-arrow-size`). Test đơn vị và e2e cập nhật theo.

## Editorial monochrome, section trang chủ mới và bản tin (2026-11-08)

Phạm vi: `packages/shared`, `apps/api`, `apps/web`, `e2e`, `docs`. Kế hoạch: `plans/261108-0923-editorial-luxury-redesign-and-new-sections/` (6 phase). Thay đổi chưa commit tại thời điểm viết mục này.

### Tính năng

| Phase | Nội dung |
|-------|----------|
| P1 | Token editorial monochrome: nền `#FAF8F5`, chữ `#111111`, bo góc 2px, không shadow. Font Playfair Display cho tiêu đề (`--font-display`, subset vietnamese). Nút public dùng chung `public-button.module.css` |
| P2 | API: section `CampaignBanner`, `Marquee`, `Gallery` (nguồn `latest`, `collection`, `manual`), `NewsletterSignup`. Settings `newsletterConsent` và `newsletterConsentVersion`. Route `POST /api/public/newsletter`, `GET /api/admin/newsletter`, xuất CSV, huỷ đăng ký, xoá cứng |
| P3 | Re-skin shell và trang public: header, footer, `/`, `/looks`, `/look/[slug]`, `/collections`, 404. Lookbook đổi font, giữ layout đo sẵn |
| P4 | Renderer cho 4 section mới, restyle 7 section cũ. Hero có lớp phủ đủ tương phản trên ảnh sáng. Form bản tin: Server Action, PRG, gửi được khi tắt JS |
| P5 | Re-skin admin. Trang `/admin/newsletter`. Mục đồng ý bản tin trong Cài đặt |
| P6 | E2E cho luồng mới, sửa spec cũ theo bố cục mới, tài liệu |

- Bố cục trang chủ mặc định đổi thành năm section: `FeaturedLookbook`, `CollectionTiles`, `OutfitList`, `Gallery`, `NewsletterSignup`. Bố cục đã đăng không đổi.
- Form bản tin chỉ hiện khi admin đã lưu câu đồng ý. Đăng ký single opt-in, ô đồng ý không tick sẵn, bản ghi lưu câu đồng ý đã tick (không lưu IP).
- Admin xuất CSV (có BOM, chặn công thức), huỷ đăng ký là thao tác mặc định, xoá cứng cần xác nhận.
- Chi tiết kỹ thuật: [Kiến trúc, mục Bản tin](./system-architecture.md#bản-tin-newsletter) và [Quy chuẩn, mục Editorial](./code-standards.md#editorial-chữ-nhãn-nút).

### Sửa lỗi và điều chỉnh sau review

- Trang `/` phát ra năm `<link rel="preload" as="image">`, plan chỉ cho một. Card chỉ eager khi là ô đầu của grid LCP. Lookbook dùng prop `preload` của `next/image`. Kiểm bằng curl ngày 2026-11-08: còn một preload.
- Gallery nguồn `latest` không còn lặp outfit đang hiện ở `FeaturedLookbook` (cùng trang).
- Thông báo kết quả form nhận focus để trình đọc màn hình đọc được. Ô email có `aria-describedby` khi sai.
- Khách gửi form khi câu đồng ý vừa đổi (409) thấy thông báo riêng (`stale`) và cache trang chủ được làm mới.
- Section có tiêu đề trong panel (`CampaignBanner`, `NewsletterSignup`) đặt tên vùng qua `labelledBy`.
- Hằng trùng (giới hạn email, độ dài mã section) gom về `packages/shared`.
- Menu public: `.nav` của header không còn `overflow-x: auto` nên link không bị cắt ở 320px. Lỗi này được tester ghi nhận trước khi sửa. Sau sửa, e2e public 61/61 xanh.
- Admin: tiêu đề và logo đăng nhập dùng `--font-weight-display`. Nút xoá người đăng ký dùng `btnDanger`, đổi chữ khi đang xử lý, ô lọc là "Tìm".

### Kiểm chứng

| Hạng mục | Kết quả | Nguồn |
|----------|---------|-------|
| Unit: `packages/shared` / `apps/api` / `apps/web` | 164 / 223 / 664, xanh | `fullstack-developer-261108-review-fixes.md`. Không chạy lại trong lượt viết tài liệu |
| E2E spec mới: newsletter-signup, newsletter-admin, editorial-sections-render | 6 + 8 + 9 = 23 test, xanh | `tester-261108-editorial-redesign-e2e.md` |
| E2E spec cũ | Sửa theo Q3 (bố cục mặc định) và dữ liệu. Chi tiết trong báo cáo tester | Như trên |
| E2E toàn bộ (`pnpm e2e`, không `--no-deps`) | 111/111 xanh: public 61, admin-shell, visual 4/4, chuỗi content gồm 3 spec mới | `tester-261108-editorial-redesign-e2e.md`, `fullstack-developer-261108-e2e-closeout.md` |
| Visual lookbook | 4/4 xanh sau khi chụp lại baseline một lần, sau khi chủ repo duyệt ảnh. Báo cáo tester ghi cặp dramatic 390 lệch layout (cột ngắn hơn 16 px); chưa có báo cáo xác nhận đã sửa, cần rà lại | `visuals/` trong thư mục plan |
| Đo trên stack compose prod (2026-11-08) | LCP `/` 328-368 ms, CLS 0, 1 ảnh preload, bundle `/` 199,8 KiB (baseline 199,1), Playfair vietnamese preload, smoke chuỗi IP PASS | `tester-261108-editorial-redesign-e2e.md`, mục Prod verification |
| Chưa chạy | axe trên 6 trang × 2 theme (chưa có `@axe-core/playwright`, plan không thêm dependency); đo pixel nền hero (chưa publish HeroSlider, tính theo công thức 5,10:1) | Ghi trong Roadmap |

Báo cáo kiểm tra UI ghi 20/26 mục đạt lúc chạy. Một số mục đã sửa sau đó (CTA `btnDanger`, nhãn "Tìm", tiêu đề admin, `labelledBy` của banner). Mục còn mở ghi ở [Roadmap](./development-roadmap.md#đợt-editorial-và-bản-tin).

### Lưu ý khi nâng cấp

- Không có migration DB. Trường mới trong Settings đều optional. Collection `newsletter_subscribers` được tạo khi có đăng ký đầu tiên.
- Trang chủ không hiện form bản tin cho đến khi admin lưu câu đồng ý trong Cài đặt. Câu mặc định trong code chỉ là gợi ý, chưa lưu thì không hiện.
- Biến môi trường mới: `NEWSLETTER_RATE_LIMIT_WINDOW_MINUTES` (mặc định 15) và `NEWSLETTER_RATE_LIMIT_MAX_PER_IP` (mặc định 10). Có trong `.env.example`, `apps/api/.env.example` và compose. Hướng dẫn proxy và staging: [Triển khai](./deployment-guide.md).
- Bộ đếm limiter nằm trong RAM của API. Khởi động lại API thì bộ đếm reset.
- Form bản tin bật/tắt bằng công tắc trong Cài đặt. Lưu khi công tắc tắt thì xoá câu đồng ý. `newsletterConsentVersion` vẫn giữ và tăng đơn điệu khi bật lại.

### Đã biết (chưa xử lý)

- Q4: câu đồng ý và link chính sách bảo mật chưa chốt. Site chưa có trang chính sách. Cần chủ repo duyệt chữ và nên có luật sư xem trước khi go-live.
- Chưa có double opt-in và link huỷ tự phục vụ. Hệ thống hiện chỉ lưu danh sách, chưa gửi email.
- Smoke chuỗi IP (Caddy, hai nguồn, XFF) chưa chạy. Chưa nên mở form bản tin ra production trước khi chạy.

## Trang chủ section, bộ sưu tập và editor (2026-11-07)

Phạm vi: `apps/api`, `apps/web`, `packages/shared`, `e2e`, `docs`. Kế hoạch: `plans/261107-1341-homepage-sections-and-collections/` (7 phase). Thay đổi chưa commit tại thời điểm viết mục này.

### Tính năng

| Phase | Nội dung |
|-------|----------|
| P1 | Hợp đồng dùng chung: bộ sưu tập, bố cục trang chủ (7 loại section), revalidate có `tags`, settings mới. Checklist UI và số đo bundle "trước" |
| P2 | API bộ sưu tập (`/api/admin/collections`, `/api/public/collections`), bố cục (`/api/admin/home/*`, `/api/public/home`), đăng giữ một bản trước, hoàn tác (`restore-previous`), reset |
| P3 | Admin bộ sưu tập (danh sách, form, ảnh bìa, gán outfit, Lên/Xuống, xoá có usage). Trang `/collections` và `/collections/[slug]` |
| P4 | Renderer section và trang chủ public: slider có nút tạm dừng, tab băng chuyền bằng radio (không cần JS), FAQ `<details>` với JSON-LD `FAQPage`, lookbook dùng `h2` và trang chủ có một `h1` |
| P5 | Dải thông báo toàn site (mặc định tắt), link Bộ sưu tập trên header và footer tự ẩn khi chưa có bộ sưu tập đã đăng, footer cấu hình được trong Cài đặt |
| P6 | Trình soạn trang chủ `/admin/home` và xem trước `/admin/home-preview`. Kéo thả (bàn phím và chuột), nút Lên/Xuống, tab Chỉnh sửa ⇄ Xem trước dưới 1024px, toast "Hoàn tác" khi đăng |
| P7 | E2E: project `content` (setup, 5 spec, teardown; chạy nối tiếp). Số đo lại bundle, tài liệu |

### Kiểm chứng

- Unit: `packages/shared` 126, `apps/api` 183, `apps/web` 572 test; e2e 88/88. Chi tiết ở [Roadmap, số liệu và ngân sách](./development-roadmap.md#số-liệu-và-ngân-sách).
- E2E: 88 test (65 project cũ, 23 project `content` gồm `content-setup` và `content-cleanup`).
- Visual: 4/4 xanh, không cập nhật snapshot.
- First Load JS (encoded, KiB): `/` 196,0 → 199,1 (ngân sách +15 KB, đạt); `/looks` 194,0 → 194,0.
- Lighthouse CLI chưa chạy; accessibility kiểm bằng axe-core (xem roadmap).

### Sửa lỗi và điều chỉnh

- Trang sửa bộ sưu tập crash do truyền hàm từ Server Component sang Client Component. Đã sửa: panel tự dựng link phân trang từ `collectionOutfitsPageHref`.
- Client bundle: module `'use client'` import giá trị từ barrel `@under30ss/shared` kéo theo zod và toàn bộ schema, làm tăng bundle public. Đã chuyển sang import kiểu type hoặc module client-safe (`apps/web/src/components/public/home-path.ts`). Quy tắc: [Code standards](./code-standards.md#client-component-và-barrel-shared).
- Publish bản nháp trùng bản đang đăng là no-op (200, giữ `previous`, không revalidate). Trước đây có thể ghi đè `previous` bằng bản giống hệt.
- Thêm outfit vào bộ sưu tập: giới hạn 24 bộ sưu tập mỗi outfit (400 `VALIDATION_ERROR`). Bộ sưu tập bị xoá giữa chừng thì gỡ các id vừa thêm (race cleanup).
- Link mạng xã hội mở cùng tab (`PublicSmartLink` `newTab`, chỉ cho URL ngoài).

## Refactor giao diện client và admin (2026-11-07)

Phạm vi: `apps/web`, `apps/api`, `packages/shared`, `e2e`. Kế hoạch: `plans/261107-0913-professional-ui-refactor-client-admin/` (7 phase). Thay đổi chưa commit tại thời điểm viết mục này.

### Tính năng

| Phase | Nội dung |
|-------|----------|
| P1 | Token chia 3 file (`design-tokens.css`, `client-theme-tokens.css`, `admin-theme-tokens.css`). Primitive chuyển động CSS. Baseline visual lookbook (`[data-lookbook]`) |
| P2 | API `GET /api/public/outfits?page&size` và `GET /api/admin/stats`. Settings thêm `looksPageSize`, `relatedOutfitsCount`. Index `{ status, updatedAt, _id }`. Revalidate thêm `/looks` và tag `public-settings`. Bốn biến env mới |
| P3 | Shell public: header ẩn khi cuộn xuống, hiện khi cuộn lên, footer có link. Trang `/looks` phân trang phía server. Breadcrumb, mục "Outfit khác", 404 public |
| P4 | Lookbook: connector vẽ một lần khi có `data-ready`, không vẽ lại khi đổi kích thước. Route fade. Hover giữ hiệu ứng phóng ảnh và làm mờ món khác |
| P5 | Shell admin: sidebar, rail thu gọn, drawer trên mobile. Dark mode ba trạng thái (`admin-theme`). Trang Tổng quan `/admin`. URL cũ `/admin?q|status|page` chuyển 307 sang `/admin/outfits`. Toast, trang đăng nhập làm lại, skeleton |
| P6 | Danh sách outfit tại `/admin/outfits` (dạng card dưới 768px). Editor, settings (hai trường số trang mới), users theo breakpoint |
| P7 | Playwright: thêm project `admin-shell`, spec responsive và spec theme/drawer. Cập nhật các spec cũ theo route mới |

Dependency mới trong `apps/web`: `lucide-react@1.70.0`, `motion@14.10.1`.

### Sửa lỗi và điều chỉnh

| Mục | Thay đổi |
|-----|----------|
| Tương phản admin | `--admin-border-strong` (sáng) từ `#a8a29e` (2.52:1 trên nền trắng, không đạt) lên `#8a827c` (3.77:1, đạt ngưỡng 3:1 cho thành phần UI). Xem `design-palette-and-contrast.md` |
| Chiều cao điều khiển admin | `--admin-control-height` từ 40px lên 44px, đạt vùng chạm tối thiểu |
| Toast | Chỉ báo thành công. Lỗi hiện inline, không lặp trên hai kênh `role="alert"` (review 2026-11-07) |
| Drawer | Dùng `<dialog>` với `showModal()` qua `useModalDialog`, trả focus khi đóng, đóng khi đổi route |
| Lookbook | Ảnh lỗi được coi là sẵn sàng, connector không bị ẩn vĩnh viễn. `ready` không quay lại `false` |
| Backdrop admin | `::backdrop` dùng token `--admin-backdrop` thay màu thô |
| SEO `/looks` | Có mô tả dự phòng khi `seoDescription` trống (`build-looks-metadata.ts`) |
| Cache settings | Lưu settings gọi `revalidateTag('public-settings')` ngoài `revalidatePath` |
| API list | `page` có trần `MAX_LIST_PAGE` (100000) để `skip` không tràn. Thêm index compound cho truy vấn public |
| Breadcrumb | `aria-label` tiếng Việt ("Đường dẫn trang") |
| E2E teardown | File trạng thái outfit test chỉ bị xoá sau khi xoá outfit thành công. Lần chạy sau thử lại thay vì mất dấu |

### Khác với kế hoạch ban đầu

- Không có `loading.tsx` ở `(protected)/`. Tổng quan dùng `Suspense` trong `page.tsx`, vì loading boundary làm redirect thành 200 kèm meta refresh.
- Dark mode admin dùng khối `[data-theme]`, không dùng `light-dark()`. Next (lightningcss) hạ cấp hàm này.
- Connector dùng thuộc tính `data-ready` (không phải `data-drawn`).
- Bỏ hiệu ứng nhích lên khi hover món trong lookbook, vì làm lệch đường chỉ khỏi ảnh.
- Header public không có nút menu. Hai link hiện thẳng ở mọi màn hình.
- Thẻ "Thiếu link affiliate" chỉ hiện số, chưa có bộ lọc riêng.

### Kiểm thử

| Hạng mục | Kết quả |
|----------|---------|
| Unit shared | 37 pass (trước: 32) |
| Unit api | 102 pass (trước: 83). Lần chạy đầu có một lần worker crash ở `auth-cookie-flags.test.ts`, lần chạy lại 102/102 |
| Unit web | 265 pass (trước: 166) |
| E2E | 65 passed (trước: 17), gồm visual 4 với baseline P1 |
| Lighthouse SEO (dev mode) | `/`, `/looks`, `/look/dramatic`: 100 mobile và desktop |

### Lưu ý khi nâng cấp

- API tự tạo index `{ status, updatedAt, _id }` khi khởi động. Không cần thao tác tay.
- Bốn env mới đã có trong `.env.example`, `apps/api/.env.example` và `infra/docker-compose.yml`: `PUBLIC_LOOKS_PAGE_SIZE`, `PUBLIC_RELATED_OUTFITS_COUNT`, `PUBLIC_PAGE_SIZE_MAX`, `ADMIN_STATS_RECENT_COUNT`.
- Cookie mới `admin-theme` và `admin-sidebar` không yêu cầu đăng nhập lại.
- URL `/admin?q|status|page` cũ được chuyển sang `/admin/outfits`. Bookmark cũ vẫn dùng được.

## v1 (2026-11-07)

Bản đầu tiên của Under30ss Shop the look: lookbook dựng từ dữ liệu, admin quản lý outfit và ảnh, triển khai bằng Docker Compose với Caddy. Hoàn thành qua 7 phase (P1 đến P7), kế hoạch tại `plans/261106-1201-under30ss-shop-the-look/`.

### Tính năng

| Phase | Nội dung | Ngày hoàn thành |
|-------|----------|-----------------|
| P1 | Nền tảng monorepo (pnpm workspace), `packages/shared` (schema Zod, DTO, hằng API), Dockerfile api và web, Compose dev, Caddy, RustFS | 2026-11-06 |
| P2 | Backend Express 5: API public và admin, session, rate limit đăng nhập, upload ảnh (sharp → WebP), revalidate, seed | 2026-11-06 |
| P3 | Ảnh mẫu và seed: script xử lý ảnh trong `scripts/assets/`, `seed/sample-outfits.json`, `--image-root` | 2026-11-06 |
| P4 | Lookbook UI: người mẫu ở giữa, món hai bên, connector bằng SVG, hotspot, hover hai chiều | 2026-11-06 |
| P5 | Trang public và SEO: `/`, `/look/[slug]`, sitemap, robots, metadata, JSON-LD, revalidate theo sự kiện | 2026-11-06 |
| P6 | Admin UI `/admin`: đăng nhập, danh sách outfit phân trang phía server, editor (upload, đặt điểm neo, xem trước, lưu), settings, quản lý admin | 2026-11-06 |
| P7 | Tích hợp: compose prod, sao lưu, Playwright e2e, ảnh so sánh, Lighthouse, tài liệu | 2026-11-06 đến 2026-11-07 |

### Bảo mật

- Ba limiter đăng nhập (theo IP, theo IP + email, theo email từ mọi IP) và cookie thiết bị `u30.dev` ký HMAC. Chi tiết trong [Kiến trúc, mục xác thực](./system-architecture.md#xác-thực-và-giới-hạn-đăng-nhập).
- Hàng đợi argon2 có giới hạn đồng thời và độ dài hàng đợi. Quá tải trả 503.
- Kiểm `Origin` cho method ghi, chỉ nhận JSON (trừ multipart upload), `helmet`.
- Caddy chặn method ghi tới `/media`, trả 413 dạng JSON khi body quá giới hạn, không chuyển `/api/health` ra ngoài.
- Production: Mongo bật auth, không publish cổng Mongo và RustFS, cookie `secure`, HTTPS qua Caddy.
- Mật khẩu admin không nhận qua tham số dòng lệnh.

### Sửa lỗi và điều chỉnh sau review (P7, 2026-11-06)

Nguồn: báo cáo `code-reviewer-261106-1741-p7-rereview.md` và `fullstack-developer-261106-1743-p7-rereview-fixes.md`.

| Mã | Thay đổi |
|----|----------|
| M1 | Thêm cookie thiết bị `u30.dev`. Thiết bị đã đăng nhập thành công bỏ qua limiter theo email. Cảnh báo log khi limiter này chạm trần. Giảm nguy cơ một kẻ tấn công từ vài IP khoá admin |
| M2 | Build index partial unique của `featured` khi khởi động. Lỗi thì API không khởi động. Truy vấn featured có sắp xếp theo `updatedAt` |
| L1 | `/media` bỏ query string (rewrite `{path}` kèm `?`). Thêm `X-Content-Type-Options: nosniff` |
| L2 | Email rỗng hoặc sai kiểu không còn dùng chung một bucket toàn cục ở limiter theo email |
| L3 | Phản hồi 429 và 5xx không tính là lần đăng nhập sai |
| L4 | Cùng một thông điệp "vượt dung lượng" ở Caddy và API (`FILE_TOO_LARGE_MESSAGE`) |
| L5 | Warm-up hash giả khi khởi động, để lần đầu đăng nhập email lạ không chậm hơn |
| L6 | Guard đường dẫn ảnh seed dùng `realpath`. Tên file bắt đầu bằng `..` không còn bị chặn nhầm |
| L7 | Phản hồi 405 ở `/media` có header `Allow: GET, HEAD` |
| L9 | Thêm test chuẩn hoá email (hoa, thường, khoảng trắng dùng chung bucket) |
| Caddy | Ghim image `caddy:2.11.9` (trước là `caddy:2`) |
| Test | Tách ba file test vượt 200 dòng. Không mất test nào |
| Lint | Xoá import và biến thừa trong test. `pnpm lint` 0 cảnh báo |

Đã sửa thêm trong P7:
- `infra/docker-compose.prod.yml`, `infra/.env.prod.example`: override production, Mongo auth, không publish cổng Mongo và RustFS, Caddy trên 80 và 443.
- `infra/backup/backup-mongo-and-bucket.sh`: sao lưu Mongo và bucket, có khôi phục bằng lệnh trong header script.
- `e2e/`, `playwright.config.ts`: Playwright cho luồng admin, public, viewport, chế độ không JS, ảnh so sánh.

### Lookbook khớp ảnh mẫu (P7, 2026-11-06)

Nguồn: `fullstack-developer-261106-1800-lookbook-match-reference.md`.

- Connector chuyển từ quadratic sang cubic Bézier. Đường rời thẻ theo phương ngang, cong xuống hoặc lên theo vị trí điểm neo. Đầu mũi tên nằm đúng điểm neo.
- Hotspot trong suốt khi nghỉ. Khi món được chọn hiện vòng tròn nhỏ. Thêm halo sáng quanh SVG.
- Subtitle chữ nghiêng (italic).
- Tỉ lệ cột 31/44/25 (trước 29/42/29). Cỡ tiêu đề `clamp(11px, 1.9vw, 18px)`. `--lookbook-curve-ratio` 0.45 (trước 0.35). Các giá trị này nằm trong `apps/web/src/styles/design-tokens.css`.
- Dưới 640 px: ẩn thread, hiện pin cố định trên hotspot. Mô tả ẩn (có chủ đích).

### Kiểm chứng ở thời điểm phát hành

| Hạng mục | Kết quả |
|----------|---------|
| Unit test shared | 32 pass |
| Unit test api | 83 pass |
| Unit test web | 166 pass |
| E2E Playwright | 17/17 pass (chạy 2026-11-07) |
| Lighthouse SEO và accessibility | 100 (đo 2026-11-06), desktop và mobile, `/` và `/look/dramatic` |
| Caddy | `/api/health` từ ngoài trả 404. 413 trả JSON `PAYLOAD_TOO_LARGE`. `/media` chỉ GET và HEAD |

### Lưu ý khi nâng cấp lên v1

- Sau khi lên bản có cookie thiết bị, mỗi admin đăng nhập lại một lần để nhận cookie `u30.dev`.
- Biến mới `LOGIN_DEVICE_COOKIE_MAX_AGE_DAYS` (mặc định 90). Đã có trong `.env.example`, `apps/api/.env.example`, service `api` của compose.
- Compose prod yêu cầu biến `MONGO_ROOT_USER`, `MONGO_ROOT_PASSWORD`, `SITE_ADDRESS` (xem [Triển khai](./deployment-guide.md#2-tạo-envprod)).
- Volume Mongo đã có từ stack dev (không auth) không tự chuyển sang auth. Xem xử lý trong [Triển khai, xử lý sự cố](./deployment-guide.md#xử-lý-sự-cố).
- Dữ liệu seed mẫu ở trạng thái `draft` (link affiliate để trống). Cần điền link và anchor rồi publish.

### Đã biết (chưa xử lý trong v1)

Chi tiết và điều kiện mở nằm trong [Roadmap, mục việc hoãn](./development-roadmap.md#việc-hoãn-sang-sau-v1).

- Object S3 không được xoá khi xoá outfit hoặc thay ảnh (L8).
- Thông báo lỗi theo trường từ server còn một phần bằng tiếng Anh (L9, một phần).
- Hai admin đặt nổi bật đồng thời: editor bên thua hiển thị trạng thái cũ tới khi tải lại.
- Chưa test HTTPS thật và domain thật (chưa có VPS).
- Ảnh người mẫu hiện là ảnh cắt tạm. Ảnh sạch và link affiliate thật do bên nội dung (Kim) cung cấp.
