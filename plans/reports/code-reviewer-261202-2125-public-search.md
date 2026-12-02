# Code review: public outfit search (phase 01-03, working tree chưa commit)

Phạm vi: shared `search-text.ts` + contract, API (model, 6 chỗ ghi, filter, backfill, `server.ts`), web (`/search`, header, form dùng chung, `/collections`). Bash trả output rỗng trong phiên này nên không xem được `git diff`; đã đọc trực tiếp từng file hiện tại. Không chạy test (đã xanh theo report).

## Đã kiểm, không có lỗi

- Chỗ ghi: grep mọi `OutfitModel|CollectionModel.(create|insertMany|updateOne|updateMany|findOneAndUpdate|findByIdAndUpdate|bulkWrite|replaceOne)`, `.save()`, `new Model(` trong `apps/api/src`. Chỉ 6 chỗ ghi đụng title/seoDescription/items/name/slug, và cả 6 đều `$set searchText` (`outfit-service.ts:128,139,185`, `mapping-outfit-write.ts:17`, `collection-service.ts:93,111`). Các chỗ còn lại (featured, ops `outfit-ops-service.ts:72`, membership, `moveCollection`, lan giá `product-propagation-service.ts:51`) không đụng trường tìm. `writeOutfitItemsIfUnchanged` lấy title từ bản đọc server (`mapping-sheet-import-service.ts:86`) và ghim `updatedAt`, nên nhất quán.
- Backfill: filter ghim `searchText` cũ (`search-text-backfill-service.ts:31`), nên lần sửa đồng thời của admin không bị đè. `timestamps: false` giữ `updatedAt` (có test). Lần chạy thứ hai ghi 0 bản. Không await, lỗi chỉ log, nên API không sập. Chạy nhiều replica cùng lúc vẫn an toàn.
- Bảo mật: mọi từ đều qua `escapeRegex`, regex tuyến tính, giới hạn 100 ký tự / 8 từ, zod trả 400. Mapper chọn từng trường (`toOutfit`, `toAdminListItem`, `toAdminCollectionDto`, `toPublicOutfitCard`, `toPublicCollectionCard`), nên `searchText`, `productCode`, `variant`, `ops` không lộ. Builder dùng `isPublicOutfitItem`, nên món hidden hoặc không neo không vào index.
- Web: trang render server-side, không fetch phía client. `redirect()` nằm ngoài try/catch (`search/page.tsx:28-33`). Trang có `noindex, follow`, không canonical. Link phân trang giữ `q`. Vượt trang thì `notFound()`. Kết quả outfit dùng `revalidate: 0`. `/collections` giữ hành vi cũ, test chỉ sửa ở `site-header.test.tsx`. File mới/sửa đều dưới 200 dòng (`outfit-service.ts` 191 dòng). Comment ít, viết tiếng Anh.

## Critical / High

Không có.

## Medium

1. **Nhảy theo số dùng dữ liệu cache cũ, tối đa `PUBLIC_REVALIDATE_SECONDS`**: `search/page.tsx:31-32` → `getOutfitByNumber` (`public-data-loaders.ts:44-46`, `safetyRevalidate`, không tag).
   - Next 16 xét entry fetch cũ hay mới theo `softTags` của route đang render (`node_modules/next/dist/server/lib/patch-fetch.js:760-766`). `revalidatePath('/15')` chỉ làm hết hạn tag ngầm `/15`, nên `/search` vẫn đọc entry 200 cũ dùng chung URL đó.
   - Tình huống lỗi: số #15 chuyển từ outfit A sang outfit B (hoặc A bị gỡ đăng). Trong 300 giây sau đó, khách gõ `15` được chuyển tới `/look/<slug-A>`, tức là gặp 404 hoặc thấy nhầm outfit A.
   - Phản hồi 404 không bị cache (`patch-fetch.js:703`, chỉ cache 200), nên số mới gán thì chạy đúng ngay.
   - Sửa: dùng một loader riêng cho trang search, gọi `apiGet(apiUrl.publicOutfitByNumber(n), { revalidate: 0 })`.
2. **Bộ sưu tập ở trang search tạo một entry cache cho mỗi từ khoá**: `search/page.tsx:64` → `getPublicCollectionPage(1, size, q)`, dùng `cacheOptions()` (`public-collection-loaders.ts:13,19-20`, 300 giây + tag).
   - Header gửi mọi lượt tìm vào đây, nên mỗi `q` khác nhau tạo một entry trong Data Cache. Bot gửi `q` ngẫu nhiên thì cache phình ra.
   - Phỏng đoán, chưa kiểm chứng: cache handler mặc định ghi xuống đĩa và không giới hạn dung lượng.
   - Phụ: kết quả rỗng lấy trong lúc backfill chưa xong (ngay sau deploy) bị cache tới 300 giây.
   - Lý do đã nêu cho việc không cache outfit cũng áp dụng ở đây. Sửa: thêm tham số `revalidate: 0` khi có `q` (cả cho `/collections?q`).

## Low

3. **Dấu câu trong từ khoá làm mất kết quả**: `search-text.ts:10-15` giữ dấu câu trong token.
   - Ví dụ: `áo, quần` thành token `ao,`, regex `(?:^|[^a-z0-9])ao,` không khớp `ao so mi ...`, nên trả 0 kết quả. Tương tự với `sơ mi.` hay `áo-sơ-mi`.
   - Gợi ý: tách token của truy vấn theo `[^a-z0-9]+` và vẫn giữ `escapeRegex`. Ca test `[moi]` sẽ phải đổi kỳ vọng.
4. **Chữ "bộ sưu tập" bị fix cứng, lệch với setting `collectionsLabel`**: `search-copy.ts:2,14-15`, trong khi h2 dùng setting (`search/page.tsx:87`).
   - Ví dụ: admin đổi nhãn thành "Lookbook" thì h2 ghi "Lookbook" nhưng dòng tóm tắt, nút "Xem tất cả" và placeholder header vẫn ghi "bộ sưu tập".
   - Sửa: truyền `collectionsLabel` vào `summary` / `seeAllCollections`. Placeholder header là lựa chọn copy, có thể giữ nguyên.
5. **Số liệu `updated` của backfill đếm số lệnh gửi đi, không phải số bản thật sự sửa**: `search-text-backfill-service.ts:48,54`. Khi có ghi đồng thời, log báo cao hơn thực tế. Sửa: cộng `result.modifiedCount`.
6. **Alias thừa**: `MAX_COLLECTION_SEARCH_LENGTH` (`collection-contract.ts:32-33`) không còn ai dùng sau phase 03 (YAGNI).
7. **Plan chưa cập nhật**: bảng trạng thái trong `plan.md` vẫn ghi phase 01-03 là `pending`. Quy tắc giữ `searchText` khi ghi chưa có trong `docs/code-standards.md` (thuộc phase 04).

## Điểm: 8.5/10

Không có lỗi nghiêm trọng. Hai mục Medium đều là chuyện cache phía web, sửa nhỏ, nên sửa trước khi deploy.

## Câu hỏi mở

- Header 360px chưa kiểm bằng trình duyệt thật (phase 04 e2e).
- Server dùng cache handler nào (mặc định hay tuỳ chỉnh)? Câu trả lời quyết định mức độ nghiêm trọng của mục 2.
