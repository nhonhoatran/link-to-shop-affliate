# Phase 5 — Smoke thật với provider

## Context Links

- `plans/reports/261118-codex-desktop-live-probe.md` (desktop: ~50 s/poster, 1 lượt timeout 240 s)
- `docs/deployment-guide.md`, memory vận hành: stack local chạy Docker trong WSL
- P3 (worker), P4 (nút "Kiểm tra kết nối", `/admin/ai-jobs`)

## Overview

- Priority: P1. Status: **Tạm dừng** (task đóng 2026-12-06, không triển khai AI). Trước đó: Blocked — chờ chủ repo nhập API key mới trong Settings › AI (không dùng key từng xuất hiện trong hội thoại, xem `plans/reports/research-261118-ai-folder-to-collections.md` dòng 28–36).
- Xác minh trên provider thật các giả định mà test với Codex giả không chứng minh được, và đo tài nguyên.

## Key Insights

- Key chỉ được nhập qua UI Settings, không qua shell/env/file → không lộ trong lịch sử lệnh.
- Không có số đo nào trước đây cho: nhiều `--image`/lượt qua gateway, Codex trong container read-only, RAM thật trên máy 2,9 GB, sandbox trên kernel 4.15.

## Requirements

Đo và ghi bằng chứng (đã che secret) cho:
1. `connectionTest` thành công trên stack local (WSL) với key mới.
2. Mỗi schema output (content, imagePrompts có 3 ảnh, imageCheck có 7 ảnh, poster 1 ảnh) chạy 1 lượt với dữ liệu mẫu: exit, thời lượng, JSON hợp lệ.
3. Peak RAM worker + api trong lúc chạy (`docker stats --no-stream` lấy mẫu mỗi 2 s).
4. Trên **server production** (không deploy app, không đưa key): build image `ai-worker`, chạy container tạm cùng cờ bảo mật, ghi `codex --version`, `uname -r`, và kết quả lệnh kiểm sandbox Linux của Codex nếu bản 0.169.1 có (tra `codex --help`/`codex sandbox --help` trong image; chưa kiểm chứng tên lệnh). Kết luận chỉ để ghi tài liệu; thiết kế không phụ thuộc vào kết quả.
5. Hủy giữa chừng: tiến trình Codex biến mất khỏi `ps` trong container < 2 s.
6. **Ép tràn RAM trên server** (container worker tạm, đủ cờ của compose, không key): chạy một tiến trình ngốn RAM vượt `mem_limit` bên trong → container bị kill hoặc tiến trình bị kill, `free -m` của máy không tụt xuống swap đáng kể, `curl -sI https://under30ss.com` vẫn 200 trong suốt lúc thử, `docker inspect` mongo vẫn `healthy`. Kiểm `cat /sys/fs/cgroup/memory/docker/<id>/memory.swappiness` = 0 và `oom_score_adj` = 1000 (chưa kiểm chứng `mem_swappiness` có hiệu lực khi thiếu swap accounting — bước này xác nhận).
7. Chốt chặn RAM: đặt tạm `minFreeMemoryMb` cao hơn `MemAvailable` → job nhận 503 `low_memory`, quay về `pending`; trả lại giá trị → job tự chạy.

## Architecture

Không thêm code sản phẩm. Dùng UI + API thật; script phụ trợ (nếu cần) `scripts/ai/ai-live-smoke.ts` gọi API admin bằng cookie phiên của tài khoản e2e, không đọc key.

## Related Code Files

Tạo: `plans/261205-0957-server-codex-ai-features/reports/ai-live-smoke-local.md`, `ai-live-smoke-server-kernel.md`, ảnh/JSON evidence đã che. Tuỳ chọn: `scripts/ai/ai-live-smoke.ts`.

## Implementation Steps

1. Dựng stack local trong WSL có `ai-worker` (P3); đăng nhập admin.
2. Chủ repo nhập key mới tại Settings › AI → Lưu. (Bước chặn.)
3. Bấm "Kiểm tra kết nối"; ghi kết quả.
4. Chạy 4 lượt mẫu (outfit seed demo + 2 poster mẫu đã dùng ngày 2026-11-18); xem `/admin/ai-jobs`.
5. Lấy mẫu `docker stats`; thử hủy 1 lượt; kiểm `ps` trong worker.
6. Kiểm rò rỉ: `grep` key (chủ repo tự chạy, không in key ra hội thoại) trên `docker logs` api/worker, dump `ai_jobs`.
7. Server: build image worker, chạy container tạm kiểm `codex --version` + lệnh sandbox; xoá container/image tạm.
8. Ghi báo cáo; nếu gateway không nhận nhiều ảnh → hạ mặc định `maxImagesPerJob` và ghi vào câu hỏi mở.

## Todo List

- [ ] Key mới đã nhập (chủ repo)
- [ ] connectionTest đạt
- [ ] 4 schema đạt hoặc ghi rõ lỗi
- [ ] Số đo RAM/thời lượng
- [ ] Kết quả kernel 4.15 trên server
- [ ] Bài ép tràn RAM: site vẫn 200, mongo healthy
- [ ] Chốt chặn `minFreeMemoryMb` hoạt động
- [ ] Không rò rỉ key

## Success Criteria

- Mỗi tính năng có ít nhất 1 lượt `done` với JSON hợp lệ, hoặc lỗi được ghi kèm hướng xử lý.
- Peak RAM worker < `mem_limit` mặc định với `concurrency=1`; nếu vượt, đề xuất mặc định mới trước P6.
- Không có key trong log, DB, evidence.

## Risk Assessment

| Rủi ro | K × T | Giảm thiểu |
|---|---|---|
| Gateway từ chối ảnh/Structured Output | Trung bình × Cao | Ghi lỗi; TN2/TN4 có chế độ ít ảnh; poster đã từng chạy qua desktop |
| Timeout như lượt 240 s trước | Trung bình × Trung bình | Thời lượng thật quyết định mặc định `timeoutSeconds` |
| OOM trên server | Thấp × Cao | Bài ép tràn chỉ chạy trong container tạm có `mem_limit`; theo dõi `free -m` + site mỗi 2 s, dừng ngay nếu site không trả 200. Build image worker khi không có build nào khác chạy |

Rollback: không thay đổi sản phẩm.

## Security Considerations

- Key không đi qua shell, chat, file evidence. Evidence chỉ lưu 4 ký tự cuối nếu cần.
- Container tạm trên server chạy cùng cờ `--read-only --cap-drop ALL --security-opt no-new-privileges`, không mount gì.

## Kết quả trên server (2026-12-05)

Đã build image worker và chạy bài thử ép tràn RAM trong container tạm (`reports/ai-live-smoke-server-kernel.md`). Kết quả:
- `mem_limit` 768 MB không chặn swap: tiến trình lên tới ~4,7 GB, đầy swap của máy rồi mới bị kill. Site và MongoDB không bị ảnh hưởng.
- `swappiness 0` chặn đúng ở ~700 MB, nhưng Docker Compose bỏ giá trị 0.

Quyết định: giữ worker tắt cho tới khi bật `swapaccount=1` (cần khởi động lại server) và đặt `memswap_limit`. Các mục smoke có key vẫn chờ.

## Next Steps

Mở khoá phần "nghiệm thu thật" của P6–P9; tinh chỉnh prompt mặc định nếu output kém.
