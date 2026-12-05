# Code review — Phase 6 (TN1: AI viết nháp bộ nội dung)

Phạm vi: thay đổi chưa commit (19 file sửa + 6 file mới). Spec: `phase-06-feature-content-draft.md`.
Kiểm chứng: đọc diff, chạy regex `STRAY_LINK` bằng node trên 18 chuỗi mẫu (kết quả trích dưới). Không chạy lại test (đã xanh theo báo cáo trước: web 1165, shared 350, api 764, tsc sạch, lint 0 lỗi).

**Status:** DONE_WITH_CONCERNS
**Tóm tắt:** Luồng chính đúng spec (input chỉ lấy từ DB, không lộ affiliateUrl/handoffNote, render text, không PUT khi áp, dirty guard chạy). Có 1 lỗi High: bộ lọc link có thể xoá luôn token `{{link}}` khiến job "done" nhưng web báo "Kết quả AI không đọc được". Còn vài lỗi Medium về token trong caption/hashtag, độ dài sau khi thay link, và trang vận hành chờ health worker.

## High

### H1. `stripLinks` có thể xoá luôn `{{link}}` → kết quả đã lưu không qua được schema, web báo hỏng
- `apps/api/src/services/ai/ai-input-content.ts:17` (regex), `:57-59` (strip), `apps/api/src/services/ai/ai-job-dispatcher.ts:90-91` (không validate lại sau postProcess), `apps/web/src/lib/ops/apply-ai-content.ts:24-25` (`aiContentOutputSchema.safeParse` có refine bắt buộc token).
- Kết quả chạy thật:
  - `"Link từng món: https://{{link}}"` → match `["https://{{link}}"]`
  - `"Mua ở under30ss.com/{{link}}"` → match `["under30ss.com/{{link}}"]`
- Tình huống: model "hiểu" token là phần đường dẫn và viết `https://under30ss.com/{{link}}` (rất hay gặp khi đã thấy link thật trong `savedContent.pinnedComment`). Worker trả output hợp lệ (có token) → postProcess xoá cả URL lẫn token → lưu `status: done`, `pinnedComment: "Link từng món:"`. Web: `toAiContentDraft` trả `null` → hiện "Kết quả AI không đọc được, hãy chạy lại", `setNotes([])` nên cảnh báo "Đã bỏ đường dẫn lạ" cũng bị giấu. Người dùng tốn thêm lượt chạy, lịch sử AI ghi "done" cho một kết quả không dùng được.
- Sửa: tách theo token trước khi lọc, rồi ghép lại; sau postProcess validate lại bằng `AI_OUTPUT_SCHEMAS[feature]` (fail job nếu hỏng).
  ```ts
  const stripLinks = (text: string) => text.split(AI_LINK_TOKEN).map(stripPart).join(AI_LINK_TOKEN);
  // dispatcher.complete: const checked = AI_OUTPUT_SCHEMAS[job.feature].safeParse(result); if (!checked.success) return fail(...)
  ```
  Thêm test API cho 2 chuỗi trên.

## Medium

### M1. `{{link}}` trong caption / hashtag không được thay → token thô lọt lên TikTok
- `apps/web/src/lib/ops/apply-ai-content.ts:30-32`: chỉ `pinnedComment` được thay/xoá token.
- Tình huống: model viết caption "…chi tiết ở comment ghim {{link}}". Áp nháp → ô Caption chứa nguyên `{{link}}`, người vận hành không để ý → Lưu → copy đăng TikTok có chữ `{{link}}`. Prompt chỉ cấm tự viết URL, không cấm token ở chỗ khác.
- Sửa: áp cùng một hàm thay/xoá token cho cả 3 ô.

### M2. Comment ghim có thể vượt 500 ký tự sau khi thay link; spec yêu cầu "cắt độ dài theo schema" nhưng chưa làm
- `apps/web/src/lib/ops/apply-ai-content.ts:32`; schema output `packages/shared/src/ai-output-schemas.ts:14` (500 tính cả token 8 ký tự); schema lưu `packages/shared/src/outfit-ops-contract.ts:54` (500).
- Tình huống: AI trả pinnedComment 495 ký tự, `SITE_URL/123` dài 25 ký tự (`https://under30ss.com/123`) → 512 ký tự. `maxLength` của textarea không cắt giá trị gán bằng code → bấm Lưu bị lỗi field, phải tự cắt. Tương tự nếu token xuất hiện nhiều lần (schema chỉ kiểm "có", không kiểm "đúng một lần").
- Sửa: cắt phần chữ (không cắt link) cho vừa 500, hoặc cảnh báo ngay khi áp. Bổ sung test.

### M3. Trang vận hành giờ chờ health worker (tối đa 2 s) và phụ thuộc endpoint AI để render
- `apps/web/src/app/admin/(protected)/outfits/[id]/ops/page.tsx:17` gọi `getAdminAiStatus()` → `apps/api/src/services/ai/ai-status-service.ts:7` `rt.client?.health()` (timeout 2000 ms, `ai-worker-client.ts:25`).
- Tình huống: worker đã cấu hình nhưng đang tắt/chậm → mỗi lần mở trang vận hành chậm thêm ~2 s, dù nút chỉ cần `hasApiKey/workerConfigured/features`. Nếu `/api/admin/ai/status` lỗi vì bất kỳ lý do gì → cả trang vận hành (tính năng cốt lõi) sập theo `Promise.all`, trong khi AI chỉ là phụ.
- Sửa: endpoint/tham số bỏ qua health cho nút, và `getAdminAiStatus().catch(() => AI_STATUS_UNAVAILABLE)` để nút hiện disabled thay vì làm hỏng trang.

### M4. Regex bắt nhầm chữ Việt / chữ thường khi thiếu khoảng trắng sau dấu chấm; bỏ sót vài domain rút gọn
- `apps/api/src/services/ai/ai-input-content.ts:17`. Kết quả chạy thật:
  - Bắt nhầm: `"Áo thun.co giãn tốt"` → `thun.co`; `"đi học.Me thích"` → `c.Me`; `"Váy 2 dây.Co giãn"` → `y.Co`; `"1 ly.Ly cafe"` → `ly.Ly`; `"lên net.Me ơi"` → `net.Me`; `"#under30ss.vn"` → còn lại `#`.
  - Bỏ sót: `shope.ee/abc`, `shp.ee/xyz` (link rút gọn Shopee), `abc.xyz`.
  - Đúng: `299.000đ`, `1.299.000 VND`, `M.L`, hashtag thường đều không bị bắt.
- Tình huống: AI viết "Áo thun.Co giãn 4 chiều" → caption thành "Áo giãn 4 chiều" + cảnh báo "Đã bỏ đường dẫn lạ" gây khó hiểu. Mức ảnh hưởng thấp vì model thường có khoảng trắng sau dấu chấm và có cảnh báo, nhưng nên siết: yêu cầu chữ trước dấu chấm không đi liền sau ký tự chữ Việt có dấu (vd. lookbehind `(?<![\p{L}\p{M}])` với cờ `u`), thêm `ee|xyz|app|site|top|biz|tv|to`. Test "keeps prices and Vietnamese text" hiện chỉ có `299.000đ, v.v.` — nên thêm các ca trên.

## Low

- **L1. "Giữ bản hiện tại" vứt bỏ bản nháp**: `ops-ai-content-button.tsx:69-72` set `pendingDraft = null`; muốn dùng lại phải chạy AI lần nữa (tốn lượt). Cân nhắc nút "Dùng bản AI" còn lại sau khi Giữ.
- **L2. Bản AI có ô rỗng vẫn ghi đè**: schema output cho phép `caption: ''`; bấm "Thay" xoá caption đang có. Nên chỉ thay ô AI có chữ, hoặc nói rõ trong hộp xác nhận.
- **L3. Key trùng khi render ghi chú**: `ops-ai-content-button.tsx:58-60` `key={note}`; `reviewReasons` trùng nhau → cảnh báo key trùng của React, có thể mất dòng. Dùng index.
- **L4. Prompt mô tả dữ liệu lệch input thật**: `packages/shared/src/ai-default-prompt-content.ts:2` nói dữ liệu gồm "ghi chú của người vận hành" nhưng input gửi `savedContent`, `number`, `price`, `isFlashSale` (`ai-input-content.ts:44-49`); prompt không bảo "viết lại theo giọng nội dung đã lưu". Model có thể bỏ qua hoặc hiểu sai `savedContent`. Spec cũng liệt kê input không có `productCode/description` — nên cập nhật một trong hai cho khớp.
- **L5. Lệch spec nhỏ**: (a) thiếu `{{link}}` → job fail (schema refine) thay vì "thêm cảnh báo" như spec; (b) báo thành công bằng dòng trạng thái tại chỗ thay vì toast; (c) chưa có số → chuỗi mới `AI_CONTENT_NO_LINK` thay vì `SUGGEST_PINNED_NEEDS_NUMBER`. Cả ba chấp nhận được nhưng nên ghi lại trong spec. Khi chưa có số, comment còn dấu `:` treo ("Xem từng món:").
- **L6. Thêm 1 query outfit mỗi lần poll 2 s**: `ai-job-mapper.ts:49` → `find({_id:{$in:[id]}})` theo `_id` có index, chi phí nhỏ; nếu muốn có thể chỉ tra title ở list và để `getAiJob` trả null khi poll. Bản list đã gộp 1 query — tốt.
- **L7. Thứ tự deploy**: DTO thêm `outfitTitle`, `warnings` bắt buộc. Web mới + api cũ → `[...job.warnings]` (`ops-ai-content-button.tsx:47`) ném TypeError, bảng lịch sử hiện link rỗng (`outfitTitle` undefined !== null). Compose deploy cùng lúc nên rủi ro thấp; không có consumer nào khác (`apps/desktop` không dùng `AiJobDto`, đã grep).
- **L8. Danh sách TLD nằm cứng trong regex**: là heuristic kỹ thuật, không phải giá trị nghiệp vụ → chấp nhận, nhưng nên tách hằng có tên để dễ bổ sung.

## Test gaps
- Không có test cho: token dính URL (H1), token trong caption (M1), vượt 500 ký tự (M2), kết quả hỏng → `AI_CONTENT_BAD_RESULT`, chạy AI lần 2 trên cùng trang (message/notes reset), Escape trên hộp xác nhận.
- `ai-jobs.test.ts`: đổi `delete` → khôi phục handler thật + `try/finally` — đúng, tránh rò trạng thái giữa test.

## Điểm tốt
- Input dựng hoàn toàn từ DB theo `outfitId`, lọc món ẩn, không gửi `affiliateUrl`/`handoffNote` (có test khẳng định).
- `onDoneRef` cập nhật mỗi render nên `current` trong `onDone` luôn là giá trị mới nhất; `reportedRef` chặn gọi 2 lần cho cùng job.
- `patch` dùng functional `setValues` → giữ `tiktokUrl/postedAt/handoffNote`; dirty guard tự hoạt động; không PUT khi áp (test spy fetch).
- Output AI, cảnh báo, tên outfit đều render dạng text qua React.
- `toAiJobDtos` gộp tra title cho cả trang lịch sử (tránh N+1).
- Kích thước file đều < 200 dòng (form 179). Comment ít, tiếng Anh.

## Đề xuất theo thứ tự
1. H1: bảo vệ token khi lọc + validate lại sau postProcess + test.
2. M1, M2: thay token ở cả 3 ô, xử lý độ dài 500.
3. M3: không để AI status chặn/làm hỏng trang vận hành.
4. M4: siết regex + thêm ca test tiếng Việt.

## Câu hỏi mở
- Khi model quên `{{link}}`, muốn fail job (hiện tại) hay vẫn trả nháp kèm cảnh báo như spec?
- "Giữ bản hiện tại" có cần giữ lại bản nháp để áp sau không?

## Lần kiểm lại (2026-12-05 17:25)

Kiểm chứng: đọc lại diff các file đã sửa; chạy `contentHandler.postProcess` THẬT (import module qua `tsx`) trên 23 chuỗi mẫu; `vitest run` `apps/api/test/ai-feature-content.test.ts` (10/10 pass), `apps/web/test/admin/ops/ops-ai-content.test.tsx` + `apps/web/test/lib/ops/apply-ai-content.test.ts` (13/13 pass); `tsc --noEmit` web + api: sạch.

| Mục | Kết quả |
|---|---|
| H1 | Đã sửa. `"Link từng món: https://{{link}}"` → `"Link từng món: {{link}}"`; `"Mua ở under30ss.com/{{link}}"` → `"Mua ở {{link}}"`; `"{{link}}www.x.com"` → `"{{link}}"`. Vì chỉ xoá ký tự và giữ nguyên số token, kết quả luôn còn thỏa `aiContentOutputSchema` (token còn, độ dài chỉ giảm) → đồng ý không thêm validate lại ở dispatcher; nếu feature sau đổi shape thì validate trong handler của nó. |
| M1 / M2 / L2 | Đã sửa. Token thay ở cả 3 ô, ô AI trả rỗng không ghi đè, vượt giới hạn → ghi chú cảnh báo (không cắt ngầm) — hợp lý. |
| M3 | Đã sửa. `?health=0` bỏ gọi worker; lỗi status → `null` → nút disabled kèm lý do; `unstable_rethrow` giữ redirect/notFound của Next. |
| M4 | Phần lớn đã sửa: `thun.co`, `học.Me`, `ly.Ly`, giá `299.000đ`, `S.M.L.XL`, `v.v.` không còn bị bắt; `#under30ss.vn` bị xoá trọn; `shope.ee`, `shp.ee`, `abc.xyz` bị bắt. |
| L3 / L4 | Đã sửa (key theo index; prompt mô tả đúng input, `vi-content.v2`). |
| L1 / L5 | Giữ nguyên theo quyết định — chấp nhận. |

### Còn lại (Low, không chặn)
- **R1. Cắt giữa từ tiếng Việt khi TLD viết thường dính liền**: `\b` của JS chỉ hiểu ASCII nên match bắt đầu giữa từ có dấu. Chạy thật: `"đi học.me thích"` → `"đi họ thích"`; `"Hà Nội.vn"` → `"Hà Nộ"`; `"net.me ơi"` → `"ơi"`. Chỉ xảy ra khi thiếu khoảng trắng sau dấu chấm và có cảnh báo đi kèm → hiếm. Sửa gọn: thêm lookbehind `(?<![\p{L}\p{M}\p{N}])` và cờ `u` cho nhánh domain.
- **R2. Đuôi đường dẫn sau token còn lại**: `"https://under30ss.com/{{link}}/x nha"` → `"{{link}}/x nha"` → sau khi web thay thành `https://<site>/15/x` (link hỏng). Hiếm; có thể bỏ phần `/\S*` dính ngay sau token, hoặc để người duyệt sửa (đã có cảnh báo).
- **R3. Domain viết hoa bị bỏ sót** (`Shopee.VN`, `X.COM` không có scheme) — đánh đổi có chủ ý để tránh bắt nhầm `Me/Co`; chấp nhận.

**Status lần kiểm lại:** DONE — H1, M1–M4, L2–L4 đã xử lý và có test; chỉ còn R1–R3 mức Low.
