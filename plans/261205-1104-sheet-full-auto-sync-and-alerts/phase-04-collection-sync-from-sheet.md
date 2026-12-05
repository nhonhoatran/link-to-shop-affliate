# Phase 4 — Đồng bộ bộ sưu tập (tab `3. collection`, `4. collection_outfit`)

## Context Links

- `apps/api/src/services/{collection-service,collection-membership-service,collection-mapper,public-collection-service}.ts`
- `packages/shared/src/collection-schemas.ts` (BST đã đăng cần ảnh bìa), `slugify-vietnamese.ts`, `search-text.ts`
- Phase 3: `sheet-outfit-*` (outfit đã có `sheetSource.key`)

## Overview

- Priority: P2. Status: Hoàn thành (2026-12-05). Phụ thuộc: P3.
- Tạo/cập nhật BST từ Sheet, ảnh bìa tự chọn, thành viên theo tab `4. collection_outfit`, trạng thái theo chữ trạng thái.

## Key Insights

- Tab BST thật: `Mã collection (C01) | Tên collection | Mô tả | Link trang (dự kiến) (under30ss.vn/mua-dong) | Trạng thái ("Đang làm") | Các outfit (tự tra) | Số outfit (tự đếm)`. **Không có cột ảnh bìa.**
- Ảnh bìa mặc định = ảnh mẫu của outfit đầu tiên theo "Thứ tự trong collection" → dùng lại `ImageRef` (cùng key S3, không tải thêm). Repo không xoá object S3 (không có `deleteObject` trong `apps/api/src`) → dùng chung key an toàn.
- Ghi thành viên đã dùng `timestamps: false` (`collection-membership-service.ts:23-24`) → không làm nhảy feed.
- Trang BST public xếp outfit theo `updatedAt` mới nhất (`public-collection-service.ts:59`) → "Thứ tự" Sheet chưa hiển thị được (câu hỏi mở #4).

## Requirements

1. Ghép BST: `sheetSource.key = sheet:collection:<mã>` → không có thì tạo mới (không tự liên kết BST có sẵn theo tên — tên không duy nhất).
2. Slug lúc tạo: đoạn path cuối của "Link trang" (`mua-dong`) nếu hợp `collectionSlugSchema`, ngược lại `slugifyVietnamese(tên)`; trùng → hậu tố. Sau này path đổi → giữ slug + issue W "Link trang đổi, slug giữ nguyên để không gãy link".
3. Trường Sheet sở hữu: `name`, `description`, `status`, thành viên do sync thêm, ảnh bìa do sync đặt. Giữ nguyên `seoDescription`, `order`, ảnh bìa đã thay tay (key ≠ key sync ghi).
4. Thành viên: outfit trong tab `4.` (giải mã outfit qua `sheetSource.key`) → thêm; outfit trong `sheetSource.memberOutfitIds` mà không còn trong tab → gỡ; outfit thêm tay → giữ. Tôn trọng `MAX_COLLECTIONS_PER_OUTFIT`.
5. Trạng thái: chữ trạng thái khớp danh sách **và** có ảnh bìa **và** ≥1 outfit đã đăng → đã đăng; ngược lại nháp + issue W nói rõ thiếu gì.
6. Dòng BST biến mất → `removedRowAction` như outfit; gỡ đăng BST tính chung vào chốt `maxUnpublishPerRun`.
7. Ghi `searchText` bằng `buildCollectionSearchText` trong cùng lệnh ghi; revalidate `collectionRevalidation(slug)` + tag trang chủ khi BST đã đăng đổi.

Luật (issue loại a):
- E: thiếu/sai/trùng Mã collection; thiếu tên (BST mới); dòng tab `4.` trỏ Mã collection hoặc Mã outfit không tồn tại; cặp trùng.
- W: muốn đăng nhưng thiếu bìa/outfit đã đăng; "Thứ tự" không phải số; Link trang đổi sau khi tạo; dòng biến mất.
- I: "Số outfit (tự đếm)" ≠ số dòng tab `4.`.

## Architecture

```
rows(collection), rows(collection_outfit), outfits(sheetSource) ─▶ parse ─▶ rules ─▶ plan (create|update|remove, members ±, cover)
─▶ (apply) createCollection/conditional update ─▶ add/removeOutfit (timestamps:false) ─▶ revalidate batch ─▶ issues
```

## Related Code Files

Tạo: `apps/api/src/services/sheet-sync/{sheet-collection-rows,sheet-collection-rules,sheet-collection-plan,sheet-collection-write,sheet-sync-collection-step}.ts`; test `apps/api/test/{sheet-collection-sync,sheet-collection-rules}.test.ts`.

Sửa: `sheet-aliases.ts` (`COLLECTION_ALIASES`, `COLLECTION_OUTFIT_ALIASES`), `sheet-sync-steps.ts` (đăng ký), `apps/api/test/search-text-write-paths.test.ts` (ca BST).

## Implementation Steps

1. Alias + parse 2 tab.
2. Luật + test fixture (C01 "Đang làm" → nháp).
3. Kế hoạch BST: slug, bìa, thành viên, trạng thái (hàm thuần + test).
4. Ghi: tạo qua `createCollection` (đã kiểm schema), cập nhật có điều kiện `updatedAt`; thành viên qua service membership sẵn có.
5. Dòng biến mất + chốt gỡ đăng chung: dùng `env.unpublishBudget` (`createUnpublishBudget(maxUnpublishPerRun)` do run service tạo một lần mỗi lượt, `sheet-unpublish-budget.ts`). Bước gom mọi gỡ đăng muốn làm (BST đổi nháp + BST biến mất) rồi `reserve(tổng)` một lần, tất cả hoặc không; `reserve` trả false → không gỡ BST nào, giữ nội dung, phát issue `sheet-unpublish-blocked` critical (mẫu: `reserveUnpublishes` trong `sheet-outfit-missing.ts`). Outfit đã dùng phần của mình trước đó nên BST chỉ còn phần dư. Test cần ghim `steps` hoặc cấp `unpublishBudget` riêng.
6. Đăng ký bước, test tích hợp đủ 5 tab bằng fixture.

## Todo List

- [x] Alias + parse
- [x] Luật + test
- [x] Kế hoạch slug/bìa/thành viên/trạng thái
- [x] Ghi + membership + searchText
- [x] Dòng biến mất + chốt chung
- [x] Test tích hợp 5 tab

## Quyết định khi làm (đã chốt 2026-12-05)

- Tạo BST bằng `CollectionModel.create` một lệnh (kèm `sheetSource`, đã kiểm `collectionInputSchema` ở bước plan) thay cho `createCollection` — tránh để lại BST không có khoá khi lỗi giữa chừng.
- Chốt gỡ đăng từ chối → chỉ giữ nguyên **trạng thái**; tên/mô tả/bìa/thành viên vẫn ghi theo Sheet.
- "≥1 outfit đã đăng" đếm **mọi** outfit đã đăng đang gắn vào BST (do sync, thêm tay hay app desktop), vì trang BST public hiện tất cả các outfit đó.
- Cảnh báo "Link trang" lệch slug được phát **mỗi lượt** còn lệch (kể cả slug bị thêm hậu tố lúc tạo), để cảnh báo không tự đóng ở lượt kế.
- Một outfit được liệt kê ở nhiều BST trong cùng lượt: đếm chỗ trống cộng dồn giữa các BST, không lên kế hoạch vượt `MAX_COLLECTIONS_PER_OUTFIT`.
- `sheetSource.memberOutfitIds` chỉ ghi outfit do sync tự gắn. Outfit gắn tay **trước khi** Sheet liệt kê vẫn được giữ khi Sheet bỏ dòng đó.
- Thêm thành viên thất bại lúc ghi (outfit vừa đầy) mà BST định đăng → kiểm lại; không còn outfit đã đăng nào thì để nháp + issue W (trừ khi trạng thái đang bị chốt gỡ đăng giữ).
- So "Link trang" với slug sau khi `slugifyVietnamese` đoạn cuối ("Mùa-Đông" = "mua-dong"); slug lúc tạo cũng lấy từ path đã slugify. Cảnh báo vẫn ở mức W khi lệch thật.
- Chỉ đổi "Link trang" (hoặc dòng quay lại sau khi biến mất) = ghi sổ sách `timestamps:false`, không đổi `updatedAt`.
- "Số outfit (tự đếm)" so với **mọi** dòng tab `4.` có mã collection đọc được (giống công thức đếm trong Sheet), kể cả dòng lỗi.
- Dòng hỏng mã ở tab `4.` chặn gỡ thành viên của mọi BST trong lượt (giữ nguyên, bảo thủ).
- Ghi outfit/BST: revalidate trong `finally` để trang đã ghi vẫn được làm mới khi lệnh ghi sau đó lỗi hoặc mất lease.
- Có test `runSheetSync` đủ 5 tab dùng chung một chốt gỡ đăng (`sheet-sync-run-all-tabs.test.ts`).

## Success Criteria

- Fixture đủ 5 tab: lượt 1 tạo C01 (nháp, bìa = ảnh mẫu outfit thứ tự 1), lượt 2 không ghi gì (test).
- Gỡ 1 outfit khỏi tab `4.` → chỉ outfit đó rời BST; outfit thêm tay còn nguyên (test).
- Bìa đã thay tay không bị ghi đè khi thứ tự đổi (test).

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Slug trùng BST tạo tay | Thấp × Thấp | Hậu tố + issue I |
| Team kỳ vọng thứ tự Sheet hiện trên web | Trung bình × Trung bình | Câu hỏi mở #4; tài liệu quy tắc ghi rõ |
| Outfit đầu tiên chưa có ảnh (chưa tạo được) | Trung bình × Thấp | Lấy outfit kế tiếp có ảnh; không có → nháp + W |

Rollback: tắt tự động; BST do sync tạo có `sheetSource` để rà tay.

## Security Considerations

- Như P3; mô tả BST là văn bản thuần, đi qua schema `collectionInputSchema`.

## Next Steps

P5 dùng dữ liệu SP/outfit để sinh thống kê và cảnh báo hằng ngày.
