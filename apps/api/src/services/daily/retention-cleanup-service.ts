import type { SheetSyncSettings } from '@under30ss/shared';
import { addDaysToIsoDate } from '../../lib/calendar-date';
import { DailyReportModel } from '../../models/daily-report-model';
import { OpsAlertModel } from '../../models/ops-alert-model';
import { ProductImageRunModel } from '../../models/product-image-run-model';
import { ProductSnapshotModel } from '../../models/product-snapshot-model';
import { SheetSyncRunModel } from '../../models/sheet-sync-run-model';

const MS_PER_DAY = 86_400_000;

export interface RetentionResult {
  snapshots: number;
  reports: number;
  alerts: number;
  runs: number;
  imageRuns: number;
}

type RetentionSettings = Pick<SheetSyncSettings, 'snapshotRetentionDays' | 'resolvedAlertRetentionDays' | 'syncRunRetentionDays'>;

/**
 * Deletes data older than the configured retention; open alerts and still-running runs are never touched. Daily reports
 * share the snapshot window: both are one entry per day built from the same numbers.
 */
export const cleanupOldData = async (today: string, settings: RetentionSettings, now: Date): Promise<RetentionResult> => {
  const cutoff = (days: number) => new Date(now.getTime() - days * MS_PER_DAY);
  const oldestDay = addDaysToIsoDate(today, -settings.snapshotRetentionDays);
  const [snapshots, reports, alerts, runs, imageRuns] = await Promise.all([
    ProductSnapshotModel.deleteMany({ date: { $lt: oldestDay } }),
    DailyReportModel.deleteMany({ date: { $lt: oldestDay } }),
    OpsAlertModel.deleteMany({ resolvedAt: { $lt: cutoff(settings.resolvedAlertRetentionDays) } }),
    SheetSyncRunModel.deleteMany({ status: { $ne: 'running' }, startedAt: { $lt: cutoff(settings.syncRunRetentionDays) } }),
    ProductImageRunModel.deleteMany({ status: { $ne: 'running' }, startedAt: { $lt: cutoff(settings.syncRunRetentionDays) } }),
  ]);
  return { snapshots: snapshots.deletedCount, reports: reports.deletedCount, alerts: alerts.deletedCount, runs: runs.deletedCount, imageRuns: imageRuns.deletedCount };
};
