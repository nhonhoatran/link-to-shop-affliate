import { AUTOMATION_LEASE_NAME, AUTOMATION_LEASE_TTL_MS, acquireHeldLease, isLeaseHeld } from './job-lease-service';
import { errorTag, guardedRenew, isStopping, trackWork } from './automation-lifecycle';
import { failStaleSyncRuns, runSheetSync, type SheetSyncRunDeps } from '../sheet-sync/sheet-sync-run-service';

export const isAutomationRunning = (now: () => number = Date.now): Promise<boolean> => isLeaseHeld(AUTOMATION_LEASE_NAME, now);

/**
 * Takes the automation lease now and starts a run in the background. Resolves to the new run's id once the run
 * record exists, or null when another run holds the lease (the caller answers 409). The lease is released when the run ends.
 */
export const startManualSheetSync = async (
  input: { apply: boolean },
  deps: Pick<SheetSyncRunDeps, 'ctx' | 'now' | 'steps'>,
): Promise<{ runId: string } | null> => {
  if (isStopping()) return null;
  const lease = await acquireHeldLease(AUTOMATION_LEASE_NAME, AUTOMATION_LEASE_TTL_MS);
  if (!lease) return null;

  let announce!: (runId: string) => void;
  let fail!: (error: unknown) => void;
  const started = new Promise<string>((resolve, reject) => {
    announce = resolve;
    fail = reject;
  });
  trackWork(
    (async () => {
      try {
        // Holding the lease means no other run is alive, so any run still marked running is an orphan.
        const now = (deps.now ?? (() => new Date()))();
        await failStaleSyncRuns(now, now);
        await runSheetSync({ trigger: 'manual', apply: input.apply }, { ...deps, renew: guardedRenew(lease), onStarted: announce });
      } catch (error) {
        console.error('[sheet-sync] manual run failed:', errorTag(error));
        fail(error);
      } finally {
        await lease.release();
      }
    })(),
  );
  return { runId: await started };
};
