# Ma trận sở hữu file

Chạy theo chuỗi P1 → P2 → P3 → P4 → P5 → P6 → P8 → P9; P7 song song được sau P1. File hub nhiều phase sửa phải theo đúng thứ tự cột "Chuỗi". Không phase nào sửa file của phase sau trước khi phase trước xong.

## Phụ thuộc chéo plan `261205-0957-server-codex-ai-features`

| File | Plan AI | Plan này | Quy tắc |
|---|---|---|---|
| `packages/shared/src/{index,settings-schemas,api-contract}.ts` | P1 (xong) | P1 | Làm trên bản đã commit |
| `apps/api/src/models/settings-model.ts`, `services/settings-service.ts` | P2 (đang dở) | P1 | P1 chỉ bắt đầu sau commit P2 plan AI |
| `apps/web/src/components/admin/settings-form.tsx`, `settings/{settings-tabs,settings-form-state}.ts`, `validation-messages.ts`, `apps/web/test/admin/settings-form.test.tsx` | P2 (đang dở) | P7 | Như trên |
| `apps/api/src/server.ts` | P4 | P2 | Không chạy đồng thời; ai sau rebase |
| `apps/api/src/create-app.ts` | P4 → P9 | P6 | Như trên |
| `apps/web/src/lib/admin-paths.ts`, `components/admin/admin-nav.tsx` | P4 → P9 | P8 | Như trên |
| `docs/*` | P10 | P9 | Như trên |

## File hub trong plan này

| File | Chuỗi | Ghi chú |
|---|---|---|
| `packages/shared/src/*` (mọi file mới + sửa) | P1 | Đóng băng; đổi contract → quay lại P1 có review |
| `apps/api/src/models/*` (mới + settings/outfit/collection) | P1 | |
| `apps/api/src/services/settings-service.ts`, `google-sheets/google-sheet-settings-service.ts`, `outfit-mapper.ts`, `collection-mapper.ts` | P1 | |
| `apps/api/src/services/sheet-sync/sheet-sync-steps.ts` | P2 → P3 → P4 | Mỗi phase thêm đúng 1 dòng đăng ký bước |
| `apps/api/src/services/sheet-import/sheet-aliases.ts` | P3 → P4 | Chỉ thêm bảng alias mới, không sửa alias cũ |
| `apps/api/test/search-text-write-paths.test.ts` | P3 → P4 | Mỗi phase thêm ca |
| `apps/api/src/services/automation/sheet-automation-scheduler.ts` | P2 → P5 | P5 chỉ gắn bước daily |
| `apps/api/src/services/outfit-link-check-service.ts` | P5 | Chỉ đổi import sang `url-probe-service.ts` |

## File riêng theo phase

| Phase | Phạm vi độc quyền |
|---|---|
| P1 | `services/sheet-sync/sheet-sync-settings-service.ts`, `apps/api/test/fixtures/real-sheet-sample.ts`, `apps/api/test/sheet-sync-settings.test.ts` |
| P2 | `services/automation/job-lease-service.ts`, `services/sheet-sync/{sheet-sync-run-service,sheet-sync-issues,sheet-sync-product-step}.ts`, `services/alerts/ops-alert-service.ts`, test `{job-lease,sheet-sync-run-product,ops-alert-reconcile,sheet-automation-scheduler}.test.ts` |
| P3 | `services/sheet-sync/{sheet-outfit-*,sheet-image-sources,sheet-drive-link,sheet-sync-outfit-step}.ts`, test `sheet-outfit-*`, `sheet-unpublish-guard`, `sheet-drive-link` |
| P4 | `services/sheet-sync/{sheet-collection-*,sheet-sync-collection-step}.ts`, test `sheet-collection-*` |
| P5 | `services/daily/**` (trừ `daily-report-query-service.ts`), `services/url-probe-service.ts`, test `daily-*`, `stock-price-alerts`, `link-image-health`, `retention-cleanup` |
| P6 | `routes/{admin-automation-routes,admin-alerts-routes}.ts`, `services/alerts/{ops-alert-query-service,ops-alert-mapper}.ts`, `services/automation/automation-status-service.ts`, `services/daily/daily-report-query-service.ts`, `apps/api/src/create-app.ts`, test `admin-{alerts,automation}-routes` |
| P7 | `components/admin/settings/settings-automation-*`, `settings-google-sheet-fields.tsx`, `settings-tabs.ts`, `settings-form-state.ts`, `settings-form.tsx`, `validation-messages.ts`, `app/admin/(protected)/settings/page.tsx`, test settings web |
| P8 | `app/admin/(protected)/alerts/**`, `app/admin/_lib/admin-automation-api.ts`, `components/admin/alerts/**`, `components/admin/sheet-managed-banner.tsx`, `lib/admin-paths.ts`, `components/admin/admin-nav.tsx`, `app/admin/(protected)/layout.tsx`, `app/admin/(protected)/{outfits,collections}/[id]/page.tsx`, test web P8 |
| P9 | `docs/**`, `e2e/admin-alerts-and-automation.spec.ts`, `playwright.config.ts`, `plans/261205-1104-sheet-full-auto-sync-and-alerts/reports/**` |

## Kết quả rà trùng

- Mỗi file hub có đúng 1 chủ hoặc 1 chuỗi tuần tự khai báo ở trên; P7 (web settings) và P2–P6 (api) không chung file nào.
- `apps/api/src/server.ts` chỉ P2 sửa; `create-app.ts` chỉ P6; `admin-nav.tsx`/`admin-paths.ts` chỉ P8.
- `services/daily/` của P5 loại trừ tường minh `daily-report-query-service.ts` (P6).
- Không có 2 phase cùng tạo một file mới. File dùng chung với plan AI đã khai ở bảng chéo plan.
