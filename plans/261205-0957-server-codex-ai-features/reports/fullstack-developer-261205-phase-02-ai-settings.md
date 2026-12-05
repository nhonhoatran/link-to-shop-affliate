# Báo cáo Phase 2 — Settings › AI (API + tab web)

Ngày: 2026-12-05. Trạng thái: hoàn tất, có 2 test flake sẵn có dưới tải (mục "Kiểm chứng").

## File

API (mới):
- `apps/api/src/services/ai/ai-settings-service.ts` (97 dòng): `toAdminAi`, `toAiUpdate`, `assertNoKeyInPrompts`, `loadAiRuntimeSettings` (server-only, trả `{ settings, apiKey }`).
- `apps/api/test/ai-settings.test.ts` (9 test).

API (sửa):
- `apps/api/src/models/settings-model.ts`: thêm `ai` (Mixed, `unknown`).
- `apps/api/src/services/settings-service.ts`: tách `ai` khỏi vòng `required`, ghép `$set/$unset`, kiểm key trong prompt trước khi ghi; DTO admin parse qua `adminSettingsSchema` (cả nhánh chưa lưu lẫn đã lưu).

Web (mới, `apps/web/src/components/admin/settings/`):
- `settings-ai-form-state.ts` (77), `settings-ai-copy.ts` (26), `settings-ai-messages.ts` (21), `settings-ai-provider-fields.tsx` (82), `settings-ai-feature-fields.tsx` (78), `settings-ai-limit-fields.tsx` (44), `settings-ai-tab.tsx` (33).
- `apps/web/test/admin/settings-ai-fields.test.tsx` (8 test).

Web (sửa):
- `settings-tabs.ts` (tab `ai`, lỗi gốc `ai` → tab `ai`), `settings-form-state.ts` (192 dòng, chỉ thêm 4 dòng ghép), `settings-form.tsx` (render `SettingsAiTab`, xoá key vừa gõ sau khi lưu), `validation-messages.ts` (gọi `aiIssueMessage` trước các thông báo chung), `apps/web/test/admin/settings-form.test.tsx` (danh sách tab thêm `'AI'`).
- Phase file: tick todo, Status = Done.

## Hành vi chính

- `ai` thiếu trong PUT: giữ nguyên toàn bộ. `ai` có mặt: trường thiếu bị xoá (về mặc định), riêng `apiKey` thiếu = giữ, `null` = xoá, chuỗi = thay (giống Google Sheet).
- Prompt trống hoặc trùng bản mặc định (so sánh sau trim + chuẩn hoá CRLF) không được lưu, cả ở web lẫn API.
- Đọc `ai` từ DB: parse từng nhóm (provider/limits/features) qua schema của `aiSettingsInputSchema`; nhóm hỏng bị bỏ riêng, không lỗi 500. `ai` không phải object cũng an toàn.
- Prompt chứa key mới hoặc key đã lưu: 400, field `ai.features.<tính năng>.prompt`, body lỗi không chứa key. Bỏ qua khi đang gửi `apiKey: null`.
- Không có nút "Kiểm tra kết nối" (để P4).

## UI theo checklist (a)

- Tab qua `EditorTabs` persistent; mỗi nhóm một `AdminPanel` (Kết nối, 4 tính năng, Giới hạn); không dùng `<details>`.
- Ô nhập `AdminFormField`; key chép cách Google (password, `new-password`, placeholder `…abcd`, nút `btnSecondary` Xoá/Giữ lại, khoá ô khi tick xoá); ô số `type=number` + hint mặc định lấy từ `DEFAULT_AI_LIMITS`; checkbox `SettingsCheckboxField`; prompt `<textarea rows=10>`; version bằng `<p className={styles.hint}>`.
- Không thêm CSS mới. Một nút Lưu chung, toast `Đã lưu cài đặt`.
- Ngoài checklist: bọc tab AI bằng `memo` (so sánh `values` và lỗi `ai.*`) vì tab luôn mounted, tránh render lại các textarea prompt mỗi lần gõ ở tab khác. `onChange` của tab dùng cập nhật dạng hàm nên không bị closure cũ.

## Chuỗi giao diện mới (để duyệt)

- Tab: `AI`.
- Kết nối: panel `Kết nối`; `Link máy chủ AI`; hint `Chỉ nhận link https://. Để trống để dùng <URL mặc định>.`; `Model`; hint `Để trống để dùng “<model mặc định>”.`; `API key của AI`; placeholder `Nhập API key` / `…abcd`; hint `Đang dùng key kết thúc bằng …abcd. Để trống để giữ nguyên, nhập key mới để thay.` / `Chưa có key. Các tính năng AI chỉ chạy sau khi nhập key.` / `Key đang dùng sẽ bị xoá khi bấm Lưu, các tính năng AI sẽ dừng.`; nút `Xoá key đã lưu` / `Giữ lại key`.
- Tính năng (tiêu đề panel): `Viết nội dung outfit`, `Gợi ý prompt ảnh`, `Kiểm tra ảnh`, `Nhập từ poster`. Mỗi panel: `Bật “<tiêu đề>”`, hint `Tắt để ẩn tính năng này khỏi admin.`; `Prompt (<tiêu đề>)`, hint `Sửa prompt để đổi cách AI làm việc. Để trống hoặc bấm Khôi phục mặc định để dùng prompt chuẩn.`; `Phiên bản prompt: <version>` / `Phiên bản prompt: tuỳ chỉnh`; nút `Khôi phục mặc định` (aria-label `Khôi phục mặc định, <tiêu đề>`). Riêng Gợi ý prompt ảnh: `Gửi kèm ảnh món`, hint `Gửi ảnh từng món của outfit cho AI để viết prompt sát món thật.`
- Giới hạn: panel `Giới hạn`; hint từng ô `Để trống để dùng giá trị mặc định: <số> <đơn vị>`; nhãn (đơn vị): Số lượt chạy cùng lúc (lượt), Số lượt chờ tối đa (lượt), Thời gian chờ mỗi lượt (giây), Dung lượng kết quả tối đa (KB), Cạnh dài tối đa của ảnh gửi AI (px), Số ảnh tối đa mỗi lượt (ảnh), RAM trống tối thiểu để chạy (MB), Số poster tối đa mỗi lần nhập (poster), Thời hạn giữ ảnh đính kèm (ngày), Thời hạn giữ lịch sử lượt chạy (ngày), Số lượt mỗi trang danh sách (lượt).
- Lỗi: `Nhập link bắt đầu bằng https://, không kèm tài khoản, tham số hay ký tự lạ`; `Model chỉ gồm chữ, số và các ký tự . _ : / -`; `API key không hợp lệ: copy lại nguyên key, không có khoảng trắng`; `Nhập số nguyên từ N trở lên` / `Nhập số nguyên tối đa N` / `Nhập số nguyên`; `Prompt tối đa N ký tự`. Server: `Prompt không được chứa API key`.

## Kiểm chứng (kết quả thật)

- `pnpm -r typecheck`: sạch (5 package).
- `pnpm lint`: 0 error, 3 warning (đều sẵn có; warning import type trong `settings-service.ts` do mình gây ra đã sửa).
- `pnpm --filter @under30ss/api test`: 60 file, 512 test đạt. `ai-settings.test.ts` + `settings-and-admin-users` + `google-sheet-sync` chạy riêng cũng đạt (34 test).
- `pnpm --filter @under30ss/web test`: 1039 test; chạy file settings riêng (9 file, 63 test) đạt. Chạy cả bộ có 1–2 test rớt tuỳ lần, đều là test timeout/flake dưới tải:
  - `settings-google-sheet-fields.test.tsx` "sends the ID from a pasted link…" quá 5000 ms. Đã đối chứng: stash toàn bộ thay đổi của Phase 2 rồi chạy cả bộ 2 lần, test này rớt ở cả 2 lần ⇒ có sẵn, do test gõ ~130 ký tự mất ~2 s khi chạy riêng, nhân tải khi chạy song song. Chạy riêng (có thay đổi của mình) đạt, 2,0 s như trước. Chưa sửa vì ngoài phạm vi và không được nới test.
  - `poster-export-panel.test.tsx` "draws a 1080 x 1920 preview…" rớt chập chờn cả khi chạy riêng (đạt 2 lần, rớt 2 lần); không liên quan Settings.
- `grep -rn "apiKey" apps/web/src`: chỉ thấy ô nhập, hint, nút xoá, thông báo lỗi và mã Google sẵn có; không nơi nào đọc key từ DTO.
- Test API xác nhận: key không có trong response admin/public và không có trong console (kể cả lượt PUT bị 400), `null` xoá, thiếu giữ, `ai` thiếu giữ nguyên, ngoài khoảng → 400 đúng field `ai.limits.concurrency`, prompt chứa key → 400, dữ liệu lưu hỏng không crash.

## Lệch so với phase file

- Dùng `AdminPanel` mỗi nhóm thay `<details>` (theo checklist).
- Nhãn ô key là `API key của AI` (không phải `API key`) vì mọi tab luôn mounted: nhãn trùng làm hỏng `getByLabelText('API key')` của test Google có sẵn.
- Admin DTO chỉ trả phần đã lưu (kèm `apiKeyHint` luôn có); mặc định được web điền từ hằng số shared, không từ API.
- `adminSettingsSchema.parse` bọc cả DTO (không chỉ phần `ai`): dữ liệu cũ lưu sai ở trường khác (vd email) sẽ làm GET settings báo 500; chưa gặp ở test hiện có.

## Câu hỏi mở

1. `adminSettingsSchema.parse` toàn DTO có chấp nhận rủi ro 500 với dữ liệu cũ sai định dạng, hay chỉ parse phần `ai`? Hiện đang parse toàn bộ theo đúng yêu cầu.
2. Hai test flake sẵn có (Google Sheet gõ dài, poster export): có muốn tăng timeout/rút ngắn chuỗi gõ ở một task riêng không?
3. Nhãn feature và chữ "lượt" (thay cho "job") đã hợp giọng chưa; "Tắt để ẩn tính năng này khỏi admin" hứa hành vi sẽ được P6–P9 thực hiện.

**Status:** DONE_WITH_CONCERNS
**Summary:** Settings › AI hoàn tất (API lưu/đọc/che key, tab web 6 panel, test API + web); typecheck, lint, test API và test settings web đạt.
**Concerns/Blockers:** Chạy cả bộ web còn flake sẵn có (Google Sheet gõ dài, poster export) rớt chập chờn dưới tải; đã đối chứng baseline rớt tương tự, chưa chỉnh vì ngoài phạm vi.
