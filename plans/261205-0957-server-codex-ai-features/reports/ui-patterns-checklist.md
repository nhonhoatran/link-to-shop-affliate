# Checklist giao diện (ui-consistency:finding-patterns)

Đọc ngày 2026-12-05 trên `apps/web/src`. Đây là ảnh chụp tại thời điểm đọc: code và checklist lệch nhau thì code đúng, phải đọc lại. Mức quyết định theo `ui-consistency:decisions`: 3 = tham chiếu được chỉ định, 4 = component dùng chung, 6 = đa số, 7 = tham chiếu tự chọn.

## (a) Tab "AI" trên trang Cài đặt — P2

Tab AI so với tab Cài đặt. Trang Cài đặt là một form chia tab, đều nằm trong `settings-form.tsx`. Tham chiếu là tab Google Sheet (`settings-google-sheet-fields.tsx`, commit 69d9d68/3a5bd76; được chỉ định, mức 3). Họ gồm 5 tab trên 5 ứng viên.

- [ ] Tab — thêm `{ id: 'ai', label: 'AI' }` vào `SETTINGS_TABS`, render qua `EditorTabs` `persistent` như 5 tab kia. Lỗi gốc `ai` ánh xạ về tab `ai` trong `tabOfSettingsErrorKey` — 5 trên 5 (`settings-tabs.ts`).
- [ ] Nhóm trường — mỗi nhóm một `AdminPanel` có `id` + `title`: Kết nối, mỗi tính năng một panel, Giới hạn. Không dùng `<details>`: admin chưa chỗ nào dùng (0 file trong `components/admin`; chỉ có `home-sections/faq-view.tsx` phía public dùng) — mức 6.
- [ ] Ô nhập — `AdminFormField` (`id`, `label`, `hint`, `error={errors['ai.…']}`), control render qua `{(control) => <input {...control} …/>}` — 4 trên 4 tab có ô nhập.
- [ ] API key — chép đúng cách tab Google Sheet: `type="password"`, `autoComplete="new-password"`, `spellCheck={false}`, `placeholder="…<4 ký tự cuối>"`, hint giải thích "để trống để giữ". Nút phụ "Xoá key đã lưu" ↔ "Giữ lại key" là nút `btn btnSecondary` trong `btnGroup`, chỉ hiện khi đã có key; đang tick xoá thì ô key bị khoá — mức 3.
- [ ] Ô số (giới hạn) — `type="number"`, `inputMode="numeric"`, `min`/`step={1}`, hint "Để trống để dùng giá trị mặc định của hệ thống" kèm giá trị mặc định — theo `settings-listing-fields.tsx` (`DEFAULT_HINT`), mức 6.
- [ ] Bật/tắt tính năng và "Gửi kèm ảnh món" — `SettingsCheckboxField` (`id`, `label`, `hint`) — component dùng chung, mức 4.
- [ ] Prompt — `<textarea>` trong `AdminFormField`, đặt `rows` như `item-edit-form.tsx` và `collection-form.tsx`. Phiên bản prompt hiện bằng `<p className={styles.hint}>`. "Khôi phục mặc định" là nút `btn btnSecondary` `type="button"` — mức 6.
- [ ] Lưu — một nút Lưu chung và `SaveStatusText` sẵn có của form, toast `Đã lưu cài đặt`. Không thêm nút lưu riêng cho tab. Sau khi lưu, xoá key vừa gõ, như dòng 60 với `googleSheet` — mức 3.
- [ ] Lỗi — `localizeSettingsErrors` và `FieldErrors` key dạng `ai.provider.apiKey`… Thông báo tiếng Việt thêm vào `validation-messages.ts` nếu thiếu — mức 4.
- [ ] Không chép từ tham chiếu: câu chữ Google ("AIza…", "Google Cloud > …").

## (b) Nút AI ngay trên trang vận hành outfit — P6, P7, P8

Nút AI so với nút hành động bất đồng bộ trên trang vận hành. Tham chiếu: `ops/ops-link-check.tsx` (tự chọn, mức 7). Đây là nút gần loại nhất: gọi API, có trạng thái chờ, kết quả, lỗi, và không tick mốc.

- [ ] Nút — `btn btnSecondary` trong `btnGroup`. Lúc chờ thì `disabled` và nhãn đổi thành chữ "đang…", nhãn đặt trong `ops-copy.ts` — mức 3 (`LINK_CHECK_RUN_LABEL`/`PENDING_LABEL`).
- [ ] Vị trí nút viết nháp nội dung — hàng riêng ngay dưới hàng "Gợi ý" trong `ops-content-form.tsx`, bọc trong khung flex cột `gap: var(--space-2)` như `.linkCheck` (ở đây `.aiDraft`), vì `AiRunButton` là khối nhiều dòng, không đặt chung một `btnGroup` được. Lỗi trên hàng nút, ghi chú dưới. Khi chưa dùng được thì giải thích bằng `aria-describedby` trỏ tới `<span className={styles.hint}>`, như `SUGGEST_PINNED_REASON_ID` — mức 3 (sửa 2026-12-05 sau kiểm UI P6).
- [ ] Ghi đè nội dung đang có — xác nhận bằng `ConfirmDialog` sẵn có, như `ops-content-form.tsx` đã dùng.
- [ ] Lỗi — `FormError` + `describeApiFailure(...).message`. Hết phiên thì `useRedirectOnUnauthorized` — dùng ở 13 file.
- [ ] Xong — `StatusMessage` (aria-live, 11 file) hoặc `useAdminToast` (12 file). Trên trang vận hành dùng `StatusMessage`, như link-check — mức 3.
- [ ] Theo dõi job — **chưa có tiền lệ**: admin không có `setInterval`, chỉ có `router.refresh()` sau một thao tác. Hỏi lại job theo nhịp là hành vi mới (đã có trong plan P4). Đặt trong một hook riêng.
- [ ] Không chép từ tham chiếu: bảng kết quả link-check và câu chữ của nó.

## (c) Trang `/admin/ai-jobs` — P4

So với loại trang danh sách: có thanh công cụ, bảng, bộ lọc GET, phân trang. Tham chiếu: `newsletter/page.tsx`, trang mới nhất dùng đủ bộ lọc, bảng, phân trang và nút thao tác từng dòng (tự chọn, mức 7). Họ gồm 4 trang (outfits, products, collections, newsletter) trên 6 ứng viên; loại `users` và `import-tokens` vì không có bộ lọc.

- [ ] Khung trang — `styles.container` > `styles.toolbar` có `h1.title` > `styles.panel` — 4 trên 4.
- [ ] Bộ lọc — `<form method="get" role="search" className={listStyles.filters}>`, ô `AdminFormField compact`, `<select>` có "Tất cả", nút "Tìm" `btn btnSecondary` — 4 trên 4 (component `*ListFilters` riêng mỗi trang).
- [ ] Đọc query — file `*-list-query.ts` riêng gồm `parse…Query` + `build…Href`. Gọi API trong `app/admin/_lib/admin-*-api.ts` — 3 trên 4 (outfits gọi `adminGet` ngay trong page).
- [ ] Bảng — `<table className={listStyles.table} role="table">`, `caption.srOnly`, `th scope="col"`, `td data-label` cho mobile, dòng trống dùng `listStyles.emptyRow` với hai câu "chưa có" / "không khớp" — theo tham chiếu, mức 3; bảng `newsletter-list-table.tsx`.
- [ ] Trạng thái — `listStyles.badge` (thêm `badgeOk` khi xong), nhãn đặt trong file `*-copy.ts` — mức 3.
- [ ] Hủy / Chạy lại — component client `*-row-actions.tsx`: `ConfirmDialog` → `apiFetch` → toast → `router.refresh()`, `aria-label` kèm tên đối tượng — mức 3.
- [ ] Phân trang — `CollectionPagination` (`hrefForPage`) — 4 trên 5 trang có phân trang (products, collections, newsletter, import-tokens). Outfits dùng `PaginationLinks` (1). Theo đa số, mức 6.
- [ ] Ngày giờ — `formatAdminDate(…, getWebEnv().ADMIN_TIME_ZONE, true)` — 4 trên 4.
- [ ] Menu — thêm mục vào `NAV_ITEMS` trong `admin-nav.tsx` có icon lucide, đường dẫn trong `ADMIN_PATHS`.
- [ ] Không chép từ tham chiếu: nút xuất CSV và phần cột consent.

## (d) Trang `/admin/ai-import` và trang duyệt — P9

So với loại trang nhập liệu. Tham chiếu: `products/import/page.tsx` + `sheet-import/*` (tự chọn, mức 7; cùng loại "nhập rồi xem trước").

- [ ] Khung trang — `container` > `toolbar` (`h1`) > form client — mức 3. Link quay lại `btn btnSecondary` chỉ có ở trang duyệt (trang con); `/admin/ai-import` là mục menu cấp 1 nên không có, giống `/admin/ai-jobs` và newsletter.
- [ ] Tải nhiều ảnh — `MediaDropzone multiple` với prop `upload={uploadAiAttachment…}` và `maxFiles`. Hai prop này đã thêm ở P8 (2026-12-05): ảnh AI có endpoint riêng và lưu private, nên chọn cách (2) thay vì thêm `MediaKind` mới. Các chỗ dùng cũ không đổi.
- [ ] Bảng trạng thái từng poster — như (c): `listStyles.table`, badge, nút từng dòng.
- [ ] Không chép từ tham chiếu: ô dán CSV và bảng cột của Sheet.

## (e) Trang duyệt `/admin/ai-import/[jobId]` — P9

So với loại trang soạn một đối tượng. Tham chiếu: editor outfit (`outfit-editor.tsx` và các con, `admin-editor.module.css`; được chỉ định, mức 3). Quyết định đã thực hiện:

- [x] Khung — `OutfitEditorToolbar` kiểu: `toolbar` (`h1` + link "Về danh sách poster") rồi thanh hành động dính `editorStyles.actionsBar` với `data-editor-actions` (`useElementHeightVar`) — mức 3.
- [x] Bố cục — `EditorTabs` + `editorStyles.panels/paneInfo/paneItems/panePreview` (dưới 1024px là tab "Thông tin / Món đồ / Poster", từ 1024px hai cột, poster dính bên phải). Không thêm CSS bố cục — mức 3.
- [x] Lưu — `SaveStatusText` + `useSaveShortcut` (Ctrl+S) + `useUnsavedChangesGuard` + `ConfirmDialog` "Rời trang khi chưa lưu?". Nút Lưu là `btnSecondary`; hành động chính "Tạo nháp trên website" là `btnPrimary`, tự lưu bản nháp đang sửa rồi mới tạo (1 click) — mức 3; vị trí nút chính khác editor outfit vì ở đây đích cuối là tạo, không phải lưu.
- [x] Trường — `AdminFormField` + `AdminPanel`; nhãn/placeholder trong `ai-import-copy.ts`, cùng chữ với editor outfit cho cùng một ô ("Tên outfit", "Đường dẫn (slug)", "Dòng phụ", "Link affiliate"); slug tự tạo từ tên cho tới khi sửa tay như `collection-form.tsx`; `rows`/`maxLength` như `item-edit-form.tsx` — mức 3.
- [x] Lỗi trường — khoá lỗi theo đường dẫn nháp (`title`, `collection.slug`, `items.0.crop`), `scopeErrors`, tab có lỗi chấm đỏ qua `mapErrorsToEditorTabs`, chọn món lỗi đầu tiên rồi focus `[aria-invalid="true"]` đầu tiên (cùng cách `outfit-editor.tsx`) — mức 3. Nhóm 4 ô (crop) dùng chung một thông báo, cả 4 ô `aria-invalid`; khi chưa có crop thì nút "Giữ toàn bộ ảnh" nhận focus.
- [x] Danh sách món — lớp `itemList/itemRow/itemRowSelected/itemRowInvalid/itemSelect` của editor outfit + `StatusTag` "Cần sửa". Không kéo thả: thứ tự đặt bằng ô "Thứ tự trong cột" như desktop — mức 3.
- [x] Xoá món — `ConfirmDialog danger` như `item-edit-form.tsx`.
- [x] Điểm nối — chấm trên poster là `span role="img"` không bấm được (lớp `pin` mới), cùng màu, viền và cỡ 16px (`--space-4`) với `dot` của `anchor-placement-canvas` (ở đó là button kéo được); bấm lên poster để đặt cho món đang chọn qua `anchorFromPointer`; có ô X/Y và nút "Đặt điểm ở giữa người mẫu" thay cho phím mũi tên — mức 3.
- [x] Khoá sau khi tạo — `<fieldset disabled>`; thanh hành động chỉ còn link "Mở outfit nháp" (primary) và "Mở bộ sưu tập nháp". Nháp khoá nhưng chưa xong (`processing` hoặc `retryOnly`) hiện cảnh báo + nút "Tạo lại để hoàn tất" gửi lại cùng revision — chưa có tiền lệ, theo yêu cầu API.
- [x] Lỗi 409 lệch revision (không kèm trường) — `FormError` + nút "Tải lại trang". Lỗi 410 `GONE` — `FormError`, nút Tạo bị khoá.
- [x] CSS mới (`poster-review.module.css`, chỉ token sẵn có): `sourceCanvas/sourceImage/sourcePlaceable`, `outlineModel/outlineItem` (khung crop), `pin/pinSelected`, `cropPreview/cropFrame/cropImage/previewEmpty`. Lưới ô số dùng lại `.fieldRow` có sẵn của `products.module.css` (ô tối thiểu 128px, chỉ `column-gap` 12px, khoảng dọc do `margin-bottom` của ô). Không có màu mới. Chỉ 1 kích thước mới, bội của 4px viết bằng token: ảnh crop xem trước tối đa 192px (`--space-8 * 3`). Chấm điểm nối 16px (`--space-4`) bằng cỡ `dot` có sẵn, không tính là mới.
- Ghi chú trang danh sách (d): bảng và lọc theo (c), tái dùng `AiJobRowActions` (Huỷ/Chạy lại) và `AiJobsAutoRefresh`; thumbnail dùng `next/image unoptimized` như `ops-ai-image-uploads.tsx`. Giới hạn số poster mỗi lần chọn đọc từ Cài đặt › AI qua `resolveAiSettings(settings.ai).limits.posterBatchMax` (DTO status chưa có trường này).
- Không chép từ tham chiếu: thao tác Đăng/Ẩn/Nổi bật/Xoá outfit, tab "Xem trước" live.

## Giá trị và tiếng Việt

- Không thêm màu, khoảng cách hay cỡ chữ mới. Chỉ dùng class sẵn có trong `admin.module.css`, `admin-list.module.css`, `admin-form.module.css`. Cần CSS mới thì chạy `ui-consistency:values` trước khi viết.
- Câu chữ mới viết theo giọng các file `*-copy.ts`: câu ngắn, động từ đứng đầu ("Chạy kiểm tra đích đến"). Câu mới liệt kê vào báo cáo của từng phase để người đọc duyệt.

## Chi phí

Mở khoảng 22 file dự án, chạy khoảng 14 lệnh tìm (đếm tay, số gần đúng). File của skill đã đọc: `SKILL.md`, `words.md`, `checklist.md`. Chưa gọi `ui-consistency:conventions`/`values` vì checklist không có dòng nào về giá trị mới.
