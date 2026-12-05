# Review phase 1 — contract, model, settings API (sheet auto-sync & alerts)

Worktree `D:/MyProject/affliate-sheet-sync`, nhánh `feat/sheet-auto-sync`, thay đổi chưa commit. Ngày 2026-12-05.

## Kết quả kiểm chứng

| Lệnh | Kết quả |
|---|---|
| `pnpm --filter @under30ss/shared build` + `test` | 21 file / 331 test xanh |
| `pnpm -r typecheck` | xanh (5 project) |
| `pnpm --filter @under30ss/api test` | 60/60 file, 519/519 test xanh (lần chạy cuối, sau khi sửa). Một số lần giữa chừng có "Worker exited unexpectedly 3221226505" ở file khác nhau (`auth-rate-limit`, `import-operation-retry`...) — tái hiện được cả khi **bỏ** thay đổi của review → flake Windows đã biết, không do diff này |
| `pnpm --filter @under30ss/web test` | 142/142 file, 1031 test xanh (lần 1 rớt do worker timeout, chạy lại xanh) |
| Lint | repo không có script `lint` |

## Điểm: 8/10

Merge settings đúng, so chữ trạng thái đúng, index partial đúng, không lộ `sheetSource` ra public, admin-only, file < 200 dòng, comment tiếng Anh ít. Trừ điểm vì vài chỗ contract/model chưa đủ cho P5/P6/P8 (đã "đóng băng" sau P1) và rủi ro conflict với plan AI.

## Đã xác nhận đúng

- PUT không có `sheetSync` → giữ nguyên (`settings-service.ts:91-94` tách `sheetSync` khỏi vòng clear-if-absent; test `sheet-sync-settings.test.ts:50-55`).
- PUT có `sheetSync` → thay cả object, trường thiếu về mặc định (có test, nhất quán với kiểu form gửi đủ).
- Giá trị hỏng trong DB → mặc định theo từng trường, không ném (`sheet-sync-settings-schema.ts:69-77`; chỉ duyệt key trong `FIELDS` nên không dính prototype pollution; mảng/null/chuỗi → mặc định).
- 400 với key `sheetSync.<field>` (test `:63-74`).
- `isPublishStatus` so **toàn chuỗi** sau fold dấu + lowercase + gộp khoảng trắng → "Chưa đăng", "Chưa làm HTML, chưa đăng", "Đã làm HTML, chưa đăng" đều không khớp "Đã đăng"; chuỗi rỗng không khớp.
- Index unique partial `{'sheetSource.key':1}` với `$type:'string'` trên outfit + collection; test E11000 + bản ghi không có key không bị chặn.
- Public outfit/BST đi qua `toPublicOutfitDto` / mapper public chọn từng trường → không lộ `sheetSource`, `sheetKey`, URL Drive (test `:123-148` phủ 5 endpoint public). `getPublicSettings` không trả `sheetSync`/`googleSheet`.
- Admin-only: chỉ đi qua `/api/admin/settings`, `/api/admin/outfits|collections` có sẵn middleware.
- Mọi ngưỡng nghiệp vụ là setting có mặc định; hằng số còn lại là trần kỹ thuật (`MAX_SYNC_RUN_ISSUES` = 500 theo spec, `q` max 100).

## Critical

Không có.

## Major

1. **Sắp xếp cảnh báo theo mức không chạy được bằng index đã khai** — `ops-alert-model.ts:55`. `severity` là chuỗi; sort tăng dần cho `critical, info, warning` (info trước warning), trái yêu cầu P6 "critical trước". Đề xuất chốt ngay ở P1: thêm `severityRank: number` (0/1/2, writer P2 ghi cùng lúc với `severity`) + index `{resolvedAt:1, severityRank:1, lastSeenAt:-1}`; hoặc ghi rõ trong P6 là dùng aggregate `$addFields: {$indexOfArray: [ALERT_SEVERITIES, '$severity']}` (chấp nhận không dùng index, số cảnh báo ít).
2. **Tìm `q` bỏ dấu cho cảnh báo không có trường để query** — `ops-alert-model.ts:13-28`. P6 yêu cầu `q` khớp `subject.key/label` "bỏ dấu"; regex Mongo không fold dấu được. Đề xuất thêm `searchText` (fold `key + label`, `select: false`) vào `OpsAlertDoc`, writer P2 ghi — giống `buildOutfitSearchText`.
3. **Từ khoá tồn ảo mặc định `ảo` + so "bỏ dấu" sẽ khớp nhầm** — `sheet-sync-settings-schema.ts:55`, spec P5 req 2. `foldVietnamese('ảo') = 'ao'` là chuỗi con của "áo", "bao", "cao", "giao", "sao"... → ghi chú như "Áo hết size" bị coi tồn ảo → tắt cảnh báo hết hàng. Đề xuất: mặc định `['số ảo']` và/hoặc so **giữ dấu** (NFC + lowercase) theo ranh giới từ; nên đặt helper dùng chung ở shared cạnh `sheet-status-words.ts` để P5 không tự chế.
4. **Vi phạm thứ tự trong `file-ownership-matrix.md`**: P1 sửa `settings-model.ts`, `settings-service.ts` khi P2 plan AI vẫn **chưa commit** (nằm dở ở `D:/MyProject/affliate`). Hai bên sửa cùng dòng (`getAdminSettings` nhánh `!stored`, destructure trong `updateSettings`, field Mixed trong model) → chắc chắn conflict khi merge. Cần commit plan AI P2 trước rồi rebase nhánh này, gộp cả `ai` và `sheetSync` vào cùng chỗ.

## Minor

5. `DailyReportTotalsDto` thiếu số link "chưa xác minh" mà P8 cần hiện trên thẻ tổng (P5 risk table cũng nói "báo cáo hiện số chưa xác minh") — `daily-report-contract.ts:34-43`. Thêm `unverifiedLinks: number`.
6. P4 req 2 cần phát hiện "Link trang đổi sau khi tạo" nhưng `CollectionSheetSourceDoc` không lưu path đã thấy — `sheet-source-schema.ts:18-21`. So với slug hiện tại sẽ báo sai khi slug có hậu tố chống trùng. Đề xuất `pagePath?: string`.
7. `toOutfit` gắn `sheetKey` vào object kiểu `Outfit` mà type `Outfit` không khai trường này (spread né excess-property check) — `outfit-mapper.ts:34,47`. Hiện an toàn vì public đi qua `toPublicOutfitDto`, và `sheet:outfit:<n>` không bí mật; nhưng là "trường ẩn" trên type. Gọn hơn: truyền `sheetKey` vào `toAdminOutfitDto` hoặc khai `sheetKey?` trên `Outfit`.
8. Trước khi P7 xong, form settings web chỉ gửi `productRange/mappingRange` → mỗi lần lưu sẽ xoá `outfitRange/collectionRange/collectionOutfitRange` nếu đã đặt qua API (`google-sheet-settings-service.ts:35-41`, clear-if-absent). UI chưa đặt được nên chỉ ảnh hưởng giá trị đặt bằng tay; P7 nhớ gửi đủ 5 trường.
9. `virtualStockKeywords` không kiểm trùng sau chuẩn hoá như `publishStatusWords` — `sheet-sync-settings-schema.ts:33`. Vô hại, chỉ thiếu nhất quán.
10. `daily_reports` không có setting thời hạn lưu (snapshot/alert/run đều có). 1 doc/ngày nên không gấp; ghi nhận cho P5/P9.
11. P6 `GET sync-runs?kind&page&size` và `:id?tab&severity` chưa có query schema shared (mới có `syncRunKindSchema`, `syncTabSchema`). P6 tự ráp được, nhưng nếu muốn "đóng băng" contract thì thêm `syncRunListQuerySchema` ở P1.

## Đã sửa trực tiếp trong worktree

1. `apps/api/src/db/mongo-connection.ts` — thêm `OpsAlertModel`, `ProductSnapshotModel`, `DailyReportModel` vào `ensureContentIndexes()`. Lý do: unique `fingerprint`, `{date, code}`, `date` là ràng buộc đúng/sai dữ liệu cho upsert; trước đây chỉ dựa vào autoIndex (lỗi build index bị nuốt, có thể chưa kịp tạo khi upsert đầu chạy) — trái với quy ước của file ("a failed build must stop startup").
2. `apps/api/src/models/link-health-model.ts` — `LINK_HEALTH_STATUSES` đổi `'dead'` → `'error'` và ghi rõ "chết" là suy ra (`consecutiveFailedDays >= deadAfterFailedDays`). Lý do: P5 định nghĩa "chết chỉ khi `error` liên tiếp ≥ `deadAfterFailedDays` ngày"; lưu `dead` sẽ chôn ngưỡng vào dữ liệu (đổi setting không áp lại) và không có trạng thái cho lần lỗi đầu. Chưa có code nào dùng giá trị cũ (grep `'dead'` rỗng).

Sau khi sửa: `pnpm --filter @under30ss/api typecheck` xanh, API suite 60/60 xanh.

## Câu hỏi còn mở

- Chốt cách sort mức cảnh báo (major 1): thêm `severityRank` hay aggregate ở P6?
- Mặc định từ khoá tồn ảo: `số ảo` + so giữ dấu, hay giữ `ảo` nhưng so theo từ có dấu?
- Merge với plan AI P2: ai rebase ai — nên chốt trước khi commit P1.

**Status:** DONE_WITH_CONCERNS
