# Review Phase 1: codex-runner + hợp đồng AI trong shared

Ngày: 2026-12-05. Chỉ đọc, không chạy test/build (tester chạy song song). Có chạy 3 lệnh `node -e` nhỏ để kiểm chứng hành vi Node/URL (ghi bên dưới).

## Phạm vi

- `packages/codex-runner/**` (mới), `packages/shared/src/{ai-*,image-check-items,poster-draft-helpers}*.ts` (mới), `packages/shared/src/{index,settings-schemas}.ts`
- Desktop: `codex-adapter`, `draft-actions`, `image-assets`, `sync-payload`, `atomic-json`, `renderer/draft-helpers`, `vitest.config.ts`, `build-options.mjs`; web `ops-copy.ts`
- So với `git show HEAD:apps/desktop/src/main/{bounded-process,codex-isolation,codex-adapter,atomic-json}.ts`

## Đánh giá chung

Điểm: **8/10**. Critical: **0**. High: **0**. Medium: **6**. Low: **7**.

Phần tách code làm cẩn thận: cờ cách ly giữ nguyên từng chữ, argv và thông báo lỗi của desktop không đổi, shared vẫn chạy được ở browser. Các vấn đề còn lại nằm ở **ranh giới dữ liệu cho worker (P3)**: chuỗi do admin nhập đi thẳng vào env/argv/TOML, và phần che secret chỉ phủ một nhánh lỗi. Desktop không bị ảnh hưởng. Nên sửa trước khi bắt đầu P3.

## Đã kiểm, đạt

- Cờ cách ly: `DISABLED_FEATURES`, `ENV_NAMES`, 2 lần `mcp list --json`, regex tên MCP, `-a never`, `web_search="disabled"`, `project_doc_max_bytes=0`, `agents.enabled=false`, `shell_environment_policy.*` giống HEAD từng chữ (`codex-isolation.ts:4-45`).
- Argv exec giống HEAD theo đúng thứ tự (`codex-exec.ts:19-21`; `--image` nằm trước `--output-schema` như cũ). Thông báo lỗi desktop giữ nguyên nhờ `failurePrefix`. Timeout và maxOutput vẫn lấy từ `analysisTimeoutMs`/`maxOutputBytes`. `profile || undefined` cho kết quả truthy giống `if (settings.cli.profile)`.
- Env: runner chỉ dùng `input.env`. `codexEnvironment()` chỉ đọc `process.env` khi được gọi không truyền đối số, và chỉ desktop gọi kiểu đó.
- Giới hạn output: tổng stdout+stderr bị kẹp, `pending` kẹp theo cùng mức, file kết quả đọc qua `readBoundedText`.
- Kill trên Linux: `detached` chỉ bật ngoài win32 nên Windows không đổi. `process.kill(-pid)` dùng pid âm đúng cách. ESRCH/EPERM bị bắt rồi chuyển sang `child.kill`. Test có cháu (grandchild) nhưng skip trên win32, đã ghi trong report.
- Nonce: `crypto.getRandomValues`, 128 bit, có ở Node 22/24 (Dockerfile `node:24`) và ở browser kể cả khi không phải secure context. Dữ liệu đi qua `JSON.stringify` nên không có xuống dòng thật. Có kiểm va chạm chuỗi rào.
- Settings: `apiKey` input có `nullable().optional()`. DTO admin bỏ `apiKey`, z.object tự loại khóa lạ. `resolveAiSettings` chỉ chép những khóa có trong mặc định. Các khoảng giá trị khớp bảng phase (gồm `minFreeMemoryMb` 700, 300–2048). Output content dài 4000/500/500, khớp `outfit-ops-contract.ts:52-54`.
- Shared không có `node:*` hay `child_process` (lần grep duy nhất trúng là comment trong `poster-draft-helpers.ts:69`).
- `fileStem` cho kết quả giống `path.parse().name` với các trường hợp `.bashrc`, `a.tar.gz`, `file.` và đường dẫn có `\`. Nhãn `IMAGE_CHECK_ITEMS` giống hệt danh sách cũ.
- Mọi file < 200 dòng, tên kebab-case.

## Medium (lỗi đã xác nhận / bẫy hợp đồng)

**M1. `apiKey` chứa NUL làm lộ key qua lỗi spawn**: `ai-settings-schema.ts:24`, `ai-worker-contract.ts:24`, `bounded-process.ts:30`
- `/^\S+$/` chấp nhận `\x00` (đã thử: `/^\S+$/.test('abcd\u0000efgh')` cho `true`). Worker đưa key vào env của tiến trình con, khi đó `spawn` ném `ERR_INVALID_ARG_VALUE` ngay lúc gọi, và thông báo lỗi chứa nguyên key: `...must be a string without null bytes. Received 'secret-AAAA\x00BBBB'` (đã thử bằng Node v24.15.0).
- Lỗi này đi thẳng ra từ `runBoundedProcess`, không qua bước che secret. Chuỗi trong lỗi đã bị escape thành `\x00`, nên `replaceAll(secret)` không khớp. Mẫu regex cũng không bắt được key có định dạng tuỳ ý. Kết quả: key nằm trong `job.error` và trong log.
- Sửa: dùng `/^[\x21-\x7E]+$/` (ASCII in được, cũng hợp lệ cho header HTTP) ở cả input settings lẫn hợp đồng worker.

**M2. Che secret chỉ phủ nhánh exit code**: `codex-exec.ts:26,40,43`, `codex-isolation.ts:37,44`
- Có `secrets` thì chỉ nhánh `exitCode !== 0 || runtimeFailure` được che. Các nhánh còn lại ném lỗi thô: `JSON.parse` lỗi ở dòng stdout không phải JSON (lỗi kèm khoảng 10 ký tự đầu của dòng, đã kiểm), `processLine(pending)` sau khi đóng, JSON/zod lỗi khi parse `mcp list` trong `isolateCodex` (hàm này không nhận `secrets`), và lỗi spawn đồng bộ ở M1.
- Hiện desktop có `catch` ngoài nên vẫn che theo mẫu. Worker thì phải tự nhớ che lại.
- Sửa: bọc toàn bộ `runCodexExec` (và `isolateCodex`) trong `try/catch` rồi luôn ném `new Error(redactRuntimeError(msg, secrets))`.

**M3. Lọc sự kiện cho qua khi `item` thiếu `type`**: `codex-exec.ts:27`
- Hiện chỉ chặn khi `event.item?.type` có giá trị. Nếu bản Codex sau đổi cấu trúc (vd `item.item_type`, `item.details.type` như các bản 0.4x), mọi sự kiện tool đều lọt qua. Chỗ này giống HEAD, nhưng worker chạy dữ liệu không tin cậy nên phải chặn khi không chắc.
- Sửa: `if (event.item && !ALLOWED_ITEM_TYPES.includes(String(event.item.type)))` → ném lỗi.

**M4. Thông báo lỗi có thể dài quá trần của hợp đồng worker**: `redact-secrets.ts:12` + `codex-exec.ts:43` → `ai-worker-contract.ts:48`
- Sau khi che, chuỗi bị cắt còn 2000 ký tự rồi mới ghép thêm `failurePrefix` + dấu cách, nên tổng có thể tới khoảng 2022 ký tự. Trong khi đó `aiWorkerRunResponseSchema.message` chỉ cho `max(2000)`.
- Tình huống: stderr dài, worker trả nguyên message, api parse response thất bại và coi đó là lỗi giao thức thay vì `codex_failed`.
- Sửa: cắt sau khi ghép tiền tố, hoặc worker `slice(0, 2000)`.

**M5. `baseUrl` lưu chuỗi thô, `model` không giới hạn ký tự**: `ai-settings-schema.ts:18-23,29`, `ai-worker-contract.ts:21-22`
- Bộ parse URL bỏ qua `\n` và chấp nhận `"`, nên refine cho qua, nhưng giá trị lưu xuống vẫn là chuỗi gốc. Đã thử: `new URL('https://a.com/v1"\nx=1')` hợp lệ, chuỗi gốc vẫn chứa `\n`.
- `model` nhận mọi ký tự, kể cả `"`, xuống dòng hay chuỗi bắt đầu bằng `-`. Hợp đồng worker cũng không kiểm lại https.
- P3 có ghi sẽ escape TOML (`phase-03:54`), nhưng nếu chỉ dựa một lớp đó thì một tài khoản admin bị chiếm có thể chèn `notify = [...]`, `sandbox_mode` vào `config.toml`, tức chạy được lệnh trong worker.
- Sửa: `.transform((v) => new URL(v).href)` và chặn ký tự điều khiển/`"`/`\`. Cho `model` regex `^[A-Za-z0-9][A-Za-z0-9._:/-]{0,99}$`. Dùng lại đúng schema này trong `aiWorkerRunRequestSchema`.

**M6. Tổng thời gian có thể gấp 3 lần timeout**: `codex-isolation.ts:32-33`, `codex-exec.ts:32-33`
- Mỗi lần chạy (2 lần `mcp list` + `exec`) đều được nguyên `timeoutMs`. Với `timeoutSeconds` 900 thì một job có thể chiếm worker tới 45 phút. Desktop vẫn giữ hành vi cũ, không phải lỗi P1.
- Sửa ở P3: worker tạo `AbortSignal.any([req, AbortSignal.timeout(total)])` cho cả job.

## Low / gợi ý

- L1 `bounded-process.ts:55-58`: khi tiến trình kết thúc bình thường thì không kill nhóm, nên tiến trình cháu đã đóng stdio vẫn chạy tiếp (container có `init` chỉ dọn zombie, không kill). Nên `try { process.kill(-pid, 'SIGKILL') } catch {}` trong `close` trên POSIX. Nhánh Linux vẫn chưa chạy thật lần nào, phải chạy test bị skip trong container ở P3.
- L2 `ai-feature-contract.ts:53`: `pageSize` mặc định 20 nằm cứng trong contract. Theo luật repo, page size là tham số vận hành nên phải nằm trên `/settings`; trần 100 thì giữ được.
- L3 `ai-output-schemas.ts:22,36`: `.max(30)` lặp lại giá trị `MAX_ITEMS_PER_OUTFIT` → nên dùng hằng số. JSON schema cho imageCheck thiếu `minItems: 6`, content thiếu `pattern` cho `{{link}}`, nên model không được dẫn, chỉ bị zod chặn sau (thêm lượt `invalid_output`).
- L4 `ai-prompt-builder.ts:9`: builder nhận nonce từ bên gọi; regex cho phép nonce kiểu `aaaaaaaa` (entropy thấp). Nên tự sinh bên trong và trả về `{ prompt, nonce }`, hoặc bắt buộc 32 hex.
- L5 `ai-settings-schema.ts:85`: `resolveAiSettings` không validate dữ liệu đã lưu (DB hỏng thì trả về sai kiểu). Ở P2 phải parse bằng `aiSettingsInputSchema` trước khi resolve. DTO chỉ an toàn khi api **parse** qua `adminSettingsSchema`; spread thẳng document thì lộ key.
- L6 `apps/desktop/src/main/atomic-json.ts:4`: util JSON chung của desktop giờ phụ thuộc `codex-runner` chỉ để lấy `readBoundedText`. Chấp nhận được nhưng kết dính hơi lạ.
- L7 `plan.md`: bảng Phases vẫn ghi Phase 1 "Pending", còn phase file ghi Done.

## Ghi chú (không phải lỗi)

- Lọc sự kiện tool chỉ phát hiện sau khi đã xảy ra: `item.started` có thể tới sau khi lệnh đã chạy. Lớp cách ly thật là các cờ tắt feature, sandbox read-only và container (D1).
- `IMAGE_CHECK_ITEMS` cố định trong code là câu hỏi mở số 4 của plan, đã khai.
- Số test desktop giảm từ 98 xuống 88 vì dời test sang package (tổng gộp 111). Cần chủ repo chấp nhận cách đếm gộp.

## Việc nên làm (theo ưu tiên)

1. M1 + M5: siết regex `apiKey`/`model`, chuẩn hoá `baseUrl`, dùng chung schema ở hợp đồng worker.
2. M2 + M4: `runCodexExec`/`isolateCodex` che mọi lỗi bằng `secrets`, cắt độ dài sau khi ghép tiền tố.
3. M3: lọc sự kiện theo kiểu chặn khi không chắc.
4. P3: deadline chung cho cả job (M6), kill nhóm khi kết thúc (L1), chạy test process group trên Linux.
5. L2–L7 khi tiện.

## Câu hỏi chưa chốt

- Chấp nhận đếm test desktop gộp với codex-runner (88 + 23) thay cho ngưỡng ≥ 97?
- `pageSize` của danh sách job có đưa lên Settings › AI không, hay coi 20 là mặc định kỹ thuật?
