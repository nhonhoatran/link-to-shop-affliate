# Phase 7 — TN4: AI điền prompt ảnh theo món thật

## Context Links

- `apps/web/src/lib/ops/image-prompts.ts` (`promptItemLine`, `buildFullBodyPrompt`, `buildHalfBodyPrompt`, `buildShoesPrompt`, `buildFixItemPrompt`, `buildWhiteBackgroundPrompt`)
- `apps/web/src/components/admin/ops/ops-prompts-panel.tsx` (91 dòng; ô Scene/Chi tiết/Tiêu điểm không lưu theo SOP)
- `docs/sop-ops-workflow.md` mục "Prompt ảnh và checklist duyệt ảnh"
- Contract P1: imagePrompts output schema, prompt `en-image-prompts.v1`; setting `features.imagePrompts.includeItemImages`

## Overview

- Priority: P2. Status: Done phần code (2026-12-05); nghiệm thu thật chờ P5. Phụ thuộc: P4 (code), P5 (nghiệm thu thật).
- Nút "AI điền prompt" trong panel "Prompt tạo ảnh": AI viết dòng mô tả tiếng Anh từng món (màu, mã SP, kiểu dáng, chất liệu nhìn thấy) + gợi ý Scene, chi tiết nửa thân, tiêu điểm giày. Prompt SOP giữ nguyên khung, chỉ thay phần điền.

## Key Insights

- Hiện mỗi món dùng `promptHint` hoặc "name, variant" (tiếng Việt) → prompt tạo ảnh kém chính xác màu/kiểu. AI chuẩn hoá thành tiếng Anh mô tả.
- Theo SOP, ô prompt không lưu → kết quả chỉ nằm trong state của panel (mặc định; lưu vào `promptHint` là câu hỏi mở).
- Gửi kèm ảnh món giúp mô tả đúng màu; bật/tắt trên Settings (`includeItemImages`, mặc định bật), số ảnh kẹp theo `maxImagesPerJob`.

## Requirements

- Input api: món không ẩn `{ id, name, variant, productCode, promptHint }` + (tuỳ setting) ảnh `items[].image` lấy từ S3.
- Hậu xử lý: bỏ `itemId` không thuộc outfit (cảnh báo), món thiếu dòng → giữ dòng cũ.
- `image-prompts.ts`: thêm tham số tuỳ chọn `lines?: Record<itemId, string>`; `promptItemLine` ưu tiên dòng ghi đè → mọi prompt (toàn thân, sửa món, tách nền) dùng cùng nguồn.
- Panel: nút ở đầu panel; xong → điền Scene/Chi tiết/Tiêu điểm (nếu ô đang trống, ô có chữ thì hỏi xác nhận) + danh sách "Mô tả món (tiếng Anh)" sửa được từng dòng, có nút "Dùng mô tả gốc" để bỏ ghi đè.

Đếm thao tác: 1 bấm → xem/sửa → bấm "Sao chép prompt" như cũ.

## Architecture

```
OpsPromptsPanel state: scene, details, focus, lines{} ── buildFullBodyPrompt(items, scene, lines)
   └ OpsAiPromptsButton (feature=imagePrompts, {outfitId}) ─ done → set state
   └ OpsPromptItemLines (sửa từng dòng / bỏ ghi đè)
api: ai-input-image-prompts.buildInput → { data, images[] } ; postProcess lọc itemId
```

## Related Code Files

Tạo: `apps/api/src/services/ai/ai-input-image-prompts.ts`, `apps/web/src/components/admin/ops/ops-ai-prompts-button.tsx`, `apps/web/src/components/admin/ops/ops-prompt-item-lines.tsx`, test `apps/api/test/ai-feature-image-prompts.test.ts`, `apps/web/test/admin/ops-ai-prompts.test.tsx`, cập nhật test `image-prompts`.

Sửa: `apps/api/src/services/ai/ai-feature-registry.ts`, `apps/web/src/lib/ops/image-prompts.ts`, `apps/web/src/components/admin/ops/ops-prompts-panel.tsx`, `apps/web/src/components/admin/ops/ops-copy.ts`.

## Implementation Steps

1. Đọc lại checklist ui-consistency cho panel prompt.
2. Input api + lấy ảnh món (bỏ món không có ảnh) + postProcess; đăng ký registry.
3. `image-prompts.ts` thêm `lines` (không đổi kết quả khi không truyền — test cũ phải giữ nguyên).
4. Component nút + danh sách dòng; ghép vào panel (giữ panel < 200 dòng).
5. Test: không truyền `lines` → prompt y như trước; có `lines` → dùng dòng AI; itemId lạ bị bỏ.
6. Nghiệm thu thật sau P5: so 1 outfit có ảnh món màu khó (be/kem, xanh than).

## Todo List

- [x] Input + registry + test API
- [x] `lines` trong image-prompts + test hồi quy
- [x] UI nút + dòng mô tả + test
- [ ] Nghiệm thu thật (chờ P5)

## Success Criteria

- Toàn bộ test `image-prompts` cũ đạt không sửa kỳ vọng.
- Sau khi áp, Prompt 1 liệt kê đúng số món không ẩn, mỗi dòng ≤ 200 ký tự.

## Risk Assessment

| Rủi ro | K × T | Giảm thiểu |
|---|---|---|
| AI mô tả sai màu | Trung bình × Trung bình | Gửi ảnh món; người sửa dòng trước khi sao chép |
| Nhiều ảnh tăng thời gian/RAM | Trung bình × Thấp | Kẹp `maxImagesPerJob`, ảnh thu `imageMaxEdge`, tắt được ảnh |

Rollback: tắt tính năng trên Settings; tham số `lines` tuỳ chọn nên không ảnh hưởng chỗ khác.

## Security Considerations

- Ảnh món lấy từ S3 theo key đã lưu, không tải URL ngoài.

## Kết quả (2026-12-05)

Đã làm:
- API `services/ai/ai-input-image-prompts.ts`: input gồm món không ẩn `id/name/variant/productCode/promptHint`. Món có ảnh được đánh số `photo` (1, 2, …) theo đúng thứ tự ảnh gửi kèm, chốt ngay lúc tạo job theo Cài đặt (`includeItemImages`, kẹp `maxImagesPerJob`); vượt giới hạn thì cảnh báo "Chỉ gửi ảnh của N món đầu…". Ảnh lấy từ S3 theo `items[].image.key` của outfit (`imageKeys`), không tải URL ngoài. Món có ảnh bị xoá trước khi job chạy → job lỗi "Món trong outfit đã thay đổi, hãy chạy lại"; outfit bị xoá → "Không tìm thấy outfit".
- Hậu xử lý: bỏ dòng mô tả trùng, trống hoặc của món lạ, kèm cảnh báo.
- "Chạy lại" (mọi tính năng) dựng lại input từ dữ liệu và Cài đặt hiện tại thay vì chép input cũ, để job lỗi do outfit đổi có thể chạy lại được.
- `AiRequestError` tách sang `ai-request-error.ts` (tránh vòng import registry ↔ request builder).
- Prompt mặc định đổi sang `en-image-prompts.v2`, giải thích `photo` và `photosSkipped`.
- Web: `image-prompts.ts` thêm tham số tuỳ chọn `lines` (ghi đè dòng mô tả theo id món); không truyền thì kết quả y như cũ, test cũ giữ nguyên kỳ vọng. Nút "Điền prompt bằng AI" ở đầu panel "Prompt tạo ảnh"; xong thì điền Bối cảnh / Chi tiết / Tiêu điểm (ô AI để trống không bị xoá) và hiện nhóm "Mô tả món (tiếng Anh)" sửa được từng dòng, nút "Dùng mô tả gốc" (khoá khi ô trống). Mọi prompt (toàn thân, sửa món, tách nền) dùng cùng nguồn dòng. Có chữ sẵn thì hỏi trước khi thay.
- Khác plan: thay vì `ops-ai-prompts-button.tsx`, tách khung chung `ops-ai-draft-control.tsx` (chạy, ghi chú, hỏi trước khi thay) cho cả nút nội dung P6 và nút prompt P7. Khối AI là thẻ `div` đầu panel nên mọi nhóm prompt đều có đường kẻ trên; luật `.promptGroup:first-of-type` đã bỏ.

Kiểm thử: web 159 file / toàn bộ qua, shared 350/350, API `ai-feature-image-prompts` 5 test + `ai-feature-content` 11 test; tsc sạch; lint 0 lỗi. Review code: `reports/code-reviewer-261205-2200-phase-07-review.md` (M1 chạy lại lỗi hoài đã sửa). Kiểm UI: `reports/ui-verify-261205-2200-phase-07-image-prompts.md`.

Câu chữ mới cần người duyệt: "Điền prompt bằng AI", "AI đã điền, kiểm tra rồi sao chép prompt", hộp "Thay nội dung đang có?" / "Bối cảnh, chi tiết, tiêu điểm và mô tả món đang có sẽ được thay bằng bản AI.", "Mô tả món (tiếng Anh)", "Dùng trong mọi prompt trên trang. Để trống để dùng mô tả gốc.", "Dùng mô tả gốc", "Đã bỏ mô tả trùng, để trống hoặc của món không có trong outfit", "Chỉ gửi ảnh của N món đầu (giới hạn ảnh mỗi lần chạy trong Cài đặt › AI)", "Món trong outfit đã thay đổi, hãy chạy lại", "Không tìm thấy outfit".

Còn chờ: nghiệm thu thật với outfit có màu khó (be/kem, xanh than), sau P5.

## Next Steps

P8.
