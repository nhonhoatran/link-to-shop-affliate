# Phase 9 — TN3: nhập poster trên web (port luồng desktop)

## Context Links

- `docs/desktop-import-guide.md` (luồng: phân tích → sửa/duyệt → tạo phiên → tải crop → commit → mở nháp)
- Desktop: `apps/desktop/src/main/{draft-actions,image-assets,sync-payload,sync-session}.ts`, renderer `{file-review,draft-item-editor,draft-metadata-fields,crop-fields,crop-preview,anchor-fields}.tsx`
- API importer: `apps/api/src/services/{import-session-service,import-media-service,import-operation-service,import-content-service}.ts`, `models/import-session-model.ts` (`tokenId` required, unique `{tokenId, clientSessionId}`), `services/import-auth-service.ts` (`ImportAuth`)
- Shared: `poster-analysis-schema.ts`, `poster-analysis-prompt.ts` (`vi-poster.v1`), `desktop-session-schema.ts` (`desktopDraftSchema`, `approvedDesktopDraftSchema`), `desktop-import-contract.ts`, helper dời ở P1 (`poster-draft-helpers.ts`)

## Overview

- Priority: P2. Status: Pending. Phụ thuộc: P4 (code), P5 (nghiệm thu thật).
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

- [ ] Importer `tokenId` nullable + hồi quy
- [ ] Input poster + review + apply + test
- [ ] Trang danh sách + dropzone
- [ ] Trang duyệt + test
- [ ] Nav + đường dẫn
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

## Next Steps

P10.
