# Kiểm UI phase 09 (nhập poster bằng AI) so với checklist — 2026-12-05

Người kiểm: agent riêng, không viết code này. Chỉ đọc code chưa commit trong working tree, không render.
Checklist: `reports/ui-patterns-checklist.md` mục (d), (e), "Giá trị và tiếng Việt". Mục (e) do chính agent viết trang soạn, nên đã đếm lại các dòng còn nghi.
Phạm vi đếm:
- Trang danh sách: so với họ (c) gồm outfits, products, collections, newsletter, cộng `/admin/ai-jobs`. Phần trang nhập liệu so với `products/import/page.tsx`.
- Trang duyệt: so với editor outfit (`outfit-editor.tsx`, `outfit-editor-toolbar.tsx`, `outfit-details-form.tsx`, `item-edit-form.tsx`, `item-list-panel.tsx`, `anchor-placement-canvas.tsx`, `admin-editor.module.css`), thêm `collection-form.tsx` cho phần bộ sưu tập.

Báo cáo chỉ ghi chỗ khác. Mục nào không nhắc tới là đã khớp.

## (d) `/admin/ai-import` — trang danh sách

```
poster-import-filters.tsx:26     nút gửi bộ lọc   "Lọc". 4 trên 4 trang trong họ (c) ghi "Tìm". Chỉ /admin/ai-jobs cũng ghi "Lọc"
                                                  (đã báo ở lần kiểm P4, chưa sửa). Hiện là 4 "Tìm" và 2 "Lọc".
ai-import-copy.ts:8-9            nhãn trạng thái  "Chờ" / "Đang phân tích". Trang /admin/ai-jobs ghi cùng trạng thái job là "Đang chờ" / "Đang chạy"
                                                  (ai-copy.ts:8-9). Cùng một job sẽ hiện "Chờ" ở trang này và "Đang chờ" ở trang Lịch sử AI.
                                                  "Đang phân tích" cụ thể hơn và có thể cố ý. Riêng "Chờ" khác "Đang chờ" chỉ vì cách viết.
poster-job-table.tsx:45-51       nút "Duyệt"      Nút từng dòng dùng `btnPrimary`. Không bảng danh sách nào khác dùng btnPrimary trong dòng
                                                  (grep `btnPrimary` trong *table*/*row-actions*/*list*.tsx: 0 file khác). Mọi nút từng dòng
                                                  trong họ đều là `btnSecondary`. Danh sách nhiều poster "Cần duyệt" sẽ có nhiều nút đậm cùng lúc.
poster-job-table.tsx:104         ô "Tên tệp"      Chữ thường, không có link. Ba bảng có ảnh thu nhỏ (outfit, collection, collection-outfits)
                                                  đều lấy tên làm link `listStyles.titleLink` tới trang sửa. Ở đây link "Duyệt" nằm riêng ở cột thao tác.
                                                  Với dòng chưa có trang đích (đang chạy, lỗi) thì chữ thường là đúng.
poster-job-table.tsx:43 + ai-job-row-actions.tsx:97-113
                                 lồng btnGroup    `RowActions` bọc `AiJobRowActions` trong một `btnGroup` nữa. `AiJobRowActions` trả về
                                                  btnGroup + `FormError` + `StatusMessage`, nên lỗi Huỷ/Chạy lại thành phần tử flex nằm
                                                  ngang cạnh nút, không nằm dưới nút như trên /admin/ai-jobs (ở đó component đặt thẳng trong td).
poster-job-table.tsx:101         thiếu ảnh        Ô ảnh hiện chữ hint "Ảnh đã hết hạn lưu" trong cột rộng 1% (`cellThumb`). Các bảng khác trong họ
                                                  luôn có ảnh, nên chưa có tiền lệ.
```

Checklist (d) dòng 1 (toolbar có link quay lại): trang này không có link quay lại. Đây là sửa checklist, không phải lệch của trang: dòng đó lấy từ `products/import`, một trang con. `/admin/ai-import` là mục menu cấp 1, giống `/admin/ai-jobs` và newsletter, các trang này cũng không có link quay lại. Nên ghi lại: "link quay lại chỉ có ở trang duyệt".

Đã khớp: bộ lọc GET + `AdminFormField compact` + "Tất cả"; file `poster-import-query.ts` + `admin-ai-poster-api.ts`; bảng `listStyles.table`, `caption.srOnly`, `th scope`, `data-label`, `emptyRow` có hai câu; `badge`/`badgeOk`; `CollectionPagination`; `formatAdminDate(..., true)`; `MediaDropzone multiple` + `upload` + `maxFiles` (theo P8); menu `ScanLine` + `ADMIN_PATHS.aiImport`; menu vẫn sáng khi ở `/admin/ai-import/<id>` (`admin-nav.tsx:49` so khớp tiền tố); tự làm mới bằng `AiJobsAutoRefresh`.

## (e) `/admin/ai-import/[jobId]` — trang duyệt

```
poster-review-toolbar.tsx:62     nút Lưu          `disabled` khi chưa có thay đổi (`!dirty`). Grep `disabled={...!dirty`: 0 file khác.
                                                  Editor outfit chỉ khoá khi đang bận (outfit-editor-toolbar.tsx:43).
poster-review-editor.tsx:115     khoảng cách panel Ba panel "Thông tin outfit", "Bộ sưu tập", "Vùng người mẫu" nằm trong `<fieldset plainGroup>`, có gap
                                                  `--space-3` (12px). Panel "Điểm AI yêu cầu kiểm tra" ở trên và mọi panel của editor outfit
                                                  cách nhau bằng `editorStyles.pane` gap `--space-4` (16px). Trong cùng một tab có hai khoảng cách.
poster-review.module.css:2-6     `.fieldRow`      Đã có `.fieldRow` cùng tên, cùng mục đích trong products.module.css:15-19: `column-gap: --space-3`,
poster-crop-fields.tsx:33                         ô tối thiểu `--space-8 * 2` (128px). Lớp mới dùng `gap` (cả hàng lẫn cột) và ô tối thiểu 80px.
poster-anchor-fields.tsx:43                       Ô bên trong là `AdminFormField` không `compact`, vẫn giữ `margin-bottom: --space-3`.
                                                  Khi xuống dòng, khoảng cách dọc giữa hai hàng ô là 12 + 12 = 24px, còn bên products là 12px.
                                                  admin-form.module.css:8 ghi rõ: "Fields laid out in a row: the row, not the field, owns the spacing."
poster-review.module.css:40-49   `.pin`           Cỡ `--space-3` (12px). `.dot` của tham chiếu là `--space-4` (16px). Màu, viền, chấm chọn giống hệt.
                                                  Chấm ở đây là `span role="img"` (không bấm được), còn tham chiếu là button kéo được và dùng phím mũi tên.
                                                  Checklist (e) dòng 67 đã chấp nhận dùng ô X/Y và nút "Đặt điểm ở giữa người mẫu" cho bàn phím,
                                                  nên chỉ có cỡ chấm là khác.
poster-review-editor.tsx:117-120 tiêu đề lặp      Panel "Vùng người mẫu trên poster" (h2) chứa `<legend>` cũng ghi "Vùng người mẫu trên poster".
                                                  Người dùng đọc cùng một chữ hai lần liền nhau.
poster-metadata-fields.tsx:35-39 nút tạo slug     Có nút "Tạo slug từ tiêu đề" / "Tạo slug từ tên bộ sưu tập" nằm trong `formActions` (căn phải).
        :53-57                                    Trong họ, slug tự tạo khi gõ tên cho tới lúc người dùng sửa slug (collection-form.tsx:90,
                                                  outfit-create-form.tsx:57). Editor outfit không có nút tạo slug. Ở đây nháp đã có slug do AI điền,
                                                  nên tự đồng bộ theo tên sẽ ghi đè. Dùng nút là hợp lý, nhưng đây là cách làm mới, chưa có tiền lệ.
poster-item-editor.tsx:83-90     lý do AI của món Khối cảnh báo viết tay `formError formWarning` (không role). FormError chỉ nhận một chuỗi nên không chứa được danh sách.
                                                  Có 2 tiền lệ cũng viết tay hai lớp này (automation-status-strip.tsx:54, home-mode-notice.tsx:10).
                                                  Ghi lại để biết, không cần chặn.
[jobId]/page.tsx:29-32           lỗi job          Khi chưa có bản duyệt (job lỗi/đang chạy), lỗi job hiện bằng `<p hint>` (chữ xám nhỏ).
                                                  Trong dự án lỗi hiện bằng `FormError` (checklist (b) dòng 4, (e) dòng 69).
```

### Chữ: một thứ mang hai tên (so với editor outfit và form bộ sưu tập, mức 3)

| Trường | Trang duyệt (`ai-import-copy.ts`) | Tham chiếu |
|---|---|---|
| tiêu đề outfit | Tiêu đề outfit (+ "Tạo slug từ tiêu đề") | Tên outfit (`outfit-details-form.tsx:26`) |
| slug | Slug outfit / Slug bộ sưu tập | Đường dẫn (slug) ×3 (outfit-details, collection-form, outfit-create) |
| mô tả SEO | Mô tả SEO outfit | Mô tả SEO ×2 |
| dòng phụ món | Phụ đề món | Dòng phụ (`item-edit-form.tsx:40`) |
| mô tả món / bộ sưu tập | Mô tả món / Mô tả bộ sưu tập | Mô tả ×2 |
| link món | Link mua hàng | Link affiliate (`item-edit-form.tsx:59`) |
| xoá món (hộp xác nhận) | "…sẽ bị xoá khỏi bản nháp. Bỏ thay đổi bằng cách không lưu." | "…sẽ bị xoá khỏi outfit. Bạn vẫn có thể bỏ thay đổi bằng cách không lưu." |

Trang duyệt có hai panel (outfit và bộ sưu tập) đặt cạnh nhau, nên thêm chữ "outfit" / "bộ sưu tập" để phân biệt có lý do. Riêng "Phụ đề món", "Link mua hàng" và "Tiêu đề" thì đổi tên mà không có lý do đó. Người làm quen trang sửa outfit sẽ thấy tên khác cho cùng một ô.

`rows` và `maxLength` khớp tham chiếu: tiêu đề 120, slug 80, SEO 300/3 dòng, tên/dòng phụ món 80, mô tả món 240/3 dòng, tên bộ sưu tập 80, mô tả 500/3 dòng.

Đã khớp: `editorStyles.root` + `useElementHeightVar`; `toolbar` h1 `editorStyles.heading` + `actionsBar data-editor-actions`; `SaveStatusText`, `useSaveShortcut`, `useUnsavedChangesGuard`, hộp "Rời trang khi chưa lưu?" cùng chữ với tham chiếu; `EditorTabs` + `panels/paneInfo/paneItems/panePreview` + `useWideEditorLayout`; `mapErrorsToEditorTabs`, `firstTabWithError`, focus `[aria-invalid="true"]`; `scopeErrors`; `itemList/itemRow/itemRowSelected/itemRowInvalid/itemSelect` + `StatusTag`; xoá món `ConfirmDialog danger` trong `formActions` như `item-edit-form.tsx:76-92`; toast + "Chưa lưu được: kiểm tra các mục báo lỗi" giống `use-outfit-actions.ts:58`; `useRedirectOnUnauthorized` + `describeApiFailure` (`use-poster-review.ts`); `<fieldset disabled>` khi khoá; 409 → `FormError` + "Tải lại trang".

## Theo yêu cầu, không tính là lệch

- Nút Lưu `btnSecondary`, nút chính "Tạo nháp trên website" `btnPrimary` (checklist (e) dòng 62).
- Link "Về danh sách poster" trong toolbar. Editor outfit không có link này (dòng 60).
- Không kéo thả món, thứ tự đặt bằng ô số (dòng 65). Chấm điểm nối không kéo được, thay bằng ô X/Y (dòng 67).

## Sửa checklist

- (d) dòng 51: link quay lại chỉ áp dụng cho trang duyệt. Trang danh sách là mục menu cấp 1, không có link quay lại (xem trên).
- (e) dòng 70 "Không có màu hay khoảng cách mới": màu đúng là chỉ dùng token có sẵn. Nhưng có 3 kích thước mới (ô tối thiểu 80px, ảnh crop tối đa 192px, chấm 12px). Cả 3 đều là bội của 4px, viết bằng token. Ngoài ra checklist không nhắc `.fieldRow` đã có sẵn trong `products.module.css`, nên lớp mới lặp tên và khác cách chia khoảng cách.
- (e) dòng 67 "theo `dot` của anchor-placement-canvas": đúng màu, khác cỡ (12px so với 16px) và khác phần tử (span so với button).
- (e) dòng 63: `rows`/`maxLength` đúng như ghi. Dòng này không nói tới nhãn, nên checklist không bắt được chuyện đổi tên ở bảng trên.

## Giá trị (`ui-consistency:values` trên `poster-review.module.css`)

- Theme: `styles/admin-theme-tokens.css` (sáng, tối, tối theo hệ thống) và `styles/design-tokens.css`. Dự án không có `DESIGN.md`.
- Mọi tên token trong file đều có trong cả 3 theme: `--admin-surface`, `--admin-primary`, `--admin-warning`, `--admin-border-strong`, `--admin-radius-sm`, `--space-3/4/8`. Không có màu viết thẳng.
- Literal còn lại là `1px`/`2px` (độ dày viền, bóng), `50%`, `0`. Tham chiếu `.dot`/`.dotSelected` cũng viết như vậy.
- Thang khoảng cách: gốc 4px (`--space-1..8` = 4, 8, 12, 16, 24, 32, 48, 64). Mọi khoảng cách mới (`--space-3`, `--space-4`) nằm trên thang và đã được dùng.
- Kích thước ghép: `calc(--space-8 + --space-4)` = 80px và `calc(--space-8 * 3)` = 192px. Cả hai nằm trên gốc 4px nhưng chưa trang nào dùng. Đã có tiền lệ viết kiểu ghép: `products.module.css:17` (`--space-8 * 2`).
- Tương phản: chấm điểm nối dùng cùng cặp màu với `.dot` của tham chiếu. Khối cảnh báo dùng cặp `--admin-warning` / `--admin-warning-bg` có sẵn. Khung nét đứt `--admin-warning` và khung nét liền `--admin-primary` nằm trên ảnh poster, nên không xác định được nền, chưa đánh giá.

## Câu chữ mới cần duyệt

Toàn bộ trong `ai-import-copy.ts` (115 dòng). Đáng chú ý ngoài bảng trên:
- "Crop", "crop" xuất hiện trong chữ người dùng đọc ("Crop chỉ cắt vùng…", "Bỏ vùng crop", "Ảnh món sau crop"). Các chỗ khác trong trang lại viết là "vùng ảnh".
- `LOCKED_PENDING` có chữ "đối soát", là từ nghiệp vụ kế toán, người dùng có thể không quen.
- `ANCHOR_HINT` "poster gốc đã xoay đúng chiều" và `SOURCE_LEGEND` là câu dài, khác giọng câu ngắn của các file `*-copy.ts`.

## Đúng, nhưng không thuộc task này

- Nút gửi bộ lọc "Lọc" trên `/admin/ai-jobs` (đã báo ở P4).
- `ai-job-row-actions.tsx` tự khai báo chữ ngay trong component (đã ghi ở P4).

## Chưa kiểm được

- Không render, nên chưa xem được:
  - bảng 7 cột ở mobile: `rowWithThumb` cho ô ảnh chiếm 4 hàng (`admin-list.module.css:144`) trong khi dòng có 6 ô chữ;
  - chữ "Ảnh đã hết hạn lưu" trong cột 1%;
  - nhiều nút đậm "Duyệt" xếp dọc;
  - khung crop và chấm trên poster thật, cỡ ảnh crop xem trước;
  - cột poster dính bên phải (`panePreview`, có `max-height` và cuộn riêng) với poster dọc rất cao;
  - focus sau khi xoá món hoặc khi nút Lưu bị khoá ngay trên phần tử đang focus;
  - các khối `<ul>` không có class trong panel lý do AI.
- Chưa đọc lại `editor-tabs` CSS và `admin-dropzone.module.css`. Cả hai là phần dùng chung, không đổi trong phase này.
- Không đo tương phản trên trình duyệt.
- Phía dispatcher chưa chạy calibration cho checker này.

## Chi phí

Lượt này: so sánh 2 trang (danh sách và trang duyệt). Mở khoảng 43 file dự án, chạy khoảng 20 lệnh tìm. Đã đọc thêm skill `ui-consistency:values`.
Tổng mọi checker của loại này (P4, P6 + kiểm lại, P7, P8 + kiểm lại, P9): khoảng 147 file và khoảng 84 lệnh tìm. Đếm tay, số gần đúng.

**Status:** DONE_WITH_CONCERNS
**Summary:** Hai trang dùng đúng phần lớn khuôn chung (bảng, lọc GET, phân trang, editor outfit, lỗi theo tab). Lệch chính: nhãn trường đổi tên so với editor outfit, `.fieldRow` mới trùng tên lớp của products nhưng làm khoảng cách dọc thành gấp đôi, khoảng cách giữa các panel 12px/16px trong cùng tab, nút Lưu khoá khi chưa có thay đổi (0 tiền lệ), nút "Duyệt" là `btnPrimary` trong dòng bảng, chữ "Lọc" và "Chờ" khác họ trang.
**Concerns/Blockers:** Checklist (d) dòng 51 và (e) dòng 67, 70 cần sửa. Chưa render nên mọi điểm về kích thước thật, mobile và focus chưa đánh giá.

## Kiểm lại sau sửa — 2026-12-05

Đã đọc lại trong working tree:
- mục "Sửa sau review" của `fullstack-developer-261205-2320-phase-09-web.md`;
- checklist (d), (e);
- `ai-import-copy.ts`, `poster-review.module.css`, `poster-crop-preview.tsx`, `poster-upload-panel.tsx`, `poster-job-table.tsx`, `poster-import-filters.tsx`, `poster-review-editor.tsx`, `poster-review-panes.tsx` (mới), `poster-review-toolbar.tsx`, `poster-metadata-fields.tsx`, `poster-crop-fields.tsx`, `poster-anchor-fields.tsx`, `poster-item-list.tsx`;
- hai `page.tsx`, `use-poster-review.ts` (phần `save`), `media-dropzone.tsx` (cách gọi `upload`/`onBusyChange`).

Vẫn chưa render. Bên sửa cũng ghi rõ chưa chạy được `vitest`/`tsc`/`eslint` sau khi sửa.

| Điểm cũ | Giờ | Kết luận |
|---|---|---|
| Nút lọc "Lọc" | "Tìm" (`poster-import-filters.tsx:26`). `/admin/ai-jobs` vẫn ghi "Lọc" (ngoài phạm vi). | Đã sửa |
| "Chờ" / "Đang phân tích" | Lấy từ `AI_JOB_STATUS_LABEL` (`ai-import-copy.ts:9-14`). Hai trang giờ cùng chữ. | Đã sửa |
| "Duyệt" là `btnPrimary` | `btnSecondary` (`poster-job-table.tsx:49`). | Đã sửa |
| Tên tệp chữ thường | `titleLink` tới trang duyệt với "Cần duyệt" và "Đã tạo nháp" (`:102-108`). Các dòng khác là chữ thường. | Đã sửa |
| Lồng `btnGroup` | Dòng có job trả thẳng `AiJobRowActions` (`:43-45`), giống `/admin/ai-jobs`. | Đã sửa |
| Lưu khoá khi chưa đổi | Nút chỉ khoá khi bận (`poster-review-toolbar.tsx:62`). Nhưng có điểm mới, xem dưới. | Đã sửa một phần |
| Khoảng cách panel 12/16px | Cả tab Thông tin nằm trong `editorStyles.pane` (`poster-review-panes.tsx:35-36`). Fieldset chỉ có một con, nên gap 12px không còn tác dụng. | Đã sửa |
| `.fieldRow` trùng tên | Đã xoá lớp riêng. Dùng `products.module.css .fieldRow` (`column-gap` 12px, ô tối thiểu 128px). | Đã sửa |
| `.pin` 12px | `--space-4` (16px), bằng `.dot`. | Đã sửa |
| Tiêu đề lặp ở panel crop người mẫu | `legend` thành `srOnly` (`hideLegend`). | Đã sửa |
| Nút tạo slug | Bỏ nút. Slug đi theo tên cho tới khi sửa tay, giống `collection-form.tsx:90`. Slug do AI điền mà khác `slugify(tên)` thì coi là đã sửa (`poster-metadata-fields.tsx:18-19`). | Đã sửa |
| Lỗi job dạng hint | `FormError` (`[jobId]/page.tsx:31`). Trạng thái vẫn là dòng hint. | Đã sửa |
| Nhãn trường | "Tên outfit", "Đường dẫn (slug)", "Mô tả SEO", "Dòng phụ", "Link affiliate". Ô slug bộ sưu tập ghi "Đường dẫn bộ sưu tập (slug)" để không trùng nhãn với ô slug outfit trong cùng tab. Cách này hợp lý. | Đã sửa |
| Câu xoá món | Vẫn là "…khỏi bản nháp. Bỏ thay đổi bằng cách không lưu." | Chưa sửa (nhỏ, không chặn) |
| Khối lý do AI viết tay | Không đổi. Đã ghi lại là không chặn. | Giữ nguyên |
| Chữ "Crop", "đối soát", câu dài | Không đổi. Đây là ghi chú để duyệt, không phải lệch. | Giữ nguyên |

### Checklist (d), (e) sau sửa

- (d) dòng 51: đúng với code. Trang danh sách không có link quay lại; trang duyệt có.
- (e) dòng 63, 67: đúng với code. Nhãn trường, slug tự theo tên, chấm 16px là `span role="img"`.
- (e) dòng 70: cần sửa thêm một chút. Dòng này ghi "có 2 kích thước mới", trong đó có "chấm 16px (`--space-4`, bằng `dot`)". 16px đã có ở `.dot` nên không phải kích thước mới. Chỉ còn 1 kích thước mới: 192px. Phần mô tả `.fieldRow` của products khớp `products.module.css:15-19`.

### Khác biệt mới do lần sửa

```
use-poster-review.ts:96 + poster-review-toolbar.tsx:62
    Lưu khi chưa đổi   Nút Lưu giờ bấm được lúc chưa có thay đổi, nhưng `save` trả về ngay, không toast, không đổi trạng thái.
                       Người dùng bấm mà không thấy gì xảy ra. Editor outfit thì luôn gửi lưu và hiện toast "Đã lưu outfit".
                       Lý do ở `:95` (không xoá thông báo 409) hợp lý. Có 2 cách:
                       (1) vẫn gửi lưu như tham chiếu, chỉ giữ thông báo 409 khi chưa đổi gì;
                       (2) giữ return sớm nhưng hiện phản hồi, ví dụ toast "Không có thay đổi để lưu".

poster-upload-panel.tsx:94-97
    danh sách lỗi tải  Mỗi tệp lỗi là một `FormError` riêng, nên N tệp lỗi tạo N phần tử `role="alert"` liên tiếp và trình đọc màn hình
                       ngắt lời N lần. Trong họ, một vùng chỉ có một `FormError` (P8 gộp câu "đã bỏ qua" thành một warning).
                       `key={message}`: hai tệp cùng tên cùng lỗi sẽ trùng key.
                       Có thể có 2 câu báo bỏ qua cùng lúc: của dropzone ("Chỉ nhận thêm N ảnh, đã bỏ qua M ảnh",
                       media-dropzone.tsx:56) và của trang ("Đã dừng tải. Chưa gửi: …"). Hai câu nói hai chuyện khác nhau nhưng dùng chữ gần giống nhau.
                       Lượt chọn chỉ có tệp không phải ảnh thì dropzone không vào trạng thái bận, nên danh sách lỗi cũ không được xoá (:49-56).

poster-crop-preview.tsx:31-42
    xem trước crop     Ảnh `<img>` đặt trong khung `overflow:hidden`. Đã tính lại phần dịch và phóng: rộng = 100/w %,
                       trái = -x/w %, trên = -y/h % (theo chiều cao khung). Chiều cao khung đặt bằng aspect-ratio, nên ảnh khớp đúng vùng crop.
                       `alt={label}` và `figcaption` cùng chữ, nên trình đọc màn hình đọc hai lần. SVG cũ có cùng chuyện này.
                       Bên sửa ghi chưa thử ảnh có EXIF xoay (orientation 6) trên trình duyệt thật. Phần này chưa kiểm được.

poster-crop-fields.tsx:7, poster-anchor-fields.tsx:16
    lấy CSS từ thư mục khác   Import `../products/products.module.css` từ ai-import. Trong admin có 1 tiền lệ lấy module CSS của thư mục khác
                       (alerts/daily-report-summary.tsx:6 lấy overview). Chạy được. Nếu dùng chung lâu dài thì `.fieldRow` nên dời
                       vào `admin-form.module.css`. Việc này đụng products, nên cần người quyết.

poster-metadata-fields.tsx:18 + ai-import-copy.ts:76
    hint slug          "Tự tạo từ tên, có thể sửa" luôn hiện. Khi slug AI điền khác tên (coi như đã sửa), gõ tên không đổi slug,
                       nên hint nói sai với nháp đó. Collection-form đổi hint theo trường hợp (`collection-form.tsx:98`).
```

### Giá trị (`ui-consistency:values`, lần 2, trên `poster-review.module.css`)

- Lớp mới `.cropFrame` (`position`, `overflow`) và `.cropImage` (`position`, `max-width: none`, `height: auto`) không có giá trị màu, khoảng cách hay cỡ chữ.
- Đã xoá `.fieldRow` và `.cropSvg`. `.pin` giờ là `--space-4`.
- Mọi token còn lại không đổi so với lần trước và có đủ trong cả 3 theme. Không có màu viết thẳng.
- Chỉ còn 1 kích thước ghép mới: 192px, nằm trên gốc 4px.
- Tương phản: không có cặp màu mới.

### Chưa kiểm được (thêm vào danh sách trên)

- Xem trước crop thật với ảnh EXIF xoay. Ảnh lớn hơn khung khi cuộn hoặc đổi cỡ màn hình.
- Danh sách lỗi tải nhiều tệp khi hiện ra: trình đọc màn hình đọc thế nào, khoảng cách giữa các khối lỗi.
- Ô số crop với ô tối thiểu 128px trong cột 1/2 màn hình rộng: xuống mấy hàng.
- Test, kiểu và lint chưa chạy sau khi sửa (theo báo cáo bên sửa).

### Chi phí lượt kiểm lại

Mở 20 file, chạy 3 lệnh tìm. Tổng mọi checker của loại này khoảng 167 file và khoảng 87 lệnh tìm. Đếm tay, số gần đúng.

**Status (kiểm lại):** DONE_WITH_CONCERNS
**Summary (kiểm lại):** 13 trên 14 điểm đã sửa hoặc có lý do giữ. Câu xoá món chưa đổi (nhỏ). Lần sửa thêm vài điểm mới: nút Lưu bấm được nhưng không phản hồi khi chưa có thay đổi; lỗi tải hiện thành nhiều `role="alert"` riêng; hint slug không còn đúng khi slug AI khác tên; `.fieldRow` lấy từ module của products. Checklist (e) dòng 70 còn đếm chấm 16px là kích thước mới.
**Concerns/Blockers:** Nút Lưu không phản hồi khi chưa có thay đổi nên chọn một trong hai cách ở trên. Chưa render, chưa chạy test/tsc/lint sau khi sửa.
