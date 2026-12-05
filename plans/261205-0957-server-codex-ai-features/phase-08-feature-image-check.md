# Phase 8 — TN2: AI kiểm ảnh theo checklist Duyệt 2

## Context Links

- `IMAGE_CHECK_ITEMS` (6 mục, dời sang `packages/shared/src/image-check-items.ts` ở P1), `docs/sop-ops-workflow.md` mục "Prompt ảnh và checklist duyệt ảnh"
- `apps/web/src/components/admin/ops/ops-workspace.tsx` (`extras` theo mốc), `ops-steps-panel.tsx`, `ops-step-row.tsx`
- `apps/web/src/app/admin/(protected)/outfits/[id]/ops/page.tsx` (Server Component)
- P4: attachments, `GET /api/admin/ai/jobs?outfitId&feature`

## Overview

- Priority: P2. Status: Pending. Phụ thuộc: P4 (code), P5 (nghiệm thu thật).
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

- [ ] Input + registry + test API
- [ ] Page lấy kết quả mới nhất (SSR)
- [ ] UI tải ảnh + nút + bảng + test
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

## Next Steps

P9.
