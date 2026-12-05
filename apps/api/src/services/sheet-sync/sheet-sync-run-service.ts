import {
  MAX_SYNC_RUN_ISSUES,
  type SyncRunIssueDto,
  type SyncRunStatus,
  type SyncRunTrigger,
  type SyncStatusValueDto,
  type SyncTab,
} from '@under30ss/shared';
import type { Types } from 'mongoose';
import { AppError } from '../../lib/app-error';
import { SheetSyncRunModel } from '../../models/sheet-sync-run-model';
import { reconcileAlerts } from '../alerts/ops-alert-service';
import { RunAbortedError } from '../automation/job-lease-service';
import { errorTag } from '../automation/automation-lifecycle';
import { NOT_CONFIGURED_MESSAGE } from '../google-sheets/google-sheet-sync-service';
import { loadGoogleSheetSettings } from '../google-sheets/google-sheet-settings-service';
import { createGoogleSheetsClient } from '../google-sheets/google-sheets-client';
import { issueToCandidate } from './sheet-sync-issues';
import { loadSheetSyncSettings } from './sheet-sync-settings-service';
import { createUnpublishBudget } from './sheet-unpublish-budget';
import { SHEET_SYNC_STEPS, type SyncStep, type SyncStepEnv } from './sheet-sync-steps';
import { captureSheetTabLinks } from './sheet-tab-links';

export const RUN_ALERT_SCOPE = 'sheet:run';
const MAX_REASON_CHARS = 500;

export interface SheetSyncRunDeps {
  ctx: SyncStepEnv['ctx'];
  /** Called before each step: extends the lease, and throws RunAbortedError when the run must stop. */
  renew?: () => Promise<void>;
  /** Called once the run record exists, before any work. */
  onStarted?: (runId: string) => void;
  now?: () => Date;
  steps?: SyncStep[];
}

export interface SheetSyncRunOutcome {
  runId: string;
  status: SyncRunStatus;
}

/** Only AppError messages are written for people; anything else may carry cell content, so it is logged by name only. */
const failureReason = (label: string, error: unknown): string => {
  if (error instanceof AppError) return error.message;
  console.error(`[sheet-sync] ${label} failed: ${errorTag(error)}`);
  return `Lỗi không xác định khi xử lý ${label}`;
};

const updateSystemAlert = async (failed: boolean, reason: string, now: Date): Promise<void> => {
  const candidates = failed
    ? [
        {
          type: 'sheet-run-failed' as const,
          severity: 'critical' as const,
          subject: { kind: 'system' as const, key: 'sheet-sync', label: 'Đồng bộ Google Sheet' },
          message: `Đồng bộ Sheet thất bại: ${reason.slice(0, MAX_REASON_CHARS)}`,
          hint: 'Mở Cài đặt > Đồng bộ Google Sheet để kiểm tra link, API key và tên tab',
        },
      ]
    : [];
  await reconcileAlerts(RUN_ALERT_SCOPE, candidates, now);
};

export const runSheetSync = async (input: { trigger: SyncRunTrigger; apply: boolean }, deps: SheetSyncRunDeps): Promise<SheetSyncRunOutcome> => {
  const now = deps.now ?? (() => new Date());
  const steps = deps.steps ?? SHEET_SYNC_STEPS;
  const run = await SheetSyncRunModel.create({ kind: 'sync', trigger: input.trigger, apply: input.apply, status: 'running', startedAt: now() });
  const runId = run._id as Types.ObjectId;
  deps.onStarted?.(String(runId));

  const failures: string[] = [];
  const failedTabs = new Set<SyncTab>();
  const issuesByTab = new Map<SyncTab, SyncRunIssueDto[]>();
  const statusValues: SyncStatusValueDto[] = [];
  const images = { fetched: 0, pending: 0 };
  let aborted = false;
  let hasRowErrors = false;
  let issueTotal = 0;
  const keptIssues: SyncRunIssueDto[] = [];

  try {
    const settings = await loadSheetSyncSettings();
    const sheet = await loadGoogleSheetSettings();
    if (!sheet.config) {
      failures.push(NOT_CONFIGURED_MESSAGE);
    } else {
      const client = createGoogleSheetsClient(sheet.config, deps.ctx.io);
      const sheetLinks = await captureSheetTabLinks(client, sheet);
      if (sheetLinks) await SheetSyncRunModel.updateOne({ _id: runId }, { $set: { sheetLinks } });
      const env: SyncStepEnv = { ctx: deps.ctx, settings, sheet, client, apply: input.apply, renew: deps.renew, unpublishBudget: createUnpublishBudget(settings.maxUnpublishPerRun) };
      for (const step of steps) {
        if (step.dependsOn?.some((tab) => failedTabs.has(tab))) continue;
        try {
          await deps.renew?.();
        } catch (error) {
          if (!(error instanceof RunAbortedError)) throw error;
          failures.push(error.message);
          aborted = true;
          break;
        }
        try {
          const outcome = await step.run(env);
          issuesByTab.set(step.tab, outcome.issues);
          issueTotal += outcome.issues.length;
          keptIssues.push(...outcome.issues.slice(0, Math.max(0, MAX_SYNC_RUN_ISSUES - keptIssues.length)));
          statusValues.push(...(outcome.statusValues ?? []));
          images.fetched += outcome.images?.fetched ?? 0;
          images.pending += outcome.images?.pending ?? 0;
          hasRowErrors ||= outcome.counts.error > 0;
          await SheetSyncRunModel.updateOne(
            { _id: runId },
            { $set: { [`tabs.${step.tab}`]: outcome.counts, issues: keptIssues, issueCount: issueTotal, statusValues, images } },
          );
        } catch (error) {
          failedTabs.add(step.tab);
          // Steps renew the lease between downloads too: losing it mid-step stops the run like between steps.
          if (error instanceof RunAbortedError) {
            failures.push(error.message);
            aborted = true;
            break;
          }
          failures.push(failureReason(`tab ${step.tab}`, error));
        }
      }
    }
  } catch (error) {
    failures.push(failureReason('cấu hình đồng bộ', error));
  }

  const failed = failures.length > 0;
  const status: SyncRunStatus = failed ? 'failed' : !input.apply ? 'dry-run' : hasRowErrors ? 'partial' : 'ok';
  const finishedAt = now();
  const reason = failures.join('; ');
  await SheetSyncRunModel.updateOne({ _id: runId }, { $set: { status, finishedAt, issues: keptIssues, issueCount: issueTotal, ...(failed ? { error: reason } : {}) } });

  // A dry run must not change what the team sees; a tab that failed to read keeps its old alerts.
  // An aborted run saw only part of the Sheet, so it must not open or close alerts.
  if (input.apply && !aborted) {
    for (const [tab, issues] of issuesByTab) await reconcileAlerts(`sheet:${tab}`, issues.map(issueToCandidate), finishedAt);
    await updateSystemAlert(failed, reason, finishedAt);
  }

  console.log(`[sheet-sync] ${input.trigger} ${input.apply ? 'apply' : 'dry-run'} ${status}: ${issuesByTab.size} tab(s) read, ${issueTotal} issue(s), ${failures.length} failure(s)`);
  return { runId: String(runId), status };
};

/**
 * A run left `running` by a crash would show as active forever. Called at startup (old runs only) and by the scheduler
 * once it holds the lease, when every `running` run is an orphan because all runs are started under that lease.
 */
export const failStaleSyncRuns = async (olderThan: Date, now: Date): Promise<number> =>
  (
    await SheetSyncRunModel.updateMany(
      { status: 'running', startedAt: { $lt: olderThan } },
      { $set: { status: 'failed', finishedAt: now, error: 'Lượt chạy bị ngắt giữa chừng (máy chủ dừng hoặc khởi động lại)' } },
    )
  ).modifiedCount;
