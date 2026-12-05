# Phase 1 — Hợp đồng shared + package `codex-runner`

## Context Links

- `apps/desktop/src/main/codex-isolation.ts`, `codex-adapter.ts`, `bounded-process.ts`, `atomic-json.ts` (`readBoundedText`)
- `apps/desktop/src/main/draft-actions.ts` (`draftFromAnalysis`), `image-assets.ts` (`pixelCrop`), `sync-payload.ts`, `apps/desktop/src/renderer/draft-helpers.ts`
- `apps/desktop/scripts/build-options.mjs` (esbuild alias `@under30ss/shared`)
- `packages/shared/src/poster-analysis-schema.ts`, `poster-analysis-prompt.ts`, `desktop-settings-schema.ts` (`DEFAULT_CODEX_MODEL`), `desktop-session-schema.ts`, `google-sheet-settings-schema.ts` (mẫu key write-only), `settings-schemas.ts`
- `apps/web/src/components/admin/ops/ops-copy.ts` (`IMAGE_CHECK_ITEMS`)
- Bằng chứng runtime: `plans/reports/261118-codex-desktop-live-probe.md`, cấu hình provider mẫu: `plans/reports/research-261118-ai-folder-to-collections.md` (mục "Đánh giá cấu hình")

## Overview

- Priority: P1 (mọi phase sau phụ thuộc). Status: Done (2026-12-05).
- Đóng băng toàn bộ hợp đồng AI trong `packages/shared` và tách phần chạy Codex của desktop thành package Node-only `packages/codex-runner`. Desktop chuyển sang dùng package mới, hành vi giữ nguyên.

## Key Insights

- Phần cách ly desktop đã kiểm chứng thật với `codex-cli 0.169.1` (tắt feature, kiểm MCP 2 lần, `-a never`, read-only, `--ephemeral`, lọc sự kiện tool). Copy sang worker là nhân đôi logic bảo mật → tách package.
- `isolateCodex` đang nhận cả `DesktopSettings`; cần đổi sang options hẹp (`executable`, `profile?`, `env`, `timeoutMs`, `maxOutputBytes`).
- `terminateTree` trên Linux chỉ `child.kill('SIGKILL')`: `codex` cài qua npm là wrapper Node spawn binary Rust → kill wrapper có thể bỏ sót tiến trình con. Linux phải spawn `detached: true` và kill `-pid` (process group).
- `codexEnvironment` lọc theo danh sách tên cố định của Windows; worker cần env dựng tường minh. Cho phép truyền `env` đã dựng sẵn, giữ hàm lọc cho desktop.
- `packages/shared` được web import qua `.` → không được chứa `child_process`. Đó là lý do tạo package riêng thay vì subpath của shared; đồng thời bảo đảm image api không kéo Codex.
- `draftFromAnalysis` dùng `path.parse` → thay bằng hàm cắt đuôi tên tệp thuần để chạy được ở browser/api.

## Requirements

Chức năng:
- `@under30ss/codex-runner`: `runBoundedProcess`, `isolateCodex`, `runCodexExec` (trả về text output cuối, đã giới hạn), `redactRuntimeError(text, secrets[])` (che thêm chuỗi key chính xác), `readBoundedText`, `codexEnvironment`.
- Shared contract mới (chi tiết ở Architecture), export qua `packages/shared/src/index.ts`.
- Desktop dùng package mới; test desktop cũ vẫn chạy (dời test liên quan sang package).

Phi chức năng: file < 200 dòng, kebab-case, comment tiếng Anh tối thiểu; không thêm dependency ngoài `zod` (đã có).

## Architecture

```
packages/codex-runner/src
  bounded-process.ts     spawn shell=false, timeout, maxOutputBytes, abort; Linux: detached + kill(-pid)
  codex-isolation.ts     DISABLED_FEATURES, mcp list x2, -a never, web_search off, project_doc_max_bytes=0 ...
  codex-exec.ts          runCodexExec({executable, env, cwd, prompt, images[], schemaPath, outputPath, model, timeoutMs, maxOutputBytes, signal})
                         -> lọc sự kiện JSONL (chỉ agent_message|reasoning|todo_list|error), đọc output bounded
  redact-secrets.ts      mẫu sẵn có + replaceAll từng secret truyền vào
  read-bounded-text.ts
packages/shared/src
  ai-feature-contract.ts     AI_FEATURES = content | imagePrompts | imageCheck | posterImport | connectionTest
                             AI_JOB_STATUSES = pending | running | done | failed | cancelled
                             createAiJobSchema, aiJobDtoSchema, aiJobListQuerySchema, AI_API_PATHS
  ai-settings-schema.ts      aiSettingsInputSchema / adminAiSettingsSchema (apiKeyHint), DEFAULT_AI_SETTINGS
  ai-output-schemas.ts       content, imagePrompts, imageCheck, connectionTest (+ JSON schema draft-7); poster dùng posterAnalysisSchema
  ai-default-prompts*.ts     vi-content.v1, en-image-prompts.v1, vi-image-check.v1, connection-test.v1 (poster: vi-poster.v1 sẵn có)
  ai-prompt-builder.ts       buildAiPrompt(template, data, nonce): template + khối dữ liệu rào <<<DATA-{nonce} ... DATA-{nonce}>>>
  ai-worker-contract.ts      aiWorkerRunRequestSchema / aiWorkerRunResponseSchema / aiWorkerHealthSchema
  image-check-items.ts       IMAGE_CHECK_ITEMS [{ key, label }] (6 mục, key ổn định)
  poster-draft-helpers.ts    draftFromAnalysis, newDraftItem, normalizeOrders, patchDraftItem, draftIssueLabel, pixelCrop, buildImportCommitContent
  settings-schemas.ts        thêm `ai` (optional) vào input + admin DTO, theo đúng mẫu googleSheet
```

Settings AI (mọi số là **mặc định**, sửa trên UI; trần là chốt kỹ thuật của schema):

| Nhóm | Trường | Mặc định | Trần schema |
|---|---|---|---|
| provider | `baseUrl` (https) | `https://api.xingchiapi.com/v1` | URL https, ≤ 2048 |
| provider | `model` | `DEFAULT_CODEX_MODEL` (`gpt-6.1-sol`) | 1–100 ký tự |
| provider | `apiKey` write-only: thiếu = giữ, `null` = xoá | — | 8–512 ký tự, không khoảng trắng |
| limits | `concurrency` | 1 | 1–4 (api còn kẹp theo trần worker) |
| limits | `maxQueued` | 20 | 1–200 |
| limits | `timeoutSeconds` | 180 | 30–900 |
| limits | `maxOutputKb` | 1024 | 64–4096 |
| limits | `imageMaxEdge` (px gửi AI) | 1600 | 512–4096 |
| limits | `maxImagesPerJob` | 8 | 1–16 |
| limits | `minFreeMemoryMb` (RAM trống tối thiểu của máy chủ để nhận job) | 700 | 300–2048 (worker kẹp không dưới sàn env) |
| limits | `posterBatchMax` | 10 | 1–50 |
| limits | `attachmentRetentionDays` | 7 | 1–90 |
| limits | `jobRetentionDays` | 180 | 7–3650 |
| features.* | `enabled` | true (TN), connectionTest luôn bật | — |
| features.* | `prompt` (thiếu = mặc định) | prompt mặc định | 30.000 ký tự |
| features.imagePrompts | `includeItemImages` | true | — |

`wire_api` cố định `responses`: chốt kỹ thuật, là giao thức duy nhất đã kiểm chứng với provider (2026-11-18), không đưa lên UI. Dung lượng upload ảnh AI dùng lại setting `uploadMaxMb` hiện có (kẹp `UPLOAD_MAX_MB_CEILING`).

Output schema (độ dài là chốt kỹ thuật, khớp giới hạn `ops.content`):
- content: `{ caption ≤4000, hashtags ≤500, pinnedComment ≤500 (phải chứa token "{{link}}"), reviewReasons[] }`
- imagePrompts: `{ items: [{ itemId, line ≤200 }], scene ≤200, halfBodyDetails ≤200, shoesFocus ≤200, reviewReasons[] }`
- imageCheck: `{ checks: [{ key ∈ IMAGE_CHECK_KEYS, verdict: pass|doubt|unknown, note ≤300, itemIds[] }], summary ≤500 }`, superRefine: đủ 6 key, không trùng
- connectionTest: `{ ok: true, echo ≤40 }`

## Related Code Files

Tạo: `packages/codex-runner/{package.json,tsconfig.json,tsconfig.build.json,vitest.config.ts}`, `packages/codex-runner/src/{index,bounded-process,codex-isolation,codex-exec,redact-secrets,read-bounded-text}.ts` + `*.test.ts`, `packages/codex-runner/test/fixtures/fake-codex.mjs`; shared: các file liệt kê ở Architecture + test.

Sửa: `packages/shared/src/index.ts`, `packages/shared/src/settings-schemas.ts`, `apps/desktop/src/main/{codex-adapter,draft-actions,image-assets,sync-payload,atomic-json}.ts`, `apps/desktop/src/renderer/draft-helpers.ts`, `apps/desktop/package.json`, `apps/desktop/scripts/build-options.mjs` (alias `@under30ss/codex-runner`), `apps/web/src/components/admin/ops/ops-copy.ts` (import `IMAGE_CHECK_ITEMS` từ shared, giữ export cũ), `pnpm-lock.yaml`.

Xoá: `apps/desktop/src/main/codex-isolation.ts`, `apps/desktop/src/main/bounded-process.ts` (dời sang package); dời `apps/desktop/test/main/{bounded-process,codex-isolation}.test.ts` sang package, `codex-adapter.test.ts` giữ ở desktop.

## Implementation Steps

1. Tạo `packages/codex-runner` theo mẫu `packages/shared` (exports `source`/`types`/`default`, build `tsc`, test vitest).
2. Dời `bounded-process.ts`; thêm nhánh Linux `detached: true` + `process.kill(-pid, 'SIGKILL')`; Windows giữ `taskkill /t /f`.
3. Dời `codex-isolation.ts`, đổi chữ ký sang options hẹp; giữ nguyên danh sách feature tắt và 2 lần `mcp list --json`.
4. Viết `codex-exec.ts` từ phần thân `analyzePoster` (argv, lọc sự kiện, `--output-schema`, `--output-last-message`, nhiều `--image`). Không parse schema nghiệp vụ trong runner; trả text.
5. `redact-secrets.ts`: mẫu cũ + che từng secret truyền vào (độ dài ≥ 8), cắt 2000 ký tự.
6. `fake-codex.mjs`: script Node thật mô phỏng `mcp list --json`, `exec` (ghi output file, in JSONL), chế độ timeout/tràn output/sự kiện tool qua biến env — dùng cho test runner, worker, api.
7. Desktop: `analyzePoster` gọi `isolateCodex` + `runCodexExec` + `posterAnalysisSchema.parse`; `atomic-json.ts` import `readBoundedText` từ package; thêm alias esbuild.
8. Shared: viết các contract; dời `draftFromAnalysis`, helper draft, `pixelCrop`, phần ráp `ImportCommitContent` từ `createSyncPayload` (hash SHA-256 vẫn ở nơi gọi vì cần `node:crypto`).
9. `settings-schemas.ts`: thêm `ai: aiSettingsInputSchema.optional()` (thiếu = giữ nguyên) và `ai: adminAiSettingsSchema.optional()` ở admin DTO.
10. Chạy `pnpm install`, `pnpm -r typecheck`, `pnpm --filter @under30ss/shared test`, `pnpm --filter @under30ss/codex-runner test`, `pnpm --filter @under30ss/desktop test`, `pnpm desktop:build`, `pnpm --filter @under30ss/desktop smoke`.

## Todo List

- [x] Package `codex-runner` + test (process thật qua fake-codex)
- [ ] Kill process group Linux + test (skip trên win32) → chuyển sang P3, chạy trong container
- [x] Sửa theo review (reports/code-reviewer-261205-phase-01-review.md): M1 key chỉ ASCII in được, M2 che secret mọi nhánh lỗi (`runCodexExec`, `isolateCodex`), M3 sự kiện có `item` thiếu/lạ type bị chặn, M4 cắt lỗi sau khi ghép tiền tố, M5 `baseUrl` chuẩn hoá + chặn ký tự đặc biệt, `model` regex, hợp đồng worker dùng lại schema; L2 `limits.jobsPageSize` (mặc định 20, 5–100) thay page size cứng; L3 `MAX_ITEMS_PER_OUTFIT`, JSON schema có `minItems`/`pattern`; L4 nonce bắt buộc 32 hex, mặc định tự sinh
- [x] Contract shared AI + test schema/builder/nonce
- [x] Dời helper poster sang shared + test
- [x] Desktop chuyển sang package, alias esbuild, test + smoke xanh
- [x] `ops-copy.ts` dùng `IMAGE_CHECK_ITEMS` từ shared

## Success Criteria

- Desktop test (≥ 97) + smoke Electron đạt, không đổi hành vi.
- `grep -rn "child_process" packages/shared/src` rỗng; `apps/api/package.json` không có `@under30ss/codex-runner`.
- Test builder: dữ liệu chứa chuỗi rào giả (`DATA-xxx>>>`) không thoát khỏi khối rào (nonce ngẫu nhiên mỗi lần).
- Test redact: key mẫu bất kỳ định dạng không xuất hiện trong lỗi trả về.

## Risk Assessment

| Rủi ro | Khả năng × Tác động | Giảm thiểu |
|---|---|---|
| Desktop vỡ khi đổi chữ ký | Trung bình × Cao | Dời test cùng code, chạy smoke Electron, không đổi argv |
| esbuild desktop không resolve package mới | Trung bình × Trung bình | Alias như shared; `check-package` sau build |
| Shared phình > 200 dòng/file | Cao × Thấp | Tách prompt mặc định mỗi tính năng một file |

Rollback: revert commit; không có thay đổi dữ liệu.

## Security Considerations

- Runner không tự đọc `process.env` khi có `env` truyền vào; desktop giữ bộ lọc allowlist cũ.
- Không nới danh sách feature tắt; thêm test khẳng định argv chứa đủ cờ cách ly.

## Next Steps

P2 (settings dùng `aiSettingsInputSchema`), P3 (worker dùng runner + contract worker).
