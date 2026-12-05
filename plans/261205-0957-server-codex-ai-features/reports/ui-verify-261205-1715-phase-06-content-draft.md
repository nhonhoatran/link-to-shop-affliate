# Kiểm UI phase 06 (nút "AI viết nháp" trên trang vận hành) so với checklist — 2026-12-05

Người kiểm: một agent riêng, không viết đoạn code này. Chỉ đọc code trong working tree (chưa commit), không render trang.
Checklist: `reports/ui-patterns-checklist.md`, mục (b) và mục "Giá trị và tiếng Việt". Báo cáo trước của loại này: `ui-verify-261205-1500-phase-04-web.md`.
Phạm vi đếm: như checklist ghi. Nút tại chỗ so với `ops/ops-link-check.tsx` (tham chiếu, mức 7) và vị trí trong `ops-content-form.tsx` (mức 3). Hộp xác nhận so với 19 `ConfirmDialog` khác trong `components/admin`. Link trong bảng so với các bảng và panel admin có link tới outfit hoặc sản phẩm.

Chỉ ghi chỗ khác. Mục nào không nhắc tới là đã khớp.

## (b) `ops-ai-content-button.tsx` trong `ops-content-form.tsx`

```
ops-content-form.tsx:126            vị trí   nút AI nằm ở một hàng riêng, ngay dưới hàng "Gợi ý". Checklist (mức 3) ghi "cùng btnGroup với Gợi ý".
                                             Lệch có lý do: AiRunButton là khối nhiều dòng (lỗi ở trên, hàng nút có nút Huỷ, dòng trạng thái ở dưới).
                                             Nếu nhét khối này vào một btnGroup (flex hàng ngang, wrap), dòng lỗi và dòng trạng thái sẽ bị xếp ngang
                                             cạnh nút. Đặt hàng riêng là hợp lý. Nên ghi lý do vào plan hoặc checklist để lần sau không bị báo lại.
ops-ai-content-button.tsx:55        khoảng cách  hai hàng nút đặt sát nhau. `.btnGroup` không có margin, `.btn` không có margin, `.hint` có `margin: 0`,
ai-job-progress.tsx:49                         còn `<div>` bọc ngoài không có class. Theo code, khoảng cách giữa hàng "Gợi ý" và hàng "AI viết nháp" là 0.
                                               Tham chiếu bọc các dòng của nó trong `.linkCheck` (`ops.module.css:80`: flex cột, `gap: var(--space-2)`).
                                               Khoảng cách thật khi hiển thị chưa xem được (xem "Chưa kiểm được").
ops-ai-content-button.tsx:57-60     thứ tự lỗi  lỗi "Kết quả AI không đọc được" và các ghi chú cảnh báo nằm DƯỚI hàng nút và dòng trạng thái.
                                               Lỗi job của chính nút này (`ai-job-progress.tsx:50`) lại nằm TRÊN hàng nút, giống tham chiếu
                                               (`ops-link-check.tsx:65`, FormError đặt trước btnGroup). Một nút có hai chỗ hiện lỗi.
ops-ai-content-button.tsx:41-52     ghi chú cũ  `notes` và `badResult` chỉ được đặt lại khi job xong. Bấm chạy lại thì ghi chú và lỗi của lần trước
                                               vẫn hiện trong suốt lúc chờ, và vẫn hiện nếu lần mới bị lỗi hoặc bị huỷ.
                                               Tham chiếu xoá lỗi cũ ngay khi bấm chạy (`ops-link-check.tsx:39-41`).
ops-ai-content-button.tsx:67-70     bấm "Giữ bản hiện tại"  bản nháp bị bỏ, nhưng các ghi chú "AI nhắc kiểm tra: …" và "Comment ghim chưa có link…" vẫn hiện.
                                               Lúc này các ghi chú nói về nội dung không có trong form.
```

### Hộp xác nhận ghi đè (`ops-copy.ts:83-89`)

```
ops-ai-content-button.tsx:61        danger    hộp này không đặt `danger`. 17 trên 20 hộp xác nhận trong admin đặt `danger`. Mọi hộp làm mất chữ đang có
                                             đều đặt: rời trang khi chưa lưu ×5 (gồm `ops-content-form.tsx:173` ngay trên cùng form),
                                             "Bỏ thay đổi chưa đăng", "Khôi phục bố cục mặc định". Hai hộp không đặt là "Huỷ đăng ký" (newsletter)
                                             và hộp Huỷ/Chạy lại ở Lịch sử AI. Có thể cố ý không đặt, vì thay xong vẫn chưa lưu. Nếu cố ý thì nên ghi lý do.
ops-copy.ts:85                      message   'Thay caption, hashtag, comment ghim đang có bằng bản AI?' là câu hỏi lặp lại tiêu đề.
                                             18 trên 20 hộp viết message là câu nói rõ hậu quả: "Các thay đổi chưa lưu sẽ mất.",
                                             "Bản nháp sẽ mất. Bản đang đăng có thể hoàn tác.". Chỉ thêm `settings-footer-columns-editor.tsx:56` viết dạng câu hỏi.
ops-copy.ts:88                      nút huỷ   "Giữ bản hiện tại". Dự án có "Giữ lại" ×3 (newsletter ×2, Lịch sử AI) và "Ở lại" ×5 (hộp rời trang).
                                             Không chỗ nào viết "Giữ bản hiện tại".
ops-ai-content-button.tsx:69        sau khi huỷ  hiện dòng trạng thái "Đã giữ nội dung hiện tại". Trong 19 hộp còn lại, không hộp nào báo gì khi người dùng bấm huỷ.
                                             Ở đây báo là hợp lý, vì kết quả AI bị bỏ và muốn có lại phải chạy thêm một job. Dòng này là hành vi mới.
```

## (c) Ô "Đối tượng" trong `ai-jobs-table.tsx:24-28`

```
ai-jobs-table.tsx:26   link tên outfit  `<Link>` không có class. Các link tới outfit trong bảng hoặc panel admin đều dùng `listStyles.titleLink`
                                        (3 trên 3: `outfit-list-table.tsx:44`, `collection-outfits-panel.tsx:122`, `product-usage-panel.tsx:33`).
                                        Tính chung mọi link tên đối tượng trong bảng thì 9 trên 9 chỗ dùng `titleLink`.
```

"Outfit đã xoá" là chữ thường, không có link. Dự án chưa có tiền lệ cho ô tham chiếu tới đối tượng đã xoá (đã tìm `'—'` và chữ "đã xoá" trong bảng, không thấy). Không coi đây là lệch.
Sửa này đã giải quyết dòng "Mở outfit" N lần trong báo cáo phase 04. `outfitTitle` không bao giờ là chuỗi rỗng, vì title của outfit có `min(1)` (`packages/shared/src/outfit-schemas.ts:92`).

## Câu chữ

```
ops-copy.ts:81    nhãn nút    "AI viết nháp". Cùng tính năng này ở chỗ khác có tên "Viết nội dung outfit": tab Cài đặt › AI
                              (`settings-ai-copy.ts:8`) và cột "Tính năng" của Lịch sử AI (`ai-copy.ts:5`).
                              Khi nút bị khoá với lý do "Tính năng này đang tắt. Mở Cài đặt › AI", người dùng vào Cài đặt sẽ phải tìm
                              công tắc mang tên khác. Nhãn còn mở đầu bằng chủ ngữ "AI". Các nút trong `ops-copy.ts` đều mở đầu bằng động từ
                              ("Gợi ý", "Sao chép prompt", "Chạy kiểm tra đích đến"). Nhãn cũng không nói nút điền những ô nào,
                              trong khi nút lại nằm ngay dưới hàng "Gợi ý" của Comment ghim.
ops-copy.ts:90    "số" / "mã" "Comment ghim chưa có link vì outfit chưa có số" hiện ngay dưới "Đặt mã outfit để có gợi ý link"
                              (`ops-copy.ts:80`). Cùng một ý mà hai dòng liền nhau gọi hai tên. Trang vận hành vốn đã dùng cả hai
                              ("Chưa có số" ở `ops-copy.ts:72` và `ops-notices.ts:17`; nhãn ô bên trang sửa outfit là "Mã outfit").
```

Chữ mới cần duyệt (người dùng nhìn thấy):

| Hằng | Chữ |
|---|---|
| `AI_CONTENT_LABEL` | AI viết nháp |
| `AI_CONTENT_APPLIED_MESSAGE` | AI đã điền nháp, kiểm tra rồi bấm Lưu |
| `AI_CONTENT_KEPT_MESSAGE` | Đã giữ nội dung hiện tại |
| `AI_CONTENT_CONFIRM.title` | Thay nội dung đang có? |
| `AI_CONTENT_CONFIRM.message` | Thay caption, hashtag, comment ghim đang có bằng bản AI? |
| `AI_CONTENT_CONFIRM.confirmLabel` | Thay |
| `AI_CONTENT_CONFIRM.cancelLabel` | Giữ bản hiện tại |
| `AI_CONTENT_NO_LINK` | Comment ghim chưa có link vì outfit chưa có số |
| `AI_CONTENT_BAD_RESULT` | Kết quả AI không đọc được, hãy chạy lại ("hãy" có tiền lệ: `product-copy.ts` ×3) |
| `aiContentReviewNote` | AI nhắc kiểm tra: `<lý do do AI trả về>` (phần lý do do AI tự viết, không duyệt trước được) |
| `AI_JOB_OUTFIT_DELETED` | Outfit đã xoá ("xoá" cùng cách viết với "Đã xoá …" ×3 trong dự án) |

Đã đếm lại các dòng checklist liên quan, kết quả khớp: lý do khoá dùng `<span hint>` trong btnGroup + `aria-describedby` (`ai-run-button.tsx:36-42`, nay đã giống `SUGGEST_PINNED_REASON_ID`). Trạng thái xong dùng `StatusMessage`, không dùng toast (checklist mức 3 đứng trên plan). Ghi chú dạng `FormError tone="warning"` theo danh sách có tiền lệ ở `ops-workspace.tsx:59`.

## Giá trị

Không có màu, khoảng cách hay cỡ chữ mới. Mọi class đều có sẵn: `btn`, `btnSecondary`, `btnGroup`, `hint` trong `admin.module.css`, `formError`, `formWarning` trong `admin-form.module.css`. Không có CSS mới.

## Đúng, nhưng không thuộc task này

- Trên form này, hàng "Gợi ý" vốn đã nằm sát ô "Link TikTok" với khoảng cách 0 theo code (trước thay đổi cũng vậy). Phase này chỉ thêm một hàng nữa vào chỗ đó.
- Trang vận hành dùng lẫn "số" và "mã outfit" từ trước phase này.

## Checklist

Đề nghị sửa một dòng ở (b), không coi là lệch của trang: dòng "Vị trí nút viết nháp nội dung — cùng `btnGroup` với Gợi ý" nên đổi thành "hàng riêng ngay dưới hàng Gợi ý, bọc trong khung có gap như `.linkCheck`". Lý do: `AiRunButton` là khối nhiều dòng, không thể đặt chung một btnGroup.

## Chưa kiểm được

- Không render trang. Vì vậy chưa xem được:
  - khoảng cách thật giữa hàng "Gợi ý", hàng "AI viết nháp", các ghi chú cảnh báo và ô "Link TikTok";
  - hàng nút khi xuống dòng ở màn hẹp (nhãn "AI đang làm… m:ss" cạnh nút Huỷ);
  - hộp xác nhận nằm trong panel khi mở;
  - focus trả về đâu sau khi hộp đóng;
  - trình đọc màn hình đọc thế nào khi nhiều vùng `role="status"` (StatusMessage và từng ghi chú) đổi cùng lúc.
- Bảng Lịch sử AI ở mobile (`data-label`) khi tên outfit dài chưa xem được.
- Tương phản: không có cặp màu mới. Chưa mở `styles/admin-theme-tokens.css` để tra giá trị các biến `--admin-warning*`. Các biến này đã được dùng sẵn ở 6 chỗ khác.
- Hành vi chạy job (gọi lại theo nhịp, `onDone`) chỉ đọc từ code, chưa chạy thật. Không đọc `use-ai-job.ts` lần này. Báo cáo phase 04 đã đọc file này.
- Phía dispatcher chưa chạy calibration cho checker này (cài sẵn một chỗ lệch để thử xem checker có bắt được không). Kết quả kiểm chưa được chứng minh theo cách đó.

## Chi phí

Lượt này: so sánh 2 phần (khối nút AI trên form vận hành, ô "Đối tượng" của bảng Lịch sử AI). Mở khoảng 30 file dự án và chạy khoảng 18 lệnh tìm hoặc grep.
Cộng với checker phase 04 (khoảng 26 file, khoảng 17 lệnh tìm): tổng khoảng 56 file và 35 lệnh tìm. Đếm tay nên số liệu chỉ gần đúng.

**Status:** DONE_WITH_CONCERNS
**Summary:** Vị trí hàng riêng và việc dùng StatusMessage hợp lý, nên đổi dòng checklist. Còn lệch so với họ: hai hàng nút sát nhau (gap 0, tham chiếu dùng gap `--space-2`), lỗi và ghi chú nằm dưới nút và không được xoá khi chạy lại hoặc khi bấm giữ bản cũ, hộp xác nhận không đặt `danger` và message viết dạng câu hỏi, nút huỷ ghi "Giữ bản hiện tại", nhãn "AI viết nháp" khác tên tính năng "Viết nội dung outfit", link tên outfit trong bảng thiếu `titleLink`.

## Lần kiểm lại — 2026-12-05

Phạm vi: chỉ kiểm các vùng đã sửa theo 9 điểm ở trên và phần mới thêm. Vẫn chỉ đọc code, không render. Các file đã đọc lại: `ops-ai-content-button.tsx`, `ops.module.css`, `ops-copy.ts`, `ai-run-button.tsx`, `ai-copy.ts`, `ai-jobs-table.tsx`, trang `outfits/[id]/ops/page.tsx`, `admin-ai-api.ts`.

### Đã khớp

| # | Điểm | Kết quả |
|---|---|---|
| 1 | Khoảng cách | Khối bọc trong `.aiDraft` (`ops.module.css:87-92`): flex cột, `gap: var(--space-2)`, `margin: var(--space-2) 0 var(--space-3)`. Gap giống `.linkCheck` của tham chiếu. Lề dưới `--space-3` bằng lề dưới của `.field`. FormError bên trong vẫn giữ lề dưới riêng, nên giữa hai cảnh báo là `--space-3` + `--space-2`. Tham chiếu cũng xếp như vậy, nên không coi là lệch. |
| 2 | Thứ tự lỗi | Lỗi "Kết quả AI không đọc được" đã lên trên hàng nút (`:69`). Ghi chú vẫn nằm dưới, vì đó là kết quả chứ không phải lỗi. Cách chia này hợp lý. |
| 3 | Ghi chú cũ | `reset()` được gọi khi bấm chạy (`onStart`, `ai-run-button.tsx:50-52`) và đầu `onDone`. Bấm "Giữ lại" thì `setNotes([])`. Nút "Chạy lại" sau khi job lỗi đi qua `ai.retry()`, không qua `onStart`. Nhưng lúc đó ghi chú đã được xoá khi bắt đầu lần chạy bị lỗi, nên người dùng không thấy ghi chú cũ. |
| 4 | `danger` | Đã đặt (`:88`). Nay 18 trên 20 hộp có `danger`. |
| 5 | message | "Caption, hashtag và comment ghim đang có sẽ được thay bằng bản AI. Nội dung chỉ được lưu khi bấm Lưu." Câu nói rõ hậu quả, giống 18 hộp kia. |
| 6 | Nút huỷ | "Giữ lại", giống newsletter ×2 và Lịch sử AI. |
| 7 | Nhãn | "Viết nháp bằng AI", mở đầu bằng động từ như các nút khác trong `ops-copy.ts`. Đồng ý giữ khác tên tính năng: đây là nhãn hành động, còn "Viết nội dung outfit" là tên tính năng. Hai tên cùng mở đầu bằng "Viết", nên đủ để nhận ra nhau. Chỉ còn một chỗ nhỏ: khi tính năng tắt, lý do "Tính năng này đang tắt." không nêu tên tính năng. Người dùng sang Cài đặt sẽ phải tự đoán đó là "Viết nội dung outfit". Nếu muốn khép lại thì có thể ghép tên vào lý do (ví dụ "Tính năng Viết nội dung outfit đang tắt."). Đây là gợi ý, không phải lệch. |
| 8 | "số" / "mã" | Chấp nhận lý do: "chưa có số" khớp thông báo đầu trang ("Outfit chưa có số", `ops-notices.ts:17`). Dòng "Đặt mã outfit…" có từ trước task này, vẫn để ở mục "Đúng, nhưng không thuộc task này". |
| 9 | Link trong bảng | `ai-jobs-table.tsx:27` đã có `listStyles.titleLink`. |

### Phần mới: chỗ khác

```
ai-run-button.tsx:25,44-46   aiStatus null  lý do "Chưa đọc được trạng thái AI, hãy tải lại trang." vẫn đi kèm link "Mở Cài đặt › AI".
                                            Ba lý do kia đều sửa được trong Cài đặt, nên link hợp. Lý do này thì sửa bằng cách tải lại trang,
                                            còn link lại dẫn sang Cài đặt. Câu và link chỉ hai hướng khác nhau.
                                            Gợi ý: bỏ link khi lý do là `unknown`.
ops-copy.ts:91               aiContentTooLongNote  "<Caption, Hashtag> dài quá giới hạn, hãy rút gọn trước khi Lưu".
                                            Dự án đã viết "Dữ liệu quá dài, hãy tách…" (`product-copy.ts:48`), còn lỗi ô khi lưu là
                                            "Tối đa N ký tự" (`validation-messages.ts:56`). Câu mới không nêu con số giới hạn, nên người dùng
                                            phải bấm Lưu mới biết cần rút bao nhiêu. Lỗi nhỏ về câu chữ, không chặn.
```

Trang vận hành không bị vỡ khi gọi trạng thái AI thất bại: `getAdminAiSwitches().catch(...)` trả về `null`, và `unstable_rethrow` vẫn cho redirect hoặc notFound của Next đi qua (`page.tsx:18-25`). Cách này hợp với hướng "nút AI là phần phụ".

Chữ mới cần duyệt thêm:

| Hằng | Chữ |
|---|---|
| `AI_CONTENT_LABEL` (đổi) | Viết nháp bằng AI |
| `AI_CONTENT_CONFIRM.message` (đổi) | Caption, hashtag và comment ghim đang có sẽ được thay bằng bản AI. Nội dung chỉ được lưu khi bấm Lưu. |
| `AI_CONTENT_CONFIRM.cancelLabel` (đổi) | Giữ lại |
| `aiContentTooLongNote` | `<tên ô, …>` dài quá giới hạn, hãy rút gọn trước khi Lưu |
| `AI_CONTENT_FIELD_NAMES` | Caption / Hashtag / Comment ghim (trùng nhãn các ô trên form, tốt) |
| `AI_DISABLED_REASON.unknown` | Chưa đọc được trạng thái AI, hãy tải lại trang. |

### Câu đề nghị cho dòng checklist (b) "Vị trí nút viết nháp nội dung"

> - [ ] Vị trí nút viết nháp nội dung — hàng riêng ngay dưới hàng "Gợi ý" (Comment ghim) trong `ops-content-form.tsx`, bọc trong một khung flex cột có `gap: var(--space-2)` như `.linkCheck` (ở đây là `.aiDraft`). Lý do: `AiRunButton` là khối nhiều dòng (lỗi, hàng nút + Huỷ, dòng trạng thái), không đặt chung một `btnGroup` được. Lỗi đặt trên hàng nút, ghi chú kết quả đặt dưới. Khi chưa dùng được thì giải thích bằng `aria-describedby` trỏ tới `<span className={styles.hint}>` trong `btnGroup`, như `SUGGEST_PINNED_REASON_ID` — mức 3.

### Chưa kiểm được (lần này)

- Không render, nên chưa xem được khoảng cách thật của `.aiDraft` so với hai ô kề trên và dưới. Theo code: trên `--space-2`, dưới `--space-3`. Hàng "Gợi ý" phía trên không có lề.
- Chưa chạy thử nhánh `aiStatus = null` và nhánh `overLimit`. Hai nhánh này chỉ đọc từ code.
- Phía dispatcher vẫn chưa chạy calibration cho checker này.

### Chi phí lần kiểm lại

Mở thêm 8 file, chạy thêm khoảng 6 lệnh tìm. Tổng cả hai checker: khoảng 64 file và khoảng 41 lệnh tìm (đếm tay, gần đúng).

**Status:** DONE
**Summary:** Cả 9 điểm đã sửa hoặc có lý do chấp nhận được. Phần mới còn hai chỗ nhỏ không chặn: link "Mở Cài đặt › AI" đi kèm lý do "hãy tải lại trang" khi không đọc được trạng thái AI, và câu "dài quá giới hạn" không nêu con số.
