import {
  DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
  DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
  DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
} from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CollectionModel } from '../src/models/collection-model';
import { OpsAlertModel } from '../src/models/ops-alert-model';
import { OutfitModel } from '../src/models/outfit-model';
import { SheetSyncRunModel } from '../src/models/sheet-sync-run-model';
import { toSheetRange } from '../src/services/google-sheets/google-sheets-client';
import { runSheetSync } from '../src/services/sheet-sync/sheet-sync-run-service';
import { REAL_SHEET_SAMPLE, type SheetGrid } from './fixtures/real-sheet-sample';
import { createOutfitKit, outfitByNumber, resetOutfitData, setOutfitCells } from './helpers/sheet-outfit-test-kit';
import { storeSettings } from './helpers/sheet-sync-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

const copy = (grid: SheetGrid): SheetGrid => grid.map((row) => [...row]);

let testApp: TestApp;

beforeAll(async () => {
  testApp = await startTestApp();
  await Promise.all([OutfitModel.init(), CollectionModel.init(), OpsAlertModel.init()]);
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([resetOutfitData(), CollectionModel.deleteMany({}), OpsAlertModel.deleteMany({}), SheetSyncRunModel.deleteMany({})]);
  await storeSettings({ publishStatusWords: ['Đã đăng'], maxUnpublishPerRun: 1 });
});

describe('sheet sync run: all five tabs', () => {
  it('runs every tab in order and shares one unpublish budget between outfits and collections', async () => {
    const tabs = {
      product: copy(REAL_SHEET_SAMPLE.product),
      outfit: copy(REAL_SHEET_SAMPLE.outfit),
      outfitProduct: copy(REAL_SHEET_SAMPLE.outfitProduct),
      collection: copy(REAL_SHEET_SAMPLE.collection),
      collectionOutfit: copy(REAL_SHEET_SAMPLE.collectionOutfit),
    };
    tabs.collection[1]![4] = 'Đã đăng';
    const byRange = new Map<string, () => SheetGrid>([
      [toSheetRange(DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE), () => tabs.product],
      [toSheetRange(DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE), () => tabs.outfit],
      [toSheetRange(DEFAULT_GOOGLE_SHEET_MAPPING_RANGE), () => tabs.outfitProduct],
      [toSheetRange(DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE), () => tabs.collection],
      [toSheetRange(DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE), () => tabs.collectionOutfit],
    ]);
    const sheets = (async (url: string | URL | Request) => {
      const range = decodeURIComponent(new URL(String(url)).pathname.split('/values/')[1] ?? '');
      const values = byRange.get(range)?.() ?? [];
      return new Response(JSON.stringify({ values }), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;
    const kit = await createOutfitKit(testApp);
    const run = () => runSheetSync({ trigger: 'manual', apply: true }, { ctx: { ...testApp.ctx, io: { fetch: sheets, ...kit.io } } });

    const first = await SheetSyncRunModel.findById((await run()).runId).lean();
    expect(first?.tabs).toMatchObject({ product: { error: 0 }, outfit: { create: 3 }, collection: { create: 1, error: 0 } });
    expect((await outfitByNumber(14))!.status).toBe('published');
    expect((await CollectionModel.findOne({ 'sheetSource.key': 'sheet:collection:C01' }).lean())!.status).toBe('published');

    // #14 back to draft takes the whole budget of 1, so C01 (now without a published outfit) is not unpublished.
    setOutfitCells({ outfit: tabs.outfit, outfitProduct: tabs.outfitProduct }, '#14', { 5: 'Nháp' });
    const second = await SheetSyncRunModel.findById((await run()).runId).lean();
    expect((await outfitByNumber(14))!.status).toBe('draft');
    expect((await CollectionModel.findOne({ 'sheetSource.key': 'sheet:collection:C01' }).lean())!.status).toBe('published');
    expect(second?.issues).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'sheet-unpublish-blocked', tab: 'collection', severity: 'critical' })]));
  });
});
