# Code review — Phase 4 (hàng đợi job AI, ảnh đính kèm, UI job)

Phạm vi: commit 5ac5cc2 (api, 33 file) và e820a80 (web, 23 file). Typecheck api qua.

## Đánh giá chung

Bảo vệ bí mật tốt: lỗi transport chỉ trả mã cố định, log chỉ in `error.name`, `job.error` qua `redactRuntimeError`, DTO không có `input`/`providerHost`. Mọi route sau `requireAdmin`; miễn JSON-only khớp chính xác path upload; origin check vẫn chạy trước.

## High

- **H1 — promise job reject không ai bắt có thể làm sập API** (`ai-job-dispatcher.ts`): `runJob(...).finally(...)` không có `.catch`; nếu `finish()` rồi `fail()` cùng lỗi do Mongo chập chờn thì Node 24 thoát tiến trình (`--unhandled-rejections=throw`) → site sập. Sửa: `.catch` log tên lỗi; thêm test.

## Medium

- **M1** — `start()` lỗi (recovery/cleanup throw) thì dispatcher không bao giờ chạy; job nằm `pending` mãi. Sửa: `dispatcher.start()` trong `finally`.
- **M2** — không có nhịp tick định kỳ sau khi `tick` lỗi; job bị worker từ chối (`low_memory`) quay lại hàng đợi vô hạn. Sửa: re-arm khi lỗi và khi còn pending; trần thời gian chờ lấy từ Settings.
- **M3** — payload (base64 tới ~40 MB) và body Buffer bị giữ suốt thời gian job chạy, nhân theo số job đồng thời. Sửa: dựng body Buffer trong chuỗi tuần tự, bỏ tham chiếu ảnh, không giữ body sau khi gửi.
- **M4** — trần 100 MP mỗi ảnh vẫn cho đỉnh RAM vài trăm MB (HEIF/PNG nén mạnh). Sửa: trần megapixel riêng cho AI lấy từ Settings, kiểm ở upload và dùng làm `limitInputPixels`.
- **M5** — huỷ thua race (job vừa bị claim hoặc vừa xong) vẫn trả 200 và web báo "Đã huỷ". Sửa server (đọc lại, chuyển nhánh running hoặc 409) và web (kiểm status trước khi báo).
- **M6** — `useAiJob` dừng poll vĩnh viễn sau 3 lỗi liên tiếp → UI kẹt "AI đang làm…". Sửa: poll tiếp với backoff, vẫn hiện lỗi.

## Low

- L1: worker trả 503/401/413 trước khi đọc body → client trên Windows nhận `ECONNRESET`; fake worker luôn đọc hết body nên test không phủ đường này. Đề xuất: coi `ECONNRESET`/`EPIPE` lúc đang gửi body là `busy` retryable; thêm chế độ fake worker trả lời trước khi đọc.
- L2: `getObject` vượt `maxBytes` không huỷ stream Body → có thể cạn pool socket S3.
- L3: token worker chưa nằm trong danh sách secret khi redact.
- L4: ngân sách payload tính `prompt.length` theo ký tự thay vì byte.
- L5: ảnh hỏng chỉ lộ ra lúc normalize với thông báo chung chung.
- L6: job bị huỷ khi đang chờ dựng payload vẫn dựng payload.
- L7: race lúc shutdown — job vẫn có thể được claim sau `stop()`.
- L8: thiếu worker nhưng job cũ báo "Chưa có API key".
- L9: kiểm `maxQueued` không nguyên tử; `retry` bấm đúp tạo 2 job.
- L10: N+1 `countDocuments` cho dòng pending — chấp nhận được.
- L11: route content đọc trọn ảnh vào Buffer — chấp nhận được (chỉ admin).
- L12: `putObject` thành công nhưng tạo doc lỗi → object S3 mồ côi.
- L13: retry dùng lại input cũ — đúng spec, lưu ý cho P6–P9.

## Web — đạt

Poll dừng khi unmount và khi job kết thúc; redirect 401 ổn định; response muộn bị bỏ qua; `/admin/ai-jobs` render server-side, lọc/phân trang qua URL; hộp xác nhận đóng khi trạng thái đổi.

## Crash Windows 3221226505 (0xC0000409) — giả thuyết, chưa kiểm chứng

- A: `http.globalAgent` keep-alive + abort/destroy socket lúc teardown (thử `agent: false`).
- B: sharp/libvips khi tiến trình fork thoát (test ảnh duy nhất chạy resize thật).
- C: tác vụ dở lúc teardown (timer fake worker, tick chờ Mongo).

## Kiểm đầu-cuối trên Docker local (2026-12-05, sau review)

Api build từ Dockerfile mới chạy được; `GET /api/admin/ai/status` trả `hasApiKey`, `workerConfigured`, `codexVersion 0.169.1`; job `connectionTest` đi trọn api → worker → Codex → HTTPS thật (host thử trả 404 → job `failed`, 10 s, lỗi đã che); tính năng chưa đăng ký → 400 "Tính năng AI này chưa sẵn sàng"; key thử không xuất hiện trong response, `ai_jobs`, log api và log worker. Khối `ai` tạm trong settings local đã được xoá sau khi thử.

## Câu hỏi còn mở (đã chốt)

- `ECONNRESET` lúc đang gửi body → coi là `busy` retryable (giữ worker trả lời sớm để không đọc 40 MB khi bận).
- Trần megapixel và trần thời gian chờ → đưa vào Settings › AI (luật cấu hình động).
