# Code review — Phase 3 (ai-worker container)

Phạm vi: `apps/ai-worker/**`, `packages/codex-runner` (hằng số thông báo, nhận diện bị kill/137, mode fake-codex), `infra/docker-compose.yml`, `infra/caddy/Caddyfile`, env example, `package.json` gốc.
Typecheck sạch; test Windows 15 đạt / 15 bỏ qua (khối POSIX).

## Đánh giá chung

Không thấy đường rò key/token. Auth kiểm trước khi đọc body (sha256 + `timingSafeEqual`), giới hạn body áp trong lúc stream, env con dựng tường minh, TOML không chứa key, một deadline chung, kill theo process group, `finally` luôn dọn workspace, lỗi JSON/zod chỉ trả path.

## Critical

Không có.

## High

- **H1 — giữ ~3 bản body trong RAM suốt job.** `read-request-body.ts` giữ mảng `chunks` qua listener `data`; `Buffer.concat` tạo thêm một bản; `raw` và chuỗi base64 sau `JSON.parse` sống tới hết job. Ước tính 80–120 MB với body 40 MB, trần env 200 MB vượt `mem_limit`. Trong container mọi tiến trình cùng `oom_score_adj`, kernel chọn theo RSS → node server có thể bị kill thay vì Codex. Sửa: nhả `chunks`, đưa parse ra hàm riêng, bỏ base64 sau khi ghi workspace, hạ trần xuống 64 MB; đo ở P5.

## Medium

- **M1 — `${AI_WORKER_TOKEN:?}` làm gãy mọi lệnh compose** khi `.env` chưa có biến (cron backup `compose exec/run`, `up mongo`, script share). Trái nguyên tắc "AI hỏng không kéo site". Sửa: `${AI_WORKER_TOKEN:-}`; worker tự fail lúc khởi động (zod min 32).
- **M2 — `oom_score_adj: -500` trên mongo** cần CAP_SYS_RESOURCE ở host; Docker trong LXC unprivileged có thể không start được mongo. Lần `up` đầu recreate mongo (ngưng vài giây). Kiểm `OomScoreAdj` trên đúng server đích ở P5.
- **M3 — CA bundle cho Codex chưa kiểm chứng** trong `node:24-bookworm-slim`. Kiểm bằng một request HTTPS thật; lỗi TLS thì cài `ca-certificates`.
- **M4 — comment compose sai**: `ai-egress` là bridge thường, ra được mọi host/port; Codex đã tắt tool mạng.

## Low

- L1: `server.requestTimeout` chỉ áp cho giai đoạn nhận request; đặt 930 s cho phép client gửi body chậm giữ slot 15 phút → đặt cố định ~120 s.
- L2: kiểm `low_memory` sau khi đọc/parse body; nên kiểm sớm theo sàn env trước khi đọc. `MemAvailable` là số của máy chủ, không phải còn lại trong cgroup.
- L3: `exitCode === null` gom mọi lần chết do signal vào thông báo OOM; chỉ ảnh hưởng chẩn đoán.
- L4: token placeholder trong `.env.example` dài ≥ 32 nên qua validate → refine chặn `change-me|replace-with`.
- L5: bước isolation (`mcp list`) cũng nhận `U30_AI_API_KEY` dù không cần.
- L6: Dockerfile `--chown=node:node` cho user runtime ghi được vào code; nên giữ owner root.
- L7: working copy `Caddyfile` toàn CRLF trong khi HEAD là LF.
- L8: trần `AI_WORKER_MAX_CONCURRENCY` 8 quá rộng so với `mem_limit` 768m.
- L9: ảnh chỉ kiểm magic bytes; ảnh "bomb" pixel có thể gây OOM trong container — được `mem_limit` chặn, api đã resize bằng sharp. Chấp nhận, ghi là rủi ro còn lại.

## Đã kiểm và đạt

Rò secret (JSON.parse/zod/redact/log), env con, TOML escape `\p{Cc}`, auth trước body + semaphore, semaphore luôn trả slot, deadline chung, đường dẫn workspace do worker đặt, compose (mạng, không volume/port/env_file, read_only, cap_drop, no-new-privileges, pids_limit, init), Caddy matcher.

## Câu hỏi còn mở

- Server đích là VPS hay LXC (quyết định mức rủi ro M2)? Hiện tại site chạy trên VPS Docker 24.
- Có cần đọc giới hạn cgroup ngoài `MemAvailable` khi concurrency > 1?
