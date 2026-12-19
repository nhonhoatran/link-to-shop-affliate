import {
  DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
  DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
} from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CollectionModel } from '../src/models/collection-model';
import { OpsAlertModel } from '../src/models/ops-alert-model';
import { OutfitModel } from '../src/models/outfit-model';
import { SheetSyncRunModel } from '../src/models/sheet-sync-run-model';
import { toSheetRange } from '../src/services/google-sheets/google-sheets-client';
import { runSheetSync } from '../src/services/sheet-sync/sheet-sync-run-service';
import { REAL_SHEET_SAMPLE, type SheetGrid } from './fixtures/real-sheet-sample';
import { storeSettings } from './helpers/sheet-sync-test-kit';
import { createOutfitKit, DRIVE_A, driveRoute, outfitByNumber, resetOutfitData } from './helpers/sheet-outfit-test-kit';
import { makePng, startTestApp, type TestApp } from './helpers/test-app';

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

describe('HTML outfit and collection sync', () => {
  it('imports embedded images and links, maps the draft and only updates changed HTML', async () => {
    const link = 'https://drive.google.com/file/d/' + DRIVE_A + '/view?usp=sharing';
    const ranges = new Map<string, SheetGrid>([
      [toSheetRange(DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE), [['Bản HTML'], [link]]],
      [toSheetRange(DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE), copy(REAL_SHEET_SAMPLE.collection)],
      [toSheetRange(DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE), REAL_SHEET_SAMPLE.collectionOutfit.slice(0, 2)],
    ]);
    const reads: string[] = [];
    const sheets = (async (url: string | URL | Request) => {
      const range = decodeURIComponent(new URL(String(url)).pathname.split('/values/')[1] ?? '');
      if (range) reads.push(range);
      return Response.json({ values: ranges.get(range) ?? [] });
    }) as typeof fetch;
    const kit = await createOutfitKit(testApp);
    const png = 'data:image/png;base64,' + (await makePng(80, 120)).toString('base64');
    const html = `<title>Outfit #14 Hong Kong</title><style>.photo{left:20px;top:10px;width:40px;height:120px}.photo img{object-fit:cover}</style>
      <h1>Hong Kong<span>Detail</span></h1><div class="photo"><img src="${png}"></div><script>
      const items=[{k:'g',name:'Kính',url:'https://shop.test/g',img:'a',side:'L',to:[50,40]}];
      const IM={"a":"${png}"};</script>`;
    const serve = (body: string) => kit.serve({ [driveRoute(DRIVE_A)]: { headers: { 'content-type': 'text/html' }, chunks: [Buffer.from(body)] } });
    const run = async (apply = true) => {
      const { runId } = await runSheetSync({ trigger: 'manual', apply }, { ctx: { ...testApp.ctx, io: { fetch: sheets, ...kit.io } } });
      return SheetSyncRunModel.findById(runId).lean();
    };
    serve(html);
    await run(false);
    expect(await outfitByNumber(14)).toBeNull();
    reads.length = 0;
    const first = await run();
    expect([...new Set(reads)]).toEqual([...ranges.keys()]);
    expect(first?.tabs).toMatchObject({ outfit: { create: 1, error: 0 }, collection: { create: 1 } });
    const draft = await outfitByNumber(14);
    expect(draft).toMatchObject({
      status: 'draft', title: 'Hong Kong', showArrows: true,
      items: [{ name: 'Kính', affiliateUrl: 'https://shop.test/g', anchor: { x: 62.5, y: 25 } }],
    });
    expect(draft?.collectionIds?.map(String)).toEqual([String((await CollectionModel.findOne().lean())?._id)]);
    expect((await run())?.tabs?.outfit?.unchanged).toBe(1);
    expect((await outfitByNumber(14))?.modelImage.key).toBe(draft?.modelImage.key);
    serve(html.replace('Kính', 'Áo'));
    expect((await run())?.tabs?.outfit?.update).toBe(1);
    serve(html.replace("'Kính'", 'process.exit()'));
    expect((await run())?.tabs?.outfit?.error).toBe(1);
    expect((await outfitByNumber(14))?.items[0]?.name).toBe('Áo');
  });
});
