# Kiểm UI phase 08 ("AI kiểm ảnh" trong mốc Duyệt 2) so với checklist — 2026-12-05

Người kiểm: agent riêng, không viết đoạn code này. Chỉ đọc code chưa commit trong working tree (`git diff`), không render.
Checklist: `reports/ui-patterns-checklist.md`, mục (b) và "Giá trị và tiếng Việt". Tham chiếu: `ops/ops-link-check.tsx` + `ops-link-check-table.tsx` (mức 7). Đọc thêm báo cáo phase 06 và 07 để biết bối cảnh.
Phạm vi: `ops-ai-image-check.tsx`, `ops-ai-image-uploads.tsx`, `ops-ai-image-check-result.tsx`, phần nối trong `ops-workspace.tsx` / `ops-step-row.tsx`, `media-dropzone.tsx` (prop `upload`, `maxFiles`), CSS mới trong `ops.module.css`, hằng `AI_IMAGE_*` trong `ops-copy.ts`.
Đếm trong họ: trang vận hành, 9 file đang dùng `MediaDropzone`, 17 chỗ dùng `listStyles.badge`, 6 file dùng `StatusTag`/`FormError tone="warning"`.

Báo cáo chỉ ghi chỗ khác. Mục nào không nhắc tới là đã khớp.

## Đã khớp, ghi ngắn

- Nút dùng `AiRunButton` dùng chung. Lúc chờ, lỗi, huỷ, thử lại và `StatusMessage` lấy từ `AiJobProgress`. Lý do khoá giống P6/P7.
- Khối bọc trong `.aiDraft` (flex cột, `gap: var(--space-2)`), giống `.linkCheck`.
- Bảng kết quả viết theo khuôn chung: `listStyles.table`, `caption.srOnly`, `th scope="col"`, `td data-label`, badge `badgeOk` cho "Đạt". Không chép cột hay câu chữ của bảng link-check.
- Nhãn 6 mục lấy từ `IMAGE_CHECK_ITEMS` trong shared. Danh sách tĩnh trong mốc cũng đọc từ đó, nên hai chỗ luôn cùng chữ.
- Kết quả cũ lấy ở server (`getLatestDoneAiJob` trong `page.tsx`), không fetch phía client. Đúng hướng render server-side.
- Ảnh thu nhỏ dùng đúng class `listStyles.thumb` và cỡ 48px như `MediaThumb`. Không gọi `MediaThumb` được vì ảnh là URL `blob:` và cần `unoptimized`. Lý do này hợp lý.
- Ô tải ảnh nhiều file, khoá khi đủ số ảnh, hint mở đầu bằng "Kéo ảnh vào đây hoặc bấm để chọn.": giống `section-array-field.tsx:86-95`, file duy nhất trong họ có giới hạn số ảnh.
- Dời `{children}` xuống sau danh sách "So ảnh với hàng thật" chỉ ảnh hưởng mốc `imagesApproved`. Hai mốc còn lại có `extras` (`lookbookChecked`, `urlVerified`) không render danh sách đó.
- Ghi chú cảnh báo của job (`job.warnings`) dùng `FormError tone="warning"` đặt dưới nút, giống P6/P7.
- Khoảng cách mới `.aiPhotos` (`--space-3`) và `.aiPhoto` (`--space-2`) nằm trên thang, cùng cặp giá trị `.summary` đang dùng.

## Chỗ khác

```
ops-ai-image-check-result.tsx:16 + ops.module.css:103-106
    huy hiệu "Nghi ngờ"   Thêm class mới `.badgeWarn { color: var(--admin-warning) }`. admin-form.module.css:72 đã có `.tagWarning`
                          với đúng khai báo này. Checklist ghi "chỉ dùng class sẵn có, cần CSS mới thì chạy ui-consistency:values trước".
                          Chỗ gần nhất trong họ cũng có 3 trạng thái trong một ô bảng là `RunStatus` (alerts/sync-run-list.tsx:19-24):
                          ok → badge + badgeOk, partial → `StatusTag tone="warning"`, còn lại → badge trơn.
                          Có 2 cách: (1) theo tiền lệ, dùng `StatusTag tone="warning"`. Chữ sẽ không có nền và không viết hoa như 2 badge kia;
                          (2) giữ kiểu badge, nhưng ghép `formStyles.tagWarning` thay vì tạo class mới, hoặc dời `badgeWarn` sang
                          admin-list.module.css cạnh `badgeOk` để các trang khác dùng chung.
                          Spec yêu cầu có tông cảnh báo, nên việc có tông mới là đúng yêu cầu. Chỉ chỗ đặt class là lệch.

ops-ai-image-check-result.tsx:28
    lỗi "Kết quả AI không đọc được"   Lỗi này nằm DƯỚI hàng nút, thay vào chỗ của bảng. Checklist (b) dòng 2 sau P6 ghi "lỗi trên hàng nút,
                          ghi chú dưới". P6 đã dời đúng câu này lên trên nút (ops-ai-draft-control.tsx:64).
                          Ở đây lỗi thuộc job đã lưu chứ không thuộc lần bấm, nên đặt cạnh bảng cũng có lý. Nếu giữ như vậy thì nên ghi lại là cố ý.

ops-ai-image-check.tsx:58-62 + ops-ai-image-check-result.tsx:33-36
    thứ tự dòng "lần gần nhất"   Tham chiếu đặt dòng "Lần kiểm gần nhất …" / "Chưa chạy …" TRÊN nút, bảng dưới nút (ops-link-check.tsx:55-72).
                          Ở đây cả hai dòng nằm dưới nút, đi liền với bảng. Hai khối "kiểm" trên cùng trang vì vậy xếp khác nhau.
                          Cách mới gom kết quả vào một chỗ, cũng dễ đọc. Chỉ cần chọn một thứ tự cho cả hai khối.

ops-ai-image-check-result.tsx:34-35
    dòng người chạy   Viết "<thời điểm> · <người> · <nguồn ảnh>". Trên cùng mốc, ops-step-row.tsx:62 viết "<người> · <thời điểm>".
                          Chữ "Lần kiểm gần nhất" viết thẳng trong component, không đặt trong ops-copy.ts. Tham chiếu cũng viết thẳng như vậy.
                          Mốc thời gian lấy `finishedAt ?? createdAt`. Trang /admin/ai-jobs cột "Thời điểm" lại lấy `createdAt`
                          (ai-jobs-table.tsx:63), nên cùng một job có thể hiện hai giờ khác nhau ở hai trang.

media-dropzone.tsx:54
    báo "đã bỏ qua N ảnh"   Câu báo này đi vào ô lỗi của field (`uploadError`). Ô nhập bị gắn `aria-invalid` và chữ hiện màu đỏ,
                          trong khi các ảnh nhận được vẫn tải lên bình thường. Trong họ, báo "vượt số lượng" dùng `FormError tone="warning"`
                          (item-list-panel.tsx:53). section-array-field.tsx:94 thì cắt bớt mà không báo gì.
                          Câu này còn bị ghi đè nếu một file sau trong cùng lượt lỗi (:57/:65). Ngoài ra `maxFiles` đếm cả file không phải ảnh:
                          chọn 1 PDF + 2 ảnh khi còn 2 chỗ thì chỉ 1 ảnh được nhận.
                          Đây là component dùng ở 9 file. Hiện chỉ trang này truyền `maxFiles`, nên 8 file kia không đổi gì.

ops-ai-image-uploads.tsx:64 / ops-copy.ts:114
    nút xoá ảnh       Chữ hiện ra là "Bỏ". Cả 3 nút bỏ ảnh khác trong họ đều ghi rõ "Bỏ ảnh …" (collection-form.tsx:136,
                          section-image-field.tsx:27, settings-site-fields.tsx:66). Tên cho trình đọc màn hình "Bỏ ảnh cần kiểm N" đã đủ.
                          Đây chỉ là khác nhau về chữ hiện ra, có thể do mỗi ảnh có một nút nên cần ngắn.
```

## Theo yêu cầu, không tính là lệch

- Nhãn nút "AI kiểm ảnh" do spec đặt (phase-08 dòng 13, 27). Hai nút AI kia mở đầu bằng động từ và cùng khuôn "… bằng AI" ("Viết nháp bằng AI", "Điền prompt bằng AI"). Nếu muốn đồng bộ thì có thể đổi thành "Kiểm ảnh bằng AI", nhưng việc này cần người đặt spec quyết.
- Câu "AI chỉ gợi ý. Duyệt 2 vẫn do người tick sau khi tự so ảnh." do spec đặt. Chữ "tick" khác nhãn nút của mốc ("Đánh dấu xong").

## Hành vi nên biết

- Khi job lỗi, `AiJobProgress` chỉ hiện nút "Thử lại", không hiện nút chạy. `retry` chạy lại job cũ ở server (`use-ai-job.ts:110-111`) với bộ ảnh cũ. Người dùng có thể đã bỏ hoặc thêm ảnh ở ngay trên, nhưng "Thử lại" không dùng bộ ảnh mới đó. P6/P7 không gặp chuyện này vì đầu vào ở đó không sửa được cạnh nút.
- Trong lúc job đang chạy, ô tải ảnh và nút "Bỏ" vẫn bấm được. Sửa lúc này không ảnh hưởng job đang chạy. Dòng nguồn ảnh của kết quả lấy `job.attachmentCount`, nên vẫn đúng.

## Câu chữ mới cần duyệt

| Hằng | Chữ |
|---|---|
| `AI_IMAGE_CHECK_LABEL` | AI kiểm ảnh |
| `AI_IMAGE_CHECK_NOTE` | AI chỉ gợi ý. Duyệt 2 vẫn do người tick sau khi tự so ảnh. |
| `AI_IMAGE_CHECK_DONE_MESSAGE` | AI đã kiểm xong, xem bảng bên dưới |
| `AI_IMAGE_CHECK_NEVER` | Chưa chạy AI kiểm ảnh. |
| `AI_IMAGE_UPLOAD_LABEL` | Ảnh cần kiểm (không bắt buộc) |
| `aiImageUploadHint` | Kéo ảnh vào đây hoặc bấm để chọn. Không chọn ảnh nào thì AI kiểm ảnh người mẫu hiện tại. Còn chọn được N ảnh. |
| `AI_IMAGE_UPLOAD_FULL` | Đã đủ số ảnh cho một lần kiểm. Bỏ bớt ảnh để chọn ảnh khác. |
| `AI_IMAGE_REMOVE_LABEL` / `aiImageRemoveName` | Bỏ / Bỏ ảnh cần kiểm N |
| `aiImagePhotoAlt` | Ảnh cần kiểm N |
| `AI_IMAGE_CHECK_CAPTION` | Gợi ý của AI theo từng mục kiểm ảnh |
| `AI_IMAGE_CHECK_COLUMNS` | Mục kiểm / AI thấy / Ghi chú / Món liên quan |
| `AI_IMAGE_CHECK_VERDICT_LABELS` | Đạt / Nghi ngờ / Không rõ |
| `AI_IMAGE_CHECK_WHOLE_OUTFIT` | Cả bộ |
| `aiImageCheckSource` | N ảnh tải lên / ảnh người mẫu hiện tại |
| `media-dropzone.tsx:54` (viết thẳng) | Chỉ nhận thêm N ảnh, đã bỏ qua M ảnh |

## Giá trị

- Màu mới: không có biến mới. Có một cặp màu chưa trang nào dùng: `--admin-warning` trên nền badge `--admin-bg`. Tính tay được khoảng 4,7:1 ở theme sáng (#b45309 trên #faf8f5) và khoảng 13:1 ở theme tối (#fcd34d trên #0f1115). Trong họ, chữ cảnh báo nằm trên `--admin-warning-bg` (FormError) hoặc trên nền panel (StatusTag, khoảng 5,0:1 trên #fff). Checklist không đặt ngưỡng nào, nên chỉ ghi lại.
- CSS mới: `.aiPhotos`, `.aiPhoto`, `.badgeWarn`. Không thấy dấu vết đã chạy `ui-consistency:values` như checklist yêu cầu; xem mục `.badgeWarn` ở trên.

## Đúng, nhưng không thuộc task này

- `ops-link-check.tsx:57` cũng viết thẳng "Lần kiểm gần nhất" trong component, không đặt trong `ops-copy.ts`.
- Khi ô tải ảnh bị khoá, `MediaDropzone` không có kiểu hiển thị "đang khoá" riêng, chỉ đổi hint. `section-array-field.tsx` cũng như vậy.

## Chưa kiểm được

- Không render, nên chưa xem được:
  - bảng 4 cột trong dòng mốc khi màn hẹp (thẻ `data-label`);
  - hàng ảnh thu nhỏ khi xuống dòng;
  - khoảng cách thật giữa danh sách "So ảnh…" và khối AI;
  - ô tải ảnh lúc đang khoá;
  - ghi chú tóm tắt dài của AI;
  - focus khi bấm "Bỏ" (nút biến mất cùng ảnh thì focus về đâu).
- Chưa đọc `admin-dropzone.module.css` và `upload-ai-attachment.ts`. Các class `zoneStyles.*` không mới, nên chưa tra lại.
- Tương phản: chỉ tính tay cho một cặp, chưa đo trên trình duyệt.
- Phía dispatcher chưa chạy calibration cho checker này.

## Chi phí

Lượt này: so sánh 1 vùng trang (khối AI trong mốc Duyệt 2) và 1 component dùng chung (`MediaDropzone`). Mở hoặc grep khoảng 24 file, chạy khoảng 15 lệnh tìm/diff.
Tổng mọi checker của loại này (phase 04, 06 và lần kiểm lại, 07, 08): khoảng 97 file và khoảng 62 lệnh tìm. Đếm tay, số gần đúng.

**Status:** DONE_WITH_CONCERNS
**Summary:** Khối "AI kiểm ảnh" dùng đúng các phần dùng chung (`AiRunButton`, khuôn bảng, `MediaDropzone`, `thumb`). Lệch chính: class mới `.badgeWarn` trùng `.tagWarning` có sẵn (tiền lệ là `StatusTag`); câu báo "đã bỏ qua N ảnh" của `MediaDropzone` hiện như lỗi đỏ; lỗi "không đọc được" nằm dưới nút; dòng "lần gần nhất" xếp khác khối link-check.

## Kiểm lại sau sửa — 2026-12-05

Đã đọc lại trong working tree các file: `ops-ai-image-check.tsx`, `ops-ai-image-check-result.tsx`, `ops-ai-image-uploads.tsx`, `media-dropzone.tsx`, `ai-run-button.tsx`, `ai-job-progress.tsx`, các hằng `AI_IMAGE_*` trong `ops-copy.ts`. Đã grep `badgeWarn`/`aiPhoto`. Vẫn chưa render.

| Điểm cũ | Giờ | Kết luận |
|---|---|---|
| `.badgeWarn` | "Nghi ngờ" dùng `StatusTag tone="warning"` (`ops-ai-image-check-result.tsx:18-22`), viết y hệt `RunStatus`. Grep không còn `badgeWarn`. Cặp màu `--admin-warning` trên `--admin-bg` đã hết. | Đã sửa |
| Báo "đã bỏ qua N ảnh" hiện như lỗi | Thành `FormError tone="warning"` riêng (`media-dropzone.tsx:121`). Ô nhập không còn bị `aria-invalid`. Câu này không bị lỗi khác ghi đè. `maxFiles` giờ chỉ đếm file ảnh (`:52-54`). | Đã sửa |
| Lỗi "không đọc được" dưới nút | Giờ nằm ngay trên nút (`ops-ai-image-check.tsx:75`), đúng dòng checklist sau P6. | Đã sửa |
| Thứ tự dòng "lần gần nhất" | Dòng này giờ nằm trên nút, bảng nằm dưới nút. Giống link-check. | Đã sửa |
| "thời điểm · người", `finishedAt` | Giờ là "người · thời điểm · nguồn" và lấy `createdAt` (`:59-60`). Khớp `ops-step-row.tsx:62` và trang /admin/ai-jobs. | Đã sửa |
| Nút "Bỏ" | Chữ hiện ra là "Bỏ ảnh N", không còn aria-label riêng. Khớp khuôn "Bỏ ảnh …" của 3 nút kia. | Đã sửa |

Phần thêm mới cũng đã kiểm:

- `blockedReason` (`ai-job-progress.tsx:56-69`) dùng `<span hint>` trong `btnGroup`, nối bằng `aria-describedby`. Cách này giống lý do khoá có sẵn trong `ai-run-button.tsx:41-56` và `SUGGEST_PINNED_REASON_ID`. Prop là tuỳ chọn, nên khối AI của P6/P7 không đổi gì.
- `onBusyChange` là tuỳ chọn. Bên gọi duy nhất truyền `setUploading`, một hàm không đổi giữa các lần render, nên effect ở `media-dropzone.tsx:43` không chạy lặp.
- Với 8 file đang dùng `MediaDropzone`: file không phải ảnh vẫn bị báo lỗi như trước, ảnh vẫn tải lên. Chỉ khác là lỗi giờ nêu tên file không phải ảnh đầu tiên, trước đây là file cuối. Người dùng thấy gần như không khác.

Lệch nhỏ còn lại, không cần chặn:

- Dòng "Lần kiểm gần nhất:" có dấu hai chấm ngay sau cụm chữ. Dòng của link-check viết "Lần kiểm gần nhất <giờ>: …" (`ops-link-check.tsx:57`). Hai khối cùng trang viết hơi khác nhau. Người đọc vẫn hiểu như nhau.
- Câu báo vượt số ảnh vẫn hiện sau khi người dùng đã bỏ bớt ảnh, tới lần chọn ảnh kế tiếp mới mất. Câu đó vẫn đúng với lần chọn trước, nên chỉ ghi lại.

Câu chữ mới cần duyệt thêm:

| Hằng | Chữ |
|---|---|
| `AI_IMAGE_CHECK_LAST_RUN` | Lần kiểm gần nhất: |
| `AI_IMAGE_UPLOADING_REASON` | Đợi ảnh tải lên xong rồi bấm kiểm |
| `aiImageRemoveLabel` | Bỏ ảnh N (thay `AI_IMAGE_REMOVE_LABEL` + `aiImageRemoveName`) |
| `AI_IMAGE_CHECK_ITEM_GONE` | Món đã ẩn hoặc đã xoá |
| `aiImageCheckSource` (không có ảnh tải lên) | ảnh người mẫu lúc chạy kiểm |

Đã biết và giữ nguyên: "Thử lại" chạy lại với bộ ảnh cũ. API dựng lại đầu vào từ ảnh đính kèm của chính job đó, nên đây là quyết định có chủ ý.

Chưa kiểm được: vẫn như trên. Thêm hai điều chỉ render mới thấy:
- khoảng cách của `FormError` cảnh báo khi nằm trong field của dropzone;
- hint "Đợi ảnh tải lên…" xuống dòng cạnh nút ở màn hẹp.

Chi phí lượt kiểm lại: mở 7 file, chạy 2 lệnh grep. Tổng mọi checker của loại này khoảng 104 file và khoảng 64 lệnh tìm. Số gần đúng.

**Status (kiểm lại):** DONE
**Summary (kiểm lại):** Đã sửa cả 6 chỗ lệch. Phần thêm mới (`blockedReason`, `onBusyChange`) theo đúng cách sẵn có. Chỉ còn 2 lệch nhỏ về câu chữ và thời điểm xoá câu báo, không cần chặn.
