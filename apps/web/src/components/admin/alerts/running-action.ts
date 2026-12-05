import type { AutomationStatusDto } from '@under30ss/shared';

export type RunAction = 'apply' | 'dry' | 'daily';

/** The manual-run button the running job belongs to; null when nothing runs or its run record is not known yet. */
export const runningActionOf = (status: AutomationStatusDto | null): RunAction | null => {
  if (!status?.running) return null;
  if (status.lastDaily?.status === 'running') return 'daily';
  if (status.lastSync?.status === 'running') return status.lastSync.apply ? 'apply' : 'dry';
  return null;
};
