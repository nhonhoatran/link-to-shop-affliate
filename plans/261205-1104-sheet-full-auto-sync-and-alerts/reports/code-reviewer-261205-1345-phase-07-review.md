# Code review — Phase 7 (Settings › Tự động & cảnh báo + 5 ô tên tab Google Sheet)

Ngày: 2026-12-05. Worktree: `D:/MyProject/affliate-sheet-sync` (branch `feat/sheet-auto-sync`). Phạm vi: chỉ `apps/web` + file phase-07. Không đụng `apps/api`, `packages/shared`.

## Kết quả chạy

- `pnpm --filter @under30ss/web typecheck` → sạch (trước và sau khi sửa).
- `cd apps/web && npx vitest run` → **1050/1050 pass** (sau khi sửa). 3 file settings: 31/31 pass.
- `npx eslint` trên các file đã đổi → 0 lỗi (chỉ có cảnh báo cấu hình `no-html-link-for-pages`, có từ trước).
- Probe schema (tsx): `element.maxLength` = 60, `minValue/maxValue` đọc đúng (5/1440…), ô trống → `too_small` tại `publishStatusWords.<i>`, NaN → `invalid_type`.

## Điểm: 8.5/10

Payload đúng hợp đồng, map lỗi → tab + focus chạy, test bao phủ tốt. Trừ điểm chủ yếu vì ô số dễ âm thầm rơi về mặc định khi gõ kiểu "1.000.000".

## Kiểm theo trọng tâm

| Mục | Kết quả |
|---|---|
| Gửi đủ 5 tên tab; trống → bỏ → mặc định | Đúng — `settings-form-state.ts:140-144`, test `settings-google-sheet-fields.test.tsx` (giữ 5 tên đã lưu) |
| `sheetSync` gửi cả khối, khớp `sheetSyncSettingsInputSchema` | Đúng — `settings-automation-form-state.ts:43-52`; client parse bằng `settingsInputSchema` rồi mới PUT `parsed.data` |
| Tab AI / tab khác không đổi | Đúng — test cũ xanh; `changeSheetSync` tách riêng như `changeAi` |
| apiKey write-only | Không đổi: chỉ gửi khi gõ hoặc `null` khi xoá |
| Lỗi `sheetSync.<field>` → tab + focus | Đúng — `settings-tabs.ts:32`, focus qua `[aria-invalid="true"]`; lỗi cả danh sách (trùng) đánh `aria-invalid` mọi dòng nên focus vào dòng 1 (`settings-automation-word-list.tsx:40-41`) |
| Số: trống → mặc định; số lẻ | Trống → bỏ khỏi payload (test). "1.5" → lỗi "Nhập số nguyên từ … đến …" |
| Số: dấu chấm/phẩy kiểu VN | **Có vấn đề** — xem Major 1 |
| Danh sách chữ: trùng sau khi bỏ dấu, tối đa 10, giữ chữ cuối | Đúng — dùng chung `isDistinct`/`normalizeStatusWord` của shared nên client = server; nút Thêm khoá ở 10; nút Xoá dòng cuối bị khoá khi `required` |
| Xem trước trạng thái | Đúng — `isPublishStatus` với chữ đang gõ (cả dòng trống, không khớp nhầm vì `normalized !== ''`); gộp giá trị trùng giữa các tab |
| Accessibility | Nhãn `<label htmlFor>`, `aria-invalid`, `aria-describedby` (hint + lỗi) qua `AdminFormField`; nút Xoá có `aria-label` theo số dòng. Đã thêm `role="group"` cho danh sách chữ (xem phần sửa) |
| Nhãn tiếng Việt dễ hiểu | Tốt; mỗi ô số có đơn vị + mặc định + khoảng cho phép |
| File < 200 dòng | Đúng; `settings-form-state.ts` 197 dòng (sát trần) |
| Comment tiếng Anh, ít | Đúng |
| Không fix cứng | Khoảng số đọc từ schema shared. Đã sửa 3 chỗ mặc định viết cứng trong hint (xem phần sửa). `SHEET_SYNC_MAX_WORDS` còn trùng (Minor 3) |

## Critical

Không có.

## Major

1. **Ô số: gõ số có dấu chấm ngăn cách hàng nghìn → âm thầm dùng mặc định.**
   - `settings-automation-number-field.tsx:22,33,40`, `settings-automation-form-state.ts:50`.
   - Hint hiện số theo `vi-VN` ("Cho phép từ 1.000 đến 1.000.000.000", "(1.500 mili giây)") nên người dùng dễ gõ y vậy. Với `type="number"`, chuỗi "2.000.000" không phải số hợp lệ → theo chuẩn HTML `input.value` = `""` (`validity.badInput`) → state thành chuỗi rỗng → bị bỏ khỏi payload → server lưu **mặc định** (1.000.000), báo "Đã lưu cài đặt", sau đó ô nhảy về 1000000. Gõ "1.500" thì thành 1,5 → báo lỗi số nguyên (đỡ hơn nhưng khó hiểu vì chính hint viết "1.500").
   - Chưa kiểm trên trình duyệt thật (jsdom không mô phỏng `badInput`); kết luận dựa trên thuật toán làm sạch giá trị của `<input type=number>` trong chuẩn HTML.
   - Ô AI limits (`settings-ai-limit-fields.tsx:31`) cùng mẫu nhưng hint không có dấu chấm nên ít gặp hơn.
   - Đề xuất (chọn 1):
     - A. Đổi sang `type="text" inputMode="numeric"` + hàm parse bỏ `.`/khoảng trắng; giữ chuỗi gốc trong state để lỗi hiện đúng ô. Sửa luôn cho tab AI để nhất quán.
     - B. Giữ `type="number"`, trong `onChange` nếu `e.target.validity.badInput` thì ghi cờ lỗi riêng (vd `invalidNumbers: Set<key>`) và chặn lưu với thông điệp "Nhập số liền, không dùng dấu chấm".
     - C (tối thiểu): hint in số không ngăn cách (`String(n)`) cho khớp placeholder.

## Minor

1. Lỗi theo chỉ số dòng bị lệch sau khi xoá một dòng (lỗi `…publishStatusWords.2` vẫn treo ở dòng mới mang số 2 cho tới lần Lưu kế) — `settings-automation-word-list.tsx:35,55`. Mẫu chung của các danh sách lặp trong settings, chấp nhận được.
2. Hai dòng cùng trống → ngoài lỗi "Nhập chữ vào dòng này" còn hiện thêm "Các dòng đang trùng nhau" (vì `isDistinct` của shared đếm `''` hai lần) — `settings-automation-messages.ts:16`. Có thể bỏ thông điệp trùng khi đã có lỗi dòng.
3. `SHEET_SYNC_MAX_WORDS = 10` trùng với `.max(10)` trong shared — `settings-automation-copy.ts:55`. Có test chống lệch. Đề xuất: shared export hằng số và dùng trong schema; web import lại (không sửa shared trong review này).
4. `AI_DEFAULT_HINT` lấy từ copy của tab AI — `settings-automation-number-field.tsx:4`. Nên chuyển câu này sang copy dùng chung của settings.
5. Nhóm "Lưu trữ" chưa thu gọn mặc định như bảng rủi ro phase 7 — đã ghi lý do trong `ui-checklist-261205-1318-…md:25` (chưa có piece thu gọn). Cần chủ repo chốt.
6. Xem trước "Giá trị đang có trong Sheet" chưa nối dữ liệu thật (`page.tsx:15-16` TODO cho P6/P8) trong khi phase ghi Done. Tiêu chí "gõ 'Đã đăng' → 'chưa đăng' hiện Nháp" mới được kiểm ở mức component. Cần nhớ làm ở P6/P8.
7. Comment `settings-form-state.ts:139` "Every tab name is sent" — thực tế chỉ gửi tên không trống; nên ghi "Every non-blank tab name is sent". File 197 dòng, thêm gì nữa nên tách `toGoogleSheetInput`/`fromGoogleSheet` ra file riêng.

## Đã sửa trong review

1. `settings-automation-copy.ts` — hint 2 danh sách chữ lấy mặc định từ `DEFAULT_SHEET_SYNC_SETTINGS` (trước viết cứng “Đã đăng”, “số ảo”); thêm helper `quoted`; sửa khoảng trắng `sheetSyncWordMaxLength =(`.
2. `settings-automation-sync-fields.tsx:34` — hint "Khi một dòng bị xoá khỏi Sheet" lấy nhãn mặc định từ `REMOVED_ROW_ACTION_LABELS[DEFAULT_SHEET_SYNC_SETTINGS.removedRowAction]` (trước viết cứng).
3. `settings-automation-word-list.tsx:27` — bọc danh sách bằng `role="group" aria-labelledby={…-title}` (id tiêu đề đã có nhưng chưa được dùng), trình đọc màn hình đọc tên nhóm khi vào dòng.

Sau khi sửa: typecheck sạch, 1050/1050 test pass.

## Câu hỏi còn mở

- Chọn hướng A/B/C cho Major 1? Có sửa luôn tab AI cho nhất quán không?
- Có muốn thu gọn nhóm "Lưu trữ" (cần tạo piece `<details>` mới) không?

## Cập nhật sau quyết định (2026-12-05)

Đã làm Major 1 (hướng A, helper `apps/web/src/lib/parse-admin-integer-input.ts` + test riêng), Minor 2, Minor 4, Minor 7; các mục còn lại giữ nguyên theo quyết định ghi trong `phase-07-settings-ui-sync-and-alerts.md`. Typecheck sạch; `npx vitest run` 145 file / 1075 test pass.
