# Phase 03 — API: danh mục sản phẩm, nhập Google Sheet, tải ảnh từ link

## Context Links
- [plan.md](./plan.md) · [phase-01](./phase-01-shared-contracts-and-wiring.md)
- Hợp đồng: `packages/shared/src/product-contract.ts`, `sheet-import-contract.ts`, `outfit-schemas.ts`
- Mẫu: `apps/api/src/services/collection-service.ts`, `routes/admin-collection-routes.ts`, `services/media-service.ts` (`storeImage`), `routes/admin-media-routes.ts`, test `apps/api/test/collections-admin-crud.test.ts`, `media-upload.test.ts`

## Overview
- Priority P1. Status: Done. Owner: agent B. Song song với P2, P4–P6.
- SOP bước 1–2 sống trong Sheet: `0. product` (mã, link affiliate, ảnh `IMAGE()`, giá, đã bán, tồn kho, biến thể, hoa hồng, ghi chú) và `2. outfit_product` (mã outfit, mã SP, biến thể, thứ tự, tên hiển thị, có trên lookbook, X/Y 0–1). Website cần danh mục và đường nhập từ Sheet.

## Key Insights
- Không đọc được Sheet thật: nhận cột theo tên tiêu đề với bảng alias, bỏ dấu/hoa thường; preview cho admin thấy cột đã nhận.
- Xuất CSV từ Sheets làm mất URL trong ô `IMAGE()`. Hướng dẫn admin bật "Hiện công thức" rồi copy; parser rút URL từ `=IMAGE("...")`.
- `updateMany` có timestamps sẽ đổi `updatedAt` → đảo feed. Lan giá dùng `timestamps: false`.
- Revalidator cắt ở 50 path mỗi lần gọi → chia lô.
- Món luôn cần ảnh (S3 `public/`). Tạo món mới khi nhập mapping cần tải ảnh shop qua link → bắt buộc chống SSRF.

## Requirements
### Danh mục (`/api/admin/products`, sau `requireAdmin`)
- Model `models/product-model.ts`: các trường `ProductInput` + `affiliateUrlKey` (từ `normalizeAffiliateUrlKey`), timestamps. Index: `code` unique; `affiliateUrlKey` unique partial (`$type: 'string'`, chỉ lưu khi khác rỗng); `updatedAt`. Thêm `ProductModel.createIndexes()` vào `ensureContentIndexes` (`db/mongo-connection.ts`).
- `GET /` (`adminProductListQuerySchema`): `q` khớp code/name/affiliateUrl (escape regex), `flashSale=true`, phân trang như danh sách outfit (`ADMIN_PAGE_SIZE_*`), sắp xếp `code` tăng dần; mỗi phần tử có `usageCount` (đếm outfit có `items.productCode`; một aggregate cho cả trang).
- `POST /` → 201 `ProductWriteResponse`; `GET /:id`; `PUT /:id` (thay toàn bộ, trường thiếu → `$unset`); `DELETE /:id` → 204 (món giữ dữ liệu đã chép); `GET /by-code/:code` (chuẩn hoá in hoa) → `ProductDto` hoặc 404; `GET /:id/usage` → `ProductUsageResponse`.
- Trùng mã → 409 `fields.code` "Mã SP <code> đã có". Trùng link → 409 `fields.affiliateUrl` "Link đã dùng cho mã <code khác>".
- Lan dữ liệu (service riêng `product-propagation-service.ts`): sau tạo/sửa/nhập, với món có cùng `productCode`: `price` (không có → bỏ), `isFlashSale` (true → set, false → bỏ), `affiliateUrl` chỉ khi SP có link khác rỗng. Chỉ ghi outfit thực sự đổi (so sánh trong JS rồi `updateMany` theo `_id` với `arrayFilters`), `timestamps: false`. Revalidate outfit `published` bị đổi bằng `outfitRevalidationFor`, chia lô ≤ 10 outfit mỗi lần gọi. Trả `propagatedOutfits`.

### Nhập Sheet (`/api/admin/sheet-import/...`, thư mục `services/sheet-import/`)
- Parser thuần, có unit test: tách TSV/CSV (tự nhận tab hay phẩy theo dòng đầu không rỗng; nháy kép RFC 4180; CRLF; bỏ dòng rỗng cuối), chuẩn hoá tiêu đề (bỏ dấu tiếng Việt kể cả đ→d, hoa thường, gộp ký tự không phải chữ số thành 1 khoảng trắng), dò hàng tiêu đề trong 10 dòng đầu (hàng có nhiều alias khớp nhất, tối thiểu 2), ô: `extractImageUrl` (`=IMAGE("url"[,…])` hoặc URL https thô), `parseVnd` (`289.000đ`, `289,000`, `289000 VND`, `289k`, `1,2tr`; rỗng → không có; không hiểu → lỗi hàng), `parseCount`, `parseBool` (x, có, yes, true, 1, ✓, ✔ / rỗng, không, no, false, 0), `parseRatio` (0–1; `50%`/số 1–100 hiểu là phần trăm; dấu phẩy thập phân), `parseSide` (trái/left/l/t, phải/right/r/p), `parseCommission` (`10%` → percent; `15.000đ` → vnd; số trơn → giá trị, đơn vị để trống + cảnh báo "chưa xác minh đơn vị hoa hồng").
- Alias (đã chuẩn hoá) tab `0. product`: code: `ma sp`, `ma san pham`, `ma`, `code`, `sku`, `id`; name: `ten`, `ten sp`, `ten san pham`, `san pham`, `name`; affiliateUrl: `link affiliate`, `link aff`, `affiliate`, `aff link`, `link`; imageUrl: `anh`, `hinh`, `hinh anh`, `anh san pham`, `image`; price: `gia`, `gia ban`, `gia hien hanh`, `price`; soldCount: `da ban`, `so da ban`, `luot ban`, `sold`; stock: `ton kho`, `ton`, `so luong ton`, `stock`; variants: `bien the`, `mau`, `mau sac`, `variant`, `variants`; commission: `hoa hong`, `commission`; note: `ghi chu`, `note`, `luu y`; flashSale: `flash sale`, `flashsale`. Bắt buộc: code. Cột không nhận được → `unknownHeaders`.
- Tab `0. product` (`productSheetImportRequestSchema`): upsert theo mã. Tạo cần tên; sửa: ô rỗng giữ giá trị cũ. `isFlashSale`: có cột flash → theo cột (rỗng = false); không có cột → true nếu ô giá hoặc ghi chú chứa "flash", còn lại giữ nguyên. Mã trùng trong dữ liệu dán → lỗi hàng sau. Link trùng với mã khác (trong dán hoặc DB) → lỗi hàng. Hàng không đổi → `unchanged`. Kiểm từng hàng bằng `productInputSchema`.
- Tab `2. outfit_product` (`mappingSheetImportRequestSchema`): alias outfitNumber: `ma outfit`, `so outfit`, `outfit`, `id outfit`; productCode: như code; variant; order: `thu tu`, `stt`, `order`; displayName: `ten hien thi`, `ten tren lookbook`, `display name`; onLookbook: `co tren lookbook`, `tren lookbook`, `hien tren lookbook`, `lookbook`, `hien thi`; side: `ben`, `cot`, `side`; x: `x`; y: `y`. Bắt buộc: productCode. Có cột outfit → chỉ lấy hàng khớp số (chấp nhận `15`, `#15`); hàng khác → `skip`.
  - Outfit theo số không có → 404. Ghép món theo `productCode` (món đầu tiên trùng mã). Cập nhật: name ← displayName (khác rỗng), variant, `hidden = !onLookbook` (khi có cột), anchor ← X/Y ×100 (khi đủ cả hai và hợp lệ), side/order (khi có cột). Lấy giá/flash/link từ danh mục nếu mã có trong danh mục.
  - Món chưa có: tạo mới nếu danh mục có `imageUrl` (preview: `create` kèm thông báo "Sẽ lấy ảnh shop"; apply: tải ảnh, lỗi tải → hàng `error`); không có ảnh → `error` "Chưa có món và chưa có link ảnh shop — tải ảnh thẻ trước". Món mới: name = displayName || tên SP, các trường từ danh mục, side theo cột hoặc cân hai bên, order theo cột hoặc nối cuối.
  - Món trong outfit có mã nhưng không có trong mapping → `messages` cấp import (không đổi gì).
  - Trước khi ghi, kiểm kết quả bằng `outfitUpdateSchema` (luật đăng, tối đa 30 món); lỗi → không ghi gì, trả `messages`. Ghi bằng `updateOutfit` sẵn có (P2 sở hữu file; chỉ gọi hàm export) rồi revalidate nếu `published`. Dựng body PUT từ toàn bộ outfit hiện tại (giữ `seoDescription`, `number`, `showArrows`, `status`; bỏ `collectionIds` để giữ thành viên), chỉ thay `items`: P2 đổi PUT để trường `seoDescription` thiếu thì bị xoá.
- Route: `POST /products/preview|apply`, `POST /mapping/preview|apply`. Preview không ghi DB, không tải ảnh. Apply tính lại từ đầu (không trạng thái giữa hai lần gọi). Trả `SheetImportResult`.

### Tải ảnh từ link
- `services/remote-image-fetch-service.ts`: chỉ `https:`, không user/pass, cổng 443; resolve DNS và chặn mọi địa chỉ nội bộ/đặc biệt bằng `net.BlockList` (IPv4: 0/8, 10/8, 100.64/10, 127/8, 169.254/16, 172.16/12, 192.0.0/24, 192.0.2/24, 192.168/16, 198.18/15, 198.51.100/24, 203.0.113/24, 224/4, 240/4; IPv6: ::/128, ::1/128, fc00::/7, fe80::/10, ff00::/8, 2001:db8::/32, và IPv4-mapped kiểm như IPv4). Kiểm tại lúc kết nối (`lookup` tuỳ biến của `https.request`) để chống DNS rebinding. Tối đa 3 redirect (kiểm lại từng bước), timeout `REMOTE_IMAGE_FETCH_TIMEOUT_MS`, dung lượng ≤ giới hạn upload hiện hành (dùng cách media route đang tính), `content-type` bắt đầu `image/`. Header `User-Agent: Under30ssImageFetcher/1.0`. Thiết kế để test được không cần mạng (inject `lookup`/`request`).
- `POST /api/admin/media/from-url` (`mediaFromUrlRequestSchema`) trong `routes/admin-media-routes.ts` → 201 `MediaUploadResponse` qua `storeImage`. Lỗi → 400 `VALIDATION_ERROR` `fields.url` tiếng Việt ("Link ảnh phải là https", "Không tải được ảnh từ link này", "Link không trỏ tới ảnh", "Ảnh vượt dung lượng cho phép").

## Related Code Files
- Sở hữu: `apps/api/src/models/product-model.ts`, `services/product-*.ts`, `services/sheet-import/**`, `services/remote-image-fetch-service.ts`, `routes/admin-product-routes.ts`, `routes/admin-sheet-import-routes.ts`, `routes/admin-media-routes.ts`, `db/mongo-connection.ts` (chỉ thêm index), test mới `apps/api/test/products-*.test.ts`, `sheet-import-*.test.ts`, `remote-image-fetch*.test.ts`, `media-from-url.test.ts`.
- Chỉ đọc/gọi: `outfit-service.ts` (P2), `outfit-model.ts`, `outfit-mapper.ts`, `revalidate-web-service.ts`, `create-app.ts`, `packages/shared/**`. Cần đổi → báo lại.

## Implementation Steps
1. Model + service + route danh mục + lan dữ liệu + test.
2. Parser thuần + test bảng (nhiều dạng tiêu đề, ô `IMAGE()`, giá, tỉ lệ).
3. Nhập tab product + test (preview không ghi, apply idempotent, trùng mã/link, cảnh báo hoa hồng, lan giá sang outfit, không đổi `updatedAt` outfit).
4. Tải ảnh an toàn + route + test (IP nội bộ, redirect sang nội bộ, http, quá dung lượng, không phải ảnh, thành công).
5. Nhập mapping + test (ghép theo mã, X/Y, ẩn món, tạo món bằng ảnh shop giả lập, luật đăng chặn ghi, hàng outfit khác bị skip).
6. `pnpm --filter @under30ss/api typecheck` + `test` đạt.

## Todo List
- [ ] Danh mục CRUD + usage + by-code
- [ ] Lan giá/link + revalidate theo lô
- [ ] Parser Sheet
- [ ] Nhập tab product
- [ ] Tải ảnh từ link + route
- [ ] Nhập tab mapping
- [ ] Test, typecheck

## Success Criteria
- Test API đạt toàn bộ; mỗi quy tắc trên có test. Không thêm dependency.

## Risk Assessment
- Alias lệch Sheet thật → preview liệt kê cột nhận/không nhận; dễ bổ sung alias.
- Ảnh shop sai biến thể → thông báo hàng nhắc kiểm ảnh thẻ.

## Security Considerations
- SSRF: kiểm IP lúc kết nối, chặn redirect, giới hạn thời gian/dung lượng; chỉ admin. Regex tìm kiếm phải escape. Không log nội dung dán.

## Next Steps
- P6 dựng UI danh mục và nhập; P4 dùng `by-code` và `media/from-url`.
