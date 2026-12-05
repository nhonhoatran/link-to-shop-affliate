import { DEFAULT_SHEET_SYNC_SETTINGS, type AlertType, type DailyReportRowDto } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OpsAlertModel } from '../src/models/ops-alert-model';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { reconcileStockPriceAlerts } from '../src/services/daily/stock-price-alerts';
import { seedOutfit } from './helpers/product-fixtures';
import { startTestApp, type TestApp } from './helpers/test-app';

const settings = DEFAULT_SHEET_SYNC_SETTINGS;
const DAY1 = new Date('2026-12-05T01:00:00Z');
const DAY2 = new Date('2026-12-06T01:00:00Z');
let testApp: TestApp;

beforeAll(async () => {
  testApp = await startTestApp();
  await OpsAlertModel.init();
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([OpsAlertModel.deleteMany({}), OutfitModel.deleteMany({}), ProductModel.deleteMany({})]);
});

const row = (code: string, fields: Partial<DailyReportRowDto> = {}): DailyReportRowDto => ({ code, name: `Tên ${code}`, stockVirtual: false, publishedOutfitCount: 0, ...fields });
const open = (type: AlertType) => OpsAlertModel.find({ type, resolvedAt: null }).sort({ 'subject.key': 1 }).lean();

describe('price alerts', () => {
  it('alerts at or above the threshold in both directions, as info with the published outfits', async () => {
    await seedOutfit('look-a', [{ productCode: 'P1' }], { status: 'published', number: 14 });
    await seedOutfit('look-b', [{ productCode: 'P1' }], { status: 'draft', number: 15 });
    const rows = [
      row('P1', { priceBefore: 100_000, priceAfter: 125_000, priceChangePercent: 25 }),
      row('P2', { priceBefore: 100_000, priceAfter: 90_000, priceChangePercent: -10 }),
      row('P3', { priceBefore: 100_000, priceAfter: 109_000, priceChangePercent: 9 }),
    ];
    await reconcileStockPriceAlerts('2026-12-05', rows, settings, DAY1);

    const alerts = await open('price-changed');
    expect(alerts.map((alert) => [alert.subject.key, alert.severity])).toEqual([['P1', 'info'], ['P2', 'info']]);
    const outfits = (alerts[0]!.details as { outfits: { number: number }[] }).outfits;
    expect(outfits.map((outfit) => outfit.number)).toEqual([14]);
  });

  it('closes once the next report no longer exceeds the threshold, and does not reopen on a same-day rerun', async () => {
    const jump = [row('P1', { priceChangePercent: 30, priceBefore: 1, priceAfter: 2 })];
    await reconcileStockPriceAlerts('2026-12-05', jump, settings, DAY1);
    await reconcileStockPriceAlerts('2026-12-05', jump, settings, DAY1);
    expect(await OpsAlertModel.countDocuments({ type: 'price-changed' })).toBe(1);

    await reconcileStockPriceAlerts('2026-12-06', [row('P1', { priceChangePercent: 0 })], settings, DAY2);
    expect(await open('price-changed')).toHaveLength(0);
  });
});

describe('stock alerts', () => {
  it('rates severity by whether a published outfit holds the product', async () => {
    await seedOutfit('look-a', [{ productCode: 'OUT1' }, { productCode: 'LOW1' }], { status: 'published', number: 1 });
    await seedOutfit('look-b', [{ productCode: 'OUT2' }, { productCode: 'LOW2' }], { status: 'draft', number: 2 });
    const rows = [
      row('OUT1', { stock: 0, publishedOutfitCount: 1 }),
      row('OUT2', { stock: 0 }),
      row('LOW1', { stock: 5, publishedOutfitCount: 1 }),
      row('LOW2', { stock: settings.lowStockThreshold }),
      row('FINE', { stock: settings.lowStockThreshold + 1 }),
    ];
    await reconcileStockPriceAlerts('2026-12-05', rows, settings, DAY1);

    expect((await open('stock-out')).map((alert) => [alert.subject.key, alert.severity])).toEqual([['OUT1', 'critical'], ['OUT2', 'warning']]);
    expect((await open('stock-low')).map((alert) => [alert.subject.key, alert.severity])).toEqual([['LOW1', 'warning'], ['LOW2', 'info']]);
    const out2 = (await open('stock-out'))[1]!;
    expect((out2.details as { outfits: { number: number; status: string }[] }).outfits).toEqual([expect.objectContaining({ number: 2, status: 'draft' })]);
  });

  it('never alerts for virtual stock or unknown stock', async () => {
    const rows = [row('V1', { stock: 19_987_542, stockVirtual: true }), row('V2', { stock: 0, stockVirtual: true }), row('U1')];
    await reconcileStockPriceAlerts('2026-12-05', rows, settings, DAY1);
    expect(await OpsAlertModel.countDocuments({})).toBe(0);
  });

  it('closes the alert when stock is back', async () => {
    await reconcileStockPriceAlerts('2026-12-05', [row('P1', { stock: 0 })], settings, DAY1);
    expect(await open('stock-out')).toHaveLength(1);
    await reconcileStockPriceAlerts('2026-12-06', [row('P1', { stock: 50 })], settings, DAY2);
    expect(await open('stock-out')).toHaveLength(0);
  });
});
