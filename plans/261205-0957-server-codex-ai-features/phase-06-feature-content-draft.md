# Phase 6 — TN1: AI viết nháp bộ nội dung (caption / hashtag / comment ghim)

## Context Links

- `docs/sop-ops-workflow.md` mục "Nội dung bộ (`ops.content`)" (caption 4000, hashtags 500, pinnedComment 500)
- `apps/web/src/components/admin/ops/ops-content-form.tsx` (176 dòng), `apps/web/src/lib/ops/ops-notices.ts` (`buildPinnedCommentSuggestion`, `toContentValues`), `ops-copy.ts`
- `apps/api/src/services/outfit-ops-service.ts` (chỉ để đọc; TN1 không ghi ops)
- Contract P1: content output schema, prompt `vi-content.v1`; P4: registry, `AiRunButton`

## Overview

- Priority: P2. Status: Pending. Phụ thuộc: P4 (code), P5 (nghiệm thu thật).
- Nút "AI viết nháp" trong panel "Bộ nội dung đăng" đổ caption, hashtag, comment ghim vào 3 ô đang có. Người sửa rồi bấm Lưu như cũ. Không tick "Duyệt 3".

## Key Insights

- Tính năng rẻ nhất: chỉ text, không ảnh.
- Domain công khai (`SITE_URL`) nằm ở web, api không có → AI viết token `{{link}}`, web thay bằng `SITE_URL/<số>` (cùng nguồn với `buildPinnedCommentSuggestion`). AI không bao giờ tự bịa domain.
- `ops-content-form.tsx` gần 200 dòng → logic áp kết quả để ở `lib/ops/apply-ai-content.ts`, nút ở component riêng.

## Requirements

- Input (api dựng từ DB, không nhận từ client): `title`, `number?`, món không ẩn `{ name, variant, price, isFlashSale }`, nội dung đã lưu (để AI viết lại theo giọng sẵn có nếu có).
- Hậu xử lý api: thiếu `{{link}}` trong pinnedComment → thêm cảnh báo; URL khác trong output → xoá khỏi văn bản + cảnh báo "Đã bỏ đường dẫn lạ".
- Web: bấm nút → chạy job → xong:
  - 3 ô đang trống → điền thẳng, toast "AI đã điền nháp, kiểm tra rồi bấm Lưu".
  - Có ô đã có chữ → `ConfirmDialog` "Thay caption, hashtag, comment ghim đang có bằng bản AI?" (Thay / Giữ bản hiện tại).
  - Outfit chưa có số → `{{link}}` thay bằng chuỗi rỗng và hiện cảnh báo sẵn có `SUGGEST_PINNED_NEEDS_NUMBER`.
  - Hiện `reviewReasons`/cảnh báo dưới form (tone warning).
- Form trở thành "chưa lưu" (guard rời trang sẵn có hoạt động).

Đếm thao tác: 1 bấm (+1 xác nhận nếu ghi đè) → sửa → Lưu.

## Architecture

```
OpsContentForm ── OpsAiContentButton (AiRunButton feature=content, body {outfitId})
      ▲                    │ done
      └─ applyAiContent(values, output, {siteUrl, number}) → setValues(...)
api: ai-input-content.buildInput(outfitId) → data; postProcess(output) → {output, warnings}
```

## Related Code Files

Tạo: `apps/api/src/services/ai/ai-input-content.ts`, `apps/web/src/components/admin/ops/ops-ai-content-button.tsx`, `apps/web/src/lib/ops/apply-ai-content.ts`, test `apps/api/test/ai-feature-content.test.ts`, `apps/web/test/admin/ops-ai-content.test.tsx`, `apps/web/src/lib/ops/apply-ai-content.test.ts`.

Sửa: `apps/api/src/services/ai/ai-feature-registry.ts` (1 dòng), `apps/web/src/components/admin/ops/ops-content-form.tsx` (gắn nút + nhận kết quả), `apps/web/src/components/admin/ops/ops-copy.ts` (nhãn).

## Implementation Steps

1. Đọc lại checklist ui-consistency (P2 bước 0) cho vùng panel nội dung.
2. `ai-input-content.ts`: đọc outfit, lọc món ẩn, build data; postProcess token/URL.
3. Đăng ký `content` trong registry.
4. `apply-ai-content.ts` (thuần) + test: thay token, cắt độ dài theo schema, giữ `tiktokUrl/postedAt/handoffNote`.
5. Nút + dialog + hiển thị cảnh báo; gắn vào form.
6. Test web: ô trống điền thẳng; ô có chữ hỏi xác nhận; "Giữ" không đổi; chưa có số → cảnh báo.
7. Nghiệm thu thật (sau P5): 2 outfit mẫu, ghi chất lượng vào báo cáo P10.

## Todo List

- [ ] Input + postProcess + test API
- [ ] applyAiContent + test
- [ ] Nút + xác nhận ghi đè + test UI
- [ ] Nghiệm thu thật (chờ P5)

## Success Criteria

- Sau khi áp, chưa có request PUT nào được gửi (test spy fetch); mốc `contentApproved` không đổi.
- Comment ghim chứa đúng `SITE_URL/<số>` khi outfit có số.

## Risk Assessment

| Rủi ro | K × T | Giảm thiểu |
|---|---|---|
| AI ghi đè nội dung đã viết tay | Trung bình × Cao | Xác nhận trước khi thay; chưa lưu cho tới khi bấm Lưu |
| Giọng văn không hợp thương hiệu | Cao × Thấp | Prompt sửa được trên Settings; nháp luôn qua người |
| Dữ liệu shop chèn chỉ dẫn | Thấp × Thấp | Rào nonce, output chỉ là text hiển thị |

Rollback: tắt "Nội dung bộ" trên Settings › AI.

## Security Considerations

- api tự đọc dữ liệu theo `outfitId`, không nhận nội dung từ client vào prompt.
- Output render qua React (escape), không `dangerouslySetInnerHTML`.

## Next Steps

P7.
