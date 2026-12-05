# Phase 9 — TN3: nhập poster trên web (port luồng desktop)

## Context Links

- `docs/desktop-import-guide.md` (luồng: phân tích → sửa/duyệt → tạo phiên → tải crop → commit → mở nháp)
- Desktop: `apps/desktop/src/main/{draft-actions,image-assets,sync-payload,sync-session}.ts`, renderer `{file-review,draft-item-editor,draft-metadata-fields,crop-fields,crop-preview,anchor-fields}.tsx`
- API importer: `apps/api/src/services/{import-session-service,import-media-service,import-operation-service,import-content-service}.ts`, `models/import-session-model.ts` (`tokenId` required, unique `{tokenId, clientSessionId}`), `services/import-auth-service.ts` (`ImportAuth`)
- Shared: `poster-analysis-schema.ts`, `poster-analysis-prompt.ts` (`vi-poster.v1`), `desktop-session-schema.ts` (`desktopDraftSchema`, `approvedDesktopDraftSchema`), `desktop-import-contract.ts`, helper dời ở P1 (`poster-draft-helpers.ts`)

## Overview

- Priority: P2. Status: Done (code, 2026-12-05); nghiệm thu thật chờ P5. Phụ thuộc: P4 (code), P5 (nghiệm thu thật).
- Trang `/admin/ai-import`: chọn nhiều poster → tự tải lên + xếp hàng phân tích → danh sách trạng thái → "Duyệt" → trang sửa nháp (crop, anchor, món) → "Tạo nháp trên website" → link mở outfit/bộ sưu tập nháp. Mỗi poster = 1 bộ sưu tập nháp + 1 outfit nháp, như desktop.

## Key Insights

- Không viết lại phần tạo entity: gọi trực tiếp `startImportSession` → `uploadImportMedia` → `commitImportOperation` với danh tính web `{ tokenId: null, ownerAdminId }`. Được luôn chống trùng theo operation ID, kiểm slug, ép `status=draft`, `featured=false`, `showArrows=false`, receipt.
- Thay đổi importer tối thiểu và tương thích ngược: `tokenId` không bắt buộc (web = `null`), bỏ bước trừ hạn mức token khi `tokenId` null. Index unique `{tokenId, clientSessionId}` giữ nguyên; `clientSessionId = web-<jobId>` duy nhất nên không đụng nhau. Không cần migration (bản ghi cũ đều có `tokenId`).
- Crop phía api bằng sharp từ ảnh gốc (đã xoay EXIF) lưu private ở P4 → chất lượng như desktop (desktop crop từ PNG nguồn).
- ID tất định: media `model-r<rev>`, `item-<itemId>-r<rev>`, operation `<jobId>-r<rev>` → bấm lại/ mất phản hồi trả cùng receipt, không tạo trùng.
- UI desktop dùng CSS riêng → port hành vi, dựng lại bằng component/CSS module admin; logic thuần đã ở shared.

## Requirements

API:
- `posterImport` input: 1 attachment (poster) → ảnh thu `imageMaxEdge` gửi worker; prompt mặc định `DEFAULT_POSTER_PROMPT` (`vi-poster.v1`), sửa được trên Settings; output `posterAnalysisSchema`.
- `ai_poster_reviews`: `{ jobId (unique), attachmentId, filename, draft, revision, receipt?, createdBy, updatedAt }`; tạo lần đầu từ `draftFromAnalysis` khi job `done`.
- `GET /api/admin/ai/poster-imports?status&page` (SSR list), `GET /:jobId` (job + review + kích thước ảnh), `PUT /:jobId/draft { revision, draft }` (409 khi lệch revision; khoá khi receipt `complete` hoặc chưa rõ, như desktop), `POST /:jobId/apply { revision }`.
- Apply: `approvedDesktopDraftSchema` → đọc ảnh gốc S3 (hết hạn → 410 "Ảnh gốc đã hết hạn lưu, tải lại poster") → crop `pixelCrop` → upload media qua `uploadImportMedia` (sha256 tính ở api) → `buildImportCommitContent` + hash → `commitImportOperation` → lưu receipt → trả `{ adminOutfitPath, adminCollectionPath }`.
- Tải lên hàng loạt: client kiểm `posterBatchMax`; server vẫn chặn bằng `maxQueued`.

Web:
- `/admin/ai-import` (Server Component, `searchParams` lọc/phân trang): vùng chọn/kéo thả nhiều ảnh ở đầu trang; bảng: ảnh nhỏ, tên tệp, trạng thái (Chờ / Đang phân tích / Cần duyệt / Đã tạo nháp / Lỗi), số món, cảnh báo, hành động (Duyệt, Chạy lại, Hủy). Tự `router.refresh()` khi còn job chưa xong.
- `/admin/ai-import/[jobId]` (duyệt): poster với khung crop người mẫu/món và điểm anchor vẽ chồng; cột phải: tiêu đề/slug, bộ sưu tập, danh sách món (tên, phụ đề, mô tả, cột trái/phải, thứ tự, link HTTPS tuỳ chọn, crop x/y/rộng/cao %, anchor), xem trước crop từng món; `reviewReasons` ở đầu; nút "Lưu nháp" (Ctrl+S, guard rời trang) và "Tạo nháp trên website" (validate tại chỗ, lỗi chỉ đúng ô). Sau khi tạo: khoá sửa, hiện "Mở outfit nháp" / "Mở bộ sưu tập nháp".
- Nav admin thêm "Nhập poster (AI)".

Đếm thao tác: chọn tệp (1) → Duyệt (1) → sửa → Tạo nháp (1) → mở outfit (1).

## Architecture

```
upload N files ─▶ POST attachments ─▶ POST jobs {feature: posterImport, attachmentIds:[id]}  (mỗi file)
job done ─▶ GET /poster-imports/:jobId ─▶ review (draftFromAnalysis) ─▶ PUT draft (revision++)
apply ─▶ approvedDesktopDraftSchema ─▶ S3 source ─▶ sharp crop ─▶ import pipeline (auth {tokenId:null})
      ─▶ receipt (processing|complete|failed, retryOnly) ─▶ links
```

## Related Code Files

Tạo (api): `services/ai/ai-input-poster.ts`, `models/ai-poster-review-model.ts`, `services/ai/{ai-poster-review-service,ai-poster-apply-service,poster-crop-service}.ts`, `routes/admin-ai-poster-routes.ts`, test `apps/api/test/ai-poster-import.test.ts`.

Tạo (web): `app/admin/(protected)/ai-import/page.tsx`, `app/admin/(protected)/ai-import/[jobId]/page.tsx`, `components/admin/ai-import/{poster-upload-dropzone,poster-job-table,poster-review-editor,poster-source-overlay,poster-crop-fields,poster-anchor-fields,poster-item-editor,poster-metadata-fields,poster-apply-panel,ai-import-copy}.tsx|ts`, `hooks/admin/use-poster-review.ts`, test tương ứng.

Sửa: `apps/api/src/models/import-session-model.ts`, `apps/api/src/services/import-auth-service.ts` (kiểu `tokenId: Types.ObjectId | null`), `apps/api/src/services/import-session-service.ts` (bỏ hạn mức token khi null), `apps/api/src/services/ai/ai-feature-registry.ts`, `apps/api/src/create-app.ts` (mount router poster), `apps/web/src/lib/admin-paths.ts`, `apps/web/src/components/admin/admin-nav.tsx`.

## Implementation Steps

1. Đọc lại checklist ui-consistency cho 2 trang mới (trang danh sách theo mẫu `/admin/import-tokens` + `/admin/outfits`; trang duyệt theo editor outfit).
2. Importer: `tokenId` nullable + test hồi quy desktop (`apps/api/test` importer hiện có phải đạt nguyên).
3. `ai-input-poster.ts` + registry.
4. Review model/service + route GET/PUT; khoá theo receipt như `ensureEditable` của desktop.
5. Apply service: crop + pipeline + receipt; test idempotent (apply 2 lần cùng revision → cùng `outfitId`), slug trùng → 409 đúng field, ảnh gốc hết hạn → 410, draft chưa hợp lệ → 400 kèm path.
6. Web trang danh sách + dropzone (tải tuần tự, hiện tiến độ từng tệp).
7. Web trang duyệt: overlay, các nhóm trường, xem trước crop (CSS cắt ảnh từ URL stream của attachment), lưu/tạo nháp.
8. Test web: chọn quá `posterBatchMax` bị chặn tại chỗ; sửa sau khi tạo bị khoá; lỗi field focus đúng ô.
9. Nghiệm thu thật sau P5: 2 poster mẫu ngày 2026-11-18 → 2 cặp nháp, so với kết quả desktop.

## Todo List

- [x] Importer `tokenId` nullable + hồi quy
- [x] Input poster + review + apply + test
- [x] Trang danh sách + dropzone
- [x] Trang duyệt + test
- [x] Nav + đường dẫn
- [ ] Nghiệm thu thật (chờ P5)

## Success Criteria

- Test importer desktop cũ đạt nguyên; token list không đổi.
- Apply lặp lại không tạo outfit/collection thứ hai (test đếm document).
- Outfit tạo ra luôn `draft`, `featured=false`; không route AI nào gọi publish.

## Risk Assessment

| Rủi ro | K × T | Giảm thiểu |
|---|---|---|
| Đổi `tokenId` làm hỏng desktop | Thấp × Cao | Thay đổi cộng thêm, test hồi quy, không đổi index |
| Trang duyệt phức tạp, vượt 200 dòng/file | Cao × Thấp | Tách component theo nhóm trường như desktop renderer |
| Ảnh gốc hết hạn trước khi duyệt | Trung bình × Trung bình | Thông báo rõ, `attachmentRetentionDays` chỉnh được |
| Crop/anchor sai lệch so với desktop | Trung bình × Trung bình | Cùng `pixelCrop`, `sourcePointToModel` ở shared; test số |

Rollback: tắt "Nhập poster" trên Settings; trường `tokenId` null chỉ có ở phiên web, desktop không bị ảnh hưởng.

## Security Considerations

- Phiên web không dùng token nhập nên không bị thu hồi/hết hạn theo token; quyền = phiên admin + origin check sẵn có.
- `affiliateUrl` do người nhập, AI không sinh link (schema poster không có trường URL).
- Ảnh gốc chỉ stream cho admin, `no-store`.

## Kết quả (2026-12-05)

Chi tiết: `reports/fullstack-developer-261205-2300-phase-09-api.md`, `reports/fullstack-developer-261205-2320-phase-09-web.md` (mỗi file có mục "Sửa sau review"). Review: `code-reviewer-261205-2320-phase-09-api-review.md`, `code-reviewer-261205-2340-phase-09-web-review.md`, `code-reviewer-261205-2350-phase-09-api-recheck.md`. Soát giao diện: `ui-verify-261205-2340-phase-09-poster-import.md`.

API:
- Route `/api/admin/ai/poster-imports`: danh sách, chi tiết, lưu nháp, tạo nháp, ảnh thu nhỏ. Lưu nháp và tạo nháp chỉ nhận khi job đã `done`.
- Receipt có khoá (`lockId`): không ghi đè receipt `complete`; khoá cũ quá `IMPORT_LEASE_MS` thì lấy lại được; bấm tạo nhiều lần cùng revision → cùng một outfit và một bộ sưu tập.
- Tạo lại sau khi ghi dở dùng lại media đã tải (ID tất định), không cần ảnh gốc. Chỉ lần tạo đầu mới cần ảnh gốc (hết hạn → 410).
- Crop: xoay EXIF một lần, cắt từng món từ cùng bộ đệm. Tạo nháp và tạo ảnh thu nhỏ chạy lần lượt từng cái trong tiến trình api.
- Tắt "Nhập poster" trên Settings chỉ chặn lượt AI mới; nháp đang duyệt vẫn tạo được.

Web:
- `/admin/ai-import`: ô kéo thả nhiều poster ở đầu trang (tối đa `posterBatchMax`, đọc trên server), bảng trạng thái lọc/phân trang trên server, tự làm mới khi còn job chưa xong. Hàng đợi đầy hoặc tính năng tắt → dừng tải, liệt kê tệp chưa gửi; lỗi từng tệp ghi kèm tên tệp.
- `/admin/ai-import/[jobId]`: poster có khung crop và điểm anchor vẽ chồng, xem trước crop từng món, các tab thông tin/món. Lưu (Ctrl+S, chặn rời trang khi chưa lưu), tạo nháp, khoá sửa sau khi tạo, link mở outfit/bộ sưu tập nháp.
- Menu admin thêm "Nhập poster (AI)".

Chữ mới cần chủ repo đọc lại (nằm trong `components/admin/ai-import/ai-import-copy.ts`):
- Nhãn trường theo trang sửa outfit: "Tên outfit", "Đường dẫn (slug)", "Mô tả SEO", "Đường dẫn bộ sưu tập (slug)", "Dòng phụ", "Link affiliate". Slug tự sinh từ tên cho tới khi sửa tay.
- Trạng thái: "Đang chờ", "Đang chạy", "Cần duyệt", "Đã tạo nháp", "Lỗi", "Đã huỷ" (chờ/chạy/lỗi/huỷ dùng chung nhãn với `/admin/ai-jobs`). Nút lọc "Tìm".
- "Khung nét liền là vùng của món đang chọn. Khung nét đứt là vùng người mẫu.", "Ảnh gốc đã được dọn sau khi tạo nháp.", "Đã dừng tải. Chưa gửi: …", "Ảnh gốc đã hết hạn lưu, tải lại poster".

Sửa sau lượt kiểm lại:
- N1 (`code-reviewer-261205-2350-phase-09-api-recheck.md`): receipt `processing` của importer được lưu kèm `lockId` + `lockedAt` mới; khoá thiếu `lockedAt` coi như quá hạn. Review không còn bị khoá vĩnh viễn. Có 2 test.
- N3: regex lọc tên tệp viết ký tự đảo chiều bằng escape `‪-‮⁦-⁩`, không còn ký tự ẩn trong source.
- Bấm Lưu khi không có thay đổi: báo "Đã lưu" như trang sửa outfit, không gọi API; trang đã lệch revision vẫn giữ lời nhắc tải lại.
- Lỗi tải nhiều tệp gộp vào một `FormError`. Gợi ý ô slug đổi theo trường hợp: còn theo tên thì "Tự tạo từ tên, có thể sửa. Đổi slug nếu website báo trùng.", đã sửa tay thì chỉ "Đổi slug nếu website báo trùng.".
- Để lại: N2 (S3 chưa đặt `requestTimeout`; hàng đợi trong tiến trình có thể đứng nếu S3 treo, ảnh hưởng chung cả api chứ không riêng tính năng này), N4 (lưu receipt lỗi sau khi tạo xong thì trả 500, tự đối soát sau `IMPORT_LEASE_MS`), câu xác nhận xoá món, `.fieldRow` lấy từ `products.module.css` (đưa lên `admin-form.module.css` đụng tới trang sản phẩm, để quyết định sau). Deploy hiện chạy 1 container api; muốn chạy nhiều container thì xem lại hàng đợi trong tiến trình.

Chưa kiểm được (cần trình duyệt thật hoặc P5): xem trước crop với JPEG có EXIF xoay, giao diện mobile của bảng, vị trí khung crop trên poster, chất lượng phân tích của AI thật.

Kiểm chứng: API 800 test (vitest `--pool=forks` trên Windows thỉnh thoảng có tiến trình con thoát mã 3221226505 ở file ngẫu nhiên, chạy lại riêng file đó đạt), shared 350, web toàn bộ, tsc api/web sạch, eslint web 0 lỗi.

## Next Steps

P10.
