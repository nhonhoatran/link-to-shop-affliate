---
title: "AI trên server qua Codex CLI: nội dung, prompt ảnh, kiểm ảnh, nhập poster"
description: "Codex CLI chạy trong container ai-worker cô lập; 4 tính năng AI trong admin chỉ tạo NHÁP, cấu hình toàn bộ trên Settings › AI."
status: paused
priority: P2
effort: 58h
branch: main
tags: [feature, ai, backend, frontend, infra, security]
created: 2026-12-05
---

# AI trên server qua Codex CLI

> **Tạm đóng (2026-12-06):** dừng triển khai AI theo quyết định của chủ repo. Code P1–P4, P6–P9 đã lên `main` và đang chạy trên server, nhưng worker AI không build, không chạy, không có `AI_WORKER_TOKEN`; các nút AI trong admin hiện lý do không dùng được. P5 và P10 không làm tiếp. Mở lại khi cần: làm P5 (bật `swapaccount=1` trong GRUB, khởi động lại máy, đặt `memswap_limit` cho `ai-worker`, rồi nhập API key mới trên Settings › AI) rồi P10. Chi tiết server: `reports/ai-live-smoke-server-kernel.md`.

## Overview

Thêm 4 tính năng AI vào admin, theo thứ tự rẻ trước: (1) nháp caption/hashtag/comment ghim, (4) điền prompt ảnh SOP theo món thật, (2) kiểm ảnh theo checklist 6 mục, (3) nhập poster trên web (port luồng desktop). Mọi output là **nháp**: người sửa, người lưu; AI không tick mốc SOP, không xuất bản. Provider/model mặc định như desktop (`https://api.xingchiapi.com/v1`, `responses`, `gpt-6.1-sol`), sửa được trên Settings › AI.

## Phases

| # | Phase | Effort | Status |
|---|-------|--------|--------|
| 1 | [Hợp đồng shared + package `codex-runner`](./phase-01-shared-contracts-and-codex-runner.md) | 6h | Done (2026-12-05) |
| 2 | [Settings › AI (API + tab web)](./phase-02-ai-settings.md) | 5h | Done |
| 3 | [Container `ai-worker` + compose cô lập](./phase-03-ai-worker-container.md) | 6h | Done |
| 4 | [Hàng đợi job, ảnh đính kèm, UI job dùng chung](./phase-04-api-job-queue-and-job-ui.md) | 9h | Done |
| 5 | [Smoke thật với provider](./phase-05-live-smoke-test.md) — chặn đến khi nhập key mới | 2h | Tạm dừng (task đóng 2026-12-06) |
| 6 | [TN1: AI viết nháp bộ nội dung](./phase-06-feature-content-draft.md) | 4h | Done (code; nghiệm thu thật chờ P5) |
| 7 | [TN4: AI điền prompt ảnh](./phase-07-feature-image-prompts.md) | 4h | Done (code; nghiệm thu thật chờ P5) |
| 8 | [TN2: AI kiểm ảnh (Duyệt 2)](./phase-08-feature-image-check.md) | 5h | Done (code; nghiệm thu thật chờ P5) |
| 9 | [TN3: nhập poster trên web](./phase-09-feature-poster-import-web.md) | 11h | Done (code; nghiệm thu thật chờ P5) |
| 10 | [Kiểm thử, tài liệu, triển khai](./phase-10-tests-docs-deploy.md) | 6h | Tạm dừng (task đóng 2026-12-06) |

Sở hữu file: [file-ownership-matrix.md](./file-ownership-matrix.md).

## Phụ thuộc

P1 → P2 → P3 → P4 → P5 → P6 → P7 → P8 → P9 → P10. Code P6–P9 viết được ngay sau P4 (test dùng codex giả); mục "nghiệm thu thật" của từng tính năng chờ P5. P5 chặn đến khi chủ repo nhập API key mới trên Settings.

## Quyết định chính

- D1 Codex chạy trong container riêng `ai-worker`, KHÔNG trong `api`: worker không có `MONGODB_URI`, S3 key, `SESSION_SECRET`, `.env.prod`, docker socket. Rootfs read-only, tmpfs `/tmp`, `cap_drop: ALL`, `no-new-privileges`, giới hạn RAM/PID, `init`. Mạng `ai-internal` (internal, chỉ api↔worker) + `ai-egress` (ra provider); không vào mạng `default` nên không chạm mongo/rustfs/web. Sandbox Codex trên kernel 4.15 không được tin cậy → container là lồng.
- D2 Hàng đợi nằm ở api (Mongo `ai_jobs`); api đẩy job sang worker bằng HTTP nội bộ, worker không giữ trạng thái. Hủy = api ngắt request → worker kill cả process group Codex.
- D3 API key lưu DB `settings.ai.provider.apiKey`, write-only (hiện 4 ký tự cuối) như Google Sheet. Mỗi job api gửi key trong body tới worker; worker đưa vào env **của tiến trình con Codex** (`env_key`), không ghi file, không vào env container/compose, không log, không vào job.
- D4 Code chạy Codex của desktop tách thành `packages/codex-runner` (Node-only), desktop và worker cùng dùng. `api` không phụ thuộc package này.
- D5 Contract AI ở `packages/shared` (settings, feature, output schema, prompt mặc định có version, builder rào dữ liệu bằng nonce, contract api↔worker) đóng băng ở P1.
- D6 Nhập poster web dùng lại pipeline importer (session/media/operation, `desktop-import.v1`) với phiên web `tokenId: null`, cùng prompt `vi-poster.v1`, `posterAnalysisSchema`, hàm draft/crop dời từ desktop sang shared.
- D7 Ảnh đầu vào job lưu S3 `private/ai/` (không đọc ẩn danh); api chuẩn hoá (xoay EXIF, bỏ metadata, thu cạnh) trước khi gửi worker.
- D8 Mọi giá trị nghiệp vụ/vận hành trên Settings › AI. Env chỉ: `AI_WORKER_URL`, `AI_WORKER_TOKEN`, trần đồng thời/RAM/CPU/kích thước request của worker, `CODEX_VERSION` (build arg, mặc định `0.169.1`), `CODEX_EXECUTABLE`.
- D9 Mỗi lượt chạy = 1 bản ghi job (audit: ai, tính năng, đối tượng, model, version prompt, thời lượng, kết quả/lỗi đã che). Chạy lại tạo bản ghi mới `retryOf`.
- D10 Không thêm dependency npm cho api/web; worker cài `@openai/codex` toàn cục bản pin.
- D11 Chống tràn RAM (bắt buộc, đo thật 2026-12-05: 2,9 GB RAM, ~1,9 GB trống, `No swap limit support`, chưa container nào có giới hạn RAM). Tầng chặn: (a) worker `mem_limit` 768m + `mem_swappiness: 1` (Compose lược giá trị 0) → tràn thì kernel kill Codex trong container, không đẩy cả máy xuống swap; (b) `oom_score_adj` worker 1000, mongo −500 → máy thiếu RAM thì Codex chết trước, DB sống; (c) trước mỗi job worker đọc `MemAvailable` của máy chủ, dưới `minFreeMemoryMb` → 503, job quay về `pending`; (d) đồng thời 1, sharp trong api xử lý ảnh tuần tự, `limitInputPixels`, tắt cache; (e) build image trên server chạy tuần tự, không song song với build web. Chi tiết P3, P4, P5.

## Luồng dữ liệu

Admin bấm nút AI → `POST /api/admin/ai/jobs` → api dựng input từ DB (+ ảnh S3 private) → job `pending` → dispatcher (giới hạn đồng thời từ settings) → `POST http://ai-worker:4100/run` (prompt đã rào, ảnh base64, provider + key) → worker: thư mục tạm tmpfs, `config.toml` không key, `codex exec` cô lập → JSON → zod (worker và api) → job `done|failed` → UI poll → đổ vào ô form → người sửa và Lưu bằng route sẵn có.

## Rủi ro chính

- RAM 2,9 GB: xem D11; P5 có bài thử ép tràn trên server, site phải vẫn trả 200.
- Prompt injection từ poster/dữ liệu shop: tắt toàn bộ tool + kiểm MCP, `-a never`, read-only, rào nonce, schema chặt, output chỉ là nháp hiển thị dạng text.
- Gateway bên thứ ba: chính sách lưu dữ liệu chưa rõ → tài liệu ghi rõ.
- Desktop phải giữ xanh sau khi dời code (97 test + smoke).

## Câu hỏi chưa chốt (mặc định đang dùng trong plan)

1. Mã hoá API key AI khi lưu DB (AES-GCM, khóa từ env)? Mặc định: giữ như Google key (rõ trong DB, write-only trên UI).
2. TN4: có lưu dòng mô tả tiếng Anh AI viết vào `promptHint` của món? Mặc định: không, chỉ đổ vào panel (SOP: ô prompt không lưu).
3. TN2: ảnh "đã tạo" = ảnh người mẫu hiện tại + ảnh tải lên tạm (tối đa N); ảnh shop = `items[].image`, không tải `imageUrl` catalogue. Đúng nhu cầu?
4. Checklist 6 mục `IMAGE_CHECK_ITEMS` có cần sửa trên Settings? Mặc định: dời sang shared với key ổn định, chưa đưa lên Settings.
5. Mọi admin đều chạy AI và sửa Settings › AI (repo chưa phân quyền)? Mặc định: có.
6. Có cần hạn mức số job/ngày để giữ chi phí? Mặc định: chưa, chỉ có hàng chờ tối đa.
7. ~~Gateway có nhận nhiều ảnh/lượt?~~ Chủ repo xác nhận 2026-12-05: có. P5 vẫn chạy lượt 7 ảnh để lấy số đo thời lượng/RAM.
