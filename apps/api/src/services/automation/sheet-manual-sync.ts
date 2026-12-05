import { AUTOMATION_LEASE_NAME, AUTOMATION_LEASE_TTL_MS, acquireHeldLease, isLeaseHeld } from './job-lease-service';
import { errorTag, guardedRenew, isStopping, trackWork } from './automation-lifecycle';
import { failStaleSyncRuns, runSheetSync, type SheetSyncRunDeps } from '../sheet-sync/sheet-sync-run-service';

export const isAutomationRunning = (now: () => number = Date.now): Promise<boolean> => isLeaseHeld(AUTOMATION_LEASE_NAME, now);

type LeasedWork = (renew: () => Promise<void>, onStarted: (runId: string) => void) => Promise<unknown>;

/**
 * Takes the automation lease now and starts `work` in the background (tracked for shutdown). Resolves to the run id once
 * `work` reports its run record, or null when the server is stopping or another run holds the lease (the caller answers 409).
 * The lease is released when the work ends.
 */
export const startLeasedRun = async (label: string, work: LeasedWork, clock: () => Date = () => new Date()): Promise<{ runId: string } | null> => {
  if (isStopping()) return null;
  const lease = await acquireHeldLease(AUTOMATION_LEASE_NAME, AUTOMATION_LEASE_TTL_MS);
  if (!lease) return null;

  let announce!: (runId: string) => void;
  let fail!: (error: unknown) => void;
  const started = new Promise<string>((resolve, reject) => {
    announce = resolve;
    fail = reject;
  });
  void trackWork(
    (async () => {
      try {
        // Holding the lease means no other run is alive, so any run still marked running is an orphan.
        const now = clock();
        await failStaleSyncRuns(now, now);
        await work(guardedRenew(lease), announce);
      } catch (error) {
        console.error(`[${label}] manual run failed:`, errorTag(error));
        fail(error);
      } finally {
        // No-op once announced; otherwise the caller would wait forever on a run that never recorded itself.
        fail(new Error(`${label} ended without a run record`));
        await lease.release();
      }
    })(),
  );
  return { runId: await started };
};

export const startManualSheetSync = (
  input: { apply: boolean },
  deps: Pick<SheetSyncRunDeps, 'ctx' | 'now' | 'steps'>,
): Promise<{ runId: string } | null> =>
  startLeasedRun('sheet-sync', (renew, onStarted) => runSheetSync({ trigger: 'manual', apply: input.apply }, { ...deps, renew, onStarted }), deps.now);
