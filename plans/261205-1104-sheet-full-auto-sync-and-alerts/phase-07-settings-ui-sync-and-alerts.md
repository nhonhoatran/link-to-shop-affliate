# Phase 7 — Settings › Tự động & cảnh báo (web)

## Context Links

- `apps/web/src/components/admin/settings/{settings-tabs,settings-form-state,settings-google-sheet-fields,use-settings-tabs}.ts(x)`, `settings-form.tsx`, `validation-messages.ts`
- Mẫu tab tách file: `settings-ai-*.ts(x)` (plan AI phase 2)
- Contract P1: `sheet-sync-settings-schema.ts`, `sheet-status-words.ts`

## Overview

- Priority: P2. Status: Pending. Phụ thuộc: P1 (song song được với P2–P6). Riêng phần "Giá trị đang có trong Sheet" đọc `GET automation/status` của P6: endpoint chưa có/lỗi → ẩn phần xem trước, form vẫn dùng được; nghiệm thu phần này sau P6.
- Thêm 3 ô tên tab vào tab "Google Sheet" và tab mới "Tự động & cảnh báo". Một form, một nút Lưu như các tab khác.

## Key Insights

- **Bắt buộc trước khi code UI:** chạy skill `ui-consistency:finding-patterns` (+ `ui-consistency:planning`) để dùng đúng pattern ô số có đơn vị, checkbox, danh sách lặp (`settings-repeatable-list`), nhóm field; kết thúc bằng `ui-consistency:verifying`.
- `settings-form-state.ts` đã dài → state tab mới để file riêng, file cũ chỉ ghép vài dòng.
- Người cấu hình không phải dev → nhãn nói nghiệp vụ, mỗi số có đơn vị + gợi ý mặc định.

## Requirements

Tab "Google Sheet": thêm "Tab outfit", "Tab bộ sưu tập", "Tab outfit của bộ sưu tập" (placeholder = tên mặc định).

Tab "Tự động & cảnh báo" — 4 nhóm, từ trên xuống theo tần suất dùng:
1. **Đồng bộ tự động**: công tắc "Tự động đồng bộ từ Sheet"; "Mỗi [30] phút"; "Chữ trong cột Trạng thái nghĩa là đã đăng" (danh sách, thêm/xoá từng dòng); "Khi một dòng bị xoá khỏi Sheet" (chọn: Chuyển về nháp / Giữ nguyên); "Gỡ đăng tối đa [3] outfit/BST mỗi lượt (vượt thì dừng gỡ và báo)"; "Tải tối đa [20] ảnh mỗi lượt"; "Ảnh lỗi: thử lại sau [6] giờ" (`imageRetryHours`, 1–168, mặc định 6).
2. **Báo cáo hằng ngày**: "Chạy lúc [7] giờ"; công tắc "Kiểm link và ảnh"; "Nghỉ [1500] ms giữa 2 lần kiểm"; "Báo link chết sau [2] ngày lỗi liên tiếp".
3. **Ngưỡng cảnh báo**: "Sắp hết hàng khi tồn ≤ [10]"; "Tồn kho ≥ [1.000.000] coi là số ảo"; "Ghi chú chứa chữ … coi là số ảo"; "Giá đổi từ [10] % thì báo".
4. **Lưu trữ**: số ngày giữ snapshot / cảnh báo đã hết / lịch sử đồng bộ.

Trợ giúp ngay tại ô chữ trạng thái: "Giá trị đang có trong Sheet" lấy từ `statusValues` của lượt chạy gần nhất (GET `automation/status`) → mỗi giá trị hiện nhãn "→ Đã đăng" / "→ Nháp" tính trực tiếp bằng `isPublishStatus` với danh sách đang gõ (chưa lưu cũng thấy). Người dùng thấy ngay "Đã làm HTML, chưa đăng → Nháp".

Validate tại ô theo schema shared; lỗi mở đúng tab (key `sheetSync.*` → tab `automation` trong `tabOfSettingsErrorKey`).

## Architecture

```
settings/page.tsx (server) ─ getAdminSettings + automation/status ─▶ SettingsForm
  tab automation ─▶ settings-automation-*-fields (client) ─ state riêng ─▶ PUT /api/admin/settings { …, sheetSync }
```

## Related Code Files

Tạo: `apps/web/src/components/admin/settings/{settings-automation-form-state,settings-automation-sync-fields,settings-automation-daily-fields,settings-automation-threshold-fields,settings-automation-status-words-field,settings-automation-copy,settings-automation-tab}.ts(x)`; test `apps/web/test/admin/settings-automation-fields.test.tsx`.

Sửa: `settings-tabs.ts` (tab `automation`, ánh xạ lỗi), `settings-form.tsx` (render tab), `settings-form-state.ts` (ghép state), `settings-google-sheet-fields.tsx` (3 ô), `validation-messages.ts` (thông điệp), `apps/web/src/app/admin/(protected)/settings/page.tsx` (lấy `statusValues`), `apps/web/test/admin/settings-form.test.tsx`.

## Implementation Steps

1. Chạy `ui-consistency:finding-patterns` + `ui-consistency:planning`; ghi kết quả vào `reports/`.
2. State + chuyển đổi DTO ↔ form (số, danh sách chữ).
3. 4 nhóm field + ô chữ trạng thái có xem trước phân loại.
4. 3 ô tên tab Google. **Bắt buộc:** form phải gửi đủ cả 5 trường (`productRange`, `mappingRange`, `outfitRange`, `collectionRange`, `collectionOutfitRange`) khi lưu; API xoá trường vắng mặt nên thiếu trường = mất tên tab đã đặt.
5. Nối tab, ánh xạ lỗi, test (lưu, lỗi mở tab, xem trước "chưa đăng" → Nháp).
6. `ui-consistency:verifying`.

## Todo List

- [ ] finding-patterns + planning
- [ ] State tab mới
- [ ] Nhóm field + ô chữ trạng thái
- [ ] 3 ô tên tab
- [ ] Nối tab + test
- [ ] verifying

## Success Criteria

- Sửa chu kỳ → Lưu → `GET settings` trả giá trị mới; lượt tick kế tiếp dùng nó (kiểm ở P9 e2e).
- Gõ "Đã đăng" → giá trị Sheet "Chưa làm HTML, chưa đăng" hiện "→ Nháp" (test).
- Giá trị ngoài khoảng → lỗi tại ô, tab có chấm đỏ (test).
- Tab khác không đổi hành vi (test cũ xanh).

## Risk Assessment

| Rủi ro | Khả năng × Ảnh hưởng | Giảm thiểu |
|---|---|---|
| Tab quá nhiều ô, khó dùng | Trung bình × Trung bình | Nhóm theo tần suất; nhóm Lưu trữ thu gọn mặc định |
| Đụng file settings plan AI | Cao × Trung bình | Bắt đầu sau commit phase 2 plan AI |

Rollback: revert commit web; dữ liệu settings không đổi cấu trúc.

## Security Considerations

- Không có secret mới; API key Google vẫn write-only như cũ.

## Next Steps

P9 e2e lưu settings.
