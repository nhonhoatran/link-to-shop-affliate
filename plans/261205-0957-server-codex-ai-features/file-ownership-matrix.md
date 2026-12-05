# Ma trận sở hữu file

Các phase chạy tuần tự (P1 → P10). File hub được nhiều phase sửa phải theo đúng thứ tự trong cột "Chuỗi"; không phase nào sửa file của phase sau trước khi phase trước xong. Nếu chạy song song P9 với P7/P8, chỉ P9 được sửa `create-app.ts`, `admin-nav.tsx`, `admin-paths.ts` trong khoảng đó.

## File hub dùng chung

| File | Chuỗi | Ghi chú |
|---|---|---|
| `packages/shared/src/index.ts` | P1 | Đóng băng toàn bộ export AI ở P1 |
| `packages/shared/src/settings-schemas.ts` | P1 | Thêm `ai` optional |
| `packages/shared/src/ai-*.ts`, `image-check-items.ts`, `poster-draft-helpers.ts` | P1 | Phase sau chỉ đọc; cần đổi contract → quay lại P1 có review |
| `apps/api/src/models/settings-model.ts` | P2 | |
| `apps/api/src/services/settings-service.ts` | P2 | |
| `apps/web/src/components/admin/settings-form.tsx` | P2 | |
| `apps/web/src/components/admin/settings/settings-form-state.ts` | P2 | |
| `apps/web/src/components/admin/settings/settings-tabs.ts` | P2 | |
| `apps/web/src/components/admin/settings/settings-ai-provider-fields.tsx` | P2 → P4 | P4 chỉ gắn component kiểm tra kết nối |
| `infra/docker-compose.yml`, `infra/docker-compose.prod.yml`, `infra/caddy/Caddyfile`, `.env.example`, `infra/.env.prod.example`, `apps/api/.env.example` | P3 | |
| `package.json` (gốc), `pnpm-lock.yaml` | P1 → P3 | P1 thêm package, P3 thêm app worker |
| `apps/api/src/config/env-config.ts` | P4 | |
| `apps/api/src/storage/s3-client.ts` | P4 | |
| `apps/api/src/server.ts` | P4 | |
| `apps/api/src/create-app.ts` | P4 → P9 | P9 chỉ mount router poster |
| `apps/api/src/services/ai/ai-feature-registry.ts` | P4 → P6 → P7 → P8 → P9 | Mỗi phase thêm đúng 1 dòng đăng ký |
| `apps/api/src/services/import-media-service.ts` | P4 | Chỉ export `validateImageType` |
| `apps/web/src/lib/admin-paths.ts`, `apps/web/src/components/admin/admin-nav.tsx` | P4 → P9 | |
| `apps/web/src/app/admin/_lib/admin-ai-api.ts` | P4 → P8 | P8 thêm hàm lấy job mới nhất nếu thiếu |
| `apps/web/src/components/admin/ops/ops-copy.ts` | P1 → P6 → P7 → P8 | P1 đổi nguồn `IMAGE_CHECK_ITEMS`; sau đó mỗi phase thêm nhãn |
| `apps/web/src/components/admin/ops/ops-workspace.tsx` | P8 | |
| `apps/web/src/app/admin/(protected)/outfits/[id]/ops/page.tsx` | P8 | |
| `apps/web/src/components/admin/ops/ops-content-form.tsx` | P6 | |
| `apps/web/src/components/admin/ops/ops-prompts-panel.tsx`, `apps/web/src/lib/ops/image-prompts.ts` | P7 | |
| `apps/api/src/models/import-session-model.ts`, `services/import-auth-service.ts`, `services/import-session-service.ts` | P9 | |
| `docs/*` | P10 | Phase trước không sửa docs |

## File riêng theo phase

| Phase | Phạm vi độc quyền |
|---|---|
| P1 | `packages/codex-runner/**`; desktop `src/main/{codex-adapter,draft-actions,image-assets,sync-payload,atomic-json}.ts`, `src/renderer/draft-helpers.ts`, `scripts/build-options.mjs`, `package.json`, test liên quan |
| P2 | `apps/api/src/services/ai/ai-settings-service.ts`, `apps/web/src/components/admin/settings/settings-ai-*.ts(x)` (trừ connection test), test settings AI |
| P3 | `apps/ai-worker/**` |
| P4 | `apps/api/src/models/{ai-job,ai-attachment}-model.ts`, `services/ai/` (trừ `ai-settings-service.ts`, `ai-input-{content,image-prompts,image-check,poster}.ts`, file poster của P9), `routes/admin-ai-routes.ts`; web `lib/ai/**`, `components/admin/ai/**`, `app/admin/(protected)/ai-jobs/**`, `settings-ai-connection-test.tsx` |
| P5 | `plans/261205-0957-server-codex-ai-features/reports/**`, `scripts/ai/**` |
| P6 | `services/ai/ai-input-content.ts`, `ops-ai-content-button.tsx`, `lib/ops/apply-ai-content.ts` |
| P7 | `services/ai/ai-input-image-prompts.ts`, `ops-ai-prompts-button.tsx`, `ops-prompt-item-lines.tsx` |
| P8 | `services/ai/ai-input-image-check.ts`, `ops-ai-image-*.tsx` |
| P9 | `services/ai/{ai-input-poster,ai-poster-review-service,ai-poster-apply-service,poster-crop-service}.ts`, `models/ai-poster-review-model.ts`, `routes/admin-ai-poster-routes.ts`, web `app/admin/(protected)/ai-import/**`, `components/admin/ai-import/**`, `hooks/admin/use-poster-review.ts` |
| P10 | `e2e/ai-features.spec.ts`, `docs/**` |

## Kết quả rà trùng

- Mỗi file hub có đúng 1 chủ hoặc 1 chuỗi tuần tự khai báo ở trên.
- Không có 2 phase cùng tạo một file mới.
- `services/ai/` của P4 loại trừ tường minh các file input của P6–P9 và file settings của P2.
- `ops-copy.ts` là file duy nhất có chuỗi 4 phase; mỗi lần chỉ thêm hằng nhãn, không sửa nhãn cũ.
