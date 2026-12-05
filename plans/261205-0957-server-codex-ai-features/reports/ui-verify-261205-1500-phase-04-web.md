# Kiểm UI phase 04 (web) so với checklist — 2026-12-05

Người kiểm: một agent riêng, không phải agent đã viết code. Chỉ đọc code, không render trang.
Checklist: `reports/ui-patterns-checklist.md`, các mục (a), (b), (c). Đếm trong đúng phạm vi checklist ghi: trang danh sách gồm outfits, products, collections, newsletter; nút tại chỗ so với `ops/ops-link-check.tsx`; tab Cài đặt so với tab Google Sheet và các panel Cài đặt › AI.

Chỉ ghi chỗ khác. Mục nào không nhắc tới là đã khớp.

## (c) `/admin/ai-jobs` so với loại trang danh sách

```
components/admin/ai/ai-jobs-filters.tsx:38       nút gửi bộ lọc  ghi "Lọc". Cả 4 trang trong họ (outfits, products, collections, newsletter) ghi "Tìm".
                                                 Có thể cố ý vì trang này chỉ có ô chọn, không có ô gõ chữ. Nếu cố ý thì nên ghi lý do.
components/admin/ai/ai-copy.ts:12,22,25          chính tả   "Hủy" / "Đã hủy". Chỉ có 2 file AI mới viết "hủy"; 7 file còn lại viết "huỷ",
components/admin/ai/ai-job-row-actions.tsx:20-25            kể cả nút mặc định của ConfirmDialog dùng chung (`confirm-dialog.tsx:23`, 'Huỷ')
                                                            và newsletter-row-actions ('Huỷ đăng ký', 'Đang huỷ…').
components/admin/ai/ai-job-row-actions.tsx:92    nút huỷ của hộp xác nhận  "Giữ nguyên". Trong dự án: "Giữ lại" ×2 (newsletter, tham chiếu),
                                                 "Ở lại" ×4 (hộp rời trang). Không ai viết "Giữ nguyên". Hành động từng dòng của tham chiếu dùng "Giữ lại".
components/admin/ai/ai-job-row-actions.tsx:80    aria-label  "Hủy: <tên tính năng>". Tham chiếu ghép tên đối tượng riêng của dòng ("Huỷ đăng ký <email>"),
                                                 nên mỗi nút có tên khác nhau. Ở đây mọi dòng cùng tính năng có cùng tên nút,
                                                 nên người dùng trình đọc màn hình không phân biệt được các dòng.
components/admin/ai/ai-jobs-table.tsx:24         ô "Đối tượng"  link chữ chung "Mở outfit", không có class. 3 bảng có link
                                                 (outfit, product, collection) đều lấy tên đối tượng làm chữ link và dùng `listStyles.titleLink`.
                                                 Ở đây N dòng có N link cùng chữ. AiJobDto hiện không có tên outfit (`packages/shared/src/ai-feature-contract.ts:34`),
                                                 nên muốn sửa thì phải thêm trường ở API.
```

Hành vi người dùng thấy, khi tự làm mới cùng thao tác từng dòng (đây là hành vi mới, chưa có tiền lệ để so sánh):
- `ai-jobs-auto-refresh.tsx` gọi `router.refresh()` mỗi 5 giây khi còn job đang chờ hoặc đang chạy. `AiJobRowActions` giữ `confirming` qua các lần làm mới nhưng tính lại `action` từ `status` mới. Ví dụ: người dùng mở hộp "Hủy lần chạy AI", job chuyển sang `failed` trong lúc hộp đang mở. Hộp vẫn mở nhưng đổi sang chữ "Chạy lại AI", và nút xác nhận lúc này sẽ chạy lại job. Nếu job chuyển sang `done` thì cả nút lẫn hộp biến mất, không có thông báo (`ai-job-row-actions.tsx:53-54`). Tham chiếu newsletter không tự làm mới nên không gặp chuyện này.

## (b) Nút AI tại chỗ (`ai-run-button.tsx`, `use-ai-job.ts`)

```
components/admin/ai/ai-run-button.tsx:55   lý do bị khoá  `<p id className=hint>` nằm dưới btnGroup. Tham chiếu (`ops-content-form.tsx:119`)
                                           dùng `<span className=hint>` đặt trong cùng btnGroup, ngay cạnh nút. aria-describedby giống nhau.
components/admin/ai/ai-copy.ts:23          chạy lại  nút tại chỗ ghi "Thử lại" (AI_RETRY_LABEL), còn nút trên trang Lịch sử AI ghi "Chạy lại"
components/admin/ai/ai-job-row-actions.tsx:28        (`ai-job-row-actions.tsx`). Một hành động mang hai tên trong cùng một phase.
components/admin/ai/ai-run-button.tsx:83   huỷ  nút tại chỗ huỷ ngay, không hỏi lại. Trang Lịch sử AI huỷ cùng loại job thì mở ConfirmDialog trước.
                                           Cùng một việc nhưng hai chỗ làm hai cách.
components/admin/ai/ai-copy.ts:21          chữ link  "Mở Settings › AI". Giao diện chỉ gọi trang này là "Cài đặt" (h1, menu, metadata),
                                           tab là "AI". Chữ "Settings ›" chỉ xuất hiện trong comment code, không có trong chữ người dùng đọc.
components/admin/ai/ai-run-button.tsx:88   lý do đang chờ  (`AI_WAIT_REASON_TEXT`) là `<p className=hint>` thường, không nằm trong vùng aria-live,
                                           không gắn aria-describedby vào nút. Chữ này đổi trong lúc chờ nhưng trình đọc màn hình không đọc.
                                           Tham chiếu không có trạng thái tương tự nên đây là ghi chú, không phải lệch quy ước.
```

Hai mục (b) chưa kiểm được: chưa có trang nào gắn `AiRunButton` (grep không thấy chỗ dùng ngoài file của nó). Vì vậy hai dòng checklist "nằm cùng btnGroup với Gợi ý comment ghim" và "ghi đè thì hỏi bằng ConfirmDialog" thuộc P6–P8, chưa kiểm ở đây.

## (a) Khối "Kiểm tra kết nối" trong Cài đặt › AI › Kết nối (`settings-ai-connection-test.tsx`)

```
settings-ai-connection-test.tsx:34,45   lỗi lấy trạng thái  hiện dạng `<p className=hint>` (chữ xám thường), không dùng `FormError`.
                                        Cùng khối đó, lỗi job lại dùng `FormError` (dòng 46). Cả dự án đều hiện lỗi API bằng
                                        `FormError` + `describeApiFailure` (tham chiếu ops-link-check:65, newsletter-row-actions:75).
settings-ai-connection-test.tsx:34      hết phiên  lời gọi `/status` không đi qua `useRedirectOnUnauthorized` (checklist (b): 13 file dùng).
                                        Thực tế job chạy cùng lúc vẫn chuyển về trang đăng nhập (`use-ai-job.ts:93`), nên người dùng ít khi thấy khác.
settings-ai-connection-test.tsx:45      kết quả máy chạy AI  là `<p hint>` đổi chữ sau khi bấm nhưng không nằm trong aria-live.
                                        Chỉ dòng "Kết nối được…" (StatusMessage) được đọc lên.
settings-ai-connection-test.tsx:54      lúc chờ  chỉ hiện "Đang kiểm tra…", không có vị trí trong hàng, thời gian đã chạy và nút Hủy.
                                        Nút AI tại chỗ cùng phase (`ai-run-button.tsx:80-86`) có đủ những thứ này, dù cả hai dùng chung `useAiJob`.
                                        Nếu job phải xếp hàng (ví dụ `busy` / `low_memory`) thì người dùng chỉ thấy chữ "Đang kiểm tra…" đứng yên.
settings-ai-connection-test.tsx:14      chữ  "Kiểm tra kết nối" viết lại tại chỗ, trong khi `ai-copy.ts:5` đã có
                                        `AI_FEATURE_LABELS.connectionTest` cùng chữ. Người dùng không thấy khác, nhưng sửa chỗ này sẽ quên chỗ kia.
```

## Đúng, nhưng không thuộc task này

- `ai-job-row-actions.tsx` tự khai báo chữ trong `COPY` ngay trong component, trong khi checklist ghi "nhãn đặt trong `*-copy.ts`". Tham chiếu `newsletter-row-actions.tsx` cũng viết chữ ngay trong component, nên đây không phải lệch. Riêng "Đã hủy lần chạy AI" đang có ở hai chỗ (`ai-copy.ts:25` và `ai-job-row-actions.tsx:25`).
- Outfits gọi `adminGet` ngay trong page và dùng `PaginationLinks`. Checklist đã ghi nhận chuyện này; trang AI đi theo đa số.

## Checklist

Không có dòng nào cần sửa. Đã đếm lại: nút "Tìm" 4/4, `CollectionPagination` trên các trang có phân trang, cách hiện lý do khoá bằng `span` + `aria-describedby`. Kết quả khớp checklist.

## Chưa kiểm được

- Không render trang, nên chưa xem được: kích thước thật, tràn chữ, bảng ở mobile (`data-label`), khoảng cách giữa hai btnGroup đặt liền nhau trong panel "Kết nối" (Xoá key đã lưu ↔ Kiểm tra kết nối), và cảm giác khi nhãn nút đổi mỗi giây ("AI đang làm… m:ss").
- Tương phản màu: không có màu mới. Mọi class đều đã có trong `admin.module.css` / `admin-list.module.css` (đã tra từng class). Không có stylesheet ngoài dự án.
- Chưa kiểm vị trí gắn `AiRunButton` trên trang vận hành (P6–P8) và trang `/admin/ai-import` (mục (d), P9).
- Hành vi tự làm mới mỗi 5 giây chỉ đọc từ code, chưa chạy thật.

## Chi phí

1 checker. Đã so sánh 3 phần: 1 trang danh sách, 1 nút tại chỗ, 1 khối Cài đặt. Trang danh sách được so với 4 trang cùng họ. Mở khoảng 26 file dự án và chạy khoảng 17 lệnh tìm. Số liệu đếm tay nên chỉ gần đúng.
