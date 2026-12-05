import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { JobLeaseModel } from '../src/models/job-lease-model';
import { ProductModel } from '../src/models/product-model';
import { SheetSyncRunModel } from '../src/models/sheet-sync-run-model';
import { drainActiveWork, errorTag, markStopping, resetStopping, trackWork } from '../src/services/automation/automation-lifecycle';
import { acquireHeldLease, acquireLease, AUTOMATION_LEASE_NAME, LeaseLostError } from '../src/services/automation/job-lease-service';
import { isAutomationRunning, startManualSheetSync } from '../src/services/automation/sheet-manual-sync';
import { productSyncStep } from '../src/services/sheet-sync/sheet-sync-product-step';
import { runSheetSync } from '../src/services/sheet-sync/sheet-sync-run-service';
import type { SyncStep } from '../src/services/sheet-sync/sheet-sync-steps';
import { createFakeGoogle, GOOD_ROW, PRODUCT_HEADER, storeSettings, type FakeGoogle } from './helpers/sheet-sync-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let google: FakeGoogle;

beforeAll(async () => {
  testApp = await startTestApp();
  await JobLeaseModel.init();
});
afterAll(async () => {
  await drainActiveWork();
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([ProductModel.deleteMany({}), SheetSyncRunModel.deleteMany({}), JobLeaseModel.deleteMany({})]);
  await storeSettings({ autoSyncEnabled: true });
  google = createFakeGoogle([PRODUCT_HEADER, GOOD_ROW]);
  resetStopping();
});

// The fake Sheet answers every tab with the product grid, so only the product step runs here.
const deps = () => ({ ctx: { ...testApp.ctx, io: { fetch: google.fn } }, steps: [productSyncStep] });

describe('manual sync start', () => {
  it('returns the run id at once, runs in the background and frees the lease at the end', async () => {
    const started = await startManualSheetSync({ apply: true }, deps());
    expect(started).not.toBeNull();
    expect(await SheetSyncRunModel.findById(started?.runId).lean()).toMatchObject({ trigger: 'manual', apply: true });
    await drainActiveWork();
    expect((await SheetSyncRunModel.findById(started?.runId).lean())?.status).toBe('ok');
    expect(await ProductModel.countDocuments({ code: 'P1' })).toBe(1);
    expect(await isAutomationRunning()).toBe(false);
  });

  it('answers null while the lease is held and reports it as running', async () => {
    await acquireLease(AUTOMATION_LEASE_NAME, 'other', 60_000);
    expect(await isAutomationRunning()).toBe(true);
    expect(await startManualSheetSync({ apply: true }, deps())).toBeNull();
    expect(await SheetSyncRunModel.countDocuments()).toBe(0);
  });

  it('refuses a second manual run while the first is still going', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const slow: SyncStep = { tab: 'product', run: async () => (await gate, { counts: { read: 0, create: 0, update: 0, unchanged: 0, skip: 0, error: 0 }, issues: [] }) };
    const first = await startManualSheetSync({ apply: true }, { ...deps(), steps: [slow] });
    expect(first).not.toBeNull();
    expect(await isAutomationRunning()).toBe(true);
    expect(await startManualSheetSync({ apply: false }, deps())).toBeNull();
    release();
    await drainActiveWork();
    expect(await isAutomationRunning()).toBe(false);
  });
});

describe('aborting a run', () => {
  const step = (ran: string[], tab: SyncStep['tab']): SyncStep => ({
    tab,
    run: async () => (ran.push(tab), { counts: { read: 0, create: 0, update: 0, unchanged: 0, skip: 0, error: 0 }, issues: [] }),
  });

  it('ends failed and stops writing when the lease is lost', async () => {
    const ran: string[] = [];
    const lease = await acquireHeldLease('lost-lease', 60_000);
    await lease?.release();
    const { runId, status } = await runSheetSync(
      { trigger: 'manual', apply: true },
      { ...deps(), steps: [step(ran, 'product'), step(ran, 'outfit')], renew: () => lease!.renew() },
    );
    expect(status).toBe('failed');
    expect(ran).toEqual([]);
    expect((await SheetSyncRunModel.findById(runId).lean())?.error).toBe(new LeaseLostError().message);
  });

  it('stops between steps once the server is stopping and records the reason', async () => {
    const ran: string[] = [];
    const steps: SyncStep[] = [
      { tab: 'product', run: async () => (markStopping(), { counts: { read: 0, create: 0, update: 0, unchanged: 0, skip: 0, error: 0 }, issues: [] }) },
      step(ran, 'outfit'),
    ];
    const started = await startManualSheetSync({ apply: true }, { ...deps(), steps });
    await drainActiveWork();
    expect(ran).toEqual([]);
    const record = await SheetSyncRunModel.findById(started?.runId).lean();
    expect(record).toMatchObject({ status: 'failed', error: 'dừng do khởi động lại server' });
    expect(await isAutomationRunning()).toBe(false);
    expect(await startManualSheetSync({ apply: true }, deps())).toBeNull();
    resetStopping();
  });
});

describe('shutdown helpers', () => {
  it('stops waiting for work that never ends', async () => {
    trackWork(new Promise(() => undefined));
    const started = Date.now();
    await drainActiveWork(50);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('tags errors with the driver code but never the message', () => {
    expect(errorTag(Object.assign(new Error('secret cell'), { code: 11000 }))).toBe('Error (code 11000)');
    expect(errorTag(new TypeError('x'))).toBe('TypeError');
  });
});
