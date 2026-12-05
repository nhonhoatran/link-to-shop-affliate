# Code review — Phase 8 "AI kiểm ảnh" (chưa commit)

Ngày: 2026-12-05. Phạm vi: `git diff` + file mới của P8 (API handler, registry, status limits, prompt v2; web MediaDropzone generic, 3 component ops mới, SSR job mới nhất, test).
Không sửa source. Không chạy lại test (đã có kết quả 41/41 API, web ops/ai/dropzone pass, tsc sạch theo người giao việc).

## Kết luận nhanh

Không có lỗi High. Các yêu cầu cứng đều đạt, chỉ còn vài khe hở biên (race lúc chạy, hiển thị kết quả cũ). 3 Medium nên sửa trước khi nghiệm thu thật ở P5.

## Kiểm yêu cầu cứng

| Yêu cầu | Kết quả | Bằng chứng |
|---|---|---|
| AI không gọi `PUT /ops/steps/imagesApproved` | Đạt | `OpsAiImageCheck` không nhận `onToggle`/`setOps` (`ops-workspace.tsx:83-85`); grep `imagesApproved` trong `apps/web/src` chỉ ra copy, step-row, extras, facts |
| Kết quả còn sau F5 (SSR) | Đạt (xem M1) | `page.tsx:22-28` `getLatestDoneAiJob` → `initialImageCheck` → `useState` (`ops-ai-image-check.tsx:24`); query dùng index `{outfitId, feature, createdAt:-1}` (`ai-job-model.ts:60`) |
| Món ẩn không gửi | Đạt lúc tạo job; hở lúc chạy (L1) | `ai-input-image-check.ts:47` lọc `!item.hidden`; `imageKeys` tra cả món ẩn (`:68`) |
| Attachment id lạ → 400 | Đạt | `createAiJobSchema` `objectIdSchema` (`ai-feature-contract.ts:20`); `createAiJob` so số lượng (`ai-job-service.ts:62-64`); `imageKeys` kiểm lại lúc chạy (`ai-input-image-check.ts:65-67`); cleanup bỏ qua attachment của job pending/running (`ai-job-cleanup.ts:16-26`) |
| Retry dựng lại input | Đạt về code, chưa có test riêng | `retryAiJob` gọi `buildInput` với `attachmentIds` (`ai-job-service.ts:122-128`) |
| Object URL được revoke | Đạt, còn 1 khe (L4) | `remove` (`ops-ai-image-check.tsx:34-38`), cleanup unmount (`:28`) |
| Không lộ secret/key | Đạt | Input chỉ có title/items/checklist/mô tả ảnh; storage key chỉ đi qua `imageKeys` → loader, không vào prompt; không thêm log mới |

## Medium

**M1. Kết quả cũ hiển thị như kết quả của ảnh hiện tại** — `ops-copy.ts` `aiImageCheckSource` ("ảnh người mẫu hiện tại"), `ops-ai-image-check-result.tsx:33-36`.
Sau khi đổi ảnh người mẫu (hoặc đổi/ẩn món), F5 vẫn hiện bảng "Đạt" của lần kiểm trước, kèm chữ "ảnh người mẫu hiện tại". Đúng rủi ro "AI báo Đạt sai → người tin" trong spec.
Sửa: đổi chữ thành "ảnh người mẫu lúc kiểm"; tốt hơn là lưu `modelImage.key` vào `job.input` lúc `buildInput`, page so với `outfit.modelImage.key` hiện tại và hiện dòng cảnh báo "Ảnh người mẫu đã đổi sau lần kiểm này, nên chạy lại" (cần đưa một cờ `stale` hoặc key đó ra DTO/props).

**M2. Bấm "AI kiểm ảnh" được khi ảnh còn đang tải lên** — `ops-ai-image-check.tsx:46-57`, `media-dropzone.tsx:44-69`.
Thả 3 ảnh rồi bấm chạy ngay → `body.attachmentIds` chỉ có những ảnh đã xong; job chạy trên bộ ảnh thiếu, ảnh còn lại hiện ra sau. Người dùng tưởng đã kiểm đủ 3 ảnh.
Sửa: thêm `onBusyChange?(busy: boolean)` cho `MediaDropzone` (hoặc đẩy state uploading lên), và cho `AiRunButton` một prop `disabled`/`disabledReason` ("Đang tải ảnh lên…").

**M3. Job vẫn chạy khi không gửi được ảnh hàng thật nào** — `ai-input-image-check.ts:43-52`.
Trường hợp `maxImagesPerJob = 1`, hoặc outfit không có món hiện nào có ảnh: input chỉ có 1 ảnh "generated", AI chắc chắn trả "Không rõ" cả 6 mục, tốn lượt gọi. Với max=1 cảnh báo còn ra "Chỉ gửi ảnh của 0 món đầu" (`aiPhotoLimitWarning(0)`), và ô tải ảnh bị ẩn không giải thích (`ops-ai-image-check.tsx:43`).
Sửa: trong `buildInput`, nếu không có ảnh shop nào được gửi → `badRequest` với lý do rõ (tăng giới hạn ảnh trong Cài đặt › AI / thêm ảnh món). UI: khi `maxPhotos === 0` hiện một dòng hint thay vì ẩn im lặng.

## Low

- **L1. Món bị ẩn sau khi tạo job vẫn bị gửi ảnh** — `ai-input-image-check.ts:68`. `keyById` lấy cả món ẩn. Job có thể chờ trong hàng đợi tới `maxWaitMinutes`. Sửa: chỉ map món `!hidden`, món đã ẩn → `AI_ITEMS_CHANGED_MESSAGE`. (`ai-input-image-prompts.ts:63` cùng pattern.)
- **L2. Lỗ hổng kiểu generic của `MediaDropzone`** — `media-dropzone.tsx:27-28, 47`. Nhánh `{ kind }` không ràng buộc `T`, nên `T` được suy ra từ tham số `onUploaded`; `<MediaDropzone kind="item" onUploaded={(n: number) => …} />` vẫn compile, cast `uploadMedia(...) as Promise<T>` che lỗi. Trước đây kiểu bị khoá ở `MediaUploadResponse`. 9 caller hiện tại không dính lỗi runtime (đã đọc từng chỗ; `section-image-field.tsx:22` suy ra `MediaUploadResponse | undefined`, vô hại). Đánh giá dựa trên đọc kiểu, chưa chạy tsc thử. Sửa: đưa `onUploaded` vào từng nhánh union: `{ kind: MediaKind; upload?: never; onUploaded: (m: MediaUploadResponse) => void } | { kind?: never; upload: (f: File) => Promise<T>; onUploaded: (m: T) => void }`.
- **L3. Web mới + API cũ (lúc deploy lệch thứ tự)** — `ops-ai-image-check.tsx:32` `aiStatus?.limits.maxImagesPerJob` ném TypeError nếu API chưa trả `limits` → trang ops vỡ phía client. Dùng `aiStatus?.limits?.maxImagesPerJob`.
- **L4. Rò object URL khi unmount giữa lúc tải** — `ops-ai-image-uploads.tsx:31-34`. Preview tạo sau khi upload xong; nếu component đã unmount, `onAdd` không vào state, URL không bao giờ revoke. Ảnh hưởng nhỏ.
- **L5. `maxFiles` tính cả file không phải ảnh** — `media-dropzone.tsx:49-58`. Chọn [a.pdf, b.jpg, c.jpg] khi còn 2 chỗ → c.jpg bị bỏ dù chỉ 1 ảnh được tải; thông báo "đã bỏ qua" còn bị lỗi "không phải là ảnh" ghi đè. Sửa: lọc `image/` trước rồi mới cắt.
- **L6. Cảnh báo "món không có trong outfit" bật cả khi AI chỉ lặp id hợp lệ** — `ai-input-image-check.ts:83-85`. So độ dài sau dedupe + filter.
- **L7. Ô "Món liên quan" rỗng khi món đã ẩn/xoá** — `ops-ai-image-check-result.tsx:60-62`: `itemIds` có phần tử nhưng tên không tra được → chuỗi rỗng, không phải "Cả bộ". Nên hiện "(món đã đổi)".
- **L8. Thông báo giới hạn khó hiểu khi retry sau khi hạ `maxImagesPerJob`** — `ai-input-image-check.ts:42`: max=1 → "Chỉ chọn tối đa 0 ảnh cần kiểm"; khi retry thì người dùng không "chọn" gì cả.
- **L9. Chuỗi hiển thị viết cứng trong component** — `ops-ai-image-check-result.tsx:34` "Lần kiểm gần nhất" nên chuyển vào `ops-copy.ts` cho nhất quán.
- **L10 (có từ trước, ghi chú).** `createAiJob` so `findAiAttachments(ids).length` với `Set(ids).size` — id trùng làm `findAiAttachments` trả trùng → 400 "không còn tồn tại" sai lý do (`ai-job-service.ts:62`, `ai-attachment-service.ts:60`). Attachment không kiểm `ownerAdminId` khi tham chiếu. Web không gửi id trùng nên chưa gây lỗi.

## Hồi quy với 9 caller cũ của `MediaDropzone`

Không thấy hồi quy hành vi: nhánh `kind` vẫn gọi `uploadMedia`; `maxFiles` mặc định `undefined` → không cắt; `setUploadError(undefined)` vẫn reset đầu mỗi lần chọn. Đã đọc: collection-form, section-array-field, section-image-field, item-edit-form, outfit-create-form, outfit-details-form, outfit-editor, settings-site-fields. Chỉ còn L2 về kiểu.

## Thiếu test

- Retry job `imageCheck` (có attachment và không) — dựng lại input đúng, attachment hết hạn → 409.
- Attachment bị dọn giữa lúc tạo và lúc chạy → job failed với "Ảnh đính kèm đã bị dọn".
- Món bị ẩn sau khi tạo job (sau khi sửa L1).
- `maxImagesPerJob = 1` (sau khi chốt M3).

## Điểm tốt

- `buildInput` quyết thứ tự ảnh một lần, `imageKeys` đọc lại outfit/attachment lúc chạy → retry sửa được lỗi do dữ liệu đổi.
- `postProcess` sắp lại `checks` theo `IMAGE_CHECK_KEYS`, lọc `itemIds` theo món đã gửi.
- Prompt v2 mô tả rõ từng ảnh theo vị trí, giữ câu chống prompt injection.
- Lỗi phần AI ở page được nuốt có chủ đích (`unstable_rethrow`), không làm vỡ trang ops.

## Câu hỏi chưa rõ

- Khi Duyệt 2 đã tick, khối AI (ô tải ảnh + nút) vẫn hiện (`ops-step-row.tsx:90` render `children` bất kể `done`). Có muốn ẩn ô tải ảnh khi bước đã xong không?
- M1: chọn sửa chữ (rẻ) hay thêm cờ "ảnh đã đổi" (cần thêm trường vào input/DTO)?
