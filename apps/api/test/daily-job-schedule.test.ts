import type { SyncRunStatus } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DailyReportModel } from '../src/models/daily-report-model';
import { JobLeaseModel } from '../src/models/job-lease-model';
import { LinkHealthModel } from '../src/models/link-health-model';
import { OpsAlertModel } from '../src/models/ops-alert-model';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { ProductSnapshotModel } from '../src/models/product-snapshot-model';
import { SheetSyncRunModel } from '../src/models/sheet-sync-run-model';
import { RunAbortedError } from '../src/services/automation/job-lease-service';
import { runAutomationTick } from '../src/services/automation/sheet-automation-scheduler';
import { createDailyJob, runDailyJob } from '../src/services/daily/daily-job-service';
import { hourInTimeZone } from '../src/services/daily/daily-schedule';
import { createFakeNetwork, type FakeNetwork } from './helpers/fake-https';
import { seedOutfit } from './helpers/product-fixtures';
import { storeSettings } from './helpers/sheet-sync-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

// Asia/Ho_Chi_Minh is UTC+7: 06:59 local = 23:59Z the day before.
const AT_0659 = new Date('2026-12-04T23:59:00Z');
const AT_0700 = new Date('2026-12-05T00:00:00Z');
const AT_1500 = new Date('2026-12-05T08:00:00Z');
const NEXT_DAY_0700 = new Date('2026-12-06T00:00:00Z');
let testApp: TestApp;
let network: FakeNetwork;
let clock: Date;

beforeAll(async () => {
  testApp = await startTestApp();
  await Promise.all([JobLeaseModel.init(), OpsAlertModel.init(), ProductSnapshotModel.init(), DailyReportModel.init()]);
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([
    DailyReportModel.deleteMany({}), JobLeaseModel.deleteMany({}), LinkHealthModel.deleteMany({}), OpsAlertModel.deleteMany({}), OutfitModel.deleteMany({}),
    ProductModel.deleteMany({}), ProductSnapshotModel.deleteMany({}), SheetSyncRunModel.deleteMany({}),
  ]);
  network = createFakeNetwork({ 'shop.test': ['93.184.216.34'] }, { 'shop.test/p1': { status: 404 } });
  clock = AT_0700;
  await storeSettings({ autoSyncEnabled: false, dailyReportEnabled: true, dailyReportHour: 7, healthCheckDelayMs: 200 }, false);
});

const ctx = () => ({ ...testApp.ctx, io: { lookup: network.lookup, request: network.request } });
const tick = () => runAutomationTick(ctx(), [createDailyJob(testApp.env, () => clock)], () => clock);
const seed = async () => {
  await ProductModel.create({ code: 'P1', name: 'Áo một', affiliateUrl: 'https://shop.test/p1', price: 100_000, soldCount: 3, stock: 0 });
  await seedOutfit('look-a', [{ productCode: 'P1' }], { status: 'published', number: 1 });
};

describe('daily job schedule', () => {
  it('computes the hour in the admin time zone', () => {
    expect(hourInTimeZone('Asia/Ho_Chi_Minh', AT_0659)).toBe(6);
    expect(hourInTimeZone('Asia/Ho_Chi_Minh', AT_0700)).toBe(7);
    expect(hourInTimeZone('Asia/Ho_Chi_Minh', new Date('2026-12-05T17:00:00Z'))).toBe(0);
  });

  it('waits for the report hour, runs once that day even with auto sync off, then again the next day', async () => {
    await seed();
    clock = AT_0659;
    expect(await tick()).toBe('disabled');
    expect(await DailyReportModel.countDocuments({})).toBe(0);

    clock = AT_0700;
    expect(await tick()).toBe('ran');
    expect(await DailyReportModel.countDocuments({ date: '2026-12-05' })).toBe(1);
    clock = AT_1500;
    expect(await tick()).toBe('disabled');
    expect(await SheetSyncRunModel.countDocuments({ kind: 'daily' })).toBe(1);

    clock = NEXT_DAY_0700;
    expect(await tick()).toBe('ran');
    expect(await DailyReportModel.countDocuments({})).toBe(2);
  });

  it('catches up later the same day when the server was down at the report hour', async () => {
    await seed();
    clock = AT_1500;
    expect(await tick()).toBe('ran');
    expect((await DailyReportModel.findOne({}).lean())?.date).toBe('2026-12-05');
  });

  it('never runs on its own while the daily report is turned off', async () => {
    await seed();
    await storeSettings({ dailyReportEnabled: false }, false);
    expect(await tick()).toBe('disabled');
    expect(await SheetSyncRunModel.countDocuments({ kind: 'daily' })).toBe(0);
    expect((await runDailyJob(ctx(), { trigger: 'manual', now: () => clock, sleep: async () => undefined })).status).toBe('ok');
  });

  it("does not retry a scheduled run that ended partial today, but does retry an aborted one or yesterday's", async () => {
    await seed();
    const scheduled = (status: SyncRunStatus, startedAt: Date) => SheetSyncRunModel.create({ kind: 'daily', trigger: 'schedule', apply: true, status, startedAt, finishedAt: startedAt });
    await scheduled('partial', AT_0700);
    clock = AT_1500;
    expect(await tick()).toBe('disabled');

    await SheetSyncRunModel.deleteMany({});
    await scheduled('partial', AT_0659);
    await scheduled('failed', AT_0700);
    expect(await tick()).toBe('ran');
    expect(await DailyReportModel.countDocuments({ date: '2026-12-05' })).toBe(1);
  });
});

describe('runDailyJob', () => {
  const run = (renew?: () => Promise<void>) => runDailyJob(ctx(), { now: () => clock, sleep: async () => undefined, renew });

  it('records a daily run, a report with final totals and open stock/link alerts', async () => {
    await seed();
    const outcome = await run();
    expect(outcome.status).toBe('ok');
    const report = await DailyReportModel.findOne({}).lean();
    expect(report?.totals).toMatchObject({ products: 1, outOfStock: 1, unverifiedLinks: 0, openAlerts: { critical: 1, warning: 0, info: 0 } });
    expect(await ProductSnapshotModel.countDocuments({})).toBe(1);
    expect((await SheetSyncRunModel.findOne({ kind: 'daily' }).lean())?.status).toBe('ok');
  });

  it('is idempotent when rerun the same day', async () => {
    await seed();
    await run();
    await run();
    expect(await DailyReportModel.countDocuments({})).toBe(1);
    expect(await ProductSnapshotModel.countDocuments({})).toBe(1);
    expect(await OpsAlertModel.countDocuments({ type: 'stock-out' })).toBe(1);
    expect((await LinkHealthModel.findOne({}).lean())?.consecutiveFailedDays).toBe(1);
  });

  it('skips the network part when health checks are off', async () => {
    await seed();
    await storeSettings({ healthCheckEnabled: false }, false);
    await run();
    expect(network.connects).toHaveLength(0);
    expect(await DailyReportModel.countDocuments({})).toBe(1);
  });

  it('stops on an abort: run failed, no report, so the next tick redoes the day', async () => {
    await seed();
    let calls = 0;
    await expect(run(async () => { calls += 1; if (calls > 2) throw new RunAbortedError('Mất quyền chạy'); })).rejects.toBeInstanceOf(RunAbortedError);
    expect(await DailyReportModel.countDocuments({})).toBe(0);
    expect(await SheetSyncRunModel.findOne({ kind: 'daily' }).lean()).toMatchObject({ status: 'failed', error: 'Mất quyền chạy' });
    expect(await tick()).toBe('ran');
    expect(await DailyReportModel.countDocuments({})).toBe(1);
  });
});
