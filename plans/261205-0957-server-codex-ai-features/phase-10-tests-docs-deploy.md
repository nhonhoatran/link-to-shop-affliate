# Phase 10 — Kiểm thử, tài liệu, triển khai

## Context Links

- `docs/code-standards.md` (mục Kiểm thử, Kiểm tra trước khi commit), `docs/deployment-guide.md` (backup → `git pull --ff-only` → compose build → up), `docs/system-architecture.md`, `docs/sop-ops-workflow.md`, `docs/desktop-import-guide.md`, `docs/project-changelog.md`, `docs/development-roadmap.md`
- Skill `ui-consistency:verifying`; agent `code-reviewer`, `tester`, `docs-manager`

## Overview

- Priority: P1. Status: Tạm dừng — task đóng 2026-12-06, không triển khai AI. Phụ thuộc: P1–P9.
- Chạy toàn bộ kiểm thử, review độc lập, kiểm UI, cập nhật tài liệu, triển khai production và nghiệm thu thật trên server.

## Key Insights

- Tự động hoá deploy/backup/cron là plan khác — phase này chỉ làm theo hướng dẫn triển khai hiện có bằng tay.
- Production chỉ có thêm 1 service; site không phụ thuộc worker (không `depends_on`).

## Requirements

Ma trận kiểm thử:

| Lớp | Phạm vi | Công cụ |
|---|---|---|
| Unit | codex-runner (process thật qua fake-codex), shared schema/builder/helper poster, apply-ai-content, image-prompts `lines` | Vitest |
| Tích hợp | worker (HTTP thật + fake-codex), api (supertest + mongodb-memory-server + worker giả HTTP thật): settings, jobs, attachments, 4 feature, poster apply, bí mật không rò | Vitest |
| UI | tab AI, AiRunButton, 3 vùng ops, 2 trang poster, trang lịch sử | Vitest + Testing Library |
| E2E | Settings › AI (lưu key ẩn), TN1 điền form, poster: tải → duyệt → tạo nháp; worker local với `CODEX_EXECUTABLE` trỏ fake-codex | Playwright |
| Thật | 1 lượt/tính năng trên production sau deploy | UI |
| Desktop | test + smoke Electron + build package | sẵn có |

## Architecture

Không thay đổi kiến trúc. Deploy theo `docs/deployment-guide.md`; thêm vào `.env.prod`: `AI_WORKER_TOKEN` (tạo ngẫu nhiên ≥ 32 ký tự), tuỳ chọn `CODEX_VERSION`, `AI_WORKER_MEM_LIMIT`, `AI_WORKER_CPUS`, `AI_WORKER_MAX_CONCURRENCY`.

## Related Code Files

Sửa: `docs/system-architecture.md` (dịch vụ + sơ đồ mạng, mô hình `ai_jobs`/`ai_attachments`/`ai_poster_reviews`, route AI, ranh giới bí mật), `docs/deployment-guide.md` (service mới, biến env, kiểm sau triển khai, xử lý sự cố worker), `docs/sop-ops-workflow.md` (3 nút AI, AI không tick mốc), `docs/desktop-import-guide.md` (runner dùng chung, có luồng web tương đương), `docs/code-standards.md` (package `codex-runner`, app `ai-worker`, số test), `docs/project-changelog.md`, `docs/development-roadmap.md`, `e2e/ai-features.spec.ts` (tạo).

## Implementation Steps

1. `pnpm lint`, `pnpm typecheck`, `pnpm test` (lưu ý memory: `pnpm -r test` có thể gặp worker-timeout, chạy từng filter nếu cần và ghi lại).
2. Build image `api`, `web`, `ai-worker` trong WSL; chạy stack đầy đủ; `pnpm e2e` (gồm spec AI).
3. Desktop: `pnpm --filter @under30ss/desktop test`, `smoke`, `desktop:build`, `check-package`.
4. Agent `code-reviewer` review toàn bộ diff (trọng tâm: bí mật, cô lập worker, idempotent poster, giới hạn file 200 dòng).
5. Skill `ui-consistency:verifying` (agent khác agent đã viết UI) trên: tab AI, panel nội dung, panel prompt, dòng Duyệt 2, `/admin/ai-jobs`, `/admin/ai-import`, trang duyệt; sửa chênh lệch rồi kiểm lại.
6. `docs-manager` cập nhật tài liệu; rà lại `docs/` và thư mục plan này không có xưng hô riêng tư (giọng trung lập, "chủ repo").
7. Commit theo conventional commit tiếng Anh, push `main`.
8. Deploy: sao lưu theo guide → `git pull --ff-only` → thêm `AI_WORKER_TOKEN` vào `.env.prod` → `docker compose --env-file .env.prod -f infra/docker-compose.yml -f infra/docker-compose.prod.yml up -d --build` → kiểm health 5 container cũ + worker.
9. Nghiệm thu production: chủ repo nhập key trong Settings › AI → "Kiểm tra kết nối" → 1 lượt mỗi tính năng trên 1 outfit/poster thử (nháp, không xuất bản) → `docker stats` → `docker inspect` worker không có secret DB/S3/key → `docker logs` không có key.
10. Đánh dấu plan hoàn tất, ghi số test/bằng chứng vào plan.md.

## Todo List

- [ ] Lint/typecheck/test toàn repo
- [ ] Build 3 image + e2e
- [ ] Desktop hồi quy
- [ ] Code review + sửa
- [ ] ui-consistency verifying + sửa
- [ ] Tài liệu
- [ ] Deploy + nghiệm thu thật

## Success Criteria

- Tất cả suite đạt, không bỏ qua test; e2e AI đạt.
- Production: 4 tính năng mỗi cái ≥ 1 lượt `done`; site public không đổi hành vi; RAM tổng còn dư (không swap liên tục — theo dõi `free -m` 10 phút sau nghiệm thu).
- Tài liệu mô tả đúng ranh giới bí mật và cách tắt từng tính năng.

## Risk Assessment

| Rủi ro | K × T | Giảm thiểu |
|---|---|---|
| Build trên server chậm/hết đĩa | Trung bình × Trung bình | Prune image cũ theo guide trước khi build; kiểm `df -h` |
| Worker lỗi trên production | Trung bình × Thấp | Site không phụ thuộc; tắt tính năng trên Settings; `docker compose stop ai-worker` |
| Hồi quy importer desktop | Thấp × Cao | Test hồi quy + smoke trước deploy |

Rollback: `git checkout <commit trước>` → build → up (dữ liệu mới chỉ là collection cộng thêm, `tokenId` null chỉ ở phiên web); hoặc chỉ dừng `ai-worker` và tắt tính năng.

## Security Considerations

- `AI_WORKER_TOKEN` chỉ trong `.env.prod` (không commit). API key chỉ nhập qua UI.
- Ghi vào tài liệu: gateway bên thứ ba nhận ảnh/dữ liệu; `--ephemeral` không chứng minh provider không lưu.

## Next Steps

Theo dõi chi phí/độ chính xác vài tuần; cân nhắc câu hỏi mở (mã hoá key, hạn mức job/ngày, lưu `promptHint`).
