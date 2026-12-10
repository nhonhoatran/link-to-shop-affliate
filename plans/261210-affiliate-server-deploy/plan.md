---
title: Deploy website and affiliate worker to the existing VPS
status: completed
priority: P1
effort: medium
branch: feat/sop-ops-workflow
tags: [deployment, affiliate, google-sheets]
created: 2026-12-10
---

# Deploy website and affiliate worker to the existing VPS

Status: VPS deployment, runtime verification, persistent hourly automation, and final source/documentation handover complete. Public domain access and optional AI advisories have separate external blockers below.

## Scope

User explicitly selected both the website and affiliate worker. Production HEAD `4585e84` is newer than local HEAD `35a2e77` and includes AI poster/image-check functionality. The release was built in an isolated checkout of production HEAD with only this task's affiliate changes applied. It preserves those newer features, production data/environment, and the existing HTTPS domain configuration. The unrelated local edit in `plans/reports/desktop-ai-smoke/package.json` is excluded.

## Steps

- [x] Authenticate over SSH, verify the stored host key, inspect OS/Docker/resources and existing website health without printing secrets.
- [x] Review the deployment plan and artifact design. Internal review requires backup/image rollback, application-only recreation and lock-aware worker cleanup.
- [x] Import production history into an isolated checkout and apply scoped changes. Preserve the settings-based public Google client, AI worker, and poster/image-check functionality. Add a separate service-account client for the affiliate worker.
- [x] Take a fresh production Mongo/bucket backup and preserve current API/web image identifiers. Nonempty backup `/var/backups/under30ss/20261210-132935`, original production environment, and `rollback-261210` application tags retained. Build the versioned release while old containers remain available.
- [x] Apply `affiliate-261210` API/web images without recreating data services. Internal API health, home, admin login, settings, and existing media returned HTTP 200; external direct Host/SNI HTTPS verification passed. Production env checksum and data-service container IDs are unchanged.
- [x] Reuse `under30ss-api:affiliate-261210` in a separate non-root CLI container. Node 24 runs inside Docker; host OS/runtime were not upgraded.
- [x] Install Linux runner and systemd units: host `flock`, lock-aware cleanup, read-only filesystem, fresh `/tmp`, no inbound ports, restricted secret/report mounts, resource limits, and a 20-minute timeout. `SuccessExitStatus=2` represents completed partial runs.
- [x] Transfer and verify the versioned artifact and worker configuration over the authenticated channel. Worker env mode 600, JSON owned by container UID with mode 400, host parent mode 700. No secrets in source/image.
- [x] Complete server dry-run and verified apply. Read 21 valid TikTok products; update 7 cells across 5 rows, keep 16 rows unchanged, and report one unsupported Routine link. Independent raw-grid verification found 7 expected changes, zero unexpected changes or mismatches, and 35 formulas preserved.
- [x] Enable persistent hourly `under30ss-affiliate.timer`; verify enabled/active state and next start `14:00:52 +07`. Disable the Windows affiliate task to prevent duplicate writers.
- [x] Complete runtime and operating/rollback documentation checks; API tests 878 and web tests 1,213 passed, along with typechecks and builds. Journal prepared in both working trees.
- [x] Apply the final reviewed source overlay and transfer documentation to the VPS. Verified archive SHA-256 and all per-file digests for 22 files (4 existing, 18 new); runtime source hashes match the built image context. Source/docs copied into `/opt/under30ss` and the versioned release/source, production HEAD remains `4585e84`, and `.env.prod` is unchanged. Final plan/journal status synchronized for handover.

## Validation and limits

The merged production release passed 878 API tests, 1,213 web tests, typechecks, and builds. Runtime and Sheet numeric read-back passed on the VPS. Reports persist in `/opt/under30ss-affiliate/reports`; the timer is enabled with `Persistent=true`. Reboot survival was configured, not tested by rebooting the production server. Exact stock remains the marketplace-published SKU count; physical warehouse stock is not independently verifiable. Routine remains unsupported. No server OS, website secrets, database data, or firewall changes were made.

## External domain and AI limits

The user retains `under30ss.com`. Registrar status `clientHold` and public NXDOMAIN prevent ordinary domain access; this predates deployment. The new website passed direct server checks with correct Host/SNI and TLS. The user was asked to verify the Tenten notice. No domain change or successful public DNS recovery is claimed.

OpenRouter completions return HTTP 403 because the workspace's USD 2/day budget is exhausted. The reported reset is 2026-12-11 00:00 UTC (07:00 Bangkok). Optional AI advisories are currently unavailable; verified numeric extraction and Sheet updates continue independently. No budget increase or successful post-reset call is claimed.

## Sync-back and handover

- [Implementation plan](../261210-affiliate-sheet-refresh/plan.md) remains complete; the VPS timer now replaces the earlier Windows schedule.
- [Deployment journal](../../docs/journals/261210-affiliate-server-deploy.md)
- No `phase-*.md` files exist in this deployment plan directory. All deployment, validation, source handover, and documentation steps are complete and reflected above. Domain registrar/DNS and optional AI budget limits remain external follow-up items, not unfinished deployment work.
