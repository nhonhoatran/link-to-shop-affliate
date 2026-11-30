# Phase 07 — Tích hợp, kiểm thử, review, tài liệu

## Context Links
- [plan.md](./plan.md) · phase 01–06 · `docs/system-architecture.md`, `docs/project-changelog.md`, `docs/development-roadmap.md`, `docs/deployment-guide.md`, `docs/code-standards.md`

## Overview
- Priority P1. Status: Done. Owner: phiên chính (+ tester, code-reviewer, docs-manager).

## Key Insights
- E2E Playwright cần stack compose ở `:8080`. Docker không có trong Git Bash; kiểm qua WSL. Không có stack → ghi rõ phần chưa kiểm.

## Requirements
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` đạt.
- E2E mới (khi có stack): `/<số>` mở đúng outfit, giá trên thẻ; nhập tab product rồi thấy giá trên trang; tiến độ tick theo thứ tự; tải PNG 1080 × 1920 (kiểm kích thước file).
- Review độc lập (code-reviewer), sửa mục High/Medium.
- Tài liệu: kiến trúc (model, route, luồng nhập, tải ảnh an toàn, poster), changelog, roadmap, biến môi trường trong hướng dẫn triển khai.

## Architecture
- Không đổi.

## Related Code Files
- `e2e/**` (spec mới), `docs/**`, các file sửa theo review.

## Implementation Steps
1. Gộp kết quả P2–P6, chạy toàn bộ kiểm tra, sửa xung đột.
2. Render thử PNG thật, xem bằng mắt.
3. E2E nếu có stack.
4. Review, sửa.
5. Tài liệu.

## Todo List
- [ ] Lint, typecheck, test, build
- [ ] PNG thật
- [ ] E2E
- [ ] Review + sửa
- [ ] Docs

## Success Criteria
- Mọi kiểm tra đạt; mục chưa kiểm ghi rõ trong roadmap.

## Risk Assessment
- Snapshot visual lookbook đổi do giá/nền trắng → chỉ cập nhật baseline sau khi xem ảnh.

## Security Considerations
- Review riêng phần tải ảnh từ link (SSRF) và nhập dữ liệu.

## Next Steps
- Triển khai VPS (ngoài phạm vi; chủ repo quyết).
