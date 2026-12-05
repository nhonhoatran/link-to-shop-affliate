# Tester: xác minh Phase 01 (shared contract + package codex-runner + desktop)

Ngày: 2026-12-05. Phạm vi: working tree chưa commit. Không commit, không đụng server/.env.

## 1. Kết quả lệnh

| Lệnh | Kết quả |
|---|---|
| `pnpm -r typecheck` | Pass. 5 package, exit 0 |
| `pnpm -r test` | FAIL (exit 1). Lý do: api worker crash, web timeout 1 test. Chạy lại riêng từng package ở mục 1.1 |
| `pnpm lint` | Pass. 0 error, 3 warning ngoài phạm vi (`apps/api/src/config/env-config.ts`, `apps/web/test/admin/outfit-editor.test.tsx` x2) |
| `pnpm desktop:build` | Pass. exit 0, không có warning mới |
| `pnpm --filter @under30ss/desktop smoke` | Pass. `{"status":"passed","errors":[]}` |
| Restore `plans/reports/desktop-ai-smoke/result.json` | Đã `git checkout --`, file trở về bản tracked |

### 1.1 Test theo package

| Package | Lần chạy full workspace | Chạy riêng | Ghi chú |
|---|---|---|---|
| shared | 306/306 pass (19 file) | - | |
| codex-runner | 22 pass, 1 skip | 23 pass, 1 skip sau khi thêm test ở mục 3 | 1 test mới đỏ, xem mục 4 |
| desktop | 88/88 pass (13 file) | - | Xem mục 2 về số lượng |
| web | Timeout 5 s 1 test (`settings-google-sheet-fields.test.tsx`, "sends the ID from a pasted link...") | 142 file, 1031/1031 pass | Flaky do tải máy, không liên quan phase |
| api | Worker crash, exit 3221226505, lần 1 trên `import-media-session`, lần 2 trên `google-sheet-sync`, lần 3 trên `auth-cookie-flags` | 58/59 file, 496-500/502 tests | Crash ngẫu nhiên theo file, chạy `--no-file-parallelism` vẫn crash |

Xử lý crash api: chạy riêng 3 file đã từng crash (`import-media-session`, `google-sheet-sync`, `auth-cookie-flags`) có 24/24 pass. `api` không import `codex-runner` hay module đổi trong phase (đã grep). Nguyên nhân gốc chưa xác định. Máy còn ~9 GB RAM trống nên không phải thiếu RAM. Chưa kiểm tra có crash ở HEAD không, vì cần worktree riêng.

## 2. Số lượng test desktop

- Criterion ghi "desktop test ≥ 97". Hiện 88, không đạt theo nghĩa đen.
- Nguyên nhân: 10 case đã dời sang `packages/codex-runner` (bounded-process 7, codex-isolation 3). Đếm tĩnh `it(`/`test(` ở HEAD: 90, hiện: 80 (trong đó `codex-adapter.test.ts` có 6 case, giữ nguyên số).
- Tổng trên các package sau phase: shared 306 + codex-runner 25 + desktop 88 (tính cả test mới và 1 skip).
- Đây là phản ánh việc dời test, không phải mất test. Mốc "≥ 97" có lẽ tính trước khi dời.

## 3. Không mất test khi dời

Đã so `git show HEAD:...` với package mới. Mọi `it(...)` đều có tên giống hệt ở vị trí mới.

- `bounded-process.test.ts` (HEAD 7 case): đủ 7 ở `packages/codex-runner/src/bounded-process.test.ts`. Thêm 1 case mới: kill process group, `it.skipIf(win32)`.
- `codex-isolation.test.ts` (HEAD 3 case): đủ 3 ở `packages/codex-runner/src/codex-isolation.test.ts`. Thêm 1 case mới (mục 4).
- Không case nào thiếu.

## 4. Coverage theo criterion của phase

| Criterion | Test hiện có | Kết quả |
|---|---|---|
| Nonce fence: data có fence giả `DATA-xxx>>>` không thoát khối | `packages/shared/src/ai-prompt-builder.test.ts` ("keeps a forged closing fence...", "refuses data that already contains its own fence") | Đủ |
| Redact: secret không xuất hiện trong lỗi trả về | `redact-secrets.test.ts` (pattern + exact); `codex-exec.test.ts` ("rejects tool events and fatal stream errors...") | Có lỗ hổng, xem BUG-1 |
| Argv có đủ cờ cách ly | Cũ chỉ kiểm 6/15 feature tắt. **Đã thêm** `codex-isolation.test.ts`: "passes every disabled feature and the no-daemon flag to both probes..." | Đủ sau khi thêm |
| imageCheck: đủ 6 key, không trùng | `packages/shared/src/ai-output-schemas.test.ts` | Đủ |
| content: pinnedComment phải có `{{link}}` | `ai-output-schemas.test.ts` | Đủ |
| settings `ai` optional; apiKey write-only (thiếu = giữ, null = xoá) | `packages/shared/src/ai-settings-and-jobs.test.ts` ("accepts a partial input...", "never exposes the key in the admin DTO") | Đủ ở tầng schema. Ngữ nghĩa "giữ" thật sự nằm ở lưu trữ (P2), chưa test được ở đây |
| minFreeMemoryMb mặc định 700, khoảng 300–2048 | `ai-settings-and-jobs.test.ts` ("defaults match the plan...", "enforces key, URL and range ceilings") | Đủ |

### Gap chưa cover được

- Nhánh Linux của kill process group (`process.kill(-pid, 'SIGKILL')`) chỉ chạy trên Linux. Trên win32 bị skip. Theo todo của phase, chạy lại trong container ở P3. Chưa xác minh.

## 5. BUG-1 (cần sửa trước khi đóng Phase 01)

- Vị trí: `packages/codex-runner/src/codex-exec.ts`, hàm `processLine`, `JSON.parse(line)` không có try/catch.
- Hậu quả: `SyntaxError` của V8 trích 10 ký tự đầu của dòng lỗi trong message. Lỗi này đi qua `bounded-process.ts` (`stop(error.message)`) rồi `reject` trực tiếp, không qua `redactRuntimeError`. Nếu codex in dòng không phải JSON chứa key, key lọt vào lỗi trả về. Secret dài hơn 10 ký tự vẫn lộ 10 ký tự đầu, không bị exact-match che.
- Tái hiện: test mới `scrubs exact secrets from a non-JSON stdout line that breaks the event parser` (`codex-exec.test.ts`), fixture mode `raw-line` (`test/fixtures/fake-codex.mjs`). Kết quả:
  `expected 'Unexpected token 'A', "Ab3dE6fG g".…' not to contain 'Ab3dE6fG'`
- Đề xuất sửa (không làm, theo quy định tester): bọc `JSON.parse` trong `processLine` bằng try/catch, ném lỗi tiếng Việt không kèm nội dung dòng; hoặc áp `redactRuntimeError(message, input.secrets)` cho mọi nhánh reject trong `runCodexExec`.
- Test này được giữ đỏ, không skip, không đổi kỳ vọng. Hệ quả: `pnpm -r test` và `pnpm --filter @under30ss/codex-runner test` sẽ đỏ cho tới khi sửa.

## 6. File tester đã đổi

- `packages/codex-runner/test/fixtures/fake-codex.mjs`: thêm mode `raw-line` (chỉ phục vụ test).
- `packages/codex-runner/src/codex-exec.test.ts`: thêm 1 test (đỏ, BUG-1).
- `packages/codex-runner/src/codex-isolation.test.ts`: thêm 1 test argv (xanh).
- Không đổi file implementation.

## 7. Build và phụ thuộc

- Typecheck và eslint của `packages/codex-runner` sau khi sửa test: exit 0.
- Desktop build và smoke đạt. Smoke không gây lỗi, chỉ ghi lại timestamp file đã được khôi phục.

**Status:** DONE_WITH_CONCERNS
**Summary:** Typecheck, lint, desktop build và smoke đều xanh; test shared/codex-runner/desktop/web xanh, api chỉ crash worker ngẫu nhiên và pass khi chạy riêng. Phát hiện BUG-1 (lỗi JSON.parse làm lộ secret chưa redact) được giữ đỏ, nên Phase 01 chưa nên đánh dấu Done.
**Concerns/Blockers:**
- BUG-1 trong `codex-exec.ts` (mục 5), đỏ, cần sửa implementation.
- Desktop 88 test, dưới mốc "≥ 97" (mục 2), do dời 10 case.
- Api worker crash ngẫu nhiên, exit 3221226505, nguyên nhân chưa rõ.
- Nhánh kill process group Linux chưa được test trên máy này.

## Câu hỏi chưa giải quyết

- Crash worker api (exit 3221226505) có xuất hiện ở HEAD không? Chưa đo.
- Số test desktop ở HEAD khi chạy thật chưa đo, mới suy ra 88 + 10 = 98 từ đếm tĩnh.
