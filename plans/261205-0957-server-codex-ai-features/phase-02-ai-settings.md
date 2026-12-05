# Phase 2 — Settings › AI (API + tab web)

## Context Links

- Mẫu key write-only: commit `69d9d68` (`google-sheet-settings-service.ts`, `settings-google-sheet-fields.tsx`, `settings-form-state.ts`)
- Mẫu tab: commit `3a5bd76` (`settings-tabs.ts`, `use-settings-tabs.ts`, `settings-form.tsx`)
- `apps/api/src/models/settings-model.ts`, `apps/api/src/services/settings-service.ts`
- Contract P1: `packages/shared/src/ai-settings-schema.ts`

## Overview

- Priority: P1. Status: Done (2026-12-05). Phụ thuộc: P1.
- Lưu cấu hình AI trong `settings.ai`, thêm tab "AI" vào trang Settings (một form, một nút Lưu như các tab khác). Key chỉ ghi, không bao giờ trả về.

## Key Insights

- `settings-form-state.ts` đã 188 dòng → state AI để file riêng `settings-ai-form-state.ts`, file cũ chỉ thêm vài dòng ghép.
- `PUT /api/admin/settings` thay cả document; `ai` thiếu phải được giữ nguyên (giống `googleSheet`).
- Prompt lưu dạng "ghi đè": trống hoặc trùng mặc định → không lưu (dùng mặc định, version mặc định). Nút "Khôi phục mặc định" điền lại văn bản mặc định.
- Trang Settings đang dùng chung cho mọi admin (chưa phân quyền) — giữ nguyên, ghi ở câu hỏi mở.

## Requirements

Chức năng:
- API: đọc/ghi `ai` theo `aiSettingsInputSchema`; DTO admin có `apiKeyHint` (4 ký tự cuối) thay cho key; `apiKey: null` xoá key.
- Hàm server-only `loadAiRuntimeSettings()` trả settings đã gộp mặc định + key (chỉ dispatcher dùng).
- Web tab "AI" gồm 3 nhóm:
  1. **Kết nối**: Base URL, Model, API key (ô password, placeholder "Đã lưu key …abcd", checkbox "Xoá key đã lưu"), trạng thái worker (P4 thêm nút "Kiểm tra kết nối").
  2. **Tính năng**: mỗi tính năng một khối thu gọn: bật/tắt, textarea prompt, version đang dùng (chỉ đọc), nút "Khôi phục mặc định"; TN4 thêm "Gửi kèm ảnh món".
  3. **Giới hạn**: các số ở bảng P1, mỗi ô có đơn vị và gợi ý mặc định.
- Lỗi validate mở đúng tab "AI" và focus ô lỗi (cơ chế `tabOfSettingsErrorKey` sẵn có).

Phi chức năng: không đổi hành vi các tab khác; mọi thay đổi áp dụng ngay, không cần redeploy.

## Architecture

```
Web tab AI ──PUT /api/admin/settings { ..., ai: { provider:{baseUrl,model,apiKey?}, limits, features } }──▶ api
api: settings-service.updateSettings → toAiUpdate(input.ai) → $set/$unset dotted paths (apiKey giữ nếu thiếu)
api: getAdminSettings → toAdminAi(stored.ai) (không có apiKey, có apiKeyHint, prompt rỗng = mặc định)
dispatcher (P4): loadAiRuntimeSettings() → merge DEFAULT_AI_SETTINGS + stored + key
```

Mongo: `ai: Schema.Types.Mixed` (đã validate bằng zod trước khi ghi, như `footer`). Không cần migration: thiếu `ai` = toàn mặc định, chưa có key = tính năng báo "Chưa nhập API key".

## Related Code Files

Tạo: `apps/api/src/services/ai/ai-settings-service.ts`, `apps/web/src/components/admin/settings/settings-ai-form-state.ts`, `settings-ai-provider-fields.tsx`, `settings-ai-feature-fields.tsx`, `settings-ai-limit-fields.tsx`, test `apps/api/test/ai-settings.test.ts`, `apps/web/test/admin/settings-ai-fields.test.tsx`.

Sửa: `apps/api/src/models/settings-model.ts`, `apps/api/src/services/settings-service.ts`, `apps/web/src/components/admin/settings-form.tsx`, `apps/web/src/components/admin/settings/settings-tabs.ts`, `apps/web/src/components/admin/settings/settings-form-state.ts`, `apps/web/src/components/admin/validation-messages.ts` (thông báo tiếng Việt nếu cần).

## Implementation Steps

0. **Trước mọi UI**: chạy skill `ui-consistency:finding-patterns` cho (a) tab Settings mới, (b) nút AI tại chỗ trên trang vận hành, (c) trang danh sách job, (d) trang nhập poster + trang duyệt; sau đó `ui-consistency:planning` để ra checklist từng trang. Lưu checklist vào `plans/261205-0957-server-codex-ai-features/reports/ui-patterns-checklist.md`; các phase UI sau đọc lại checklist này.
1. Đọc `settings.ai` từ DB phải parse qua `aiSettingsInputSchema` trước `resolveAiSettings`; DTO trả về parse qua `adminSettingsSchema` để chắc không có `apiKey` (review P1 L5). Thêm ô `jobsPageSize` vào nhóm giới hạn.
2. `ai-settings-service.ts`: `toAdminAi`, `toAiUpdate` (dotted `$set/$unset`, key giữ khi thiếu), `loadAiRuntimeSettings`.
2. Nối vào `settings-service.ts` (`getAdminSettings`, `updateSettings`), model thêm `ai`.
3. Web: thêm tab `{ id: 'ai', label: 'AI' }`, ánh xạ lỗi gốc `ai` → tab `ai`.
4. `settings-ai-form-state.ts`: `fromAdminAi`, `toAiInput` (key chỉ gửi khi gõ mới hoặc tick xoá; prompt trùng mặc định → bỏ).
5. 3 component nhóm trường dùng `AdminFormField`, `SettingsCheckboxField` sẵn có; khối prompt dùng `<details>` để tab không quá dài.
6. Test API: key không có trong mọi response, `null` xoá, thiếu giữ, `ai` thiếu không đổi DB, giá trị vượt trần → 400 đúng field.
7. Test web: không hiển thị key, tick xoá gửi `null`, khôi phục mặc định, lỗi mở tab AI.
8. `pnpm --filter @under30ss/api test`, `pnpm --filter @under30ss/web test`, `pnpm typecheck`, `pnpm lint`.

## Todo List

- [x] finding-patterns + planning (ui-consistency) → checklist
- [x] API service + model + test
- [x] Tab AI + 3 nhóm trường + test
- [x] `grep -rn "apiKey" apps/web/src` chỉ thấy ô nhập/hint

## Success Criteria

- Lưu key → reload trang chỉ thấy `…abcd`; response JSON và HTML không chứa key (test).
- Đổi prompt/giới hạn có hiệu lực ở job kế tiếp mà không restart (kiểm ở P4).
- Các test settings cũ vẫn đạt.

## Risk Assessment

| Rủi ro | K × T | Giảm thiểu |
|---|---|---|
| PUT thiếu `ai` xoá cấu hình | Trung bình × Cao | Theo mẫu googleSheet: thiếu = giữ; test riêng |
| Tab AI dài khó dùng | Trung bình × Trung bình | Chia 3 nhóm, prompt thu gọn, mặc định hiển thị sẵn |
| Key lọt log khi PUT lỗi 5xx | Thấp × Cao | Error handler chỉ log `error`, không log body; test chụp console |

Rollback: revert code; field `ai` trong Mongo bị bỏ qua, không ảnh hưởng.

## Security Considerations

- Key write-only, hint 4 ký tự; không đưa vào `publicSettings`.
- Prompt bị từ chối nếu chứa key đã lưu (kiểm khi lưu, như desktop chặn token trong prompt).
- Base URL chỉ `https:`.

## Next Steps

P3 (worker), P4 (dispatcher đọc `loadAiRuntimeSettings`, thêm nút "Kiểm tra kết nối").

## Sau review (2026-12-05)

- Đọc `settings.ai` đã lưu: parse **từng trường, từng tính năng**, không theo nhóm. Một giá trị hỏng chỉ rơi về mặc định riêng nó; tính năng đã tắt và prompt tự viết bên cạnh vẫn giữ (review M1).
- `getAdminSettings` không parse cả DTO; chỉ khối `ai` đi qua `toAdminAi`. Lý do: dữ liệu cũ sai ở trường khác không được làm trang Cài đặt lỗi 500.
- `ai` đã lưu không phải object → bị bỏ trước khi ghi, để admin lưu đè được (L1). Prompt chứa key cũ vẫn bị chặn khi đang thay key (L2).
- Khoảng cho phép của giới hạn dùng chung `AI_LIMIT_RANGES` (shared) cho schema và ô nhập; hint ghi mặc định và khoảng (L3). Nhãn bỏ chữ "lượt"; dòng phiên bản prompt chỉ còn "mặc định / tự viết".
- Test Google Sheet "pasted link" đổi sang dán thật (`user.paste`) thay vì gõ từng ký tự: đúng tên test và hết vượt 5 s khi chạy cả bộ.
- Chưa làm: trạng thái worker ở nhóm Kết nối (P4). Hint "Tắt để ẩn tính năng này khỏi admin" là hành vi P6–P9 phải thực hiện.
