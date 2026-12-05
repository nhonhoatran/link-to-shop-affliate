# Phase 3 — Container `ai-worker` + compose cô lập

## Context Links

- `infra/docker-compose.yml`, `infra/docker-compose.prod.yml`, `infra/caddy/Caddyfile`, `apps/api/Dockerfile` (mẫu image `node:24-bookworm-slim`, user `node`)
- `docs/deployment-guide.md` (mục Triển khai production, bảng biến môi trường)
- Contract P1: `packages/shared/src/ai-worker-contract.ts`, `packages/codex-runner`
- Kiểm chứng 2026-12-05: `npx @openai/codex@0.169.1 --version` chạy được trong image `under30ss-api` (node v24, user `node`)

## Overview

- Priority: P1. Status: Done (2026-12-05). Phụ thuộc: P1.
- App mới `apps/ai-worker`: HTTP nội bộ nhận 1 job, chạy Codex cô lập, trả JSON đã validate. Image riêng cài Codex bản pin. Compose thêm service với cấu hình khoá chặt và 2 mạng riêng.

## Key Insights

- **Vì sao không chạy trong `api`**: container api có `MONGODB_URI` (chứa mật khẩu root Mongo), `S3_ACCESS_KEY/SECRET`, `SESSION_SECRET`, `REVALIDATE_SECRET` trong env tiến trình; Codex chạy cùng uid có thể đọc `/proc/<pid>/environ` của tiến trình cha nếu một tool lọt qua. api còn ghi được S3 và DB. Codex Linux sandbox dựa Landlock/seccomp, kernel 4.15 không có Landlock (chưa kiểm chứng, xem P5) → không coi sandbox Codex là hàng rào. Container riêng không có secret nào ngoài key của job đang chạy và token nội bộ.
- **Vì sao push HTTP thay vì worker poll Mongo**: worker poll cần credential DB → phá mục tiêu. Push giữ worker không trạng thái, hủy job bằng cách đóng kết nối.
- Mạng: service khai báo `networks` sẽ **không** còn tự vào `default` → api phải liệt kê `default` + `ai-internal`. Worker chỉ có `ai-internal` (internal: true) + `ai-egress` → không resolve/kết nối được `mongo`, `rustfs`, `web`, `caddy`.
- Client `fetch` (undici) của Node có `headersTimeout` 300 s; job có thể chạy tới 900 s → api gọi worker bằng `node:http` (P4). Worker đặt `server.requestTimeout` theo trần env.
- Đã kiểm trên server 2026-12-05: `docker info` báo `WARNING: No swap limit support` (cgroup v1), `vm.swappiness=10`, chưa container nào có `mem_limit`/`oom_score_adj`, `dmesg` chưa có OOM. Vì không giới hạn được swap → dùng `mem_swappiness: 0` để cgroup worker không xài swap; vượt `mem_limit` thì kernel kill tiến trình trong container chứ không làm chậm cả máy.
- `/proc/meminfo` trong container hiện số của máy chủ (đã kiểm: `MemTotal 3072612 kB`, `MemAvailable ~1,9 GB`) → worker dùng `MemAvailable` để chặn job khi máy chủ thiếu RAM.

## Requirements

Chức năng:
- `GET /health` → `{ codexVersion | null, maxConcurrency, busy }` (chạy `codex --version` một lần khi khởi động).
- `POST /run` (header `Authorization: Bearer <AI_WORKER_TOKEN>`, so sánh timing-safe) body `aiWorkerRunRequestSchema`: `{ jobId, feature, prompt, images[{name, mime, base64}], provider{baseUrl, model, apiKey}, limits{timeoutMs, maxOutputBytes} }` → `200 { output, durationMs }` | `422 { error }` (output sai schema) | `503 busy` | `504 timeout` | `500 { error }` (đã che).
- Mỗi job: `mkdtemp` trong `/tmp` (tmpfs) → `images/`, `schema.json`, `codex-home/config.toml`, `out.json` → `isolateCodex` + `runCodexExec` (cwd = thư mục job, rỗng) → parse JSON → zod theo `feature` → `rm -rf` trong `finally`.
- Client đóng kết nối → `AbortController` → kill process group.
- Log 1 dòng/job: `jobId feature status durationMs` — không log body, prompt, output, key.

Phi chức năng: worker < 150 MB RAM khi rảnh (đo ở P5); không phụ thuộc express.

## Architecture

```
                 ┌────────── default network ──────────┐
 caddy ── web ── api ── mongo / rustfs                  │
                  │                                     │
                  └─ ai-internal (internal: true) ─ ai-worker ─ ai-egress ─▶ provider HTTPS
```

`config.toml` sinh mỗi job (không có key):
```toml
model = "<settings.model>"
model_provider = "u30"
[model_providers.u30]
name = "under30ss-ai"
base_url = "<settings.baseUrl>"
wire_api = "responses"
env_key = "U30_AI_API_KEY"
```
Env tiến trình con (dựng tường minh, không kế thừa): `PATH`, `HOME=<job>/home`, `CODEX_HOME=<job>/codex-home`, `TMPDIR=<job>/tmp`, `LANG=C.UTF-8`, `U30_AI_API_KEY=<key>`. Giá trị chuỗi trong TOML được escape (test với `"`, `\`, xuống dòng); base URL đã được zod giới hạn `https:`.

Compose (base `infra/docker-compose.yml`, prod kế thừa):
```yaml
ai-worker:
  build: { context: .., dockerfile: apps/ai-worker/Dockerfile, args: { CODEX_VERSION: "${CODEX_VERSION:-0.169.1}" } }
  restart: unless-stopped
  init: true
  read_only: true
  tmpfs: ["/tmp:size=${AI_WORKER_TMPFS_SIZE:-256m},mode=1777"]
  cap_drop: [ALL]
  security_opt: ["no-new-privileges:true"]
  mem_limit: ${AI_WORKER_MEM_LIMIT:-768m}
  mem_swappiness: 0
  oom_score_adj: 1000
  cpus: ${AI_WORKER_CPUS:-1.5}
  pids_limit: 256
  environment:
    PORT: "4100"
    AI_WORKER_TOKEN: ${AI_WORKER_TOKEN:?set AI_WORKER_TOKEN}
    AI_WORKER_MAX_CONCURRENCY: ${AI_WORKER_MAX_CONCURRENCY:-1}
    AI_WORKER_MAX_REQUEST_MB: ${AI_WORKER_MAX_REQUEST_MB:-40}
    AI_WORKER_MAX_TIMEOUT_SECONDS: ${AI_WORKER_MAX_TIMEOUT_SECONDS:-900}
    AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR: ${AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR:-300}
  networks: [ai-internal, ai-egress]
  healthcheck: node -e fetch('http://127.0.0.1:4100/health')
api:
  networks: [default, ai-internal]
  environment: { AI_WORKER_URL: http://ai-worker:4100, AI_WORKER_TOKEN: ${AI_WORKER_TOKEN} }
mongo:
  oom_score_adj: -500   # máy chủ thiếu RAM thì kernel chọn Codex trước, giữ DB
networks: { ai-internal: { internal: true }, ai-egress: {} }
```
Không `volumes`, không `ports`, không docker socket, không `env_file`. `api` **không** `depends_on` worker (AI hỏng không được làm sập site).

Dockerfile: builder build shared + codex-runner + worker; runtime `node:24-bookworm-slim`, `npm install -g @openai/codex@${CODEX_VERSION}` (ARG, không `latest`), copy dist, `USER node`, `CMD ["node","dist/server.js"]`.

## Related Code Files

Tạo: `apps/ai-worker/{package.json,tsconfig.json,tsconfig.build.json,vitest.config.ts,Dockerfile,.env.example}`, `apps/ai-worker/src/{server,worker-env,request-auth,run-codex-job,codex-home-config,feature-output-registry,job-workspace}.ts`, `apps/ai-worker/test/*.test.ts`.

Sửa: `infra/docker-compose.yml`, `infra/docker-compose.prod.yml` (chỉ nếu prod cần ghi đè), `infra/.env.prod.example`, `.env.example`, `apps/api/.env.example` (`AI_WORKER_URL`, `AI_WORKER_TOKEN`), `infra/caddy/Caddyfile` (thêm `/api/admin/ai/attachments` vào matcher `@mediaUploads`), `package.json` gốc (`dev`/`build` thêm worker; `typecheck`/`test` đã chạy `-r`), `.dockerignore` nếu có.

## Implementation Steps

1. Scaffold `apps/ai-worker` (Node 24, ESM/CJS theo api), env zod (`PORT`, `AI_WORKER_TOKEN` ≥ 32 ký tự, các trần, `CODEX_EXECUTABLE` mặc định `codex`).
2. `server.ts` bằng `node:http`: giới hạn kích thước body theo `AI_WORKER_MAX_REQUEST_MB`, semaphore theo `AI_WORKER_MAX_CONCURRENCY` (đầy → 503), `requestTimeout` = trần timeout + 30 s. Trước khi chạy Codex: đọc `MemAvailable` trong `/proc/meminfo`, nhỏ hơn `max(request.limits.minFreeMemoryMb, AI_WORKER_MIN_FREE_MEMORY_MB_FLOOR)` → `503 { reason: 'low_memory' }` (api trả job về `pending`, UI hiện "Máy chủ đang thiếu RAM, sẽ tự chạy lại"). Codex bị kernel kill (exit 137/SIGKILL) → `500 { error: 'out_of_memory' }`, job `failed` với thông báo tiếng Việt, không retry tự động.
3. `job-workspace.ts`: tạo/xoá thư mục job, ghi ảnh (tên do worker đặt `image-<n>.<ext>`, không dùng tên client), quyền 0600.
4. `codex-home-config.ts`: sinh TOML + test escape.
5. `run-codex-job.ts`: env tường minh, `isolateCodex`, `runCodexExec` với nhiều `--image`, timeout = `min(request, trần env)`, parse + zod qua `feature-output-registry.ts`, mọi lỗi qua `redactRuntimeError(text, [apiKey, token])`. Một hạn chung cho cả job (2 lần `mcp list` + `exec` dùng phần thời gian còn lại, không mỗi bước một timeout đầy đủ — review P1 M6). Truyền `secrets: [apiKey, token]` cho cả `isolateCodex` lẫn `runCodexExec`.
6. Test bằng `fake-codex.mjs` (process thật): thành công, timeout, tràn output, sự kiện tool → dừng, JSON sai → 422, client ngắt → process bị kill, key không có trên đĩa (quét thư mục job trong lúc chạy), key không có trong response/log (chụp stdout/stderr).
7. Dockerfile + compose + env example + Caddy matcher.
8. Build và chạy trong WSL: `docker compose --env-file .env -f infra/docker-compose.yml up -d --build ai-worker`; kiểm `docker exec <worker> codex --version`, `getent hosts mongo` phải thất bại, `docker inspect` không có key provider; chạy lại test kill process group trong container.

## Todo List

- [x] App worker + test với fake-codex
- [x] Dockerfile pin `CODEX_VERSION`
- [x] Compose: service khoá chặt, 2 mạng, api thêm mạng
- [x] Caddy matcher upload AI
- [x] Kiểm cô lập mạng + read-only trong WSL

## Success Criteria

- Từ worker: `getent hosts mongo rustfs web` không phân giải; ghi ngoài `/tmp` bị từ chối (read-only).
- `docker inspect under30ss-ai-worker-1` không chứa `MONGODB_URI`, `S3_*`, `SESSION_SECRET`, key provider.
- Test worker đạt; khi rảnh `docker stats` < 150 MB.

## Risk Assessment

| Rủi ro | K × T | Giảm thiểu |
|---|---|---|
| Codex cần ghi ngoài `HOME`/`CODEX_HOME` | Trung bình × Trung bình | Mọi đường dẫn trỏ vào thư mục job trong tmpfs; xác minh ở bước 8 |
| Tiến trình Rust mồ côi sau kill | Trung bình × Trung bình | Process group kill + `init: true`; test trong container |
| Build image trên server 3 vCPU lâu, tốn đĩa (9 GB trống) | Trung bình × Thấp | Cache npm layer; prune image cũ theo deployment-guide |
| Worker hỏng kéo api | Thấp × Cao | Không `depends_on`; api báo lỗi rõ khi worker không trả lời |

Rollback: bỏ service khỏi compose rồi `docker compose up -d --remove-orphans`; api tự tắt tính năng AI khi thiếu `AI_WORKER_URL`.

## Security Considerations

- Egress của worker không bị giới hạn host (Docker không lọc theo domain). Chấp nhận vì Codex không còn tool mạng (web_search tắt, shell tắt); ghi vào tài liệu như rủi ro còn lại.
- `AI_WORKER_TOKEN` là secret nội bộ duy nhất trong env worker; env tiến trình con không kế thừa.
- Base URL do admin nhập → key được gửi tới URL đó; chỉ admin sửa được, chỉ `https:`.

## Next Steps

P4 (api gọi worker), P5 (đo RAM, kiểm sandbox trên kernel 4.15).

## Kết quả (bước 1–7, 2026-12-05)

Đã làm: `apps/ai-worker` (node:http, CJS như api), Dockerfile (`ARG CODEX_VERSION=0.169.1`), service `ai-worker` + 2 mạng trong `infra/docker-compose.yml`, ví dụ env, matcher Caddy `/api/admin/ai/attachments*`, script `build` gốc có codex-runner + worker. Chưa làm bước 8 (build/chạy trong WSL).

Test: 30 test worker (8 đơn vị + 7 HTTP + 15 tiến trình thật qua fake-codex). Trên Windows chạy 15, bỏ qua 15 (khối tiến trình cần launcher shell và process group POSIX). Cả 30 đạt trong WSL (Linux, node 24). codex-runner: 25 đạt, 1 bỏ qua (test process group sẵn có).

Lệch so với phase file:
- Contract thắng văn bản phase: request/response theo `ai-worker-contract.ts`. Mã HTTP: 400/401/413 bad_request, 422 invalid_output, 499 cancelled, 500 codex_failed, 503 busy hoặc low_memory, 504 timeout.
- Sửa nhỏ, chỉ cộng thêm, ở `packages/codex-runner`: export hằng `CODEX_TIMEOUT_MESSAGE`, `CODEX_CANCELLED_MESSAGE`, `CODEX_KILLED_MESSAGE`; `runCodexExec` báo riêng khi Codex bị SIGKILL/exit 137 để worker trả `out_of_memory`. Fixture fake-codex thêm mode `oom`, `hang-with-child`, `inspect-env`.
- (Đã thay sau review, xem bên dưới) `AI_WORKER_TOKEN` dùng `:?` ở cả worker và api. Compose nội suy cả file nên mọi lệnh compose (kể cả chỉ `up mongo`) cần dòng này trong `.env`; `.env.example` đã có. Giống các biến `:?` hiện có.
- Không thêm worker vào script `dev` gốc: worker cần token và codex trên máy, thiếu thì `pnpm dev` sập. Chạy tay: `pnpm --filter @under30ss/ai-worker dev`.
- `docker-compose.prod.yml` không cần sửa (chỉ ghi đè environment/ports); đã kiểm `docker compose config` gộp 2 file.

### Sửa sau review (2026-12-05)

- Bộ nhớ: body được ghép đúng kích thước rồi giải phóng các mảnh; sau khi ghi ảnh ra đĩa, base64 trong request được bỏ trước khi chạy Codex. Trần `AI_WORKER_MAX_REQUEST_MB` còn 64, `AI_WORKER_MAX_CONCURRENCY` còn 4.
- Compose: `AI_WORKER_TOKEN` dùng `${AI_WORKER_TOKEN:-}` (không `:?`) để không chặn lệnh compose khác; worker tự từ chối khởi động nếu token rỗng, dưới 32 ký tự hoặc còn là giá trị mẫu (`change-me`/`replace-with`). Sửa chú thích: `ai-egress` là bridge thường, ra ngoài không giới hạn; công cụ mạng của Codex đã tắt.
- `server.requestTimeout` cố định 120 s, chỉ tính thời gian nhận request; job chạy lâu (tới 900 s) không bị cắt vì `server.timeout` mặc định 0 và keep-alive chỉ áp dụng khi rảnh.
- Kiểm RAM sớm theo sàn env trước khi đọc body; bước `isolateCodex` chạy với env không có key; Dockerfile runtime bỏ `--chown`; Caddyfile trả về LF.
- Rủi ro còn lại được chấp nhận: ảnh "pixel-bomb" (nén nhỏ, giải nén rất lớn) bị chặn bởi `mem_limit`; api đã resize bằng sharp trước khi gửi.
- Test: 31 test worker, Windows chạy 16 + bỏ qua 15, WSL Linux đạt 31/31.
- Image: runtime stage cài `ca-certificates` (image slim không có bộ CA; binary Codex gốc không dùng CA của Node nên mọi lệnh gọi HTTPS đều lỗi "Connection failed" nếu thiếu). Đã build lại và kiểm (bước 8).

### Bước 8 — kiểm container trong WSL (Docker 29, cgroup v2, 2026-12-05)

- `codex --version` = `codex-cli 0.169.1`; `/health` trả `codexVersion`, api gọi được `http://ai-worker:4100/health`, web vẫn gọi được api.
- Từ worker: `getent hosts mongo rustfs web caddy` không phân giải. `api` phân giải được (cùng mạng `ai-internal`, đúng thiết kế; worker không có cookie admin nên chỉ thấy API công khai vốn đã mở qua Caddy). HTTPS ra ngoài được.
- Ghi ngoài `/tmp` bị từ chối (read-only); chạy uid `node`; code thuộc root; `cap_drop ALL`, `no-new-privileges`, `pids_limit 256`, `init`, không mount, không cổng. Env không có `MONGODB_URI`, `S3_*`, `SESSION_SECRET`, `REVALIDATE_SECRET`.
- Codex thật: ngắt kết nối giữa chừng → process group bị kill, thư mục job bị xoá, key không có trên đĩa; giới hạn 30 s → `504 timeout` sau ~31 s, không còn tiến trình mồ côi; gọi HTTPS thật tới một host trả 404 → `codex_failed` kèm lỗi 404 (TLS chạy được sau khi cài `ca-certificates`). Log 1 dòng/job, không có key.
- RAM khi rảnh: ~26 MB / 768 MB.
- `mem_swappiness: 0` bị Docker Compose v5 lược khỏi cấu hình (kiểm bằng `docker compose config`), nên đổi thành `1`. Trên cgroup v2 (WSL) Docker bỏ qua swappiness; giá trị thật phải kiểm trên server cgroup v1 ở P5 (`docker inspect` → `HostConfig.MemorySwappiness`), cùng `OomScoreAdj` của mongo.
- Chuyển cho P10: server phải thêm `AI_WORKER_TOKEN` (≥ 32 ký tự ngẫu nhiên) vào `.env.prod`; thiếu thì worker không khởi động nhưng site và cron backup vẫn chạy. Lần `up` đầu tạo lại container mongo (do `oom_score_adj`) → ngưng DB vài giây.
