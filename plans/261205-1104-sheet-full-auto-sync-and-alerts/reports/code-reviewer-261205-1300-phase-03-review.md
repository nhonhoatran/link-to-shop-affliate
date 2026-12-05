# Review Phase 3 — đồng bộ outfit + món (worktree `feat/sheet-auto-sync`, HEAD d83e8f6, chưa commit)

Điểm: **8/10** sau khi sửa (trước khi sửa: 6.5/10). Status: DONE_WITH_CONCERNS.

## Phạm vi

- Mới: `apps/api/src/services/sheet-sync/{sheet-drive-link,sheet-image-sources,sheet-outfit-apply,sheet-outfit-issues,sheet-outfit-item-rows,sheet-outfit-items,sheet-outfit-load,sheet-outfit-plan,sheet-outfit-rows,sheet-outfit-rules,sheet-outfit-write,sheet-sync-outfit-step}.ts` + 5 file test.
- Sửa: `sheet-aliases.ts`, `sheet-sync-steps.ts`, `sheet-sync-run-service.ts`, 3 file test P2.
- Kiểm chứng: `pnpm -r typecheck` OK; `pnpm --filter @under30ss/api test` 70/71 file pass, 1 lỗi worker 3221226505 ở `job-lease.test.ts` (flake đã biết) → chạy riêng 5/5 pass. Sau khi sửa: 8 file bị đụng 65/65 pass.

## Đã sửa trong worktree

| # | Mức | Lỗi | Sửa |
|---|---|---|---|
| F1 | Critical | Outfit đang đăng, **chưa được sync sở hữu** (đang chờ liên kết) mà bị giữ lại (chốt gỡ đăng hoặc muốn đăng nhưng bị chặn) → `touchSeen` `$set 'sheetSource.lastSeenAt'` tạo `sheetSource` **không có `key`**. Lượt sau `loadOutfits` đưa nó vào `owned` với key `undefined` → không còn liên kết được (tạo mới đụng unique `number` → cảnh báo mãi), **và bị coi là "dòng biến mất" → gỡ đăng**. Đã tái hiện bằng test. | `sheet-outfit-write.ts:91` lọc `'sheetSource.key': {$type:'string'}`; `sheet-outfit-load.ts:39` chỉ coi là sở hữu khi có `key`. Test `sheet-outfit-ownership.test.ts` "held back before adoption". |
| F2 | Major | Spec yêu cầu "chưa có món" chặn đăng, nhưng `outfitUpdateSchema` cho phép 0 món → outfit mới "Đã đăng" mà chưa có dòng món, hoặc mọi ảnh món bị hoãn do hạn mức, **lên web thành trang rỗng**. | `publishBlockers` (`sheet-outfit-rules.ts:10`) thêm luật ≥1 món hiện; `recheckPublish` (`sheet-outfit-plan.ts`) kiểm lại sau khi tải ảnh, gọi trong `sheet-outfit-apply.ts`. Test "never publishes an outfit without a visible item". |
| F3 | Major | `RunAbortedError` (mất lease) ném ra từ `env.renew` **bên trong** bước bị coi là lỗi tab thường: log "Lỗi không xác định", các bước sau vẫn chạy khi đã mất lease, vẫn đối chiếu cảnh báo. | `sheet-sync-run-service.ts` catch của bước: `RunAbortedError` → `aborted = true`, `break`. Test trong `sheet-sync-run-product.test.ts`. |
| F4 | Major | Ảnh mẫu outfit mới lỗi (Drive chưa chia sẻ — rất hay gặp) mà vẫn tải hết ảnh món → mỗi 30 phút tốn hạn mức + lưu file mồ côi lên S3. | `runFetchQueue` (`sheet-image-sources.ts`) dừng các ảnh còn lại của outfit khi ảnh chặn lỗi/hoãn. Test thêm assert `downloads` = 4 (trước là 10). |
| F5 | Major | Một dòng có ô "Mã outfit" đọc không được (bị xoá/gõ sai) → outfit đó bị coi là biến mất → **gỡ đăng** (trong giới hạn chốt). Dòng hỏng không phải dòng bị xoá. | `parseOutfitTab` đếm `unreadableRows`; bước truyền `missingMayUnpublish`; apply không gỡ đăng dòng biến mất khi còn dòng hỏng mã (vẫn cảnh báo, vẫn ghi `missingSince`). Test trong `sheet-unpublish-guard.test.ts`. |
| F6 | Minor | Revalidate dùng `row.number` thay vì số hiện tại của outfit (outfit bị đổi số trong admin). | `sheet-outfit-apply.ts` dùng `existing.number`. |

## Còn lại (chưa sửa — cần chốt hoặc để phase sau)

### Major
1. **Ghi nháp không qua schema** — `sheet-outfit-write.ts:77` ghi `items` khi đích là nháp mà không chạy `outfitUpdateSchema` (chỉ chạy khi muốn đăng). Ví dụ "Biến thể" > 80 ký tự được lưu → form admin sau đó không lưu được. Trang nhập tay có `ruleMessages` (`mapping-sheet-import-service.ts:45`) kiểm cả hai trạng thái → nên gộp với `publishBlockers` (DRY) và chặn ghi + lỗi dòng khi lỗi không phải điểm neo.
2. **Ảnh món lỗi vĩnh viễn ăn hạn mức mỗi lượt** — `sheet-outfit-items.ts:76` lỗi thì thử lại mỗi lượt theo thứ tự Sheet; 20 link CDN chết ở đầu Sheet + hạn mức 20 → outfit phía dưới không bao giờ được tạo. Gợi ý: nhớ URL lỗi (`failedUrl`, thử lại sau N giờ) hoặc ưu tiên ảnh mẫu outfit mới trước.
3. **P4 cần chốt gỡ đăng dùng chung** — spec P4 "đếm cộng dồn với P3", nhưng chốt nằm cục bộ trong `applyOutfitPlans`, `SyncStepOutcome` không trả số đã gỡ. Gợi ý: thêm `unpublishBudget` dùng chung trong `SyncStepEnv`.

### Medium
4. Ô Trạng thái bị xoá trống → outfit đang đăng bị gỡ (theo spec, có chốt). Cả cột trống hết khi site có ≤ `maxUnpublishPerRun` outfit đang đăng → gỡ hết. Gợi ý: mọi dòng trống trạng thái = đọc lỗi (như tab không có dòng hợp lệ).
5. Lan truyền giá sản phẩm (`timestamps:false`) giữa lúc đang tải ảnh bị `$set items` cũ ghi đè (điều kiện `updatedAt` không bắt được); lượt sau tự sửa.
6. `assertReadable` (`sheet-outfit-load.ts:9`) chỉ có nhãn cột outfit/món — P4 cần truyền nhãn cột BST; bước BST cần `dependsOn: ['outfit']`. `mergeIssues`, `loadOutfits([])` (map `owned`) dùng lại được.
7. Lần bật đầu tiên: liên kết outfit có sẵn mà Sheet ghi trạng thái khác chữ đăng → gỡ đăng tối đa `maxUnpublishPerRun` trang thật. Bắt buộc chạy thử trước khi bật (đã ghi trong spec).

### Minor
8. `sheet-outfit-apply.ts:39,130` nhãn `outfitKey(record.number ?? 0)` → "#0" khi outfit bị xoá số; nhiều outfit như vậy trùng fingerprint cảnh báo. Lấy số từ `sheetSource.key`.
9. `sheet-outfit-apply.ts:99` thông báo "thử lại lượt sau" sai khi số đã thuộc outfit khác do sync sở hữu (lỗi vĩnh viễn).
10. `sheet-outfit-rules.ts:37` regex số cuối "Link trang" báo nhầm với slug kết thúc bằng số (`/mua-he-2026`).
11. `sheet-outfit-rows.ts:7` `OUTFIT_TITLE_MAX = 120` lặp lại schema `title.max(120)`.
12. `parseRatio` (có từ trước): "1" không có % = 100%.
13. Admin xoá món do Sheet tạo mà Sheet còn liệt kê → lượt sau tạo lại (đúng thiết kế, nên có gợi ý trên UI).
14. Chạy thử đếm `create` cho outfit mới dù ảnh mẫu sẽ bị hoãn vì hạn mức.

## Đã kiểm, ổn
- Chữ trạng thái: chỉ khớp nguyên giá trị đã chuẩn hoá (`isPublishStatus`); trống/lạ → nháp.
- Đổi tên/thiếu cột Mã outfit/Tên/Trạng thái/Mã SP → ném lỗi, tab bị coi là đọc lỗi (không gỡ gì). Tab outfit không có dòng hợp lệ → không xét dòng biến mất; tab món không có dòng hợp lệ → không xoá món. Mã trùng → bỏ cả nhóm nhưng vẫn coi là còn.
- Chốt gỡ đăng: tất cả hoặc không, cộng cả dòng biến mất, nội dung outfit bị giữ không đổi.
- Quyền sở hữu: `seoDescription`, ops, `featured`(chỉ tắt khi nháp), `collectionIds`, slug, món thêm tay, ảnh thay tay đều giữ (có test).
- Ghi có điều kiện `updatedAt`; không đổi → `timestamps:false`; `searchText` dựng lại kèm `seoDescription`; revalidate đã đăng/vừa gỡ, chia khối 20.
- Ảnh: tuần tự, hạn mức, `renew` trước mỗi lần tải, qua `fetchRemoteImage` (https, ≤3 redirect, chặn IP nội bộ, `uploadMaxMb`); regex Drive neo host + id `[A-Za-z0-9_-]{10,}`; lỗi tải không xoá ảnh cũ.
- Log chỉ có `errorTag`, không nội dung ô/khoá. File < 200 dòng.

## Câu hỏi mở
- F5 có chấp nhận không (dòng hỏng mã chặn mọi gỡ đăng dòng biến mất trong lượt)?
- Gợi ý #4 (cả cột Trạng thái trống = đọc lỗi) có muốn làm không?
