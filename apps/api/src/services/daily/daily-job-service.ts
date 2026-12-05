import { ALERT_SEVERITIES, type AlertSeverity, type DailyReportRowDto, type SheetSyncSettings, type SyncRunStatus, type SyncRunTrigger } from '@under30ss/shared';
import type { Types } from 'mongoose';
import type { Env } from '../../config/env-config';
import { AppError } from '../../lib/app-error';
import { todayInTimeZone } from '../../lib/calendar-date';
import type { AppContext } from '../../lib/app-context';
import { OpsAlertModel } from '../../models/ops-alert-model';
import { SheetSyncRunModel } from '../../models/sheet-sync-run-model';
import { errorTag } from '../automation/automation-lifecycle';
import { RunAbortedError } from '../automation/job-lease-service';
import type { AutomationJob } from '../automation/sheet-automation-scheduler';
import { loadSheetSyncSettings } from '../sheet-sync/sheet-sync-settings-service';
import { buildDailyReport, saveDailyReport, type BuiltReport } from './daily-report-service';
import { isDailyJobDue } from './daily-schedule';
import { pruneUnreferencedLinkHealth, runLinkImageHealthCheck } from './link-image-health-service';
import { snapshotProducts } from './product-snapshot-service';
import { cleanupOldData } from './retention-cleanup-service';
import { reconcileStockPriceAlerts } from './stock-price-alerts';

export type DailyJobCtx = Pick<AppContext, 'env' | 'io'>;

export interface DailyJobDeps {
  trigger?: SyncRunTrigger;
  /** Extends the lease between steps and throws RunAbortedError when the job must stop. */
  renew?: () => Promise<void>;
  now?: () => Date;
  sleep?: (ms: number) => Promise<void>;
}

export interface DailyJobOutcome {
  runId: string;
  status: SyncRunStatus;
}

/** Only AppError messages are meant for people; anything else may carry data, so only its name is kept. */
const describeFailure = (label: string, error: unknown): string => {
  if (error instanceof AppError) return `${label}: ${error.message}`;
  console.error(`[daily-job] ${label} failed: ${errorTag(error)}`);
  return `${label}: lỗi không xác định`;
};

const countOpenAlerts = async (): Promise<Record<AlertSeverity, number>> => {
  const counts = Object.fromEntries(ALERT_SEVERITIES.map((severity) => [severity, 0])) as Record<AlertSeverity, number>;
  const groups = await OpsAlertModel.aggregate<{ _id: AlertSeverity; count: number }>([{ $match: { resolvedAt: null } }, { $group: { _id: '$severity', count: { $sum: 1 } } }]);
  for (const group of groups) counts[group._id] = group.count;
  return counts;
};

/**
 * Snapshot → report rows → price/stock alerts → link and image checks → save the report → retention. Each step fails on
 * its own (the run ends `partial`); an abort stops everything and the report is not saved, so the next tick redoes the day.
 * Every write is keyed by date, URL or alert fingerprint, so a rerun the same day replaces rather than duplicates.
 */
export const runDailyJob = async (ctx: DailyJobCtx, deps: DailyJobDeps = {}): Promise<DailyJobOutcome> => {
  const now = (deps.now ?? (() => new Date()))();
  const timeZone = ctx.env.ADMIN_TIME_ZONE;
  const date = todayInTimeZone(timeZone, now);
  const run = await SheetSyncRunModel.create({ kind: 'daily', trigger: deps.trigger ?? 'schedule', apply: true, status: 'running', startedAt: now });
  const runId = run._id as Types.ObjectId;
  const failures: string[] = [];
  let aborted = false;
  let settings: SheetSyncSettings | undefined;
  let report: BuiltReport | undefined;
  let healthRan = false;
  let unverifiedLinks = 0;

  const step = async (label: string, work: () => Promise<void>): Promise<boolean> => {
    if (aborted) return false;
    try {
      await deps.renew?.();
      await work();
      return true;
    } catch (error) {
      if (error instanceof RunAbortedError) {
        failures.push(error.message);
        aborted = true;
      } else failures.push(describeFailure(label, error));
      return false;
    }
  };

  if (await step('cài đặt', async () => void (settings = await loadSheetSyncSettings()))) {
    const config = settings!;
    const snapshotted = await step('chụp số liệu sản phẩm', async () => void (await snapshotProducts(date, config)));
    if (snapshotted) await step('báo cáo ngày', async () => void (report = await buildDailyReport(date, config)));
    const rows: readonly DailyReportRowDto[] = report?.rows ?? [];
    if (report) await step('cảnh báo giá và tồn kho', () => reconcileStockPriceAlerts(date, rows, config, now));
    if (config.healthCheckEnabled) {
      await step('kiểm tra link và ảnh', async () => {
        const summary = await runLinkImageHealthCheck(config, { io: ctx.io, renew: deps.renew, sleep: deps.sleep, now, timeZone });
        unverifiedLinks = summary.unverified;
        healthRan = true;
      });
    }
    if (report) {
      const built = report;
      await step('lưu báo cáo', async () => {
        await saveDailyReport(built, { ...built.totals, unverifiedLinks, openAlerts: await countOpenAlerts() }, now);
      });
    }
    await step('dọn dữ liệu cũ', async () => {
      await cleanupOldData(date, config, now);
      if (healthRan) await pruneUnreferencedLinkHealth(now);
    });
  }

  const status: SyncRunStatus = aborted ? 'failed' : failures.length > 0 ? 'partial' : 'ok';
  await SheetSyncRunModel.updateOne(
    { _id: runId },
    { $set: { status, finishedAt: new Date(), ...(failures.length > 0 ? { error: failures.join('; ') } : {}) } },
  );
  console.log(`[daily-job] ${date} ${status}: ${report?.rows.length ?? 0} product(s), ${failures.length} failure(s)`);
  if (aborted) throw new RunAbortedError(failures.join('; '));
  return { runId: String(runId), status };
};

/** The scheduler hook: due by the clock in the admin time zone, whether or not the Sheet sync is enabled. */
export const createDailyJob = (env: Pick<Env, 'ADMIN_TIME_ZONE'>, clock: () => Date = () => new Date()): AutomationJob => ({
  name: 'daily',
  isDue: (settings, now) => isDailyJobDue(settings, env.ADMIN_TIME_ZONE, now),
  run: async (ctx, renew) => void (await runDailyJob(ctx, { renew, now: clock })),
});
