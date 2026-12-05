# Review Phase 2 — Settings › AI (chưa commit)

Phạm vi: `apps/api/src/services/ai/ai-settings-service.ts`, `settings-service.ts`, `settings-model.ts`, 7 file `apps/web/src/components/admin/settings/settings-ai-*`, `settings-form.tsx`, `settings-form-state.ts`, `settings-tabs.ts`, `validation-messages.ts`, 2 file test. Chỉ đọc code, không chạy test/build (tester chạy song song).

**Điểm: 8.5/10 — Critical: 0, High: 0, Medium: 1, Low: 9.**

## 1. Bảo mật — key không lọt (đã kiểm)

| Đường đi | Kết quả | Bằng chứng |
|---|---|---|
| GET admin | DTO là danh sách trường liệt kê tay, `ai` chỉ qua `toAdminAi` (bóc `apiKey` + zod strip) | `settings-service.ts:51-68`, `ai-settings-service.ts:39-47` |
| PUT response | Trả `getAdminSettings` → cùng đường trên | `settings-service.ts:119` |
| Public settings | Không có `ai` | `settings-service.ts:83-90` |
| Lỗi 400 | Message tĩnh; `zodIssuesToFields` chỉ lấy `issue.message`, không có input | `ai-settings-service.ts:93-94`, `lib/zod-fields.ts` |
| Log | Chỉ `console.error` khi ≥500, không log body | `error-handler-middleware.ts:50` |
| Client props/HTML | `initial.ai` chỉ có `apiKeyHint`; `values.apiKey` chỉ là key vừa gõ, xoá sau khi lưu | `settings-ai-form-state.ts:43-52`, `settings-form.tsx:67` |
| Write-only | thiếu = giữ, `null` = `$unset`, chuỗi = `$set` | `ai-settings-service.ts:77-78`, `settings-ai-form-state.ts:68` |
| `ai` thiếu trong PUT | Không đụng `ai.*`; `OPTIONAL_KEYS` không chứa `ai` | `settings-service.ts:100-112` |
| `$set/$unset` | Toàn path `ai.*`, không trùng/không là tiền tố của `googleSheet.*` hay key khác | `ai-settings-service.ts:75-82` |

Bỏ parse toàn DTO bằng `adminSettingsSchema` không mở đường lọt key: các trường khác cũng là whitelist (`toAdminChrome`, `toAdminGoogleSheet`).

## 2. Phát hiện theo mức độ

### Medium

**M1. Parse theo nhóm quá thô: một giá trị hỏng làm mất cả nhóm, lần Lưu sau ghi đè mất luôn** — `ai-settings-service.ts:24-34`
- Kịch bản: bản phát hành sau siết trần (vd `MAX_AI_PROMPT_LENGTH` giảm, hoặc `concurrency` max 4→2). Một prompt/limit đã lưu không còn hợp lệ → cả nhóm `features` (hoặc `limits`) rơi về mặc định:
  - tính năng admin đã **tắt** bị bật lại âm thầm (runtime `enabled: true`);
  - form hiện prompt mặc định → bấm Lưu (kể cả chỉ sửa tab khác) → `toAiUpdate` ghi đè, mất hết prompt tuỳ chỉnh.
- Với `provider`: baseUrl hỏng → mất luôn hint key ("Chưa có key") và `loadAiRuntimeSettings().apiKey = null`, trong khi DB vẫn giữ key (Lưu không gõ key = giữ).
- Sửa: parse từng trường/từng tính năng (`shape.features.shape.content.safeParse(...)`, `aiApiKeySchema.safeParse(provider.apiKey)` riêng), với limits thì bỏ riêng key hỏng (hoặc kẹp vào trần).

### Low

- **L1. Dữ liệu `ai` không phải object → PUT 500, admin không tự sửa được** — `ai-settings-service.ts:68-83`. Test `ai-settings.test.ts:146` ghi `ai: 'garbage'` và chỉ kiểm GET; PUT sau đó sẽ `$set 'ai.provider.baseUrl'` → Mongo "Cannot create field 'provider' in element". Sửa: nếu `stored.ai` không phải plain object thì `$set: { ai: {} }` trước (hoặc ghi cả object).
- **L2. Kiểm key trong prompt bỏ qua key cũ khi đổi key cùng lần lưu** — `ai-settings-service.ts:89`. Prompt chứa key cũ vẫn qua; key cũ có thể còn hiệu lực ở provider. Sửa: kiểm cả key mới và key đã lưu.
- **L3. Ô giới hạn `min={1}` trong khi trần dưới thật là 5/7/30/64/300/512; hint không nói khoảng cho phép** — `settings-ai-limit-fields.tsx:24,32`. Admin chỉ biết sau khi bấm Lưu. Gợi ý: export min/max từ schema và hiện "Từ 30 đến 900 giây, mặc định 180".
- **L4. Nhánh chết trong dòng phiên bản** — `settings-ai-feature-fields.tsx:25,54`: `version` tính `AI_CUSTOM_PROMPT_VERSION` nhưng nhánh tuỳ chỉnh in chữ cứng "tuỳ chỉnh". Bỏ biến/ import thừa.
- **L5. Literal trùng, lệch chữ với mẫu** — `settings-ai-copy.ts:5` "Để trống để dùng giá trị mặc định" vs `settings-listing-fields.tsx:4` "…mặc định của hệ thống". Nên export dùng chung.
- **L6. Sau khi lưu thay cả khối `ai` từ response** — `settings-form.tsx:67`. Gõ prompt trong lúc đang lưu sẽ bị trả về bản đã lưu, `dirty` về false. Cùng kiểu với googleSheet, rủi ro thấp; chỉ cần reset `apiKey/apiKeyHint/removeApiKey` + `baseUrl` nếu muốn giữ chỉnh sửa.
- **L7. `validation-messages.ts:3,41` (module dùng chung) import module riêng của tab AI** — chấp nhận được để né thông báo Google ở `FORMAT_FIELD_MESSAGES.apiKey`, nhưng là phụ thuộc ngược; có thể đặt hook theo prefix.
- **L8. Tab AI dài**: 4 textarea `rows={10}` điền sẵn prompt mặc định dài + 11 ô giới hạn; checklist bỏ `<details>` (đúng quy ước), nhưng rủi ro "Tab AI dài khó dùng" của spec chưa có giảm thiểu khác. Gợi ý `rows={6-8}` (ops dùng 8).
- **L9. `settings-form-state.ts` 192 dòng** — sát ngưỡng 200; lần thêm nhóm sau nên tách tiếp.

Ghi chú (không lỗi): `revalidate({ scope: 'all' })` chạy cả khi chỉ đổi AI (hành vi có sẵn). Hint 4 ký tự trên key tối thiểu 8 ký tự lộ 50% — key thật dài nên chấp nhận được.

## 3. Đúng logic (đã kiểm, đạt)

- Prompt trống / trùng mặc định không lưu: client `settings-ai-form-state.ts:58-61`, server `ai-settings-service.ts:57-65` (cùng chuẩn hoá trim + CRLF).
- Khôi phục mặc định điền lại văn bản; disable khi đã là mặc định (`feature-fields.tsx:56-64`). Dòng phiên bản: mặc định → `AI_DEFAULT_PROMPTS[f].version`, khác → "tuỳ chỉnh".
- Round-trip state: `fromAdminAi`/`toAiInput` đối xứng; limits rỗng bị lọc, số gửi dạng number.
- Lỗi: key `ai.*` → tab `ai` (`settings-tabs.ts:31`); focus qua `[aria-invalid="true"]` trong tabpanel đang mở (`use-settings-tabs.ts:34`), `AdminFormField` gắn `aria-invalid` (`admin-form-field.tsx:38`). Lỗi server `ai.features.<f>.prompt` khớp `error={errors[...]}` (`feature-fields.tsx:48`).
- `memo` + `sameErrors` chỉ so key `ai.` và `changeAi` ổn định (`useCallback`, `settings-form.tsx:56`) — đúng ý đồ tránh render lại textarea dài.

## 4. Checklist (a) — đối chiếu từng dòng

| # | Dòng checklist | Kết quả |
|---|---|---|
| 1 | Tab `{id:'ai'}`, `EditorTabs persistent`, map lỗi | Khớp — `settings-tabs.ts:9,31`, `settings-form.tsx:133,153` |
| 2 | Mỗi nhóm một `AdminPanel` id+title, không `<details>` | Khớp — `provider-fields.tsx:22`, `feature-fields.tsx:27`, `limit-fields.tsx:16` |
| 3 | `AdminFormField` + render control | Khớp — mọi ô |
| 4 | API key chép mẫu Google Sheet | Khớp — `provider-fields.tsx:55-79` (password, new-password, spellCheck, `…hint`, nút phụ trong `btnGroup` chỉ hiện khi có key, khoá ô khi tick xoá) |
| 5 | Ô số + hint mặc định theo `DEFAULT_HINT` | Lệch nhẹ — thuộc tính khớp; hint là literal riêng, chữ khác (L5) |
| 6 | `SettingsCheckboxField` cho bật/tắt + "Gửi kèm ảnh món" | Khớp — `feature-fields.tsx:28-43` |
| 7 | Textarea `rows` như item/collection form; version `<p className={styles.hint}>`; nút btnSecondary | Lệch nhẹ — `rows={10}` (mẫu là 3, ops là 8), có lý do vì prompt dài; phần còn lại khớp `feature-fields.tsx:51-64` |
| 8 | Một nút Lưu, `SaveStatusText`, toast, xoá key sau lưu | Khớp — `settings-form.tsx:67-70` |
| 9 | `localizeSettingsErrors`, key `ai.provider.apiKey`, thông báo tiếng Việt | Khớp — thông báo tách sang `settings-ai-messages.ts`, gắn ở `validation-messages.ts:41-42` |
| 10 | Không chép câu chữ Google | Khớp — placeholder "Nhập API key"; `aiIssueMessage` chạy trước thông báo "AIza" |
| — | Không CSS mới | Khớp — chỉ dùng `btnGroup`, `btn`, `btnSecondary`, `hint`; không file `.css` nào đổi |

Lệch so với spec (đã theo checklist, cần ghi nhận): spec ghi checkbox "Xoá key đã lưu" + placeholder "Đã lưu key …abcd" + `<details>`; code theo checklist (nút bật/tắt, `…abcd`, panel). Spec nhóm Kết nối có "trạng thái worker" — chưa có, cần xác nhận là việc của P4.

## 5. Câu chữ mới (cho người duyệt)

Rõ, đúng giọng: "Kết nối", "Giới hạn", "Model", "Xoá key đã lưu / Giữ lại key", "Chưa có key. Các tính năng AI chỉ chạy sau khi nhập key.", "Key đang dùng sẽ bị xoá khi bấm Lưu, các tính năng AI sẽ dừng.", "Tắt để ẩn tính năng này khỏi admin.", "Gửi kèm ảnh món", "Khôi phục mặc định", "Prompt tối đa N ký tự", "Nhập số nguyên từ N trở lên", 4 tên tính năng.

Nên xem lại:
| Chuỗi | Vấn đề | Gợi ý |
|---|---|---|
| "Thời gian chờ mỗi lượt" (`settings-ai-copy.ts:17`) | "chờ" dễ hiểu là chờ trong hàng đợi | "Thời gian chạy tối đa mỗi lượt" |
| "Số lượt mỗi trang danh sách" (`:25`) | Không rõ danh sách nào | "Số lượt mỗi trang (danh sách lượt chạy AI)" |
| "Số lượt chờ tối đa" (`:16`) | Hơi mơ hồ | "Số lượt xếp hàng tối đa" |
| "API key của AI" (`provider-fields.tsx:55`) | Thừa chữ trong tab AI | "API key" |
| "Prompt (Viết nội dung outfit)" (`feature-fields.tsx:46`) | Lặp tiêu đề panel | "Prompt" (giữ `aria-label` nếu cần phân biệt) |
| "Phiên bản prompt: content.v1" (`:54`) | Mã kỹ thuật | "Prompt mặc định (content.v1)" |
| Dấu “ ” (`provider-fields.tsx:42`, `feature-fields.tsx:30`) | Tab Bản tin dùng `"` thẳng | Thống nhất một kiểu |

## 6. Quy tắc repo

- Tên file kebab-case: đạt. Kích thước < 200 dòng: đạt (lớn nhất `settings-form-state.ts` 192).
- Comment: tiếng Anh, phần lớn giải thích "vì sao". Hơi thừa: `settings-ai-form-state.ts:22` ("Last characters of the saved key…") lặp tên trường.
- Giá trị nghiệp vụ: mặc định + trần đều ở `packages/shared/src/ai-settings-schema.ts`, sửa được trên `/settings` (trần là giới hạn kỹ thuật, có comment). Không thấy literal nghiệp vụ mới trong web/api.

## Việc nên làm (ưu tiên)

1. M1 — parse từng trường/tính năng thay vì cả nhóm.
2. L1, L2 — chặn 500 khi `ai` hỏng; kiểm cả key cũ.
3. L3, L5, câu chữ mục 5 — hiện khoảng cho phép, dùng chung hint, sửa 3-4 nhãn.
4. L4 — bỏ nhánh chết.

## Câu hỏi mở

- "Trạng thái worker" trong nhóm Kết nối thuộc P2 hay P4?
- Có chấp nhận rủi ro M1 tới khi có đổi trần, hay sửa ngay trong P2?
