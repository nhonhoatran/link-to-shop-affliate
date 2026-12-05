import type { SheetSyncSettings } from '@under30ss/shared';
import { todayInTimeZone } from '../../lib/calendar-date';
import { DailyReportModel } from '../../models/daily-report-model';
import { SheetSyncRunModel } from '../../models/sheet-sync-run-model';

/** Local hour (0-23) in an IANA time zone; `h23` avoids the "24" some engines print for midnight. */
export const hourInTimeZone = (timeZone: string, now: Date): number =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now));

/** A scheduled run that ended today without saving a report (a step failed) is not retried on every tick. */
const scheduledRunEndedToday = async (timeZone: string, today: string): Promise<boolean> => {
  const last = await SheetSyncRunModel.findOne({ kind: 'daily', trigger: 'schedule' }, { startedAt: 1, status: 1 })
    .sort({ startedAt: -1 })
    .lean<{ startedAt: Date; status: string }>();
  return !!last && last.status !== 'failed' && last.status !== 'running' && todayInTimeZone(timeZone, last.startedAt) === today;
};

/**
 * Due when `dailyReportEnabled` is on, the local hour reaches `dailyReportHour` and today has no report. The report is
 * saved last, so an aborted run (status `failed`) has none and is picked up again by the next tick; a server down at the
 * hour catches up later that day. A run that finished `partial` without a report waits for the next day or a manual run.
 * Independent of `autoSyncEnabled`: the daily numbers and alerts do not need the Sheet sync to be on.
 */
export const isDailyJobDue = async (settings: Pick<SheetSyncSettings, 'dailyReportEnabled' | 'dailyReportHour'>, timeZone: string, now: Date): Promise<boolean> => {
  if (!settings.dailyReportEnabled || hourInTimeZone(timeZone, now) < settings.dailyReportHour) return false;
  const today = todayInTimeZone(timeZone, now);
  if ((await DailyReportModel.exists({ date: today })) !== null) return false;
  return !(await scheduledRunEndedToday(timeZone, today));
};
