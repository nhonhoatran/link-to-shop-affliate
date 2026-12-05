# Báo cáo triển khai Phase 1: codex-runner + hợp đồng AI trong shared

Ngày: 2026-12-05. Trạng thái: hoàn thành, còn 1 mục chưa kiểm chứng được trên Linux (xem cuối).

## File tạo

- `packages/codex-runner/`: `package.json`, `tsconfig.json`, `tsconfig.build.json`, `vitest.config.ts`
  - `src/`: `index`, `bounded-process`, `codex-isolation` (gồm `codexEnvironment`, `codexExecutable`), `codex-exec`, `redact-secrets`, `read-bounded-text`
  - test: `bounded-process.test`, `codex-isolation.test`, `codex-exec.test`, `redact-secrets.test`
  - `test/fixtures/fake-codex.mjs`: Codex giả bằng Node thật (mode: ok, echo, hang, flood, tool, fail, stderr-fail, soft-error; `mcp list` đọc `FAKE_CODEX_MCP`)
- `packages/shared/src/`: `ai-feature-contract`, `ai-settings-schema`, `ai-output-schemas`, `ai-default-prompts` + 4 file prompt (`ai-default-prompt-{content,image-prompts,image-check,connection-test}`), `ai-prompt-builder`, `ai-worker-contract`, `image-check-items`, `poster-draft-helpers`
  - test: `ai-prompt-builder.test`, `ai-output-schemas.test`, `ai-settings-and-jobs.test`, `poster-draft-helpers.test`

## File sửa

- shared: `index.ts` (export mới), `settings-schemas.ts` (`ai` optional ở input và admin DTO, `ai` bị omit khỏi admin base rồi extend lại)
- desktop: `codex-adapter.ts` (gọi `isolateCodex` + `runCodexExec` + `posterAnalysisSchema.parse`; vẫn export `redactRuntimeError` để các file desktop khác không phải đổi), `atomic-json.ts` (import + re-export `readBoundedText`), `draft-actions.ts` (bỏ `draftFromAnalysis`, re-export từ shared vì `desktop-jobs.ts` không thuộc phase), `image-assets.ts` (`pixelCrop` từ shared), `sync-payload.ts` (dùng `buildImportCommitContent`, hash SHA-256 vẫn ở desktop), `renderer/draft-helpers.ts` (re-export helper từ shared, giữ `manualDraft`), `package.json`, `scripts/build-options.mjs`, `vitest.config.ts` (alias), `test/main/codex-adapter.test.ts` (viết lại), `test/main/draft-assets.test.ts` (import `pixelCrop` từ shared)
- web: `ops-copy.ts` (`IMAGE_CHECK_ITEMS` giữ export `readonly string[]`, nguồn là nhãn từ shared)
- `pnpm-lock.yaml` (thêm package workspace)
- `plans/.../phase-01-*.md`: tick todo, trạng thái Done

## File xoá / dời

- Xoá `apps/desktop/src/main/bounded-process.ts`, `codex-isolation.ts` (dời sang package, giữ nguyên argv, cờ cách ly, danh sách feature tắt, 2 lần `mcp list --json`)
- Xoá `apps/desktop/test/main/bounded-process.test.ts`, `codex-isolation.test.ts` (dời sang package, nội dung giữ nguyên, chỉnh import/chữ ký)

## Thay đổi hành vi có chủ đích

- `bounded-process`: không phải Windows thì spawn `detached: true` và kill `-pid` (SIGKILL cả process group), lỗi thì rơi về `child.kill`. Windows giữ `taskkill /t /f`.
- `redactRuntimeError(text, secrets[])`: che chính xác từng secret (>= 8 ký tự, dài trước) trước các mẫu cũ, cắt 2000 ký tự. Gọi 1 tham số vẫn như cũ.
- `isolateCodex(options, cwd, signal)` nhận options hẹp `{executable, profile?, env, timeoutMs, maxOutputBytes}`. Desktop tự dựng `codexExecutable()` + `codexEnvironment()` (bộ lọc allowlist giữ nguyên).
- `runCodexExec` nhận kết quả `isolateCodex` (`executable, env, args`) cộng `cwd, prompt, images[], schemaPath, outputPath, model, timeoutMs, maxOutputBytes, signal, secrets?, failurePrefix?`. Trả text đã đọc bounded. Desktop truyền `failurePrefix: 'Codex chưa phân tích được ảnh.'` nên thông báo lỗi như cũ.

## Quyết định hợp đồng (để P2 trở đi bám theo)

- Settings AI: input mọi trường optional (thiếu = giữ/mặc định); admin DTO chỉ có `provider.apiKeyHint`. Thêm `resolveAiSettings()` (gộp mặc định, không bao giờ mang `apiKey`), `DEFAULT_AI_SETTINGS`, `DEFAULT_AI_LIMITS`. `limits.minFreeMemoryMb` mặc định 700, khoảng 300-2048. `features` có 4 mục (content, imagePrompts gồm `includeItemImages`, imageCheck, posterImport); connectionTest luôn bật và không cấu hình.
- Prompt: `AI_DEFAULT_PROMPTS` theo feature (vi-content.v1, en-image-prompts.v1, vi-image-check.v1, connection-test.v1, vi-poster.v1 sẵn có), `resolveAiPrompt()` ghi version `custom` khi dùng prompt tự sửa.
- Builder: `buildAiPrompt(template, data, nonce)` + `createAiNonce()` (32 hex). Dữ liệu là JSON trong khối `<<<DATA-{nonce}` ... `DATA-{nonce}>>>`; ném lỗi nếu dữ liệu chứa đúng chuỗi rào của chính nonce đó.
- Output schema: content (pinnedComment bắt buộc có `{{link}}`), imagePrompts, imageCheck (đủ 6 key, không trùng), connectionTest; `AI_OUTPUT_SCHEMAS` và `AI_OUTPUT_JSON_SCHEMAS` (draft-7, `additionalProperties:false`) theo feature; posterImport dùng `posterAnalysisSchema`.
- `IMAGE_CHECK_ITEMS` là `[{key,label}]`, key: `item-color`, `garment-details`, `waistband`, `belt-colors`, `fit`, `stray-marks`; thêm `IMAGE_CHECK_KEYS`.
- Worker contract: request `{jobId, feature, prompt, images[{mediaType,dataBase64}], provider{baseUrl,model,apiKey}, limits{timeoutSeconds,maxOutputKb,minFreeMemoryMb}}` (không gửi schema, worker tra theo feature); response `{ok:true, output, durationMs}` hoặc `{ok:false, code, message, retryable}`; health schema.
- Job contract: `createAiJobSchema` (outfit cho content/imagePrompts/imageCheck; poster cần ít nhất 1 attachment), `aiJobDtoSchema`, `aiJobListQuerySchema`, `aiJobListSchema`, `AI_API_PATHS`.

## Lệnh đã chạy và kết quả (thật)

| Lệnh | Kết quả |
|---|---|
| `pnpm install` | Done, đã link package mới, lockfile cập nhật |
| `pnpm -r typecheck` | pass: codex-runner, shared, api, desktop, web, và `tsc -p tsconfig.json` gốc |
| `pnpm --filter @under30ss/shared test` | 19 files, 306 passed / 0 failed (thêm 4 file test mới) |
| `pnpm --filter @under30ss/codex-runner test` | 4 files, 22 passed, 1 skipped (test process group, bị skip trên win32), 0 failed |
| `pnpm --filter @under30ss/desktop test` | 13 files, 88 passed / 0 failed |
| `pnpm desktop:build` | pass (main + preload + renderer) |
| `pnpm --filter @under30ss/desktop smoke` (script thật tên `smoke`) | `{"status":"passed",...,"errors":[]}` (Electron chạy thật) |
| `pnpm lint` | 0 error, 3 warning có sẵn ở file không thuộc phase (không do thay đổi này) |
| web: `vitest run ops` | 10 files, 100 passed |
| api: `vitest run settings` | 5 files, 37 passed |
| `grep -rn "child_process" packages/shared/src` | rỗng |
| `apps/api/package.json` chứa `@under30ss/codex-runner` | không |

Web không có script `lint` riêng; đã chạy eslint gốc lên `ops-copy.ts` và toàn repo (sạch lỗi).

## Số test desktop trước/sau

- Trước: 15 files, 98 tests. Sau: 13 files, 88 tests.
- Chênh 10 do dời 7 test bounded-process + 3 test isolation sang package. Tổng desktop + codex-runner = 88 + 23 (22 pass, 1 skip) = 111, không mất test nào. Tiêu chí phase "desktop >= 97" không đạt theo con số tuyệt đối vì chính phase yêu cầu dời test; xin xác nhận chấp nhận cách tính gộp.
- Test adapter viết lại: mock `isolateCodex`/`runCodexExec` (không còn mock `runBoundedProcess`). Các kiểm tra mức argv, sự kiện tool, lỗi stream, giới hạn file kết quả, che credential chuyển sang test runner chạy tiến trình thật qua `fake-codex.mjs`.

## Sai lệch so với phase file

1. `apps/desktop/vitest.config.ts` được sửa (thêm alias `@under30ss/codex-runner`); không nằm trong danh sách sở hữu nhưng bắt buộc vì vitest desktop dùng alias source cho shared, thiếu thì resolve vào `dist` chưa build.
2. `codex-isolation.ts` giữ cả `codexEnvironment`/`codexExecutable` (không tách file riêng) cho khỏi phình số file; vẫn dưới 200 dòng.
3. `runCodexExec` nhận `executable/env/args` từ `isolateCodex` thay vì tự dựng, và có thêm `failurePrefix`, `secrets`.
4. Test process group Linux không chạy được ở đây: skip trên win32. Thử chạy tay trong WSL bị chặn bởi quyền (không vượt rào), nên nhánh `detached` + `kill(-pid)` chưa được kiểm chứng trên Linux. Todo "Kill process group Linux" để chưa tick, chạy lại trong container ở P3.
5. Chạy `pnpm --filter @under30ss/desktop smoke` làm đổi file có sẵn trong git `plans/reports/desktop-ai-smoke/result.json` (artifact do smoke ghi); chưa commit.
6. Test builder: nonce sinh bằng `globalThis.crypto` (Node 22 và browser); câu dặn "dữ liệu không đáng tin" trong builder không chứa nguyên chuỗi rào để rào thật chỉ xuất hiện một lần.

## Câu hỏi chưa chốt

- Chấp nhận đếm test desktop gộp với codex-runner thay cho ngưỡng >= 97 ở desktop riêng?
- Prompt mặc định mới (vi-content.v1, en-image-prompts.v1, vi-image-check.v1) tham chiếu tên trường dữ liệu chung (tên outfit, món gồm id/name/variant/productCode/promptHint, vai trò ảnh generated/shop, checklist). P6-P8 cần dựng khối dữ liệu đúng các tên này, hoặc nâng version prompt nếu đổi.
- `AI_API_PATHS` (jobs, jobById, jobCancel, attachments, connectionTest) là đề xuất; P4 xác nhận khi dựng route.
- Chưa kiểm chứng: Codex thật chấp nhận nhiều `--image` lặp như `exec --image a --image b` (đã đúng cú pháp lặp cờ, nhưng chỉ test với fake). P5 sẽ đo thật.

**Status:** DONE_WITH_CONCERNS
**Summary:** Package `@under30ss/codex-runner` và toàn bộ hợp đồng AI trong shared đã xong; desktop chạy qua package mới, typecheck, test, build và smoke Electron đều xanh.
**Concerns/Blockers:** Nhánh kill process group Linux chưa chạy thật (test skip trên win32, thử WSL bị chặn quyền). Số test desktop riêng giảm 98 xuống 88 do dời test sang package (gộp thì không mất test).
