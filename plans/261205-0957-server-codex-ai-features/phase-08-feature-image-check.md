# Phase 8 — TN2: AI kiểm ảnh theo checklist Duyệt 2

## Context Links

- `IMAGE_CHECK_ITEMS` (6 mục, dời sang `packages/shared/src/image-check-items.ts` ở P1), `docs/sop-ops-workflow.md` mục "Prompt ảnh và checklist duyệt ảnh"
- `apps/web/src/components/admin/ops/ops-workspace.tsx` (`extras` theo mốc), `ops-steps-panel.tsx`, `ops-step-row.tsx`
- `apps/web/src/app/admin/(protected)/outfits/[id]/ops/page.tsx` (Server Component)
- P4: attachments, `GET /api/admin/ai/jobs?outfitId&feature`

## Overview

- Priority: P2. Status: Done (code); nghiệm thu thật chờ P5. Phụ thuộc: P4 (code), P5 (nghiệm thu thật).
- Ở dòng mốc "Duyệt 2 · Duyệt ảnh": chọn ảnh đã tạo cần kiểm (tuỳ chọn) → "AI kiểm ảnh" → bảng 6 mục: Đạt / Nghi ngờ / Không rõ + ghi chú + món liên quan. Người vẫn tự tick Duyệt 2.

## Key Insights

- Ảnh "đã tạo" lúc Duyệt 2 có thể chưa nằm trong outfit (lookbook dựng ở Bước 4) → cho tải lên tạm (attachment P4); không chọn gì → dùng ảnh người mẫu hiện tại.
- Ảnh shop = `items[].image` (ảnh thẻ, thường copy từ shop qua "Dùng ảnh shop"). Món `hidden` không có trong ảnh chụp → không gửi.
- Kết quả cần còn khi tải lại trang → page Server Component lấy job `imageCheck` mới nhất của outfit (render sẵn, không fetch phía client lúc mở trang).

## Requirements

- Input api: ảnh cần kiểm (attachmentIds hoặc `modelImage`), ảnh + `{ id, name, variant }` từng món không ẩn, danh sách 6 mục `{ key, label }`. Tổng ảnh ≤ `maxImagesPerJob` (ảnh cần kiểm ưu tiên, món cắt bớt + cảnh báo).
- Output: đúng 6 `checks` (zod superRefine), `itemIds` thuộc outfit.
- UI trong `extras.imagesApproved`:
  - Ô chọn ảnh (nhiều ảnh, tối đa = `maxImagesPerJob − 1`, hiển thị số còn lại), thumbnail, xoá từng ảnh. Tải lên ngay khi chọn (tiến độ từng ảnh).
  - Nút "AI kiểm ảnh" (`AiRunButton`).
  - Bảng kết quả: nhãn mục, huy hiệu Đạt (ok) / Nghi ngờ (cảnh báo) / Không rõ, ghi chú, tên món; dòng tóm tắt; thời điểm chạy + người chạy.
  - Câu cố định: "AI chỉ gợi ý. Duyệt 2 vẫn do người tick sau khi tự so ảnh."

## Architecture

```
ops/page.tsx (server) ── adminGet latest imageCheck job ─▶ OpsWorkspace(initialImageCheck)
  extras.imagesApproved = <OpsAiImageCheck outfitId initialJob />
     ├ OpsAiImageUploads → POST /api/admin/ai/attachments (mỗi ảnh)
     ├ AiRunButton feature=imageCheck {outfitId, attachmentIds}
     └ OpsAiImageCheckResult(job.result)
api: ai-input-image-check.buildInput → images [kiểm..., món...] + data; postProcess lọc itemIds
```

## Related Code Files

Tạo: `apps/api/src/services/ai/ai-input-image-check.ts`, `apps/web/src/components/admin/ops/{ops-ai-image-check,ops-ai-image-uploads,ops-ai-image-check-result}.tsx`, test `apps/api/test/ai-feature-image-check.test.ts`, `apps/web/test/admin/ops-ai-image-check.test.tsx`.

Sửa: `apps/api/src/services/ai/ai-feature-registry.ts`, `apps/web/src/components/admin/ops/ops-workspace.tsx` (thêm extras + prop), `apps/web/src/app/admin/(protected)/outfits/[id]/ops/page.tsx` (lấy job mới nhất), `apps/web/src/app/admin/_lib/admin-ai-api.ts` (hàm server lấy job mới nhất nếu P4 chưa có), `apps/web/src/components/admin/ops/ops-copy.ts`.

## Implementation Steps

1. Đọc lại checklist ui-consistency cho dòng mốc/extras.
2. Input api + kẹp số ảnh + postProcess; đăng ký registry.
3. Page server lấy job mới nhất (1 request, `size=1`) song song với 2 request hiện có.
4. Component tải ảnh, nút, bảng kết quả; nối `extras.imagesApproved`.
5. Test API: không attachment → dùng modelImage; vượt số ảnh → cắt + cảnh báo; output thiếu mục → job failed với lỗi rõ.
6. Test web: chọn ảnh vượt giới hạn bị chặn tại chỗ; kết quả cũ hiển thị khi tải trang; nút tick Duyệt 2 không bị gọi.
7. Nghiệm thu thật sau P5: 1 ảnh đúng + 1 ảnh cố ý sai màu thắt lưng.

## Todo List

- [x] Input + registry + test API
- [x] Page lấy kết quả mới nhất (SSR)
- [x] UI tải ảnh + nút + bảng + test
- [ ] Nghiệm thu thật (chờ P5)

## Success Criteria

- Không có đường code nào gọi `PUT /ops/steps/imagesApproved` từ tính năng AI (grep + test).
- Kết quả hiển thị lại sau F5 không cần chạy lại.

## Risk Assessment

| Rủi ro | K × T | Giảm thiểu |
|---|---|---|
| AI báo "Đạt" sai → người tin | Trung bình × Cao | Nhãn "AI chỉ gợi ý", không tự tick, "Không rõ" được phép |
| 7–8 ảnh vượt RAM/timeout | Trung bình × Trung bình | Số đo P5 quyết định mặc định; ảnh thu `imageMaxEdge` |
| Gateway không nhận nhiều ảnh | Trung bình × Cao | Phát hiện ở P5; hạ `maxImagesPerJob` |

Rollback: tắt tính năng; prop mới của workspace tuỳ chọn.

## Security Considerations

- Ảnh tải lên qua pipeline kiểm định dạng, lưu private, hết hạn theo `attachmentRetentionDays`.
- Chỉ attachment tồn tại mới được tham chiếu; id lạ → 400.

## Kết quả (2026-12-05)

Đã làm:
- API `ai-input-image-check.ts`:
  - **Ảnh cần kiểm**: ảnh tải lên, hoặc ảnh người mẫu hiện tại nếu không tải ảnh nào.
  - **Ảnh hàng thật**: ảnh của món hiển thị, gửi sau ảnh cần kiểm, theo thứ tự món. Bị cắt theo `maxImagesPerJob`, có cảnh báo khi cắt.
  - **Từ chối (400) với câu rõ ràng**:
    - Số ảnh tải lên lớn hơn hoặc bằng giới hạn ảnh mỗi lần chạy.
    - Giới hạn ảnh nhỏ hơn 2.
    - Outfit không có món hiển thị nào có ảnh.
  - **Lúc chạy**: đọc lại outfit. Món đã ẩn hoặc xoá thì báo "Món trong outfit đã thay đổi".
  - **Hậu xử lý**: bỏ id món lạ (có cảnh báo), bỏ id trùng, xếp 6 mục theo thứ tự checklist.
  - Prompt đổi sang `vi-image-check.v2`, mô tả `images/photo/role/itemId`, `checklist`, `shopPhotosSkipped`.
- `aiStatusSchema` thêm `limits.maxImagesPerJob`, để ô tải ảnh dừng ở giới hạn trước khi tạo job.
- `imagePrompts` lúc chạy cũng coi món đã ẩn là đã đổi (cùng lỗi với P8).
- Web:
  - **Khối mới** trong dòng mốc Duyệt 2, nằm sau danh sách "So ảnh với hàng thật". Từ trên xuống:
    - câu cố định "AI chỉ gợi ý…";
    - dòng "Lần kiểm gần nhất: người · giờ · nguồn ảnh";
    - ô tải ảnh, tối đa `maxImagesPerJob − 1` ảnh, có ảnh thu nhỏ và nút "Bỏ ảnh N";
    - nút "AI kiểm ảnh" (khoá khi ảnh còn đang tải lên);
    - tóm tắt, cảnh báo, bảng 6 mục. Đạt dùng badge `badgeOk`, Nghi ngờ dùng `StatusTag warning`, Không rõ dùng badge thường.
  - Page server lấy job `imageCheck` `done` mới nhất của outfit (`pageSize=1`), song song với các request có sẵn. Lỗi thì trả rỗng.
  - Không có đường nào gọi `PUT /ops/steps/imagesApproved` (có test).
- `MediaDropzone` (dùng chung) thêm 3 prop tuỳ chọn:
  - `upload`: tải tới chỗ khác. Kiểu của `onUploaded` đi theo từng nhánh.
  - `maxFiles`: chỉ đếm file ảnh; số ảnh bị bỏ báo bằng `FormError tone="warning"`, không thành lỗi của field.
  - `onBusyChange`.

  Các chỗ đang dùng không phải sửa gì. Câu hỏi "MediaKind mới hay prop `upload`" trong checklist (d) đã chốt theo prop `upload`, vì ảnh cho AI có endpoint riêng và lưu private.

Kiểm thử:
- API: `ai-feature-image-check` 7 test.
- Web:
  - `ops-ai-image-check` 5 test;
  - `media-dropzone` thêm 2 test;
  - toàn bộ web qua.
- tsc sạch.

Review code: `reports/code-reviewer-261205-2230-phase-08-review.md`.
- M1: câu nguồn ảnh đổi thành "ảnh người mẫu lúc chạy kiểm".
- M2: khoá nút khi ảnh đang tải.
- M3: từ chối khi không có ảnh hàng thật.
- Đã sửa thêm L1, L2, L5, L6, L7, L8, L9.
- Để lại:
  - L3: web và API deploy cùng lúc.
  - L4: rò object URL rất nhỏ khi rời trang giữa lúc tải.
  - L10: có từ trước, ở phần tạo job chung.

Kiểm UI: `reports/ui-verify-261205-2230-phase-08-image-check.md`.

Câu chữ mới cần duyệt (`ops-copy.ts`):
- "AI kiểm ảnh"
- "AI chỉ gợi ý. Duyệt 2 vẫn do người tick sau khi tự so ảnh."
- "AI đã kiểm xong, xem bảng bên dưới"
- "Chưa chạy AI kiểm ảnh."
- "Lần kiểm gần nhất:"
- "Đợi ảnh tải lên xong rồi bấm kiểm"
- "Ảnh cần kiểm (không bắt buộc)"
- Gợi ý ô tải: "Kéo ảnh vào đây hoặc bấm để chọn. Không chọn ảnh nào thì AI kiểm ảnh người mẫu hiện tại. Còn chọn được N ảnh."
- "Đã đủ số ảnh cho một lần kiểm…"
- "Bỏ ảnh N"
- Cột bảng: "Mục kiểm / AI thấy / Ghi chú / Món liên quan"
- Kết luận: "Đạt / Nghi ngờ / Không rõ"
- "Cả bộ"
- "Món đã ẩn hoặc đã xoá"
- Nguồn ảnh: "N ảnh tải lên" / "ảnh người mẫu lúc chạy kiểm"

Lỗi API mới:
- "Chỉ chọn tối đa N ảnh cần kiểm…"
- "Outfit chưa có món hiển thị nào có ảnh hàng thật để AI so"
- "Giới hạn ảnh mỗi lần chạy trong Cài đặt › AI phải từ 2 trở lên để AI kiểm ảnh"
- "Đã bỏ món không có trong outfit khỏi nhận xét của AI"

Còn chờ: nghiệm thu thật sau P5. Thử 1 ảnh đúng và 1 ảnh cố ý sai màu thắt lưng.

## Next Steps

P9.
