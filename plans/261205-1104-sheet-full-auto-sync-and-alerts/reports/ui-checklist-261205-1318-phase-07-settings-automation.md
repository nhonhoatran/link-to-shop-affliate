# UI checklist — Phase 7: Settings › "Tự động & cảnh báo" + 3 ô tên tab Google Sheet

Kind: một tab trong form Cài đặt (các tab cùng nằm trong `SettingsForm`, `apps/web/src/components/admin/settings/`).
Reference (được chỉ định): tab AI (`settings-ai-*`). Family: 6 tab hiện có (general, display, newsletter, footer, google, ai),
12 file field trong `settings/` + `settings-listing-fields.tsx`. Đọc ngày 2026-12-05.

## Finding-patterns

- [ ] Tab — thêm `{ id: 'automation', label: 'Tự động & cảnh báo' }` vào `SETTINGS_TABS`, ánh xạ lỗi `sheetSync.*` → `automation` trong `tabOfSettingsErrorKey` — 6 of 6 tab đều đi qua `SETTINGS_TABS` + `tabOfSettingsErrorKey` (theo reference).
- [ ] Gốc tab — một component `memo` nhận `values/errors/onChange`, so sánh lỗi theo tiền tố (`sheetSync.`), `onChange` là `useCallback` không phụ thuộc state — như `SettingsAiTab` (reference, level 3; tab duy nhất dùng memo).
- [ ] Nhóm — `AdminPanel` (h2) cho từng nhóm: Đồng bộ tự động / Báo cáo hằng ngày / Ngưỡng cảnh báo / Lưu trữ — shared piece, 7 file settings dùng (`grep -l AdminPanel`).
- [ ] Ô số — `AdminFormField` + `<input type="number" inputMode="numeric" min max step=1 placeholder=<mặc định>>`, nhãn `"<nhãn> (<đơn vị>)"`, hint `"Để trống để dùng giá trị mặc định của hệ thống (<mặc định> <đơn vị>). Cho phép từ <min> đến <max>."` — như `settings-ai-limit-fields.tsx` (reference); min/max đọc từ `adminSheetSyncSettingsSchema.shape[key].minValue/maxValue`, không chép số.
- [ ] Công tắc — `SettingsCheckboxField` (label + hint) — shared piece, 4 of 4 file có checkbox trong settings.
- [ ] Lựa chọn 2 giá trị (dòng bị xoá) — `<select {...control}>` trong `AdminFormField` — đa số admin (9 file `<select {...control}>` vs 1 file radio `settings-home-mode-field`, CSS của radio là module riêng của field đó).
- [ ] Danh sách chữ (chữ "đã đăng", từ khoá số ảo) — dòng `.row/.rowFields/.rowActions` của `settings-repeatable-list.module.css`, nút "Xoá" `btn btnSecondary` có `aria-label`, nút "Thêm…" trong `btnGroup`, tắt khi đủ tối đa + hint "Tối đa N…" — như `settings-link-row` + `settings-social-links-editor` (5 file dùng module này).
- [ ] Nhãn trạng thái xem trước — `listStyles.badge` + `badgeOk` cho "Đã đăng", "Bản nháp" cho còn lại — 3 of 3 chỗ (bảng outfit, bảng BST, `collection-outfits-panel`) viết đúng chữ và class này (checker sửa lại từ 2 of 2).
- [ ] Lỗi tại ô — qua `AdminFormField.error` (`FieldError`), key `sheetSync.<field>[.<index>]`; thông điệp riêng qua hàm `sheetSyncIssueMessage` (file `settings-automation-messages.ts`) gọi đầu `translateIssue` — như `aiIssueMessage` (reference).
- [ ] State — file riêng `settings-automation-form-state.ts` (`fromAdminSheetSync` / `toSheetSyncInput`), `settings-form-state.ts` chỉ ghép 3 dòng; ô số giữ chuỗi, trống = bỏ khỏi payload (server dùng mặc định) — như `settings-ai-form-state.ts`.
- [ ] Sau khi lưu — `setState` nạp lại `sheetSync` từ DTO trả về (cùng chỗ AI/googleSheet được nạp lại).
- [ ] Google tab — 5 ô tên tab dùng chung một mẫu (`AdminFormField`, `maxLength`, placeholder = tên mặc định, hint "Để trống để dùng “…”."), xếp theo thứ tự tab trong Sheet (0 → 4). Form luôn gửi đủ 5 trường khi có giá trị.
- [ ] Không chép từ reference: chữ copy AI, nút "Khôi phục mặc định", key write-only (không có secret mới).

## Quyết định / lệch

- "Nhóm Lưu trữ thu gọn mặc định" (risk table phase 7): project chưa có piece thu gọn nào (`<details>` = 0 file admin). Không tự tạo piece mới; nhóm Lưu trữ đặt cuối tab, không thu gọn. Cần người chốt nếu muốn thu gọn.
- Xem trước "Giá trị đang có trong Sheet": API `GET /api/admin/automation/status` (P6) chưa có (không có trong `API_PATHS`, không có route). Component xem trước nhận `statusValues` qua prop, ẩn khi rỗng; `page.tsx` để TODO cho P6/P8 nối.

Cost: ~22 file project mở, ~14 lượt search; skill files đọc: finding-patterns SKILL.md, words.md, checklist.md.
