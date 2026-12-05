import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { JobLeaseModel } from '../src/models/job-lease-model';
import { ProductModel } from '../src/models/product-model';
import { SheetSyncRunModel } from '../src/models/sheet-sync-run-model';
import { acquireLease, AUTOMATION_LEASE_NAME, withLease } from '../src/services/automation/job-lease-service';
import { runAutomationTick, type AutomationJob } from '../src/services/automation/sheet-automation-scheduler';
import { runSheetSync } from '../src/services/sheet-sync/sheet-sync-run-service';
import { createFakeGoogle, GOOD_ROW, PRODUCT_HEADER, storeSettings, type FakeGoogle } from './helpers/sheet-sync-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let google: FakeGoogle;
let clockMs: number;
const clock = () => new Date(clockMs);
const T0 = Date.parse('2026-12-05T01:00:00Z');
const MINUTE = 60_000;

beforeAll(async () => {
  testApp = await startTestApp();
  await JobLeaseModel.init();
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([ProductModel.deleteMany({}), SheetSyncRunModel.deleteMany({}), JobLeaseModel.deleteMany({})]);
  google = createFakeGoogle([PRODUCT_HEADER, GOOD_ROW]);
  clockMs = T0;
});

const tick = (jobs: AutomationJob[] = []) => runAutomationTick({ ...testApp.ctx, io: { fetch: google.fn } }, jobs, clock);
const job = (name: string, order: string[], due = true): AutomationJob => ({ name, isDue: () => due, run: async () => void order.push(name) });
const syncRuns = () => SheetSyncRunModel.countDocuments({ kind: 'sync' });

describe('automation tick', () => {
  it('does nothing while auto sync is off', async () => {
    await storeSettings({ autoSyncEnabled: false });
    expect(await tick()).toBe('disabled');
    expect(await syncRuns()).toBe(0);
    expect(google.calls).toBe(0);
  });

  it('runs once when due, then waits for the interval', async () => {
    await storeSettings({ autoSyncEnabled: true, syncIntervalMinutes: 30 });
    expect(await tick()).toBe('ran');
    expect(await syncRuns()).toBe(1);
    expect((await SheetSyncRunModel.findOne().lean())?.trigger).toBe('schedule');

    clockMs = T0 + 29 * MINUTE;
    expect(await tick()).toBe('not-due');
    clockMs = T0 + 30 * MINUTE;
    expect(await tick()).toBe('ran');
    expect(await syncRuns()).toBe(2);
  });

  it('picks up a changed interval on the next tick without a restart', async () => {
    await storeSettings({ autoSyncEnabled: true, syncIntervalMinutes: 60 });
    await tick();
    clockMs = T0 + 10 * MINUTE;
    expect(await tick()).toBe('not-due');
    await storeSettings({ autoSyncEnabled: true, syncIntervalMinutes: 5 });
    expect(await tick()).toBe('ran');
  });

  it('is not delayed by a dry run', async () => {
    await storeSettings({ autoSyncEnabled: true, syncIntervalMinutes: 30 });
    await runSheetSync({ trigger: 'manual', apply: false }, { ctx: { ...testApp.ctx, io: { fetch: google.fn } }, now: clock });
    expect(await tick()).toBe('ran');
  });

  it('fails a run orphaned by a recent crash once it holds the lease', async () => {
    await storeSettings({ autoSyncEnabled: true });
    const orphan = await SheetSyncRunModel.create({ kind: 'sync', trigger: 'schedule', apply: true, status: 'running', startedAt: new Date(T0 - 2 * MINUTE) });
    clockMs = T0 + 30 * MINUTE;
    expect(await tick()).toBe('ran');
    expect((await SheetSyncRunModel.findById(orphan._id).lean())?.status).toBe('failed');
    expect(await SheetSyncRunModel.countDocuments({ status: 'running' })).toBe(0);
  });

  it('skips while another owner holds the lease, and runs jobs under the lease after the sync', async () => {
    await storeSettings({ autoSyncEnabled: true });
    await acquireLease(AUTOMATION_LEASE_NAME, 'manual-run', 5 * MINUTE, () => T0);
    expect(await tick()).toBe('busy');
    expect(await syncRuns()).toBe(0);

    clockMs = T0 + 6 * MINUTE;
    const order: string[] = [];
    expect(await tick([job('daily', order)])).toBe('ran');
    expect(order).toEqual(['daily']);
  });

  it('runs a due job without a sync, even when auto sync is off', async () => {
    await storeSettings({ autoSyncEnabled: false });
    const order: string[] = [];
    expect(await tick([job('daily', order)])).toBe('ran');
    expect(order).toEqual(['daily']);
    expect(await syncRuns()).toBe(0);
    expect(google.calls).toBe(0);
  });

  it('runs a due job while the sync is not due, and skips a job that is not due', async () => {
    await storeSettings({ autoSyncEnabled: true, syncIntervalMinutes: 60 });
    await tick();
    clockMs = T0 + 10 * MINUTE;
    const order: string[] = [];
    expect(await tick([job('later', order, false)])).toBe('not-due');
    expect(await tick([job('daily', order), job('later', order, false)])).toBe('ran');
    expect(order).toEqual(['daily']);
    expect(await syncRuns()).toBe(1);
  });

  it('keeps running the other jobs when one job fails', async () => {
    await storeSettings({ autoSyncEnabled: false });
    const order: string[] = [];
    const broken: AutomationJob = { name: 'broken', isDue: () => true, run: async () => Promise.reject(new Error('boom')) };
    expect(await tick([broken, job('daily', order)])).toBe('ran');
    expect(order).toEqual(['daily']);
  });

  it('a manual run holding the lease makes the scheduler step aside, and the reverse', async () => {
    await storeSettings({ autoSyncEnabled: true });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    let entered!: () => void;
    const inside = new Promise<void>((resolve) => (entered = resolve));
    const manual = withLease(AUTOMATION_LEASE_NAME, 5 * MINUTE, async () => (entered(), await gate));
    await inside;
    expect(await tick()).toBe('busy');
    expect(await withLease(AUTOMATION_LEASE_NAME, 5 * MINUTE, async () => 'second')).toBeNull();
    release();
    await manual;
    expect(await syncRuns()).toBe(0);
    expect(await tick()).toBe('ran');
  });
});
