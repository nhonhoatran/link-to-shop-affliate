import { DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE, type AlertSeverity, type SyncRunIssueDto, type SyncTab } from '@under30ss/shared';
import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DailyReportModel } from '../src/models/daily-report-model';
import { JobLeaseModel } from '../src/models/job-lease-model';
import { ProductModel } from '../src/models/product-model';
import { SheetSyncRunModel } from '../src/models/sheet-sync-run-model';
import { drainActiveWork, resetStopping } from '../src/services/automation/automation-lifecycle';
import { acquireLease, AUTOMATION_LEASE_NAME } from '../src/services/automation/job-lease-service';
import { adminApiWithIo } from './helpers/app-with-io';
import { createFakeGoogle, storeSettings } from './helpers/sheet-sync-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let gate: Promise<void> | null = null;
let api: Awaited<ReturnType<typeof adminApiWithIo>>;
const metadata = createFakeGoogle([]);
const google = {
  fn: async (...args: Parameters<typeof fetch>) => {
    const url = decodeURIComponent(String(args[0]));
    if (!url.includes('/values/')) return metadata.fn(...args);
    const values = url.includes(DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE)
      ? [['Mã outfit', 'Bản HTML'], ['#14', '']]
      : [['Mã collection', 'Tên collection', 'Trạng thái', 'Mã outfit', 'Thứ tự trong collection']];
    return Response.json({ values });
  },
};

beforeAll(async () => {
  testApp = await startTestApp();
  await JobLeaseModel.init();
  // The gate lets a test keep a run in flight while it fires a second request.
  api = await adminApiWithIo(testApp, { fetch: (async (...args: Parameters<typeof fetch>) => (await gate, google.fn(...args))) as typeof fetch });
});
afterAll(async () => {
  await drainActiveWork();
  await testApp.stop();
});
beforeEach(async () => {
  gate = null;
  resetStopping();
  await Promise.all([SheetSyncRunModel.deleteMany({}), JobLeaseModel.deleteMany({}), ProductModel.deleteMany({}), DailyReportModel.deleteMany({})]);
  await storeSettings({ autoSyncEnabled: true });
});

const holdGate = () => {
  let open!: () => void;
  gate = new Promise<void>((resolve) => (open = resolve));
  return open;
};

describe('automation admin routes', () => {
  it('require an admin session', async () => {
    for (const [method, url] of [['get', '/api/admin/automation/status'], ['get', '/api/admin/automation/sync-runs'], ['post', '/api/admin/automation/sync-runs'], ['post', '/api/admin/automation/daily-runs']] as const) {
      const response = await supertest(testApp.app)[method](url).set('Origin', 'http://localhost:8080').send({ apply: true });
      expect(response.status).toBe(401);
    }
  });

  it('reports the schedule, the daily switch and no run on a fresh install', async () => {
    const { body } = await api.get('/api/admin/automation/status');
    expect(body).toMatchObject({ autoSyncEnabled: true, dailyReportEnabled: false, running: false, lastSync: null, lastDaily: null, staleSync: false });
    expect(typeof body.nextSyncAt).toBe('string');
  });

  it('answers 202 then 409 for two runs in a row, and exposes the run while it is going', async () => {
    const open = holdGate();
    const first = await api.post('/api/admin/automation/sync-runs', { apply: true });
    expect(first.status).toBe(202);
    expect(first.body.runId).toMatch(/^[a-f0-9]{24}$/);
    expect((await api.post('/api/admin/automation/sync-runs', { apply: false })).status).toBe(409);
    const status = (await api.get('/api/admin/automation/status')).body;
    expect(status).toMatchObject({ running: true, lastSync: { id: first.body.runId, status: 'running' } });
    open();
    await drainActiveWork();
    expect((await api.get('/api/admin/automation/status')).body).toMatchObject({ running: false, lastSync: { id: first.body.runId } });
  });

  it('keeps the tab ids a sync read for Sheet links, and still syncs when they cannot be read', async () => {
    await api.post('/api/admin/automation/sync-runs', { apply: true });
    await drainActiveWork();
    expect((await api.get('/api/admin/automation/status')).body.sheetLinks).toEqual({
      editUrl: 'https://docs.google.com/spreadsheets/d/sheet-id-123/edit',
      tabs: [{ tab: 'product', gid: 0 }, { tab: 'outfit', gid: 1_234_567 }],
    });

    await SheetSyncRunModel.deleteMany({});
    const metadataDown = adminApiWithIo(testApp, {
      fetch: (async (...args: Parameters<typeof fetch>) =>
        String(args[0]).includes('/values/') ? google.fn(...args) : new Response('{}', { status: 403 })) as typeof fetch,
    });
    const started = await (await metadataDown).post('/api/admin/automation/sync-runs', { apply: true });
    await drainActiveWork();
    // A metadata failure must not block the HTML and collection reads.
    const run = await SheetSyncRunModel.findById(started.body.runId).lean();
    expect(run?.tabs.product).toBeUndefined();
    expect(run?.tabs.outfit).toMatchObject({ read: 1, skip: 1, error: 0 });
    expect(run?.tabs.collection).toMatchObject({ read: 0, error: 0 });
    expect(run?.sheetLinks).toBeUndefined();
    expect((await api.get('/api/admin/automation/status')).body.sheetLinks).toBeNull();
  });

  it('refuses a sync while the Sheet is not configured and rejects a bad body', async () => {
    await storeSettings({ autoSyncEnabled: true }, false);
    expect((await api.post('/api/admin/automation/sync-runs', { apply: true })).status).toBe(409);
    expect(await SheetSyncRunModel.countDocuments()).toBe(0);
    expect((await api.post('/api/admin/automation/sync-runs', { apply: 'yes' })).status).toBe(400);
  });

  it('flags a sync that is long overdue as stale and gives no next run when auto sync is off', async () => {
    const old = new Date(Date.now() - 24 * 3_600_000);
    await SheetSyncRunModel.create({ kind: 'sync', trigger: 'schedule', apply: true, status: 'ok', startedAt: old, finishedAt: old });
    expect((await api.get('/api/admin/automation/status')).body.staleSync).toBe(true);
    await storeSettings({ autoSyncEnabled: false });
    expect((await api.get('/api/admin/automation/status')).body).toMatchObject({ staleSync: false, nextSyncAt: null });
  });

  it('counts a run with skipped rows as fresh data and flags syncs that never succeeded for too long', async () => {
    const at = (hoursAgo: number) => new Date(Date.now() - hoursAgo * 3_600_000);
    const run = (status: 'ok' | 'partial' | 'failed', startedAt: Date) => SheetSyncRunModel.create({ kind: 'sync', trigger: 'schedule', apply: true, status, startedAt, finishedAt: startedAt });
    await run('failed', at(0));
    expect((await api.get('/api/admin/automation/status')).body.staleSync).toBe(false);
    await run('failed', at(24));
    expect((await api.get('/api/admin/automation/status')).body.staleSync).toBe(true);
    await run('partial', at(0.1));
    expect((await api.get('/api/admin/automation/status')).body.staleSync).toBe(false);
  });

  it('runs the daily job by hand under the automation lease, even with the daily report switched off', async () => {
    await ProductModel.create({ code: 'P1', name: 'Áo', affiliateUrl: 'https://shop.test/p1', price: 100_000, soldCount: 1, stock: 5 });
    await storeSettings({ autoSyncEnabled: false, dailyReportEnabled: false, healthCheckEnabled: false });
    await acquireLease(AUTOMATION_LEASE_NAME, 'other', 60_000);
    expect((await api.post('/api/admin/automation/daily-runs')).status).toBe(409);
    await JobLeaseModel.deleteMany({});

    const started = await api.post('/api/admin/automation/daily-runs');
    expect(started.status).toBe(202);
    expect(started.body.runId).toMatch(/^[a-f0-9]{24}$/);
    expect((await api.post('/api/admin/automation/daily-runs')).status).toBe(409);
    await drainActiveWork();
    expect(await DailyReportModel.countDocuments()).toBe(1);
    expect(await SheetSyncRunModel.findById(started.body.runId).lean()).toMatchObject({ kind: 'daily', trigger: 'manual', status: 'ok' });
    expect(await JobLeaseModel.countDocuments()).toBe(0);
  });

  it('lists runs newest first without issues and filters a run detail by tab and severity', async () => {
    const issue = (tab: SyncTab, severity: AlertSeverity, row: number): SyncRunIssueDto => ({ tab, row, key: `k${row}`, code: 'sheet-row-error', severity, message: 'm' });
    await SheetSyncRunModel.create({ kind: 'sync', trigger: 'schedule', apply: true, status: 'ok', startedAt: new Date('2026-12-04T00:00:00Z'), issueCount: 3, issues: [issue('product', 'warning', 2), issue('outfit', 'warning', 3), issue('outfit', 'info', 4)] });
    const newer = await SheetSyncRunModel.create({ kind: 'daily', trigger: 'manual', apply: true, status: 'ok', startedAt: new Date('2026-12-05T00:00:00Z') });
    const list = (await api.get('/api/admin/automation/sync-runs?size=1')).body;
    expect(list).toMatchObject({ total: 2, size: 1 });
    expect(list.items[0]).toMatchObject({ id: String(newer._id), kind: 'daily' });
    expect(list.items[0].issues).toBeUndefined();
    expect((await api.get('/api/admin/automation/sync-runs?kind=sync')).body.total).toBe(1);

    const syncId = (await api.get('/api/admin/automation/sync-runs?kind=sync')).body.items[0].id;
    const detail = async (query = '') => (await api.get(`/api/admin/automation/sync-runs/${syncId}${query}`)).body;
    expect((await detail()).issues).toHaveLength(3);
    expect((await detail('?tab=outfit')).issues).toHaveLength(2);
    expect((await detail('?tab=outfit&severity=info')).issues).toHaveLength(1);
    expect((await api.get('/api/admin/automation/sync-runs/not-an-id')).status).toBe(404);
    expect((await api.get(`/api/admin/automation/sync-runs/${syncId}?tab=bogus`)).status).toBe(400);
  });
});
