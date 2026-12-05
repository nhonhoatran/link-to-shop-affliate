import type { SheetSyncSettings } from '@under30ss/shared';
import type { AppContext } from '../../lib/app-context';
import { SheetSyncRunModel } from '../../models/sheet-sync-run-model';
import { failStaleSyncRuns, runSheetSync } from '../sheet-sync/sheet-sync-run-service';
import { loadSheetSyncSettings } from '../sheet-sync/sheet-sync-settings-service';
import { drainActiveWork, errorTag, guardedRenew, isStopping, markStopping, resetStopping, trackWork } from './automation-lifecycle';
import { AUTOMATION_LEASE_NAME, AUTOMATION_LEASE_TTL_MS, RunAbortedError, withLease } from './job-lease-service';

/** Technical guard: the cadence settings are read on every tick, so changing them needs no restart; this only bounds how late a change is noticed. */
export const TICK_INTERVAL_MS = 60_000;

export type AutomationCtx = Pick<AppContext, 'env' | 'io' | 'storage' | 'revalidate'>;

/** Work the scheduler runs under the automation lease when it is due, independent of the Sheet sync (the daily job registers here). */
export interface AutomationJob {
  name: string;
  isDue(settings: SheetSyncSettings, now: Date): Promise<boolean> | boolean;
  /** Call `renew` between steps: it extends the lease and throws when the job must stop. */
  run(ctx: AutomationCtx, renew: () => Promise<void>): Promise<void>;
}

/** 'disabled' = both the Sheet sync and the daily job are switched off. */
export type TickResult = 'disabled' | 'not-due' | 'busy' | 'ran';

const isSyncDue = async (settings: SheetSyncSettings, now: Date): Promise<boolean> => {
  // Dry runs are previews and must not push the schedule back.
  const last = await SheetSyncRunModel.findOne({ kind: 'sync', apply: true }, { startedAt: 1 }).sort({ startedAt: -1 }).lean<{ startedAt: Date }>();
  return !last || now.getTime() - last.startedAt.getTime() >= settings.syncIntervalMinutes * 60_000;
};

const findDue = async (settings: SheetSyncSettings, jobs: AutomationJob[], now: Date) => {
  const sync = settings.autoSyncEnabled && (await isSyncDue(settings, now));
  const due: AutomationJob[] = [];
  for (const job of jobs) if (await job.isDue(settings, now)) due.push(job);
  return { sync, jobs: due };
};

/** One failing part must not stop the others; an abort (lease lost, server stopping) stops everything. */
const attempt = async (label: string, work: () => Promise<unknown>): Promise<boolean> => {
  try {
    await work();
    return true;
  } catch (error) {
    if (error instanceof RunAbortedError) return false;
    console.error(`[sheet-automation] ${label} failed:`, errorTag(error));
    return true;
  }
};

export const runAutomationTick = async (ctx: AutomationCtx, jobs: AutomationJob[] = [], clock: () => Date = () => new Date()): Promise<TickResult> => {
  const settings = await loadSheetSyncSettings();
  const due = await findDue(settings, jobs, clock());
  if (!due.sync && due.jobs.length === 0) return settings.autoSyncEnabled || settings.dailyReportEnabled ? 'not-due' : 'disabled';

  const held = await withLease(AUTOMATION_LEASE_NAME, AUTOMATION_LEASE_TTL_MS, async (lease) => {
    // Every run happens under the lease, so a run still marked running now is an orphan of a crashed process.
    await failStaleSyncRuns(clock(), clock());
    // Another process may have done the work between the check above and taking the lease.
    const current = await findDue(settings, jobs, clock());
    if (!current.sync && current.jobs.length === 0) return false;

    const renew = guardedRenew(lease);
    if (current.sync && !(await attempt('sync', () => runSheetSync({ trigger: 'schedule', apply: true }, { ctx, renew, now: clock })))) return true;
    for (const job of current.jobs) if (!(await attempt(job.name, () => job.run(ctx, renew)))) break;
    return true;
  }, () => clock().getTime());
  if (!held) return 'busy';
  return held.value ? 'ran' : 'not-due';
};

let timer: NodeJS.Timeout | undefined;

export const startSheetAutomation = (ctx: AutomationCtx, jobs: AutomationJob[] = []): void => {
  if (timer) return;
  resetStopping();
  failStaleSyncRuns(new Date(Date.now() - AUTOMATION_LEASE_TTL_MS), new Date()).catch((error: unknown) =>
    console.error('[sheet-automation] stale run cleanup failed:', errorTag(error)),
  );
  let ticking = false;
  timer = setInterval(() => {
    // The in-process flag keeps a slow run from stacking ticks; the lease covers other processes.
    if (ticking || isStopping()) return;
    ticking = true;
    void trackWork(
      runAutomationTick(ctx, jobs)
        .catch((error: unknown) => console.error('[sheet-automation] tick failed:', errorTag(error)))
        .finally(() => {
          ticking = false;
        }),
    );
  }, TICK_INTERVAL_MS);
  timer.unref();
};

/** Stops ticking, tells running work to stop at its next step, and waits (bounded) for it to finish recording. */
export const stopSheetAutomation = async (): Promise<void> => {
  if (timer) clearInterval(timer);
  timer = undefined;
  markStopping();
  await drainActiveWork();
};
