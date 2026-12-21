import supertest from 'supertest';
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
import { createOutfitKit, DRIVE_A, DRIVE_B, DRIVE_C, driveRoute, outfitByNumber, resetOutfitData } from './helpers/sheet-outfit-test-kit';
import { loggedInAgent, makePng, startTestApp, type TestApp } from './helpers/test-app';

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
  it('imports embedded images and links, publishes and maps new outfits and only updates changed HTML', async () => {
    const link = 'https://drive.google.com/file/d/' + DRIVE_A + '/view?usp=sharing';
    const ranges = new Map<string, SheetGrid>([
      [toSheetRange(DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE), [['Bản HTML'], [link], [link.split('?')[0]!], [link]]],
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
    const html = `<title>Outfit #14 Hong Kong</title><style>.stage{width:1080px;height:1920px}.photo{left:20px;top:10px;width:40px;height:120px}.photo img{object-fit:cover}</style>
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
    expect(first?.tabs).toMatchObject({ outfit: { create: 1, skip: 2, error: 0 }, collection: { create: 1 } });
    expect(kit.downloads.filter((url) => url === driveRoute(DRIVE_A))).toHaveLength(2);
    const created = await outfitByNumber(14);
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).toEqual(
      expect.arrayContaining(['/', '/14', '/look/' + created!.slug]),
    );
    const page = '/api/public/outfits/' + created!.slug;
    const request = supertest(testApp.app);
    const adminPage = '/api/admin/outfits/' + String(created!._id);
    await request.get(adminPage + '/html').expect(401);
    const admin = await loggedInAgent(testApp);
    expect((await admin.get(adminPage).expect(200)).body.hasHtml).toBe(true);
    expect((await admin.get(adminPage + '/html').expect(200)).text).toBe(html);
    const detail = await request.get(page).expect(200);
    expect(detail.body.hasHtml).toBe(true);
    expect(detail.body.htmlAspectRatio).toBe(1080 / 1920);
    expect(detail.body).not.toHaveProperty('htmlDocument');
    const original = await request.get(page + '/html').expect(200);
    expect(original.text).toBe(html);
    expect(original.headers['content-security-policy']).toContain('sandbox allow-scripts');
    expect(original.headers['content-security-policy']).not.toContain('allow-same-origin');

    expect(created).toMatchObject({
      status: 'published', title: 'Hong Kong', showArrows: true,
      items: [{ name: 'Kính', affiliateUrl: 'https://shop.test/g', anchor: { x: 62.5, y: 25 } }],
    });
    expect(created?.collectionIds?.map(String)).toEqual([String((await CollectionModel.findOne().lean())?._id)]);
    expect((await run())?.tabs?.outfit?.unchanged).toBe(1);
    expect((await outfitByNumber(14))?.modelImage.key).toBe(created?.modelImage.key);
    serve(html.replace('Kính', 'Áo'));
    expect((await run())?.tabs?.outfit?.update).toBe(1);
    serve(html.replace("'Kính'", 'process.exit()'));
    expect((await run())?.tabs?.outfit?.error).toBe(1);
    expect((await outfitByNumber(14))?.items[0]?.name).toBe('Áo');
    expect((await request.get(page + '/html').expect(200)).text).toBe(html.replace('Kính', 'Áo'));

    await OutfitModel.updateOne({ number: 14 }, { $set: { status: 'draft' } });
    serve(html.replace('Kính', 'Quần'));
    expect((await run())?.tabs?.outfit?.update).toBe(1);
    expect((await outfitByNumber(14))?.status).toBe('draft');
    await request.get(page + '/html').expect(404);
  });

  it('imports HTML outside the lookbook template from its title number and largest embedded image', async () => {
    const DRIVE_D = '1DdDdDdDdDdDdDdDdDdDdDdDdDdDdDdDd';
    const links = [DRIVE_A, DRIVE_B, DRIVE_C, DRIVE_D].map((id) => 'https://drive.google.com/file/d/' + id + '/view');
    const ranges = new Map<string, SheetGrid>([
      [toSheetRange(DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE), [['Bản HTML'], ...links.map((link) => [link])]],
    ]);
    const sheets = (async (url: string | URL | Request) =>
      Response.json({ values: ranges.get(decodeURIComponent(new URL(String(url)).pathname.split('/values/')[1] ?? '')) ?? [] })) as typeof fetch;
    const kit = await createOutfitKit(testApp);
    const small = 'data:image/png;base64,' + (await makePng(20, 20)).toString('base64');
    const large = 'data:image/png;base64,' + (await makePng(100, 160)).toString('base64');
    const stage = `<title>Under30ss • Outfit #15</title><style>.stage{position:absolute;width:1080px;height:1920px}</style>
      <h1>Korean Minimal<br><span>Streetwear</span></h1><div class="photo"><img src="${large}"></div>
      <a class="it" href="https://shop.test/p34"><img src="${small}"></a><script>function fitPage(){}</script>`;
    const poster = `<title>Under30ss – Outfit #16</title><style>main{aspect-ratio:9/16}</style>
      <main><img src="${large}"><a href="https://shop.test/p29" style="left:3%"></a></main>`;
    const sizedByImage = `<title>Under30ss Outfit #18</title><style>img{width:100%;height:auto}</style>
      <main><img alt="Under30ss Outfit #18 – Vintage Denim Streetwear – 974.740đ" src="${large}"><img src="${small}"></main>`;
    const noNumber = `<title>Under30ss lookbook</title><img src="${large}">`;
    const body = (html: string) => ({ headers: { 'content-type': 'text/html' }, chunks: [Buffer.from(html)] });
    kit.serve({ [driveRoute(DRIVE_A)]: body(stage), [driveRoute(DRIVE_B)]: body(poster), [driveRoute(DRIVE_C)]: body(noNumber), [driveRoute(DRIVE_D)]: body(sizedByImage) });

    const { runId } = await runSheetSync({ trigger: 'manual', apply: true }, { ctx: { ...testApp.ctx, io: { fetch: sheets, ...kit.io } } });
    const run = await SheetSyncRunModel.findById(runId).lean();

    expect(run?.tabs?.outfit).toMatchObject({ create: 3, error: 1 });
    expect(run?.issues.filter((issue) => issue.tab === 'outfit')).toEqual([expect.objectContaining({ tab: 'outfit', row: 4, message: expect.stringContaining('Outfit #số') })]);
    const fifteen = await outfitByNumber(15);
    const sixteen = await outfitByNumber(16);
    expect(fifteen).toMatchObject({ status: 'published', title: 'Korean Minimal', items: [], modelImage: { width: 100, height: 160 } });
    expect(sixteen).toMatchObject({ status: 'published', title: 'Outfit #16', items: [], modelImage: { width: 100, height: 160 } });
    const eighteen = await outfitByNumber(18);
    expect(eighteen).toMatchObject({ title: 'Vintage Denim Streetwear', items: [], modelImage: { width: 100, height: 160 } });
    const request = supertest(testApp.app);
    expect((await request.get('/api/public/outfits/' + fifteen!.slug).expect(200)).body.htmlAspectRatio).toBe(1080 / 1920);
    expect((await request.get('/api/public/outfits/' + sixteen!.slug).expect(200)).body.htmlAspectRatio).toBe(9 / 16);
    expect((await request.get('/api/public/outfits/' + eighteen!.slug).expect(200)).body.htmlAspectRatio).toBe(100 / 160);
    expect((await request.get('/api/public/outfits/' + sixteen!.slug + '/html').expect(200)).text).toBe(poster);
  });
});
