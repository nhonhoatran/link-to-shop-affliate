# Phase 08 — Tự động hoá các bước làm tay còn lại

## Context Links
- [plan.md](./plan.md) · phase 03 (nhập Sheet, tải ảnh an toàn), phase 05 (trang vận hành)
- Chủ repo yêu cầu 2026-11-30: "nghiên cứu mà làm tối ưu tự động hoá được thì cứ tự động hoá".
- Tài liệu: [Sheets API values.get](https://developers.google.com/sheets/api/reference/rest/v4/spreadsheets.values/get) (`valueRenderOption=FORMULA` trả công thức), OAuth 2.0 server-to-server (JWT RS256 → `https://oauth2.googleapis.com/token`). [TikTok Direct Post](https://developers.tiktok.com/docs/en/content-posting-api-reference-direct-post): client chưa audit chỉ đăng chế độ riêng tư.

## Overview
- Priority P2. Status: Done. API (agent F) chạy ngay; web (agent G) sau khi P5 xong.

## Key Insights
- Việc tay tốn nhất: copy Sheet có "Hiện công thức" rồi dán; mở từng link affiliate để kiểm đích; chép X/Y 0–1 về Sheet; tự đối chiếu mốc tiến độ.
- `FORMULA` giữ link `IMAGE()` nhưng số/phần trăm ra dạng thô (10% → 0.1). Đọc hai lần (`FORMATTED_VALUE` + `FORMULA`) rồi chỉ lấy ô công thức bắt đầu `=IMAGE(`.
- Không tự động: đăng TikTok (API chưa audit chỉ đăng riêng tư, comment ghim và nhãn AI vẫn làm tay), số liệu TikTok/Metricool (cần API trả phí/duyệt), tạo ảnh AI (SOP dùng ChatGPT; cần key + chi phí), tách nền AI (cần model), cào giá shop (điều khoản, dễ vỡ).

## Requirements
### A. Đồng bộ trực tiếp từ Google Sheet (chỉ đọc)
1. Env API (tuỳ chọn, cả ba hoặc không gì): `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (PEM, `\n` thoát). `GOOGLE_SHEETS_PRODUCT_RANGE` (mặc định `0. product`), `GOOGLE_SHEETS_MAPPING_RANGE` (mặc định `2. outfit_product`). Thiếu một phần → lỗi khởi động rõ ràng. Thêm vào `.env.example`, `apps/api/.env.example`, compose (không giá trị thật).
2. Token: JWT RS256 bằng `node:crypto`, scope `https://www.googleapis.com/auth/spreadsheets.readonly`, cache tới hạn − 60 s. Chỉ gọi host cố định `oauth2.googleapis.com`, `sheets.googleapis.com`. Không log khoá/token.
3. Đọc range hai lần (FORMATTED_VALUE, FORMULA), gộp: ô công thức `=IMAGE(` dùng bản FORMULA, còn lại dùng bản hiển thị. Trả `string[][]`.
4. Dịch vụ nhập P3 nhận thêm đầu vào dạng hàng (`string[][]`), cùng một logic preview/apply với dán tay.
5. Route (sau `requireAdmin`): `GET /api/admin/sheet-import/google` → `{ configured, productRange, mappingRange }` (không lộ ID/khoá); `POST /api/admin/sheet-import/google/products/preview|apply`; `POST /api/admin/sheet-import/google/mapping/preview|apply` body `{ outfitNumber }`. Chưa cấu hình → 409. Lỗi Google (403 chưa chia sẻ Sheet cho tài khoản dịch vụ, 404 sai ID/tab, mạng) → câu tiếng Việt rõ ràng.
6. Script cron: `apps/api/src/scripts/sync-sheet-products.ts` (+ script `sheet:sync-products` trong `apps/api/package.json`): apply tab product, in tóm tắt, mã thoát ≠ 0 khi lỗi. Ghi cách chạy trong compose/VPS.
### B. Kiểm tra đích đến tự động
7. `POST /api/admin/outfits/:id/link-check`: với mỗi món hiển thị có link: GET qua lớp chặn SSRF (tách lớp chặn dùng chung từ `remote-image-fetch-service.ts`), theo tối đa 5 redirect https, không tải thân quá 64 KB, timeout mỗi link 8 s, chạy song song tối đa 4. Kết quả từng món: `ok` (2xx sau redirect), `error` (4xx khác 403/429, 5xx, DNS/kết nối hỏng, redirect sang http/host nội bộ), `unverified` (403, 429, timeout — shop chặn bot, cần người mở), kèm `httpStatus?`, `finalHost?`.
8. Kiểm trang khách: gọi nội bộ web (origin của `WEB_REVALIDATE_URL`) tới `/<số>` (hoặc `/look/<slug>` khi chưa có số) → `ok` khi 200; outfit nháp → `skipped`.
9. Lưu kết quả lần chạy gần nhất ở `ops.linkCheck` (`checkedAt`, trang, món), ghi `timestamps: false`; trả trong `OutfitOpsDto.linkCheck?`. Không tự tick mốc nào.
### C. Web (sau P5)
10. Trang nhập: khi `configured`, nút "Lấy từ Google Sheet" cho từng loại (xem trước → áp dụng như dán tay); khi chưa, một dòng hướng dẫn ngắn.
11. Trang vận hành: dưới mỗi mốc, dòng "Tự kiểm" tính từ dữ liệu (mã SP đủ/thiếu, món thiếu giá/link, số thẻ mỗi bên, kiểm tra poster chặn/cảnh báo, nội dung đăng đủ/thiếu, kết quả kiểm tra đích đến, link TikTok/ngày đăng, hạn xem số liệu). Nút "Chạy kiểm tra đích đến" ở mốc URL thật, hiện bảng kết quả. Mốc vẫn do người tick.
12. Nút "Sao chép mapping cho Sheet": TSV có tiêu đề `Mã outfit, Mã SP, Biến thể, Thứ tự, Tên hiển thị, Có trên lookbook, X, Y`, X/Y tỉ lệ 0–1 làm tròn 3 số (SOP ví dụ 0.503), dùng `CopyTextButton`.
13. Nhập link TikTok khi ngày đăng trống → điền ngày hôm nay (theo `ADMIN_TIME_ZONE`), vẫn sửa được.

## Related Code Files
- API (agent F): `packages/shared/src/google-sheet-sync-contract.ts` (mới), `outfit-ops-contract.ts` (thêm `linkCheck?` tuỳ chọn + kiểu kết quả), `apps/api/src/config/env-config.ts`, `models/outfit-model.ts` (thêm `ops.linkCheck`), `services/google-sheets/**` (mới), `services/sheet-import/**`, `services/guarded-https.ts` (mới, tách từ remote fetch), `services/remote-image-fetch-service.ts`, `services/outfit-link-check-service.ts` (mới), `routes/admin-sheet-import-routes.ts`, `routes/admin-outfit-ops-routes.ts`, `services/outfit-ops-mapper.ts`, `scripts/sync-sheet-products.ts`, `apps/api/package.json` (script), env examples, compose, test API mới.
- Web (agent G): `components/admin/sheet-import/**`, `components/admin/ops/**`, `lib/ops/**`, test tương ứng.

## Implementation Steps
1. Agent F: hợp đồng → env → token/đọc Sheet (test với fetch giả) → nhập từ hàng → route + script → lớp chặn SSRF dùng chung → link-check + lưu → test, typecheck.
2. Agent G (sau P5): UI 10–13 + test.
3. Main: tích hợp, docs (hướng dẫn tạo tài khoản dịch vụ, chia sẻ Sheet quyền Xem, cron).

## Todo List
- [ ] A. Đồng bộ Google Sheet (API + script)
- [ ] B. Kiểm tra đích đến (API)
- [ ] C. UI tự kiểm, nút đồng bộ, sao chép mapping, ngày đăng

## Success Criteria
- Không cấu hình Google → mọi thứ cũ chạy như trước, nút ẩn. Có cấu hình → preview/apply giống dán tay. Link check không bao giờ gọi IP nội bộ.

## Risk Assessment
- Shop chặn bot → nhiều `unverified`; câu chữ nói rõ cần người mở.
- Tên tab đổi → 404 rõ ràng, đổi qua env.

## Security Considerations
- Khoá tài khoản dịch vụ chỉ trong env, quyền chỉ đọc, Sheet chia sẻ quyền Xem. Link check dùng chung lớp chặn SSRF. Không lưu nội dung Sheet ngoài dữ liệu đã nhập.

## Next Steps
- Ghi ngược X/Y/trạng thái vào Sheet (cần quyền ghi) — chỉ làm khi chủ repo muốn.
