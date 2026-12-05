import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DailyReportModel } from '../src/models/daily-report-model';
import { adminApi } from './helpers/content-api';
import { loggedInAgent, startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let api: ReturnType<typeof adminApi>;

beforeAll(async () => {
  testApp = await startTestApp();
  api = adminApi(await loggedInAgent(testApp));
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await DailyReportModel.deleteMany({});
});

const report = (date: string, rows: object[] = []) =>
  DailyReportModel.create({
    date,
    generatedAt: new Date(`${date}T03:00:00Z`),
    totals: { products: rows.length, soldDelta: 0, potentialCommission: 0, priceUp: 0, priceDown: 0, outOfStock: 0, lowStock: 0, unverifiedLinks: 0, openAlerts: { critical: 0, warning: 0, info: 0 } },
    rows,
  });

describe('GET /api/admin/daily-reports', () => {
  it('requires an admin session', async () => {
    expect((await supertest(testApp.app).get('/api/admin/daily-reports')).status).toBe(401);
  });

  it('answers an empty state before any report exists', async () => {
    expect((await api.get('/api/admin/daily-reports')).body).toEqual({ report: null, prevDate: null, nextDate: null, total: 0, page: 1, size: 20 });
  });

  it('returns the latest report by default with its neighbours, and a chosen day', async () => {
    await report('2026-12-03');
    await report('2026-12-04');
    await report('2026-12-05');
    const latest = (await api.get('/api/admin/daily-reports')).body;
    expect(latest).toMatchObject({ prevDate: '2026-12-04', nextDate: null });
    expect(latest.report.date).toBe('2026-12-05');
    const middle = (await api.get('/api/admin/daily-reports?date=2026-12-04')).body;
    expect(middle).toMatchObject({ prevDate: '2026-12-03', nextDate: '2026-12-05' });
    const gap = (await api.get('/api/admin/daily-reports?date=2026-12-01')).body;
    expect(gap).toEqual({ report: null, prevDate: null, nextDate: '2026-12-03', total: 0, page: 1, size: 20 });
    expect((await api.get('/api/admin/daily-reports?date=05-12-2026')).status).toBe(400);
  });

  it('sorts rows by sold increase, price move or code', async () => {
    const base = { name: 'x', stockVirtual: false, publishedOutfitCount: 0 };
    await report('2026-12-05', [
      { ...base, code: 'B', soldDelta: 2, priceChangePercent: -30 },
      { ...base, code: 'A', soldDelta: 9, priceChangePercent: 5 },
      { ...base, code: 'C' },
    ]);
    const codes = async (sort: string) => (await api.get(`/api/admin/daily-reports?sort=${sort}`)).body.report.rows.map((row: { code: string }) => row.code);
    expect(await codes('soldDelta')).toEqual(['A', 'B', 'C']);
    expect(await codes('priceChange')).toEqual(['B', 'A', 'C']);
    expect(await codes('code')).toEqual(['A', 'B', 'C']);
  });

  it('sorts the whole report before cutting it into pages', async () => {
    const base = { name: 'x', stockVirtual: false, publishedOutfitCount: 0 };
    await report('2026-12-05', [5, 1, 4, 2, 3].map((soldDelta) => ({ ...base, code: `P${soldDelta}`, soldDelta })));
    const page = async (query: string) => (await api.get(`/api/admin/daily-reports?${query}`)).body;
    const second = await page('size=2&page=2');
    expect(second).toMatchObject({ total: 5, page: 2, size: 2 });
    expect(second.report.rows.map((row: { code: string }) => row.code)).toEqual(['P3', 'P2']);
    expect((await page('size=2&page=3&sort=code')).report.rows.map((row: { code: string }) => row.code)).toEqual(['P5']);
    expect((await page('size=1000')).size).toBe(100);
    expect((await page('page=9')).report.rows).toEqual([]);
    expect((await api.get('/api/admin/daily-reports?page=0')).status).toBe(400);
  });
});
