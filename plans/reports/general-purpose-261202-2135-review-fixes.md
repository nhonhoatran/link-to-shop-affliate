# Sửa theo code review: public outfit search

Nguồn: `plans/reports/code-reviewer-261202-2125-public-search.md`. Chưa commit.

## Đã sửa

1. **Nhảy theo số dùng cache cũ (Medium)**: thêm `findOutfitByNumberFresh` (`{ revalidate: 0 }`) trong `apps/web/src/lib/seo/public-data-loaders.ts`. `/search` gọi hàm này. `/[number]` vẫn dùng `getOutfitByNumber` có cache như cũ.
2. **Mỗi từ khoá tạo một entry cache (Medium)**: `getPublicCollectionPage` dùng `{ revalidate: 0 }` khi có `q`, còn khi không có `q` thì giữ cache có tag (`public-collection-loaders.ts`). Áp dụng cho cả `/search` và `/collections?q=`.
3. **Dấu câu trong từ khoá (Low)**: `toSearchTokens` (`packages/shared/src/search-text.ts`) tách từ theo khoảng trắng, dấu câu và dấu nối (`, . ; : ! ? … ' " ( ) - – — _ / \ | ·`). Ký hiệu khác (`[ ]`, `+`, `&`) vẫn nằm trong token và được so khớp nguyên văn sau `escapeRegex`. Token không có chữ hoặc số thì bị bỏ. `searchTextFilter` (`apps/api/src/lib/mongo-query-helpers.ts`) trả về điều kiện không khớp gì (`searchText: { $in: [] }`) khi q có nội dung nhưng không còn token nào, nên `.*` và `!!!` cho 0 kết quả.
   - Không tách theo **mọi** ký tự không phải chữ/số được. Test cũ `collections-public.test.ts:64-68` đòi `[edit]` chỉ khớp `Summer [edit]` và không khớp `Summer edit`. Nếu tách hết thì `[edit]` thành `edit` và khớp cả hai. Vì vậy em chọn tách theo nhóm dấu câu/dấu nối. Test cũ giữ nguyên và vẫn xanh.
4. **Chữ "bộ sưu tập" bị fix cứng (Low)**: `SEARCH_COPY.summary` và `seeAllCollections` nhận `collectionsLabel` (setting, mặc định `DEFAULT_COLLECTIONS_LABEL`) và viết thường vì nằm giữa câu. Với nhãn mặc định, chữ hiển thị không đổi. Placeholder của header giữ nguyên theo gợi ý của review.
5. **Đếm số bản backfill (Low)**: cộng `modifiedCount` của `bulkWrite` thay cho số lệnh gửi đi.
6. **Alias thừa**: đã xoá `MAX_COLLECTION_SEARCH_LENGTH`. Grep cả repo (apps/api, web, desktop; packages; e2e) không thấy code nào import, chỉ còn nhắc trong `plans/`.
7. **Plan**: phase 01-03 đổi sang `completed`, frontmatter đổi sang `in-progress`, sơ đồ luồng cập nhật tên loader.

## Test thêm/sửa

- shared `search-text.test.ts`: tách theo dấu câu, giữ ký hiệu, bỏ token không có chữ/số.
- api `public-outfit-search.test.ts`: `áo, quần`, `sơ mi.`, `áo-sơ-mi`, `(quần tây)`, `áo/quần` đều ra kết quả. `!!!`, `.*`, `- , .`, `[]` cho 0 kết quả.
- api `search-text-backfill.test.ts`: giả lập admin sửa đồng thời. Kết quả: `updated` = 1, giá trị admin vừa sửa được giữ.
- web `public-data-loaders.test.ts`: `/[number]` vẫn cache 300 giây; tra số cho search dùng `revalidate: 0`, gặp 404 thì trả null.
- web `public-collection-loaders.test.ts`: có q thì `revalidate: 0`; q rỗng thì giữ cache có tag.
- web `search-page.test.tsx`: mock `findOutfitByNumberFresh`; thêm ca nhãn "Lookbook" xuất hiện ở dòng tóm tắt và nút xem tất cả.

## Kiểm chứng

- shared test: 15 file, 276 test pass. Build shared exit 0.
- api test (`pnpm --filter`): 2 lần đều 58/59 file pass. Mỗi lần có một worker crash (exit 3221226505), lần lượt ở `auth-device-cookie` và `import-limits`. Chạy riêng 2 file đó cùng 3 file liên quan đến search: 5/5 pass. Chạy cả suite với `--maxWorkers=2`: 59/59 file, 501 test pass.
- web vitest: 141 file, 1025 test pass.
- `pnpm typecheck` exit 0. eslint exit 0.

## Câu hỏi mở

- Danh sách dấu tách từ là quy tắc kỹ thuật cố định trong code, không phải setting.
