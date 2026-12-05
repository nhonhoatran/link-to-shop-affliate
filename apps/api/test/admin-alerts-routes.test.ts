import { alertSeverityRank, buildAlertSearchText, type AlertSeverity, type AlertType, ALERT_TYPE_GROUPS } from '@under30ss/shared';
import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DailyReportModel } from '../src/models/daily-report-model';
import { OpsAlertModel } from '../src/models/ops-alert-model';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { SheetSyncRunModel } from '../src/models/sheet-sync-run-model';
import { adminApi } from './helpers/content-api';
import { seedOutfit } from './helpers/seed-outfits';
import { storeSettings } from './helpers/sheet-sync-test-kit';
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
  await Promise.all([OpsAlertModel.deleteMany({}), DailyReportModel.deleteMany({}), ProductModel.deleteMany({}), OutfitModel.deleteMany({})]);
});

interface SeedAlert {
  type?: AlertType;
  severity?: AlertSeverity;
  kind?: 'product' | 'outfit' | 'system' | 'sheet-row';
  key?: string;
  label?: string;
  message?: string;
  lastSeenAt?: Date;
  resolved?: boolean;
  tab?: string;
}

let seq = 0;
const seedAlert = async ({ type = 'price-changed', severity = 'warning', kind = 'product', key = `K${++seq}`, label = 'Áo', message = 'Giá đổi', lastSeenAt = new Date('2026-12-05T01:00:00Z'), resolved = false, tab }: SeedAlert = {}) => {
  const subject = { kind, key, label, ...(tab ? { tab, row: 3 } : {}) };
  return OpsAlertModel.create({
    fingerprint: `${type}|test|${kind}|${key}|${seq}`,
    type,
    group: ALERT_TYPE_GROUPS[type],
    severity,
    severityRank: alertSeverityRank(severity),
    scope: 'test',
    subject,
    message,
    firstSeenAt: lastSeenAt,
    lastSeenAt,
    ...(resolved ? { resolvedAt: lastSeenAt } : {}),
    occurrences: 1,
    searchText: buildAlertSearchText({ subject, message }),
  });
};

describe('admin alerts routes', () => {
  it('require an admin session', async () => {
    for (const url of ['/api/admin/alerts', '/api/admin/alerts/counts']) {
      expect((await supertest(testApp.app).get(url)).status).toBe(401);
    }
  });

  it('lists open alerts critical first, then newest, and hides resolved ones by default', async () => {
    await seedAlert({ key: 'info-new', severity: 'info', lastSeenAt: new Date('2026-12-05T05:00:00Z') });
    await seedAlert({ key: 'warn-old', severity: 'warning', lastSeenAt: new Date('2026-12-01T00:00:00Z') });
    await seedAlert({ key: 'crit', severity: 'critical', type: 'sheet-run-failed', kind: 'system', lastSeenAt: new Date('2026-11-01T00:00:00Z') });
    await seedAlert({ key: 'warn-new', severity: 'warning', lastSeenAt: new Date('2026-12-04T00:00:00Z') });
    await seedAlert({ key: 'gone', severity: 'critical', resolved: true });
    const { body } = await api.get('/api/admin/alerts');
    expect(body.items.map((item: { subject: { key: string } }) => item.subject.key)).toEqual(['crit', 'warn-new', 'warn-old', 'info-new']);
    expect(body.total).toBe(4);
    const resolved = (await api.get('/api/admin/alerts?state=resolved')).body;
    expect(resolved.items.map((item: { subject: { key: string } }) => item.subject.key)).toEqual(['gone']);
    expect(resolved.items[0].resolvedAt).toBeTruthy();
  });

  it('filters by group and severity', async () => {
    await seedAlert({ type: 'stock-out', severity: 'critical', key: 'S1' });
    await seedAlert({ type: 'price-changed', severity: 'warning', key: 'S2' });
    expect((await api.get('/api/admin/alerts?group=stock')).body.items).toHaveLength(1);
    expect((await api.get('/api/admin/alerts?severity=warning')).body.items[0].subject.key).toBe('S2');
    expect((await api.get('/api/admin/alerts?group=nope')).status).toBe(400);
  });

  it('searches code, name and message without accents and survives regex characters', async () => {
    await seedAlert({ key: 'AO01', label: 'Áo sơ mi trắng', message: 'Giá tăng' });
    await seedAlert({ key: 'QUAN2', label: 'Quần jean', message: 'Hết hàng' });
    const find = async (q: string) => (await api.get(`/api/admin/alerts?q=${encodeURIComponent(q)}`)).body;
    expect((await find('so mi')).items.map((item: { subject: { key: string } }) => item.subject.key)).toEqual(['AO01']);
    expect((await find('ao01')).total).toBe(1);
    for (const hostile of ['(.*', '[', '\\', 'a|b', '.*']) expect((await api.get(`/api/admin/alerts?q=${encodeURIComponent(hostile)}`)).status).toBe(200);
    expect((await find('.*')).total).toBe(0);
  });

  it('paginates and clamps size to ADMIN_PAGE_SIZE_MAX', async () => {
    for (let i = 0; i < 5; i += 1) await seedAlert({ key: `P${i}`, lastSeenAt: new Date(Date.UTC(2026, 11, 1 + i)) });
    const first = (await api.get('/api/admin/alerts?size=2&page=1')).body;
    const last = (await api.get('/api/admin/alerts?size=2&page=3')).body;
    expect(first).toMatchObject({ total: 5, page: 1, size: 2 });
    expect(first.items.map((item: { subject: { key: string } }) => item.subject.key)).toEqual(['P4', 'P3']);
    expect(last.items.map((item: { subject: { key: string } }) => item.subject.key)).toEqual(['P0']);
    expect((await api.get('/api/admin/alerts?size=100000')).body.size).toBe(testApp.env.ADMIN_PAGE_SIZE_MAX);
  });

  it('links product alerts by code, outfit alerts by id and sheet rows to the record they name', async () => {
    const product = await ProductModel.create({ code: 'AO01', name: 'Áo', affiliateUrl: 'https://shop.test/a' });
    const outfit = await seedOutfit({ slug: 'look-1' });
    await OutfitModel.updateOne({ _id: outfit._id }, { $set: { number: 14 } });
    await seedAlert({ key: 'AO01' });
    await seedAlert({ type: 'stock-low', kind: 'outfit', key: String(outfit._id) });
    await seedAlert({ type: 'sheet-row-error', kind: 'sheet-row', key: '#14', tab: 'outfit' });
    await seedAlert({ key: 'MISSING' });
    const items = (await api.get('/api/admin/alerts')).body.items as { subject: { key: string }; href?: string }[];
    const hrefOf = (key: string) => items.find((item) => item.subject.key === key)?.href;
    expect(hrefOf('AO01')).toBe(`/admin/products/${product._id}`);
    expect(hrefOf(String(outfit._id))).toBe(`/admin/outfits/${outfit._id}`);
    expect(hrefOf('#14')).toBe(`/admin/outfits/${outfit._id}`);
    expect(hrefOf('MISSING')).toBeUndefined();
  });

  it('links outfit item rows, prefers the outfit the Sheet owns, and drops links to deleted records', async () => {
    const owned = await seedOutfit({ slug: 'owned' });
    await OutfitModel.updateOne({ _id: owned._id }, { $set: { number: 99, 'sheetSource.key': 'sheet:outfit:7' } });
    const other = await seedOutfit({ slug: 'other' });
    await OutfitModel.updateOne({ _id: other._id }, { $set: { number: 7 } });
    await seedAlert({ type: 'sheet-row-warning', kind: 'sheet-row', key: '#7/AO01', tab: 'outfitProduct' });
    await seedAlert({ type: 'sheet-row-error', kind: 'sheet-row', key: 'item-row-4', tab: 'outfitProduct' });
    await seedAlert({ type: 'link-source-image-dead', kind: 'outfit', key: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
    const items = (await api.get('/api/admin/alerts')).body.items as { subject: { key: string }; href?: string }[];
    const hrefOf = (key: string) => items.find((item) => item.subject.key === key)?.href;
    expect(hrefOf('#7/AO01')).toBe(`/admin/outfits/${owned._id}`);
    expect(hrefOf('item-row-4')).toBeUndefined();
    expect(hrefOf('aaaaaaaaaaaaaaaaaaaaaaaa')).toBeUndefined();
  });

  it('opens the Sheet row of a Sheet alert with the tab id of the configured Sheet', async () => {
    await storeSettings(null);
    await SheetSyncRunModel.deleteMany({});
    const sheetLinks = (spreadsheetId: string) => ({ spreadsheetId, tabs: [{ tab: 'outfit' as const, gid: 42 }] });
    await SheetSyncRunModel.create({ kind: 'sync', trigger: 'schedule', apply: true, status: 'ok', startedAt: new Date('2026-12-05T00:00:00Z'), sheetLinks: sheetLinks('sheet-id-123') });
    await seedAlert({ type: 'sheet-row-error', kind: 'sheet-row', key: '#3', tab: 'outfit' });
    await seedAlert({ type: 'sheet-row-error', kind: 'sheet-row', key: 'P9', tab: 'product' });
    const hrefOf = async (key: string) =>
      ((await api.get('/api/admin/alerts')).body.items as { subject: { key: string }; sheetRowHref?: string }[]).find((item) => item.subject.key === key)?.sheetRowHref;
    expect(await hrefOf('#3')).toBe('https://docs.google.com/spreadsheets/d/sheet-id-123/edit#gid=42&range=A3');
    expect(await hrefOf('P9')).toBeUndefined();

    // Links read from another spreadsheet are not used.
    await SheetSyncRunModel.updateMany({}, { $set: { sheetLinks: sheetLinks('old-sheet') } });
    expect(await hrefOf('#3')).toBeUndefined();
    await SheetSyncRunModel.deleteMany({});
  });

  it('counts open alerts by severity and group with zeros for the rest', async () => {
    await seedAlert({ type: 'stock-out', severity: 'critical' });
    await seedAlert({ type: 'price-changed', severity: 'warning' });
    await seedAlert({ type: 'price-changed', severity: 'warning' });
    await seedAlert({ type: 'price-changed', severity: 'warning', resolved: true });
    expect((await api.get('/api/admin/alerts/counts')).body).toEqual({
      open: { critical: 1, warning: 2, info: 0 },
      byGroup: { 'sheet-data': 0, 'link-image': 0, 'price-sales': 2, stock: 1 },
    });
  });
});
