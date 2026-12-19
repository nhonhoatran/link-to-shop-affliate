import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OpsAlertModel } from '../src/models/ops-alert-model';
import { ProductModel } from '../src/models/product-model';
import { SheetSyncRunModel } from '../src/models/sheet-sync-run-model';
import { LeaseLostError } from '../src/services/automation/job-lease-service';
import { NOT_CONFIGURED_MESSAGE } from '../src/services/google-sheets/google-sheet-settings-service';
import { productSyncStep } from '../src/services/sheet-sync/sheet-sync-product-step';
import { failStaleSyncRuns, runSheetSync, RUN_ALERT_SCOPE } from '../src/services/sheet-sync/sheet-sync-run-service';
import { BAD_ROW, createFakeGoogle, GOOD_ROW, PRODUCT_HEADER, storeSettings, type FakeGoogle } from './helpers/sheet-sync-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let google: FakeGoogle;

beforeAll(async () => {
  testApp = await startTestApp();
  await OpsAlertModel.init();
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([ProductModel.deleteMany({}), OpsAlertModel.deleteMany({}), SheetSyncRunModel.deleteMany({})]);
  await storeSettings(null);
  google = createFakeGoogle([PRODUCT_HEADER, GOOD_ROW]);
});

// The fake Sheet answers every tab with the product grid, so only the product step runs here.
const run = (apply = true) => runSheetSync({ trigger: 'manual', apply }, { ctx: { ...testApp.ctx, io: { fetch: google.fn } }, steps: [productSyncStep] });
const openAlerts = (scope: string) => OpsAlertModel.find({ scope, resolvedAt: null }).lean();

describe('sheet sync run: product tab', () => {
  it('applies the tab and records the run as ok', async () => {
    const { runId, status } = await run();
    expect(status).toBe('ok');
    expect(await ProductModel.countDocuments({ code: 'P1' })).toBe(1);
    const record = await SheetSyncRunModel.findById(runId).lean();
    expect(record).toMatchObject({ kind: 'sync', trigger: 'manual', apply: true, status: 'ok', issueCount: 0 });
    expect(record?.tabs.product).toEqual({ read: 1, create: 1, update: 0, unchanged: 0, skip: 0, error: 0 });
    expect(record?.finishedAt).toBeInstanceOf(Date);
    expect(await OpsAlertModel.countDocuments()).toBe(0);
  });

  it('is partial with a row alert while a row fails, and the alert closes once the row is fixed', async () => {
    google.grid = [PRODUCT_HEADER, GOOD_ROW, BAD_ROW];
    expect((await run()).status).toBe('partial');
    const [alert] = await openAlerts('sheet:product');
    expect(alert).toMatchObject({ type: 'sheet-row-error', severity: 'warning', subject: { kind: 'sheet-row', key: 'P1', tab: 'product', row: 3 } });
    expect((await SheetSyncRunModel.findOne().lean())?.issues[0]).toMatchObject({ tab: 'product', row: 3, code: 'sheet-row-error' });

    google.grid = [PRODUCT_HEADER, GOOD_ROW];
    expect((await run()).status).toBe('ok');
    expect(await openAlerts('sheet:product')).toHaveLength(0);
    expect(await OpsAlertModel.countDocuments({ resolvedAt: { $ne: null } })).toBe(1);
  });

  it('dry run writes nothing and leaves alerts alone', async () => {
    google.grid = [PRODUCT_HEADER, GOOD_ROW, BAD_ROW];
    expect((await run(false)).status).toBe('dry-run');
    expect(await ProductModel.countDocuments()).toBe(0);
    expect(await OpsAlertModel.countDocuments()).toBe(0);
  });

  it('fails on a Google error with one critical alert, keeps tab alerts, and recovers on the next good run', async () => {
    google.grid = [PRODUCT_HEADER, GOOD_ROW, BAD_ROW];
    await run();
    google.status = 403;
    const failed = await run();
    expect(failed.status).toBe('failed');
    expect((await SheetSyncRunModel.findById(failed.runId).lean())?.error).toMatch(/Bất kỳ ai có đường liên kết/);
    expect(await openAlerts('sheet:product')).toHaveLength(1);
    const system = await openAlerts(RUN_ALERT_SCOPE);
    expect(system).toHaveLength(1);
    expect(system[0]).toMatchObject({ type: 'sheet-run-failed', severity: 'critical', severityRank: 0 });
    expect(system[0]?.message).toMatch(/^Đồng bộ Sheet thất bại: /);

    google.status = 200;
    google.grid = [PRODUCT_HEADER, GOOD_ROW];
    expect((await run()).status).toBe('ok');
    expect(await openAlerts(RUN_ALERT_SCOPE)).toHaveLength(0);
    expect(await OpsAlertModel.countDocuments({ scope: RUN_ALERT_SCOPE, resolvedAt: { $ne: null } })).toBe(1);
  });

  it('treats an unreadable tab as a failed read, not as an empty tab', async () => {
    google.grid = [['foo', 'bar'], ['1', '2']];
    const { runId, status } = await run();
    expect(status).toBe('failed');
    expect((await SheetSyncRunModel.findById(runId).lean())?.error).toMatch(/không đọc được/);
  });

  it('fails with a clear message when the Sheet is not configured', async () => {
    await storeSettings(null, false);
    const { runId, status } = await run();
    expect(status).toBe('failed');
    expect(google.calls).toBe(0);
    expect((await SheetSyncRunModel.findById(runId).lean())?.error).toBe(NOT_CONFIGURED_MESSAGE);
  });

  it('skips a step whose dependency failed and keeps independent steps running', async () => {
    const ok = { counts: { read: 0, create: 0, update: 0, unchanged: 0, skip: 0, error: 0 }, issues: [] };
    const ran: string[] = [];
    const steps = [
      { tab: 'product' as const, run: async () => Promise.reject(new Error('cell secret')) },
      { tab: 'outfit' as const, dependsOn: ['product' as const], run: async () => (ran.push('outfit'), ok) },
      { tab: 'collection' as const, run: async () => (ran.push('collection'), ok) },
    ];
    const { runId, status } = await runSheetSync({ trigger: 'manual', apply: true }, { ctx: testApp.ctx, steps });
    expect(status).toBe('failed');
    expect(ran).toEqual(['collection']);
    expect((await SheetSyncRunModel.findById(runId).lean())?.error).not.toContain('secret');
  });

  it('a step that loses its lease mid-way aborts the run: later steps skipped, no alert opened', async () => {
    const ran: string[] = [];
    const steps = [
      { tab: 'outfit' as const, run: async () => Promise.reject(new LeaseLostError()) },
      { tab: 'collection' as const, run: async () => (ran.push('collection'), { counts: { read: 0, create: 0, update: 0, unchanged: 0, skip: 0, error: 0 }, issues: [] }) },
    ];
    const { runId, status } = await runSheetSync({ trigger: 'manual', apply: true }, { ctx: testApp.ctx, steps });
    expect(status).toBe('failed');
    expect(ran).toEqual([]);
    expect((await SheetSyncRunModel.findById(runId).lean())?.error).toContain('Mất quyền chạy');
    expect(await openAlerts(RUN_ALERT_SCOPE)).toHaveLength(0);
  });

  it('marks runs left running by a crash as failed', async () => {
    const old = await SheetSyncRunModel.create({ kind: 'sync', trigger: 'schedule', apply: true, status: 'running', startedAt: new Date('2026-12-05T00:00:00Z') });
    const recent = await SheetSyncRunModel.create({ kind: 'sync', trigger: 'schedule', apply: true, status: 'running', startedAt: new Date('2026-12-05T01:00:00Z') });
    expect(await failStaleSyncRuns(new Date('2026-12-05T00:30:00Z'), new Date('2026-12-05T02:00:00Z'))).toBe(1);
    expect((await SheetSyncRunModel.findById(old._id).lean())?.status).toBe('failed');
    expect((await SheetSyncRunModel.findById(recent._id).lean())?.status).toBe('running');
  });
});
