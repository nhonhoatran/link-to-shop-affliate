import { syncRunListQuerySchema, type syncRunDetailQuerySchema, type AutomationStatusDto, type SheetSyncSettings, type SyncRunDto, type SyncRunListQuery, type SyncRunListResponse, type SyncRunIssueDto } from '@under30ss/shared';
import type { z } from 'zod';
import type { Env } from '../../config/env-config';
import { isObjectId } from '../../lib/object-id';
import { SheetSyncRunModel } from '../../models/sheet-sync-run-model';
import { loadSheetSyncSettings } from '../sheet-sync/sheet-sync-settings-service';
import { loadSheetLinks } from '../sheet-sync/sheet-tab-links';
import { isAutomationRunning } from './sheet-manual-sync';

/** Technical guard: "stale" means no sync has written data for this many intervals. */
const STALE_INTERVALS = 3;

type RunRecord = Awaited<ReturnType<typeof findRun>> & object;
const findRun = (id: string) => SheetSyncRunModel.findById(id).lean();

export const parseSyncRunListQuery = (raw: unknown): z.output<typeof syncRunListQuerySchema> => syncRunListQuerySchema.parse(raw as SyncRunListQuery);

const toRunDto = (run: RunRecord): SyncRunDto => ({
  id: String(run._id),
  kind: run.kind,
  trigger: run.trigger,
  apply: run.apply,
  status: run.status,
  startedAt: run.startedAt.toISOString(),
  ...(run.finishedAt ? { finishedAt: run.finishedAt.toISOString() } : {}),
  tabs: run.tabs ?? {},
  issueCount: run.issueCount,
  statusValues: run.statusValues,
  images: run.images ?? { fetched: 0, pending: 0 },
  ...(run.error ? { error: run.error } : {}),
});

const latestRun = async (filter: Record<string, unknown>): Promise<RunRecord | null> => (await SheetSyncRunModel.findOne(filter, { issues: 0 }).sort({ startedAt: -1 }).lean()) as RunRecord | null;

const scheduleOf = async (settings: SheetSyncSettings, now: Date) => {
  if (!settings.autoSyncEnabled) return { nextSyncAt: null, staleSync: false };
  const intervalMs = settings.syncIntervalMinutes * 60_000;
  // Same basis as the scheduler: dry runs do not move the schedule.
  const lastApplied = await latestRun({ kind: 'sync', apply: true });
  const next = lastApplied ? Math.max(lastApplied.startedAt.getTime() + intervalMs, now.getTime()) : now.getTime();
  const staleBefore = new Date(now.getTime() - STALE_INTERVALS * intervalMs);
  // `partial` only means some rows were skipped; the rest of the Sheet was written, so it keeps the data fresh.
  const lastGood = await latestRun({ kind: 'sync', apply: true, status: { $in: ['ok', 'partial'] } });
  const staleSync = lastGood
    ? lastGood.startedAt < staleBefore
    : (await SheetSyncRunModel.exists({ kind: 'sync', apply: true, startedAt: { $lt: staleBefore } })) !== null;
  return { nextSyncAt: new Date(next).toISOString(), staleSync };
};

export const getAutomationStatus = async (now: Date = new Date()): Promise<AutomationStatusDto> => {
  const settings = await loadSheetSyncSettings();
  const [running, lastSync, lastDaily, schedule, sheetLinks] = await Promise.all([
    isAutomationRunning(() => now.getTime()),
    latestRun({ kind: 'sync' }),
    latestRun({ kind: 'daily' }),
    scheduleOf(settings, now),
    loadSheetLinks(),
  ]);
  return {
    autoSyncEnabled: settings.autoSyncEnabled,
    syncIntervalMinutes: settings.syncIntervalMinutes,
    dailyReportHour: settings.dailyReportHour,
    dailyReportEnabled: settings.dailyReportEnabled,
    running,
    lastSync: lastSync ? toRunDto(lastSync) : null,
    lastDaily: lastDaily ? toRunDto(lastDaily) : null,
    sheetLinks,
    ...schedule,
  };
};

export const listSyncRuns = async (query: z.output<typeof syncRunListQuerySchema>, env: Pick<Env, 'ADMIN_PAGE_SIZE_DEFAULT' | 'ADMIN_PAGE_SIZE_MAX'>): Promise<SyncRunListResponse> => {
  const size = Math.min(query.size ?? env.ADMIN_PAGE_SIZE_DEFAULT, env.ADMIN_PAGE_SIZE_MAX);
  const filter = query.kind ? { kind: query.kind } : {};
  const [records, total] = await Promise.all([
    SheetSyncRunModel.find(filter, { issues: 0 }).sort({ startedAt: -1, _id: -1 }).skip((query.page - 1) * size).limit(size).lean(),
    SheetSyncRunModel.countDocuments(filter),
  ]);
  return { items: records.map((record) => toRunDto(record as RunRecord)), total, page: query.page, size };
};

/** Issues are filtered here, so the page never has to filter a 500-row list in the browser. */
export const getSyncRun = async (id: string, query: z.output<typeof syncRunDetailQuerySchema>): Promise<SyncRunDto | null> => {
  if (!isObjectId(id)) return null;
  const run = await findRun(id);
  if (!run) return null;
  const issues = (run.issues as SyncRunIssueDto[]).filter((issue) => (!query.tab || issue.tab === query.tab) && (!query.severity || issue.severity === query.severity));
  return { ...toRunDto(run), issues };
};
