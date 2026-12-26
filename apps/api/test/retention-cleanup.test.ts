import { DEFAULT_SHEET_SYNC_SETTINGS } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DailyReportModel } from '../src/models/daily-report-model';
import { LinkHealthModel } from '../src/models/link-health-model';
import { OpsAlertModel } from '../src/models/ops-alert-model';
import { ProductImageRunModel } from '../src/models/product-image-run-model';
import { ProductSnapshotModel } from '../src/models/product-snapshot-model';
import { SheetSyncRunModel } from '../src/models/sheet-sync-run-model';
import { cleanupOldData } from '../src/services/daily/retention-cleanup-service';
import { pruneUnreferencedLinkHealth } from '../src/services/daily/link-image-health-service';
import { startTestApp, type TestApp } from './helpers/test-app';

const settings = { ...DEFAULT_SHEET_SYNC_SETTINGS, snapshotRetentionDays: 10, resolvedAlertRetentionDays: 20, syncRunRetentionDays: 5 };
const NOW = new Date('2026-12-05T01:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
let testApp: TestApp;

beforeAll(async () => {
  testApp = await startTestApp();
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([DailyReportModel.deleteMany({}), ProductSnapshotModel.deleteMany({}), OpsAlertModel.deleteMany({}), SheetSyncRunModel.deleteMany({}), LinkHealthModel.deleteMany({}), ProductImageRunModel.deleteMany({})]);
});

const alert = (fingerprint: string, resolvedAt?: Date) =>
  OpsAlertModel.create({
    fingerprint, type: 'stock-out', group: 'stock', severity: 'warning', severityRank: 1, scope: 'daily:stock',
    subject: { kind: 'product', key: fingerprint, label: fingerprint }, message: 'x', firstSeenAt: daysAgo(40), lastSeenAt: daysAgo(30), ...(resolvedAt ? { resolvedAt } : {}),
  });
const run = (startedAt: Date, status: 'ok' | 'running') =>
  SheetSyncRunModel.create({ kind: 'sync', trigger: 'schedule', apply: true, status, startedAt, ...(status === 'ok' ? { finishedAt: startedAt } : {}) });

describe('cleanupOldData', () => {
  it('removes snapshots older than the retention window only', async () => {
    await ProductSnapshotModel.create([{ date: '2026-11-24', code: 'P1' }, { date: '2026-11-25', code: 'P1' }, { date: '2026-12-05', code: 'P1' }]);
    const result = await cleanupOldData('2026-12-05', settings, NOW);
    expect(result.snapshots).toBe(1);
    expect((await ProductSnapshotModel.find({}).sort({ date: 1 }).lean()).map((row) => row.date)).toEqual(['2026-11-25', '2026-12-05']);
  });

  it('removes daily reports with the same window as snapshots', async () => {
    const report = (date: string) => ({ date, generatedAt: NOW, totals: {}, rows: [] });
    await DailyReportModel.create([report('2026-11-24'), report('2026-11-25'), report('2026-12-05')]);
    const result = await cleanupOldData('2026-12-05', settings, NOW);
    expect(result.reports).toBe(1);
    expect((await DailyReportModel.find({}).sort({ date: 1 }).lean()).map((row) => row.date)).toEqual(['2026-11-25', '2026-12-05']);
  });

  it('removes old resolved alerts but keeps open ones however old', async () => {
    await alert('old-resolved', daysAgo(21));
    await alert('recent-resolved', daysAgo(19));
    await alert('old-open');
    expect((await cleanupOldData('2026-12-05', settings, NOW)).alerts).toBe(1);
    expect((await OpsAlertModel.find({}).sort({ fingerprint: 1 }).lean()).map((doc) => doc.fingerprint)).toEqual(['old-open', 'recent-resolved']);
  });

  it('removes old product image runs but never one that is still running', async () => {
    await ProductImageRunModel.create([{ status: 'ok', startedAt: daysAgo(6) }, { status: 'ok', startedAt: daysAgo(4) }, { status: 'running', startedAt: daysAgo(6) }]);
    expect((await cleanupOldData('2026-12-05', settings, NOW)).imageRuns).toBe(1);
    expect((await ProductImageRunModel.find({}).lean()).map(({ status }) => status).sort()).toEqual(['ok', 'running']);
  });

  it('removes old runs but never one that is still running', async () => {
    await run(daysAgo(6), 'ok');
    await run(daysAgo(6), 'running');
    await run(daysAgo(4), 'ok');
    expect((await cleanupOldData('2026-12-05', settings, NOW)).runs).toBe(1);
    expect(await SheetSyncRunModel.countDocuments({})).toBe(2);
  });
});

describe('pruneUnreferencedLinkHealth', () => {
  it('drops health rows that the latest full check did not reach', async () => {
    await LinkHealthModel.create([
      { _id: 'a', url: 'https://x.test/a', kind: 'affiliate', lastStatus: 'ok', lastCheckedAt: NOW },
      { _id: 'b', url: 'https://x.test/b', kind: 'affiliate', lastStatus: 'ok', lastCheckedAt: daysAgo(1) },
    ]);
    expect(await pruneUnreferencedLinkHealth(NOW)).toBe(1);
    expect((await LinkHealthModel.find({}).lean()).map((doc) => doc._id)).toEqual(['a']);
  });
});
