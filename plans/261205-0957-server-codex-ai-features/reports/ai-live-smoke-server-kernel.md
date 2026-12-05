# P5 — Kiểm worker AI trên server production (2026-12-05)

Không đưa key, không bật worker. Chỉ build image và chạy container tạm, đã xoá sau khi kiểm.

## Phiên bản
- Kernel `4.15.0-213-generic`, cgroup v1. Boot không có `swapaccount=1`.
- Image `under30ss-ai-worker`: `codex-cli 0.169.1`, Node `v24.23.0`. Có lệnh `codex sandbox`.

## Thử ép tràn RAM
Container tạm chạy cùng cờ với compose: `--read-only`, `--cap-drop ALL`, `no-new-privileges`, `--memory 768m`, `--oom-score-adj 1000`, `--pids-limit 256`, `--cpus 1.5`. Bên trong là một tiến trình xin thêm 64 MB mỗi 0,3 s.

| Lần | swappiness | Kết quả |
|---|---|---|
| 1 | 1 (như compose) | Tiến trình lên tới ~4,7 GB vì tràn sang swap. Swap máy tăng từ 60 MB lên 3,8 GB, sau 22 s mới bị OOM kill. Site trả 200 suốt lúc thử, MongoDB healthy, swap trả lại sau khi kill. |
| 2 | 0 (`docker run`) | OOM kill ở ~704 MB sau 6 s. Swap không tăng, site 200, MongoDB healthy. |

`oom_score_adj` = 1000 có hiệu lực: kernel chọn đúng worker để kill.

## Kết luận
- `mem_limit` không chặn swap, vì kernel thiếu swap accounting (Docker cảnh báo "Memory limited without swap").
- Docker Compose v2.29.7 bỏ `mem_swappiness: 0`: đã kiểm, `HostConfig.MemorySwappiness=<nil>`, cgroup nhận lại 10 của máy. Vì vậy không đặt 0 qua compose được.
- Cách sửa bền: thêm `swapaccount=1` vào GRUB, khởi động lại máy, rồi đặt `memswap_limit` bằng `mem_limit` cho `ai-worker`.
- Quyết định ngày 2026-12-05: **giữ worker tắt** cho tới khi xử lý xong chuyện swap. Chưa sửa GRUB, chưa khởi động lại.

## Còn mở
- Chọn giờ khởi động lại server để bật `swapaccount=1`. Sau đó chạy lại bài thử với `memswap_limit`, rồi mới bật worker và nhập key mới.
