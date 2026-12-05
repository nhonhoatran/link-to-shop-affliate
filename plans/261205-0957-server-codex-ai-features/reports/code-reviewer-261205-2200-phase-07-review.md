# Code review — Phase 7 (TN4: AI điền prompt ảnh)

Phạm vi: thay đổi chưa commit (10 file sửa + 7 file mới). Spec: `phase-07-feature-image-prompts.md`.
Kiểm chứng: đọc diff + file mới; đọc luồng `ai-job-service.ts` (create/retry), `ai-job-request-builder.ts` (`loadImages`), `ai-job-dispatcher.ts` (bắt `AiRequestError`); chạy `vitest run`:
- web `test/admin/ops/ops-ai-prompts.test.tsx`, `test/lib/ops/image-prompts.test.ts`, `test/admin/ops/ops-ai-content.test.tsx`: 19/19 pass
- api `test/ai-feature-image-prompts.test.ts`, `test/ai-feature-content.test.ts`: 15/15 pass (Windows)

**Status:** DONE_WITH_CONCERNS
**Tóm tắt:** Đánh số `photo` khớp thứ tự ảnh gửi đi, tiêu chí thành công đạt, refactor nút nội dung không đổi hành vi. Vướng chính: job lỗi vì "món đã thay đổi" không thể tự hết bằng nút "Thử lại" duy nhất trên UI, vì retry dùng lại `input` cũ.

## Tiêu chí thành công của spec
- **Test `image-prompts` cũ giữ nguyên:** đạt. `git diff --stat` file test chỉ có 18 dòng thêm (khối `per-item line overrides`), không sửa kỳ vọng cũ. `promptItemLine(item, lines = {})` giữ nguyên kết quả khi không truyền `lines`; không còn nơi nào gọi kiểu `items.map(promptItemLine)` (đã grep), nên không có rủi ro index lọt vào tham số `lines`.
- **Prompt 1 liệt kê đúng số món không ẩn:** đạt. `buildFullBodyPrompt(items, scene, lines)` vẫn duyệt `shotItems` (đã lọc `hidden`, `ops-workspace.tsx`); `lines` chỉ ghi đè chữ, không thêm/bớt dòng. Dòng AI ≤ 200 ký tự nhờ schema output (`ai-output-schemas.ts:23`); dòng người sửa tay không giới hạn (chấp nhận, do người nhập).

## Đúng/sai theo từng trọng tâm
- **Đánh số `photo` vs thứ tự ảnh:** đúng. `buildInput` cấp `photo` tăng dần theo thứ tự món hiện (`ai-input-image-prompts.ts:44-52`); `imageKeys` lọc `input.items` có `photo` theo cùng thứ tự (`:57-65`); `loadImages` đẩy ảnh theo thứ tự `keys` (`ai-job-request-builder.ts:66-72`). Test API khẳng định `photo: 1, 2` và 2 ảnh.
- **`AiRequestError` tách file:** `instanceof` ở dispatcher (`ai-job-dispatcher.ts:132`) vẫn dùng đúng một class (re-export), lỗi "Món trong outfit đã thay đổi" hiện nguyên văn cho người dùng.
- **Bộ nhớ:** ảnh được chuẩn hoá từng cái một; tổng base64 bị chặn bởi `AI_WORKER_MAX_REQUEST_MB` (mặc định 40) và `maxImagesPerJob` (1–16). Không thấy rủi ro mới ngoài phần đã có từ P4.
- **Refactor nút nội dung → `OpsAiDraftControl`:** hành vi giữ nguyên (reset khi bắt đầu, ghi chú, xác nhận, "Giữ lại" xoá ghi chú + báo đã giữ, class `aiDraftInForm`). `plan` được tạo lại mỗi render và `useAiJob` giữ `onDone` qua ref, nên `current`/`scene`/`lines` đọc lúc job xong là giá trị mới nhất. Test nội dung cũ vẫn xanh.

## Medium

### M1. Job lỗi "Món trong outfit đã thay đổi, hãy chạy lại" → nút "Thử lại" lặp lại đúng lỗi đó
- `apps/api/src/services/ai/ai-job-service.ts:112-128` (retry sao chép `input: source.input`), `apps/api/src/services/ai/ai-input-image-prompts.ts:60-66` (ném lỗi khi id món trong `input` không còn), `apps/web/src/components/admin/ai/ai-job-progress.tsx` (trạng thái `failed` chỉ hiện nút "Thử lại", không có nút chạy mới).
- Tình huống: bấm "Điền prompt bằng AI" → job chờ hàng đợi; trong lúc đó người khác xoá/đổi id một món (hoặc Sheet sync thay danh sách món) → job lỗi "…hãy chạy lại". Trên UI chỉ còn nút "Thử lại" → `retryAiJob` dùng lại `input` cũ → `imageKeys` ném lỗi y hệt → lặp vô hạn cho tới khi tải lại trang. Lời nhắn "hãy chạy lại" chỉ đúng nếu người dùng biết phải reload.
- Sửa (chọn 1):
  - `imageKeys` bỏ qua món đã mất ảnh thay vì ném lỗi (đánh số lại `photo` thì phải sửa cả prompt → phức tạp), hoặc
  - cho handler tuỳ chọn `rebuildOnRetry` để `retryAiJob` gọi lại `buildInput(outfitId)` cho các feature dựng input từ DB (content, imagePrompts), hoặc
  - đổi chữ thành "…tải lại trang rồi chạy lại" (tối thiểu).
  Thêm test: retry sau khi xoá món.

## Low

- **L1. Đổi Settings sau khi tạo job không có hiệu lực với job đó (và với retry):** `includeItemImages`, `maxImagesPerJob` được chốt trong `input` lúc tạo (`ai-input-image-prompts.ts:40-52`, ghi chú "decided here, once"). Tắt "Gửi kèm ảnh món" hoặc hạ giới hạn vì worker thiếu RAM → các job đang chờ và mọi lần "Thử lại" vẫn gửi đủ ảnh cũ. Có chặn theo dung lượng request nên không vỡ, nhưng trái kỳ vọng "tắt được ảnh" trong bảng rủi ro. Chấp nhận nếu ghi rõ; hoặc ở `imageKeys` cắt bớt theo setting hiện tại (cần prompt nói rõ ảnh có thể ít hơn `photo`).
- **L2. Outfit bị xoá trước khi job chạy → thông báo sai ngữ cảnh:** `imageKeys` với `outfit = null` báo "Món trong outfit đã thay đổi" (`:60-66`) thay vì "Không tìm thấy outfit". Nhỏ.
- **L3. Itemid trùng / dòng rỗng bị bỏ im lặng:** `postProcess` (`:69-83`) chỉ cảnh báo itemId lạ; trùng hoặc rỗng không có cảnh báo, món đó rơi về dòng gốc. Web vẫn đúng (giữ dòng cũ theo spec); cân nhắc gộp vào một cảnh báo "AI bỏ sót N món".
- **L4. Dòng AI cho id không có trên trang vẫn nằm trong state:** `ops-prompts-panel.tsx:71` gộp `draft.lines` không lọc theo `items`; `hasPromptsToReplace` (`apply-ai-image-prompts.ts:33-34`) đếm cả giá trị đó → có thể hỏi xác nhận dù không ô nào hiện chữ. Chỉ xảy ra khi món đổi giữa lúc tạo job và lúc xong. Lọc theo `items` khi áp là đủ.
- **L5. Thiếu test:** chưa có test đi trọn đường dispatcher cho lỗi `AI_ITEMS_CHANGED_MESSAGE` (test hiện gọi thẳng `imageKeys` với job giả), chưa có test retry, chưa có test "Thay" ghi đè dòng đã sửa tay trên panel prompt, chưa có test kết quả hỏng (`AI_DRAFT_BAD_RESULT`) cho panel prompt.
- **L6. Lệch tên file so với spec:** spec dự kiến `ops-ai-prompts-button.tsx`; bản làm dùng `ops-ai-draft-control.tsx` dùng chung cho 2 tính năng (DRY, tốt hơn). Nên cập nhật mục "Related Code Files" của spec.

## Quy tắc dự án
- Không thấy giá trị nghiệp vụ fix cứng mới: số ảnh lấy từ `limits.maxImagesPerJob`, bật/tắt ảnh từ `features.imagePrompts.includeItemImages`. Chữ hiển thị nằm trong `ops-copy.ts` theo quy ước sẵn có.
- Kích thước file: `ops-prompts-panel.tsx` 126, `ops-ai-draft-control.tsx` 88, `ai-input-image-prompts.ts` 85, `ops-copy.ts` 118 dòng — đều < 200.
- Comment ít, tiếng Anh.

## Điểm tốt
- Input dựng từ DB theo `outfitId`, ảnh lấy theo key S3 đã lưu, không tải URL ngoài (đúng mục Security của spec).
- Prompt v2 mô tả đúng trường `photo` / `photosSkipped`; bump `en-image-prompts.v2`.
- Tách `AiRequestError` gỡ vòng import registry ↔ builder mà không đổi API cũ (re-export).
- `OpsAiDraftControl` gom logic nháp/xác nhận chung → nút nội dung gọn, hành vi nhất quán giữa 2 panel.

## Đề xuất theo thứ tự
1. M1: cho retry dựng lại input (hoặc ít nhất đổi lời nhắn + test).
2. L1/L4: quyết định có áp setting hiện tại lúc dispatch không; lọc dòng theo món đang có.
3. L5: bổ sung test retry / dispatcher.

## Câu hỏi mở
- Retry cho các feature dựng input từ DB nên "chạy lại y hệt" (tái lập lỗi để điều tra) hay "dựng lại từ dữ liệu hiện tại"? Với người vận hành, cách thứ hai dễ dùng hơn.
