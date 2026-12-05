import { DEFAULT_SHEET_SYNC_SETTINGS } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { ProductSnapshotModel } from '../src/models/product-snapshot-model';
import { buildDailyReport, buildReportRow, summarizeRows } from '../src/services/daily/daily-report-service';
import { snapshotProducts } from '../src/services/daily/product-snapshot-service';
import { seedOutfit } from './helpers/product-fixtures';
import { startTestApp, type TestApp } from './helpers/test-app';

const settings = DEFAULT_SHEET_SYNC_SETTINGS;
let testApp: TestApp;

beforeAll(async () => {
  testApp = await startTestApp();
  await ProductSnapshotModel.init();
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([ProductModel.deleteMany({}), ProductSnapshotModel.deleteMany({}), OutfitModel.deleteMany({})]);
});

const product = (code: string, fields: Record<string, unknown> = {}) => ProductModel.create({ code, name: `Tên ${code}`, affiliateUrl: '', ...fields });
const snap = { code: 'P1', stockVirtual: false } as const;

describe('buildReportRow', () => {
  it('computes price change and potential commission for a percent unit', () => {
    const row = buildReportRow({ ...snap, price: 120_000, soldCount: 15, commissionValue: 10, commissionUnit: 'percent' }, { ...snap, price: 100_000, soldCount: 5 }, 'Áo', 1);
    expect(row).toMatchObject({ priceChangePercent: 20, soldDelta: 10, potentialCommission: 120_000, commissionUnit: 'percent', publishedOutfitCount: 1 });
  });

  it('computes potential commission for a fixed dong unit', () => {
    const row = buildReportRow({ ...snap, price: 100_000, soldCount: 8, commissionValue: 5000, commissionUnit: 'vnd' }, { ...snap, price: 100_000, soldCount: 3 }, 'Áo', 0);
    expect(row.potentialCommission).toBe(25_000);
    expect(row.priceChangePercent).toBe(0);
  });

  it('leaves the commission out when the unit is unknown or the value is blank', () => {
    const unknown = buildReportRow({ ...snap, price: 100_000, soldCount: 8, commissionValue: 10 }, { ...snap, soldCount: 3 }, 'Áo', 0);
    expect(unknown.soldDelta).toBe(5);
    expect(unknown.potentialCommission).toBeUndefined();
    expect(unknown.commissionUnit).toBeUndefined();
    const blank = buildReportRow({ ...snap, soldCount: 8 }, { ...snap, soldCount: 3 }, 'Áo', 0);
    expect(blank.potentialCommission).toBeUndefined();
  });

  it('has no before/after deltas for a product without a previous day', () => {
    const row = buildReportRow({ ...snap, price: 100_000, soldCount: 8 }, undefined, 'Áo', 0);
    expect(row).toMatchObject({ priceAfter: 100_000, soldAfter: 8 });
    expect(row.soldDelta).toBeUndefined();
    expect(row.priceChangePercent).toBeUndefined();
  });

  it('does not count a falling sold counter as sales', () => {
    const rows = [buildReportRow({ ...snap, soldCount: 2, commissionValue: 1000, commissionUnit: 'vnd' }, { ...snap, soldCount: 9 }, 'Áo', 0)];
    expect(rows[0]!.soldDelta).toBe(-7);
    expect(rows[0]!.potentialCommission).toBe(0);
    expect(summarizeRows(rows, settings).soldDelta).toBe(0);
  });
});

describe('snapshot and report over two days', () => {
  it('snapshots every product once per day and reruns without duplicates', async () => {
    await product('P1', { price: 100_000, soldCount: 5, stock: 20 });
    await product('P2', { price: 50_000, stock: 19_987_542 });
    await product('P3', { price: 10_000, stock: 3, note: 'Số ảo' });
    expect(await snapshotProducts('2026-12-04', settings)).toBe(3);
    await ProductModel.updateOne({ code: 'P1' }, { $set: { price: 90_000 }, $unset: { stock: 1 } });
    await snapshotProducts('2026-12-04', settings);

    expect(await ProductSnapshotModel.countDocuments({ date: '2026-12-04' })).toBe(3);
    const rows = await ProductSnapshotModel.find({ date: '2026-12-04' }).sort({ code: 1 }).lean();
    expect(rows.map((row) => row.stockVirtual)).toEqual([false, true, true]);
    expect(rows[0]).toMatchObject({ price: 90_000 });
    expect(rows[0]!.stock).toBeUndefined();
  });

  it('reports differences against the latest earlier snapshot', async () => {
    await product('P1', { price: 100_000, soldCount: 5, stock: 20, commissionValue: 10, commissionUnit: 'percent' });
    await product('P2', { price: 50_000, soldCount: 100, stock: 0, commissionValue: 5000, commissionUnit: 'vnd' });
    await product('P3', { price: 80_000, soldCount: 1, stock: 4 });
    await snapshotProducts('2026-12-03', settings);
    await ProductModel.updateOne({ code: 'P1' }, { $set: { price: 110_000, soldCount: 15 } });
    await ProductModel.updateOne({ code: 'P2' }, { $set: { price: 45_000, soldCount: 104 } });
    await ProductModel.updateOne({ code: 'P3' }, { $set: { soldCount: 4 } });
    await product('P4', { price: 1000, soldCount: 7 });
    await seedOutfit('look-a', [{ productCode: 'P1' }], { status: 'published', number: 1 });
    await seedOutfit('look-b', [{ productCode: 'P1' }, { productCode: 'P2' }], { status: 'draft', number: 2 });
    await snapshotProducts('2026-12-05', settings);

    const report = await buildDailyReport('2026-12-05', settings);
    expect(report.comparedTo).toBe('2026-12-03');
    const byCode = new Map(report.rows.map((row) => [row.code, row]));
    expect(byCode.get('P1')).toMatchObject({ name: 'Tên P1', priceChangePercent: 10, soldDelta: 10, potentialCommission: 110_000, publishedOutfitCount: 1 });
    expect(byCode.get('P2')).toMatchObject({ soldDelta: 4, potentialCommission: 20_000, publishedOutfitCount: 0 });
    expect(byCode.get('P3')).toMatchObject({ soldDelta: 3 });
    expect(byCode.get('P3')!.potentialCommission).toBeUndefined();
    expect(byCode.get('P4')!.soldDelta).toBeUndefined();
    expect(report.totals).toMatchObject({ products: 4, soldDelta: 17, potentialCommission: 130_000, priceUp: 1, priceDown: 1, outOfStock: 1, lowStock: 1 });
  });

  it('builds a first report without a comparison day', async () => {
    await product('P1', { price: 100_000, soldCount: 5 });
    await snapshotProducts('2026-12-05', settings);
    const report = await buildDailyReport('2026-12-05', settings);
    expect(report.comparedTo).toBeUndefined();
    expect(report.rows).toHaveLength(1);
    expect(report.totals.soldDelta).toBe(0);
  });
});
