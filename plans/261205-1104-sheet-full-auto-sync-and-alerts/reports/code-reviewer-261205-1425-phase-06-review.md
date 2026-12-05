# Review P6 — API admin: cảnh báo, báo cáo ngày, lượt chạy

Worktree `D:/MyProject/affliate-sheet-sync` (nhánh `feat/sheet-auto-sync`, HEAD `3ee7473`), thay đổi chưa commit. Ngày 2026-12-05.

## Kết quả

- Điểm: **8.5/10** sau khi sửa (trước khi sửa khoảng 7/10).
- Không có lỗi critical. Có 4 lỗi major và 3 lỗi minor, đã sửa hết trong worktree.
- Kiểm chứng: build shared OK; `pnpm -r typecheck` OK (6/6 project); test shared 350/350, web 1078/1078, api 724/724 (`sheet-import-mapping-guards.test.ts` dính flake Windows `3221226505` khi chạy cả bộ, chạy riêng thì 6/6 pass); eslint trên các file đã đụng: 0 lỗi.
- Đã chạy `explain` trên Mongo test: list cảnh báo và list lượt chạy giờ đều là `IXSCAN`, không còn `SORT` trong bộ nhớ.

## Đạt yêu cầu (đã kiểm)

- Auth: 3 router mount trong `admin` sau `requireAdmin` (`apps/api/src/create-app.ts:66-68`). Test 401 phủ mọi route. POST đi qua `createOriginCheck` toàn cục, giống các POST admin khác. Mọi response có `Cache-Control: no-store`.
- `q`: tách token rồi escape regex (`searchTextFilter`), test có `(.*`, `[`, `\`, `a|b`. Chuỗi `.*` không trả về gì.
- Phân trang: `size` bị kẹp theo `ADMIN_PAGE_SIZE_MAX`, `page` tối đa `MAX_LIST_PAGE`.
- Không có N+1: link cảnh báo tra theo lô, mỗi loại bản ghi một query, có index (`code` unique, `number`/`sheetSource.key` partial unique).
- Không lộ dữ liệu: details của cảnh báo link không chứa URL; `run.error` chỉ lấy message của AppError; issue/statusValues có nội dung ô Sheet nhưng chỉ admin thấy, và cần để sửa dữ liệu.
- 409: chưa cấu hình Sheet, lease đang bận, server đang dừng.
- Chạy tay được `trackWork` theo dõi lúc tắt server; `guardedRenew` ném lỗi khi server dừng, nên lượt chạy bị ghi `failed`.
- Mọi file < 200 dòng (dài nhất là test alerts, 189 dòng). Comment mới bằng tiếng Anh và ít.
- Hệ số stale `STALE_INTERVALS = 3` là hằng số có tên, được phép.

## Major (đã sửa)

1. **`POST automation/daily-runs` không trả `runId`** (`admin-automation-routes.ts:26-29`, `automation-manual-run-service.ts:23-40` bản cũ). Làm theo quyết định của chủ repo:
   - Thêm `onStarted` vào `DailyJobDeps` và gọi ngay sau khi tạo bản ghi run (`daily-job-service.ts:29,62`).
   - Gom logic lease + chạy nền + chờ run id vào `startLeasedRun` (`sheet-manual-sync.ts:14`); sync tay và daily tay dùng chung.
   - Route trả `202 { runId }`, trả 409 khi bận. Type dùng chung: `StartedRunResponse`.
   - Test: 202 + runId, lần gọi thứ 2 bị 409, run có `trigger: 'manual'`, lease được nhả.
2. **`staleSync` báo sai** (`automation-status-service.ts:40,44` bản cũ):
   - Chỉ coi `status: 'ok'` là tốt. Nhưng `partial` = chỉ bỏ qua vài dòng lỗi (`sheet-sync-run-service.ts:127`). Sheet chỉ cần 1 dòng lỗi là dải đỏ "dữ liệu cũ" hiện mãi.
   - Ngược lại, nếu sync chưa thành công lần nào thì `lastGood === null`, nên không bao giờ báo stale.
   - Sửa: tính `ok|partial` là tốt. Chưa có lượt tốt nào mà lượt `apply` đầu tiên đã quá 3 × chu kỳ thì báo stale. Có test.
3. **Sort không theo index** → phải SORT trong bộ nhớ:
   - Alerts sort `{severityRank, lastSeenAt, _id}`, nhưng index thiếu `_id` (`ops-alert-model.ts:61`).
   - List run sort `{startedAt:-1, _id:-1}`: index `{kind, startedAt}` thiếu `_id`, và khi không lọc `kind` thì không có index nào dùng được. Mỗi run chứa tới 500 issue, nên sort trong bộ nhớ nặng.
   - Sửa: alerts index → `{resolvedAt, severityRank, lastSeenAt, _id}`; runs index → `{kind, startedAt:-1, _id:-1}`, thêm `{startedAt:-1, _id:-1}` (`sheet-sync-run-model.ts:51-52`). Đã kiểm bằng explain.
4. **Link cảnh báo bị thiếu hoặc sai** (`ops-alert-mapper.ts`):
   - Key dòng tab `outfitProduct` có dạng `#N/<mã SP>`. Regex `^#(\d+)$` không khớp, nên không có link.
   - Outfit tra theo `number`, không theo `sheetSource.key`. Admin đổi số outfit là link trỏ sang outfit khác.
   - Subject theo `_id` không kiểm còn tồn tại hay không, nên ra link 404. Thêm nữa, `isObjectId` (`Types.ObjectId.isValid`) chấp nhận mọi chuỗi 12 ký tự.
   - Sửa: regex `^#(\d+)(?:\/|$)`; ưu tiên outfit có `sheet:outfit:N`, rồi mới tới `number`; `_id` của outfit/collection được kiểm trong cùng query lô. Dùng `sheetKeyOf`/`collectionKeyOf` thay cho prefix viết cứng. Có test.
   - Đường dẫn đã đối chiếu với route thật: `apps/web/src/app/admin/(protected)/{products,outfits,collections}/[id]/page.tsx` và `ADMIN_PATHS.*Edit` (`apps/web/src/lib/admin-paths.ts:7,14,19`). Trang sửa SP nhận `_id` (`getProduct` → `findById`). `/admin/<loại>/<_id>` là đúng, không cần đổi.

## Minor (đã sửa)

5. Type response chưa có trong shared nên P8 không dùng lại được: `AdminAlertListResponse` khai cục bộ ở API, list run không có type, `syncRunDetailQuerySchema` nằm ở API. Đã chuyển sang shared: `AdminAlertListResponse`, `SyncRunListResponse`, `StartedRunResponse`, `syncRunDetailQuerySchema`/`SyncRunDetailQuery`.
6. `toRunDto(run, withIssues)` có tham số `withIssues` luôn là `false` → đã bỏ.
7. Nếu job kết thúc mà chưa gọi `onStarted`, promise chạy tay sẽ treo mãi → `startLeasedRun` reject ở `finally` (no-op khi đã announce), API trả 500 thay vì treo.

## Ghi nhận, chưa sửa

- `countOpenAlerts` bị lặp ở `daily-job-service.ts:44` và `ops-alert-query-service.ts`. DRY nhỏ.
- `failStaleSyncRuns` lọc theo `{status:'running', startedAt}` mà không có index, nên quét cả collection mỗi tick / mỗi lượt chạy tay (code P2; số bản ghi bị giới hạn bởi thời hạn lưu). Có thể thêm index partial `{startedAt:1}` với điều kiện `status: 'running'`.
- DB nào đã deploy P5 sẽ còn 2 index cũ thừa (`resolvedAt_1_severityRank_1_lastSeenAt_-1`, `kind_1_startedAt_-1`). Không gây lỗi nhưng thừa; xoá tay khi rollout (P9).
- Nếu chạy tay daily trước giờ báo cáo thì báo cáo hôm nay được tạo luôn, lượt tự động tới giờ sẽ bỏ qua (`daily-schedule.ts:27`). Đúng thiết kế, nhưng P8 nên ghi rõ trên nút.
- Body của `POST daily-runs` bị bỏ qua, không validate. Không hại gì: route không nhận tham số nào.
- Schema query để `z.object` (không strict) là có chủ ý: P8 sẽ chuyển tiếp `view=` và các param khác; dùng strict sẽ trả 400.

## Đối chiếu với P8 (các field P8 cần)

| Cần | Có |
|---|---|
| Dải trạng thái: lần cuối, trạng thái, lượt tới, tắt tự động, stale, đang chạy | `lastSync.startedAt/status`, `nextSyncAt`, `autoSyncEnabled`, `staleSync`, `running`, `dailyReportEnabled` |
| Chip nhóm có số, badge (critical + warning) | `alerts/counts` → `byGroup`, `open` |
| Dòng cảnh báo: mức, mô tả, cách sửa, link đối tượng, lần đầu/cuối | `severity`, `message`, `hint`, `href`, `firstSeenAt`, `lastSeenAt` |
| Tồn kho: outfit chứa SP | `details.outfits[{id, number, title, status}]` |
| Trống → thời điểm kiểm gần nhất | `lastSync`/`lastDaily` của status |
| Báo cáo ngày + ‹ › + sắp xếp | `report`, `prevDate`, `nextDate`, `sort` |
| Lịch sử + chi tiết run lọc tab/mức | `sync-runs` (tabs, startedAt, finishedAt, issueCount), `sync-runs/:id?tab&severity` |
| Banner sửa outfit/BST | `sheetKey` có trong `AdminOutfitDto` và collection DTO |
| Preview statusValues ở Settings | `lastSync.statusValues` (gồm cả lượt chạy thử) |

## Câu hỏi còn mở

1. P8 muốn "dòng Sheet → mở Sheet": DTO cảnh báo có `tab` + `row` nhưng không có link Sheet hay `gid` của tab. P8 lấy `spreadsheetId` từ settings Google Sheet thì chỉ mở được cả file, không nhảy đúng tab/dòng. Có cần lưu `gid` mỗi tab không?
2. P5 đã deploy lên server thật chưa? Nếu rồi, P9 cần bước xoá 2 index cũ.

## Bổ sung sau khi chốt (2026-12-05)

Chủ repo đã chốt 2 câu hỏi mở ở trên và giao thêm 3 việc; đã làm cả 5:

1. **Link mở tab/dòng trong Sheet**:
   - `readTabIds()` trong `google-sheets-client.ts`: 1 request metadata cho mỗi lượt chạy, API key gửi trong header. Hàm phụ `tabTitleOfRange`.
   - `sheet-sync/sheet-tab-links.ts` gồm `captureSheetTabLinks` (lỗi thì chỉ ghi log, lượt chạy vẫn tiếp tục) và `loadSheetLinks` (chỉ trả link khi run được đọc từ đúng Sheet đang cấu hình).
   - Run lưu `sheetLinks: { spreadsheetId, tabs: [{ tab, gid }] }`.
   - `AutomationStatusDto.sheetLinks` và `AdminAlertDto.sheetRowHref` (`…/edit#gid=<gid>&range=A<row>`).
   - Shared thêm `sheetEditUrl` và `sheetTabHref`.
   - Fake Google trong test trả tab id. Test mới: `google-sheets-tab-ids.test.ts`, test link trong `admin-automation-routes` và `admin-alerts-routes`.
2. **`countOpenAlerts` chỉ còn một bản**: job ngày dùng lại `.open`.
3. **Index partial cho `failStaleSyncRuns`**: `{ startedAt: 1 }` với điều kiện `status: 'running'`. `SheetSyncRunModel.createIndexes()` đã thêm vào `ensureContentIndexes`.
4. **P9**: thêm bước (a0) xoá 2 index thừa; chạy lại không đổi kết quả, bỏ qua lỗi `IndexNotFound`.
5. **P8**: ghi chú chữ trên nút chạy tay báo cáo ngày, và link "Mở dòng trong Sheet".

Tách phần test báo cáo ngày sang `admin-daily-reports-routes.test.ts` để file test cảnh báo dưới 200 dòng.

Kiểm chứng:
- `pnpm -r typecheck`: OK.
- Test: shared 350/350, web 1078/1078, api 728/729 khi chạy cả bộ. File còn lại (`import-operation-retry.test.ts`) dính flake Windows `3221226505`, chạy riêng thì 7/7 pass.
- Sau khi tách file, chạy lại 2 file test cảnh báo/báo cáo ngày: 13/13 pass.
