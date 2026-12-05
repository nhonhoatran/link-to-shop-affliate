# Kiểm UI phase 07 ("Điền prompt bằng AI" trên trang vận hành) so với checklist — 2026-12-05

Người kiểm: agent riêng, cũng là checker của phase 06. Không viết đoạn code này. Chỉ đọc code trong working tree (chưa commit), không render.
Checklist: `reports/ui-patterns-checklist.md`, mục (b) và "Giá trị và tiếng Việt". Tham chiếu: `ops/ops-link-check.tsx` (mức 7). Với khối AI, so thêm với bản phase 06 đã kiểm (`ui-verify-261205-1715-phase-06-content-draft.md`).
Phạm vi đếm: panel prompt (`ops-prompts-panel.tsx`, `ops-prompt-block.tsx`), nhóm mới `ops-prompt-item-lines.tsx`, component dùng chung `ops-ai-draft-control.tsx`, chữ trong `ops-copy.ts`.

Chỉ ghi chỗ khác. Mục nào không nhắc tới là đã khớp.

## Đã khớp, ghi ngắn

- Khối AI dùng chung `OpsAiDraftControl`, nên mọi chỗ đã sửa ở phase 06 đều có: lỗi ở trên, ghi chú ở dưới, xoá ghi chú khi chạy lại hoặc bấm "Giữ lại", `danger`, nhãn "Thay"/"Giữ lại", gap `--space-2`.
- Form nội dung vẫn có lề như cũ qua `.aiDraftInForm` (`ops.module.css:93-95`). Chữ dùng chung `AI_DRAFT_*` có nội dung giống hệt các hằng cũ, nên người dùng không thấy khác.
- `AI_PROMPTS_CONFIRM.message` là câu nói rõ hậu quả, đúng cách của 18 trên 20 hộp xác nhận.
- Nhãn "Điền prompt bằng AI" mở đầu bằng động từ, cùng khuôn "… bằng AI" với "Viết nháp bằng AI".
- Nhóm "Mô tả món (tiếng Anh)" có `h3.panelTitle` + `.promptGroup` giống `OpsPromptBlock`. Chữ "(tiếng Anh)" giống các nhãn ô kế bên ("Bối cảnh (Scene, tiếng Anh)").
- Nút phụ đặt dưới ô nhập trong `btnGroup` riêng có tiền lệ: nút "Xoá key đã lưu" ở `settings-ai-provider-fields.tsx`.

## Đường kẻ trên nhóm đầu (`.promptGroup:first-of-type`)

`:first-of-type` chọn theo loại thẻ (`div`), không theo class. Khối AI là `div` đầu tiên trong `.stack` và luôn được render, kể cả khi nút bị khoá thì `AiRunButton` vẫn trả về một `btnGroup`. Vì vậy:

- Nhóm prompt đầu tiên (hoặc nhóm "Mô tả món" khi đang hiện) giờ có đường kẻ trên và `padding-top: var(--space-3)`.
- Mọi `.promptGroup` trong panel đều có đường kẻ trên. Luật `.promptGroup:first-of-type` (`ops.module.css:57-60`) không còn khớp phần tử nào: grep không thấy `promptGroup` dùng ở file nào khác.

Nhận định: **hiển thị như vậy là ổn.** Khối AI là nút điều khiển chung cho cả panel. Đường kẻ tách nó khỏi các nhóm bên dưới, và mọi nhóm giờ đều bắt đầu bằng đường kẻ giống nhau. Panel các bước làm cách khác (`.step:first-child`, bỏ kẻ ở mục đầu), nhưng ở đó không có nút điều khiển nào nằm trên các mục.
Còn một việc dọn dẹp: luật `:first-of-type` giờ là CSS chết. Nên xoá luật đó, hoặc ghi lại là cố ý giữ đường kẻ. Nếu không, lần sau sẽ có người tưởng nhóm đầu vẫn không có đường kẻ.

## Chỗ khác

```
ops-prompt-item-lines.tsx:40     aria-label  "Dùng mô tả gốc cho <tên món>" chỉ có tên, không có biến thể. Nhãn ô ngay trên lại là "<tên> (<biến thể>)" (:20).
                                             Hai món trùng tên khác biến thể (ví dụ hai chiếc áo cùng tên khác màu) sẽ có hai nút cùng một tên.
                                             Nên dùng chung biến `label` đã tính sẵn.
ops-copy.ts:105                  aria-label  khuôn "<nhãn> cho <món>". Hai tên nút khác trên trang này ghép không có "cho":
                                             `copyPromptLabel` = "Sao chép prompt <tiêu đề>" (ops-copy.ts:69), `stepButtonName` = "<nút> <bước>" (:78).
                                             Chuyện nhỏ về câu chữ, người dùng trình đọc màn hình hiểu cả hai cách.
ops-prompt-item-lines.tsx:35-46  nút hiện/ẩn theo lúc gõ  nút "Dùng mô tả gốc" chỉ hiện khi ô có chữ. Gõ ký tự đầu thì một hàng nút chen vào,
                                             xoá hết chữ thì hàng nút mất. Phần dưới panel nhảy lên nhảy xuống ngay lúc đang gõ.
                                             Tiền lệ "Xoá key đã lưu" hiện theo dữ liệu đã lưu, không theo từng phím gõ.
                                             Ô trống đã có nghĩa là "dùng mô tả gốc" (hint, placeholder), nên có thể luôn hiện nút và
                                             `disabled` khi ô trống, hoặc chỉ hiện khi chữ khác mô tả gốc.
ops-copy.ts:98 / :88             tiêu đề hộp xác nhận  "Thay phần đã điền?" trong khi form nội dung ghi "Thay nội dung đang có?".
                                             Message của chính hộp này lại viết "… đang có sẽ được thay". Cùng một loại hộp mà gọi phần bị thay bằng
                                             hai cách. Nếu muốn một khuôn chung thì có thể dùng "Thay nội dung đang có?" cho cả hai.
```

Hành vi nên biết, không phải lệch quy ước:
- `ops-prompts-panel.tsx:41`: ô chọn "Món cần sửa" và "Món cần tách" giờ hiện dòng mô tả đã sửa (`promptItemLine(item, lines)`). Trước đây chúng đã hiện dòng SOP (mô tả tiếng Anh nếu có, không thì "tên, biến thể"). Sau khi AI điền, chữ trong ô chọn có thể là một câu tiếng Anh dài, và đổi theo từng phím gõ ở nhóm "Mô tả món". Chữ trong ô chọn vì vậy khớp với prompt, nhưng không còn khớp với nhãn tên món ở nhóm "Mô tả món". Dài cỡ nào thì bị cắt là việc chỉ render mới thấy.
- Nhóm "Mô tả món" chỉ hiện sau khi AI đã điền (`Object.keys(lines).length > 0`). Khi AI tắt hoặc không đọc được trạng thái, người dùng không có chỗ nào để tự sửa dòng mô tả từng món. Đây là quyết định phạm vi của phase, nhưng có ảnh hưởng tới người dùng nên ghi lại.

## Câu chữ mới cần duyệt

| Hằng | Chữ |
|---|---|
| `AI_PROMPTS_LABEL` | Điền prompt bằng AI |
| `AI_PROMPTS_APPLIED_MESSAGE` | AI đã điền, kiểm tra rồi sao chép prompt |
| `AI_PROMPTS_CONFIRM.title` | Thay phần đã điền? |
| `AI_PROMPTS_CONFIRM.message` | Bối cảnh, chi tiết, tiêu điểm và mô tả món đang có sẽ được thay bằng bản AI. |
| `AI_PROMPT_LINES_TITLE` | Mô tả món (tiếng Anh) |
| `AI_PROMPT_LINES_HINT` | Dùng trong mọi prompt trên trang. Để trống để dùng mô tả gốc. |
| `AI_PROMPT_LINE_RESET_LABEL` | Dùng mô tả gốc |
| `aiPromptLineResetName` | Dùng mô tả gốc cho `<tên món>` |
| nhãn từng ô | `<tên món> (<biến thể>)`, placeholder là dòng SOP tiếng Anh |

`aiContentTooLongNote` đã đổi thành "`<ô>` dài quá `<N>` ký tự, hãy rút gọn trước khi Lưu". Câu này giải quyết điểm "không nêu con số" ở lần kiểm lại phase 06.
`AI_DRAFT_REPLACE_LABELS`, `AI_DRAFT_KEPT_MESSAGE`, `AI_DRAFT_BAD_RESULT`, `aiReviewNote` chỉ đổi tên hằng, chữ giữ nguyên.

Các chữ trong message hộp xác nhận ("Bối cảnh", "chi tiết", "tiêu điểm") khớp nhãn các ô ("Bối cảnh (Scene…)", "Chi tiết cần nét", "Tiêu điểm"). Tốt.

## Giá trị

Không thêm màu, cỡ chữ hay khoảng cách mới. `.aiDraftInForm` chỉ là phần margin tách ra từ `.aiDraft` cũ, cùng giá trị. Mọi class đều có trong `admin.module.css` hoặc `ops.module.css`.

## Đúng, nhưng không thuộc task này

- Lý do khoá `unknown` ("hãy tải lại trang") vẫn đi kèm link "Mở Cài đặt › AI" (`ai-run-button.tsx`). Đã ghi ở lần kiểm lại phase 06. Giờ panel prompt cũng hiện chỗ này.

## Chưa kiểm được

- Không render, nên chưa xem được:
  - đường kẻ trên nhóm đầu trông ra sao dưới khối AI;
  - độ nhảy khi nút "Dùng mô tả gốc" hiện hoặc ẩn;
  - câu tiếng Anh dài trong `<option>` của ô chọn món;
  - placeholder dài trong ô mô tả món bị cắt ở màn hẹp;
  - hộp xác nhận khi mở.
- Chưa đọc `lib/ops/apply-ai-image-prompts.ts` (`toAiPromptsDraft`, `hasPromptsToReplace`) và phía API. Hai điều chỉ suy ra từ tên hàm, chưa xác nhận: hộp xác nhận chỉ hỏi khi đã có chữ, và AI không đụng tới ô "Món cần sửa".
- Tương phản: không có cặp màu mới, nên không tra.
- Phía dispatcher chưa chạy calibration cho checker này.

## Chi phí

Lượt này: so sánh 3 vùng (khối AI ở đầu panel, nhóm mô tả món, câu chữ). Mở khoảng 9 file và chạy khoảng 6 lệnh tìm hoặc grep.
Tổng mọi checker của loại này (phase 04, phase 06 và lần kiểm lại, phase 07): khoảng 73 file và khoảng 47 lệnh tìm. Đếm tay nên số liệu chỉ gần đúng.

**Status:** DONE_WITH_CONCERNS
**Summary:** Khối AI dùng chung đã mang đủ các sửa của phase 06, và đường kẻ trên nhóm đầu hiển thị ổn, chỉ còn luật `:first-of-type` thành CSS chết. Còn lệch nhỏ: aria-label nút "Dùng mô tả gốc" thiếu biến thể nên có thể trùng tên, nút này hiện/ẩn theo từng phím gõ, và tiêu đề hộp xác nhận "Thay phần đã điền?" khác khuôn "Thay nội dung đang có?".
