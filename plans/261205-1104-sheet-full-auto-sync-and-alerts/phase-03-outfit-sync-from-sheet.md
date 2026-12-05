# Phase 3 — Đồng bộ outfit + món (tab `1. outfit`, `2. outfit_product`)

## Context Links

- `apps/api/src/services/sheet-import/{mapping-sheet-import-service,mapping-sheet-row,mapping-outfit-write,sheet-aliases,sheet-cell-parsers,sheet-table}.ts`
- `apps/api/src/services/{outfit-service,remote-image-fetch-service,media-service,revalidate-web-service}.ts`
- `packages/shared/src/outfit-schemas.ts` (`outfitInputSchema`/`outfitUpdateSchema`: outfit đã đăng cần điểm neo cho mọi món hiện), `search-text.ts`
- Fixture: `apps/api/test/fixtures/real-sheet-sample.ts`

## Overview

- Priority: P1. Status: Pending. Phụ thuộc: P2.
- Từ mỗi dòng tab outfit + các dòng món: tạo/cập nhật outfit, ảnh mẫu (Drive), món (ảnh shop, X/Y), trạng thái theo chữ trạng thái; sinh issue loại (a).

## Key Insights

- Tab outfit thật: `Mã outfit (#14) | Tên outfit | Ảnh mẫu (link Drive /file/d/<id>/view) | Link trang (dự kiến) | Bản HTML | Trạng thái | Ngày đăng | Số món (tự đếm) | Danh sách sản phẩm (tự tra)`. "Bản HTML" bỏ qua (thêm alias "bỏ qua" để không báo cột lạ).
- Ảnh Drive tải ẩn danh qua `https://drive.google.com/uc?export=download&id=<id>` (đã thử: 200, PNG 1086×1448, 2,2 MB) → qua `fetchRemoteImage` (https, ≤3 redirect, chặn IP nội bộ, giới hạn `uploadMaxMb`).
- `importMappingSheet` hiện chỉ làm 1 outfit có sẵn và giữ món thiếu → viết lớp mới tái dùng `parseMappingRow`, `patchItem`, `buildNewItem`, `changedFields`; không sửa hành vi trang nhập tay.
- Outfit `#14` và `#15` hiện trùng dữ liệu → cần luật trùng nội dung.

## Requirements

Ghép & ghi:
1. Tìm outfit: `sheetSource.key = sheet:outfit:<n>` → không có thì outfit có `number = n` chưa có `sheetSource` (liên kết, giữ ảnh hiện có, ghi nhận URL nguồn + key hiện tại; issue info "Đã liên kết outfit #n có sẵn") → không có thì tạo mới.
2. Tạo mới cần tải được ảnh mẫu; slug = `slugifyVietnamese(tên)-<n>` (trùng thì thêm hậu tố), chỉ đặt lúc tạo.
3. Món: dòng outfit_product của outfit → món có cùng `productCode` thì `patchItem` (X/Y, giá, link theo danh mục); chưa có thì `buildNewItem` với ảnh shop tải từ `product.imageUrl`. Món do sync tạo (`sheetSource.items`) mà mã biến mất khỏi Sheet → xoá. Món thêm tay → giữ.
4. Ảnh: tải lại ảnh mẫu/ảnh món chỉ khi URL nguồn đổi **và** key ảnh hiện tại = key sync đã ghi (người đã thay tay thì không đụng). Tải tuần tự, tối đa `maxImageFetchesPerRun`/lượt; còn thừa → để lượt sau (run ghi `images.pending`).
5. Trạng thái mong muốn = `isPublishStatus(Trạng thái, publishStatusWords)`. Muốn đăng nhưng không qua `outfitUpdateSchema` (thiếu điểm neo, chưa có món) → giữ nháp + issue warning nêu rõ món thiếu.
6. Ghi có điều kiện `updatedAt` (như `writeOutfitItemsIfUnchanged`, mở rộng cho title/status/modelImage/items/searchText/sheetSource); lệch → issue info "outfit đang được sửa, thử lại lượt sau". Không có thay đổi → chỉ cập nhật `sheetSource.lastSeenAt` với `timestamps: false`.
7. Dòng biến mất: outfit có `sheetSource` mà key không còn trong tab (tab đọc OK, ≥1 dòng hợp lệ) → `removedRowAction` (`draft`: gỡ đăng; `keep`: giữ) + issue warning; đặt `missingSince`.
8. Chốt gỡ đăng: tổng số outfit sẽ chuyển published → draft trong lượt > `maxUnpublishPerRun` → bỏ toàn bộ thao tác gỡ đăng lượt này, các cập nhật khác vẫn chạy, issue critical.
9. Revalidate: gom `outfitRevalidationFor` của outfit đã đăng có đổi + outfit vừa gỡ đăng; gửi cuối bước.
10. `apply=false` (chạy thử): tính đủ kế hoạch, không tải ảnh, không ghi.

Luật dữ liệu (issue loại a; mức: E = lỗi, bỏ dòng; W = cảnh báo; I = thông tin):
- E: thiếu/sai Mã outfit; Mã outfit trùng trong tab (bỏ mọi dòng trùng); thiếu tên (outfit mới); link ảnh mẫu không phải dạng Drive `/file/d/<id>` hoặc https ảnh (outfit mới); tải ảnh mẫu lỗi (outfit mới).
- E (tab món): Mã outfit không có trong tab outfit; Mã SP không có trong danh mục; cặp (outfit, SP) trùng; X/Y ngoài 0–100%.
- W: muốn đăng nhưng bị chặn; thiếu X hoặc Y; SP không có ảnh để tạo món; trạng thái trống (coi là nháp); 2 outfit trùng nội dung (tên chuẩn hoá + id ảnh Drive + tập mã SP); dòng biến mất.
- I: "Số món (tự đếm)" ≠ số dòng món; số trong "Link trang" ≠ Mã outfit; đã liên kết outfit có sẵn; ảnh chờ lượt sau.

## Architecture

```
rows(outfit), rows(outfit_product), products(DB) ─▶ parseOutfitRows / groupItemRows ─▶ rules ─▶ plan[] (create|update|unchanged|remove)
plan ─▶ guard gỡ đăng ─▶ (apply) image queue tuần tự ─▶ conditional write ─▶ revalidate batch ─▶ issues → run
```

## Related Code Files

Tạo: `apps/api/src/services/sheet-sync/{sheet-outfit-rows,sheet-outfit-rules,sheet-outfit-plan,sheet-outfit-items,sheet-outfit-write,sheet-image-sources,sheet-drive-link,sheet-sync-outfit-step}.ts`; test `apps/api/test/{sheet-outfit-rules,sheet-outfit-sync,sheet-outfit-ownership,sheet-unpublish-guard}.test.ts`, `apps/api/src/services/sheet-sync/sheet-drive-link.test.ts`.

Sửa: `apps/api/src/services/sheet-import/sheet-aliases.ts` (thêm `OUTFIT_ALIASES`; alias ignore cho "bản html", cột tự đếm/tự tra), `apps/api/src/services/sheet-sync/sheet-sync-steps.ts` (đăng ký bước), `apps/api/test/search-text-write-paths.test.ts` (thêm ca đường ghi sync).

## Implementation Steps

1. Alias + parse dòng outfit (số "#14" → 14, Drive id, chữ trạng thái gốc để thống kê `statusValues`).
2. Luật → issue (hàm thuần, test bằng fixture: #14/#15 trùng → W).
3. Lập kế hoạch outfit (ghép, trạng thái, món, ảnh cần tải) — hàm thuần, test không cần Mongo.
4. Hàng đợi ảnh tuần tự có hạn mức; ghi nhận `{url, key}`.
5. Ghi có điều kiện + `searchText` + `timestamps:false` cho ghi sổ sách; thêm ca vào `search-text-write-paths.test.ts`.
6. Dòng biến mất + chốt gỡ đăng.
7. Đăng ký bước, revalidate, test tích hợp end-to-end bước (mongodb-memory-server, Drive/CDN giả qua `io`).

## Todo List

- [ ] Alias + parse + Drive link
- [ ] Luật dữ liệu + test
- [ ] Kế hoạch outfit/món + test
- [ ] Hàng đợi ảnh + quyền sở hữu ảnh
- [ ] Ghi có điều kiện + searchText
- [ ] Dòng biến mất + chốt gỡ đăng
- [ ] Bước đăng ký + revalidate + test tích hợp

## Success Criteria

- Chạy 2 lần liền trên cùng dữ liệu: lần 2 = 0 ghi, 0 ảnh tải, `updatedAt` không đổi (test).
- Đổi URL ảnh mẫu trong Sheet → tải đúng 1 ảnh; ảnh đã thay tay → không tải (test).
- "Chưa làm HTML, chưa đăng" → nháp; "Đã đăng" + đủ điểm neo → đã đăng + revalidate được gọi (test).
- 4 outfit đã đăng đổi sang nháp với `maxUnpublishPerRun=3` → 0 gỡ đăng + 1 issue critical (test).
- Món thêm tay trong admin còn nguyên sau sync (test).

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Liên kết nhầm outfit có sẵn rồi ghi đè tên/món | Trung bình × Cao | Chạy thử trước khi bật; issue info liệt kê outfit được liên kết; câu hỏi mở #3 |
| Drive trả trang HTML (file không chia sẻ công khai) | Trung bình × Trung bình | `fetchRemoteImage` từ chối content-type không phải ảnh → issue E kèm hướng dẫn chia sẻ |
| Ảnh 2,2 MB × nhiều → RAM | Thấp × Trung bình | Tuần tự + hạn mức/lượt; sharp sẵn có giới hạn pixel |
| URL CDN TikTok hết hạn trước khi tải | Trung bình × Thấp | Đồng bộ 30 phút nên tải sớm; lỗi → W, thử lại lượt sau |

Rollback: tắt `autoSyncEnabled`. Outfit do sync tạo nhận diện được qua `sheetSource` để rà/xoá tay; sync không bao giờ xoá outfit.

## Security Considerations

- Tải ảnh qua lớp chặn SSRF sẵn có (`guardedGet`), chỉ https, giới hạn dung lượng.
- Nội dung ô Sheet là dữ liệu không tin cậy: chỉ đi qua zod schema hiện có; URL đi qua `affiliateUrlSchema`/`safe-href`.

## Next Steps

P4 dùng outfit đã đồng bộ để ghép bộ sưu tập.
