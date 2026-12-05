import type { StartedRunResponse } from '@under30ss/shared';
import { conflict } from '../../lib/app-error';
import { loadGoogleSheetSettings } from '../google-sheets/google-sheet-settings-service';
import { NOT_CONFIGURED_MESSAGE } from '../google-sheets/google-sheet-sync-service';
import { runDailyJob, type DailyJobCtx } from '../daily/daily-job-service';
import { startLeasedRun, startManualSheetSync } from './sheet-manual-sync';

export const BUSY_MESSAGE = 'Đang có lượt chạy khác — chờ lượt đó xong rồi thử lại';

type ManualCtx = Parameters<typeof startManualSheetSync>[1]['ctx'] & DailyJobCtx;

/** Refuses (409) when the Sheet is not configured or another run holds the lease; otherwise the run goes on in the background. */
export const startSheetSyncFromAdmin = async (apply: boolean, ctx: ManualCtx): Promise<StartedRunResponse> => {
  if (!(await loadGoogleSheetSettings()).config) throw conflict(NOT_CONFIGURED_MESSAGE);
  const started = await startManualSheetSync({ apply }, { ctx });
  if (!started) throw conflict(BUSY_MESSAGE);
  return started;
};

/** Reruns today's daily job under the same lease as the sync, so the two never overlap. Works even when the daily report is switched off. */
export const startDailyRunFromAdmin = async (ctx: ManualCtx): Promise<StartedRunResponse> => {
  const started = await startLeasedRun('daily-job', (renew, onStarted) => runDailyJob(ctx, { trigger: 'manual', renew, onStarted }));
  if (!started) throw conflict(BUSY_MESSAGE);
  return started;
};
