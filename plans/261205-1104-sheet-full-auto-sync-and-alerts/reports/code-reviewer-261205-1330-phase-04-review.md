# Review Phase 4 — đồng bộ bộ sưu tập (worktree `feat/sheet-auto-sync`, HEAD 31cbe0b, chưa commit)

Điểm: **8.5/10** sau khi sửa (trước khi sửa: 7/10). Status: DONE_WITH_CONCERNS.

## Phạm vi

- Mới: `apps/api/src/services/sheet-sync/{sheet-collection-rows,sheet-collection-rules,sheet-collection-plan,sheet-collection-write,sheet-collection-apply,sheet-sync-collection-step}.ts`; test `apps/api/test/sheet-collection-{rules,sync}.test.ts`.
- Sửa: `sheet-aliases.ts`, `sheet-outfit-load.ts` (nhãn cột), `sheet-sync-steps.ts` (đăng ký), `search-text-write-paths.test.ts`, file phase-04.
- Không đụng `apps/web/**`, `settings-automation-*` (thuộc Phase 7).
- Kiểm chứng: `pnpm -r typecheck` OK (5/5 project). `npx vitest run` (apps/api) 73/74 file pass, 1 file rớt do worker 3221226505 (flake đã biết; lần 1 `auth-cookie-flags.test.ts`, lần 2 `sheet-sync-settings.test.ts`) → chạy riêng: 2/2 và 17/17 pass. 3 file P4: 34/34 pass.

## Đã sửa trong worktree

| # | Mức | Lỗi | Sửa |
|---|---|---|---|
| F1 | Major (quyết định của chủ repo) | "≥1 outfit đã đăng" chỉ đếm outfit do sync sở hữu (`owned`) → BST có outfit đã đăng gắn tay/desktop vẫn bị giữ nháp (hoặc bị gỡ đăng), dù trang public hiện các outfit đó. | `sheet-sync-collection-step.ts` thêm `loadPublishedMembers` (1 query `status:'published', collectionIds:{$in}` — có index `collectionIds_1_status_1…`); `sheet-collection-plan.ts` nhận `publishedMemberIds`, đếm hợp (đang gắn − sắp gỡ) ∪ thành viên Sheet đã đăng. Bỏ tham số `owned`. Test "counts a published outfit attached by hand". |
| F2 | Major | `memberDelta` tính chỗ trống từ snapshot đầu lượt cho từng BST riêng → outfit còn 1 chỗ mà Sheet liệt kê ở 2 BST thì cả 2 BST lên kế hoạch thêm; BST sau bị `addOutfitsToCollection` từ chối **cả lô** (all-or-nothing) nhưng plan đã đếm outfit đó là "đã đăng" → BST mới có thể **được đăng mà trang rỗng** trong 1 lượt, lượt sau lại bị gỡ (ăn chốt gỡ đăng). | `sheet-collection-rules.ts` `memberDelta(…, pendingAdds)` đếm cộng dồn số lần thêm đã lên kế hoạch trong lượt; bước truyền chung một `Map`. Test unit + test "never plans an outfit past its collection limit across collections". |
| F3 | Major | Cảnh báo "Link trang đổi" chỉ phát ở **đúng lượt** path đổi (so `sheetSource.pagePath` cũ) — lượt sau `reconcileAlerts` tự đóng cảnh báo sau ~30 phút. Slug bị thêm hậu tố lúc tạo (spec: "Hậu tố + issue I") không có issue nào. | `slugMismatch(row, slug)` (`sheet-collection-plan.ts`) cảnh báo mỗi lượt còn lệch giữa đoạn cuối "Link trang" và slug thật; dùng cả lúc tạo (`sheet-collection-apply.ts`, sau khi chọn slug). Test cập nhật ("stays while the mismatch does", "adds a suffix…, and says so"). |
| F4 | Minor | Ảnh bìa chọn từ mọi outfit Sheet liệt kê, kể cả outfit không gắn được (đầy giới hạn) → bìa là ảnh của outfit không có trong BST. | `pickCover(delta.members)` thay cho `pickCover(listed)`. |
| F5 | Minor | Mất lease (`RunAbortedError` từ `env.renew`) giữa vòng lặp → BST đã ghi đăng/gỡ đăng trước đó không được revalidate (lượt sau "unchanged" nên cũng không revalidate) → cache web cũ. Ghi có điều kiện bị xung đột sau khi đã ghi thành viên → trang đã đăng không được revalidate. | `sheet-collection-apply.ts` bọc vòng lặp bằng `try/finally` revalidate; nhánh conflict đẩy slug nếu BST đang đăng. Test "still revalidates a published page when a lost lease stops the run midway". |

## Đối chiếu các lỗi đã gặp ở Phase 3

| Loại lỗi P3 | P4 |
|---|---|
| Tài liệu "nửa sở hữu" (sheetSource không có key) | OK — `touchSeen` lọc `'sheetSource.key': {$type:'string'}` (`sheet-collection-write.ts:113`); tạo mới ghi `sheetSource` trong cùng lệnh insert; update `$set` cả `sheetSource` có key; `loadCollections` chỉ lấy doc có key. |
| Đăng trang rỗng | OK sau F1/F2: cần chữ đăng + bìa + ≥1 outfit đã đăng; `PUBLISHED_COLLECTION_FILTER` cũng đòi `coverImage.key`, và bìa không bao giờ bị xoá (`resolveCover` giữ bìa hiện có). Còn lại: race hiếm, xem M2. |
| Mất lease | OK — `renew` trước mỗi BST, lỗi lan lên run service (đã xử lý ở P3 F3); thêm F5. |
| Ô mã đọc không được → gỡ đăng | OK — `missingMayUnpublish = unreadableRows === 0`; tab thành viên có dòng hỏng mã → không gỡ thành viên nào (`canRemoveMembers`). |
| Gỡ đăng hàng loạt | OK — cả cột Trạng thái trống = lỗi tab; tab không có dòng hợp lệ → không xét dòng biến mất; chốt dùng chung `env.unpublishBudget`, all-or-nothing gồm cả "đổi nháp" lẫn "dòng biến mất". |
| Ghi không qua schema | OK — plan chạy `collectionInputSchema` cho mọi trạng thái (`sheet-collection-plan.ts:131`); slug hậu tố kiểm `collectionSlugSchema`; fallback `base.slice(0,70)-<base36>` ≤ 80 ký tự. |
| Bump `updatedAt` khi không đổi | OK — `planDiffers` → `touchSeen` `timestamps:false`; thành viên qua `collection-membership-service` (`timestamps:false`, outfit feed không nhảy — có test). |

Đã kiểm thêm, ổn: slug `under30ss.vn/mua-dong` → `mua-dong` (bỏ scheme/host/query, lấy đoạn cuối, chữ thường; có dấu → rơi về `slugifyVietnamese(tên)` → `collection-<mã>`); giữ slug cũ khi path đổi; bìa chỉ thay khi `coverImage.key === sheetSource.cover.imageKey`; gỡ thành viên chỉ trong `sheetSource.memberOutfitIds`; `MAX_COLLECTIONS_PER_OUTFIT` (check trước + `assertRoomForCollection`); `searchText` ghi cùng lệnh; revalidate `collectionRevalidation` (gồm tag collections/home/settings) chia khối 20; alias header khớp chính xác sau chuẩn hoá; nhãn cột cho `assertReadable`; `dependsOn: ['outfit']`; comment tiếng Anh, ít; file nguồn < 200 dòng (lớn nhất 156); hằng số chỉ là tham số kỹ thuật (`SLUG_ATTEMPTS`, `REVALIDATE_CHUNK`, `MAX_LISTED`), không có giá trị nghiệp vụ fix cứng.

## Vòng 2 — xử lý các mục còn lại (theo quyết định đã chốt)

| Mục | Xử lý | Test |
|---|---|---|
| M1 | `sheet-collection-plan.ts`: `memberOutfitIds` chỉ ghi outfit có trong danh sách cũ hoặc vừa được sync thêm; outfit gắn tay trước đó không bị ghi nên không bị gỡ. | "keeps an outfit attached by hand before the Sheet listed it…" |
| M2 | `sheet-collection-apply.ts` `recheckAfterFailedAdd`: thêm thất bại + đích `published` (không bị chốt giữ) → `hasPublishedMember`; không có → nháp + issue W (BST mới: `demoteToDraft`). | "stays a draft when the only published outfit cannot be added at write time" (dùng `renew` làm đầy #14 sau khi lập kế hoạch). |
| Slug | `wantedSlug` = `slugifyVietnamese(pathSlug(...))`, dùng cho cả slug lúc tạo lẫn so lệch; vẫn mức W khi lệch thật. | unit + "a Link trang differing only in case or accents…" |
| m1 | `planDiffers` bỏ `pagePath` và `missingSince`; `touchSeen` thành `bulkWrite` ghi `lastSeenAt` + `pagePath`, `timestamps:false`. | cùng test trên: `unchanged: 1`, `updatedAt` giữ nguyên, `pagePath` mới được lưu. |
| m2 | Chọn đếm **mọi** dòng tab `4.` có mã collection đọc được (`rowsPerCode`) — khớp công thức đếm trong Sheet nên ít nhiễu nhất. | unit "counts every row of a collection…" |
| m3 | Giữ nguyên. | — |
| m4 | `test/sheet-sync-run-all-tabs.test.ts`: `runSheetSync` đọc đủ 5 tab từ fixture qua fake Google API + fake mạng ảnh; lượt 2 outfit #14 về nháp ăn hết chốt 1 → C01 không bị gỡ, issue `sheet-unpublish-blocked` tab collection. Helper `createOutfitKit` thêm getter `io`. | có |
| m5 | `sheet-outfit-apply.ts`: vòng ghi + `touchSeen`/`pruneFailures`/`settleMissing` bọc `try/finally` revalidate. Đính chính: ở bước outfit `renew` chỉ chạy trong hàng tải ảnh (trước mọi lệnh ghi), nên rủi ro thật là lệnh ghi sau bị lỗi DB, không phải mất lease. | `test/sheet-outfit-apply-revalidate.test.ts` (mock `touchSeen` ném lỗi). |

Kiểm chứng vòng 2: `pnpm -r typecheck` OK; `npx vitest run` 75/76 file, 1 file rớt do worker 3221226505 (`products-catalogue.test.ts`) → chạy riêng 14/14 pass. 5 file liên quan: 41/41 pass.

## Còn lại
- m3 (giữ nguyên theo quyết định).
- Hạ nháp ở M2 không đi qua chốt gỡ đăng (chỉ xảy ra khi race, một BST).
