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
import { createOutfitKit, DRIVE_A, DRIVE_B, driveRoute, outfitByNumber, resetOutfitData } from './helpers/sheet-outfit-test-kit';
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

const driveFile = (html: string) => ({ headers: { 'content-type': 'application/octet-stream', 'content-disposition': 'attachment; filename="outfit.html"' }, chunks: [Buffer.from(html)] });

describe('HTML outfit and collection sync', () => {
  it('imports embedded images and links, publishes and maps new outfits and only updates changed HTML', async () => {
    const link = 'https://drive.google.com/file/d/' + DRIVE_A + '/view?usp=sharing';
    const ranges = new Map<string, SheetGrid>([
      [toSheetRange(DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE), [['Mã outfit', 'Bản HTML'], ['', link], ['', link.split('?')[0]!], ['', link]]],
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
    const serve = (body: string) => kit.serve({ [driveRoute(DRIVE_A)]: driveFile(body) });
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
    expect(original.headers['cache-control']).toBe('private, no-cache');
    const version = detail.body.htmlVersion as string;
    expect(version).toMatch(/^[0-9a-f]{16}$/);
    const kept = await request.get(page + '/html?v=' + version).expect(200);
    expect(kept.headers['cache-control']).toBe('private, max-age=31536000, immutable');
    expect((await request.get(page + '/html?v=old').expect(200)).headers['cache-control']).toBe('private, no-cache');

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
    expect((await run())?.tabs?.outfit).toMatchObject({ update: 1, error: 0 });
    expect((await outfitByNumber(14))?.items).toEqual([]);
    expect((await request.get(page + '/html').expect(200)).text).toBe(html.replace("'Kính'", 'process.exit()'));

    await OutfitModel.updateOne({ number: 14 }, { $set: { status: 'draft' } });
    serve(html.replace('Kính', 'Quần'));
    expect((await run())?.tabs?.outfit?.update).toBe(1);
    expect((await outfitByNumber(14))?.status).toBe('draft');
    await request.get(page + '/html').expect(404);
  });

  it('publishes any HTML as-is, taking what the file does not say from the Sheet row', async () => {
    const link = (id: string) => 'https://drive.google.com/file/d/' + id + '/view';
    const id = (letter: string) => '1' + letter.repeat(32);
    const png = async (width: number, height: number) => 'data:image/png;base64,' + (await makePng(width, height)).toString('base64');
    const small = await png(20, 20);
    const large = await png(100, 160);
    const scripted = `<title>Under30ss lookbook</title><style>.stage{position:absolute;width:1080px;height:1920px}</style>
      <h1><span id="t1"></span></h1><img id="model" alt=""><script>const DATA={"code":"#15","model":"${large}","items":[{"name":"Bomber","img":"${small}"}]};</script>`;
    const poster = `<title>Under30ss – Outfit #16</title><style>main{aspect-ratio:9/16}</style><main><img src="${large}"></main>`;
    const plain = '<!doctype html><p>Không ảnh, không tiêu đề</p>';
    const styled = `<h1>Vintage Denim</h1><div style="background:url(${large})"></div>`;
    const rows: [code: string, title: string, image: string, file: string, html: string][] = [
      ['#15', 'Korean Minimal Streetwear', '', id('D'), scripted],
      ['', '', '', id('E'), poster],
      ['#17', 'Korean Casual', link(DRIVE_B), id('F'), plain],
      ['18', 'Tên trong Sheet', '', id('G'), styled],
      ['#19', 'Không có ảnh nào', '', id('H'), plain + ' '],
      ['', 'Không có mã', '', id('I'), styled + ' '],
    ];
    const grid: SheetGrid = [
      ['Mã outfit', 'Tên outfit', 'Ảnh mẫu', 'Bản HTML'],
      ...rows.map(([code, title, image, file]) => [code, title, image, link(file)]),
      ['#21', 'File chưa chia sẻ', '', link(id('J'))],
      ['#22', 'Dán nhầm link ảnh', '', link(id('K'))],
    ];
    const sheets = (async (url: string | URL | Request) =>
      Response.json({ values: decodeURIComponent(String(url)).includes(toSheetRange(DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE)) ? grid : [] })) as typeof fetch;
    const kit = await createOutfitKit(testApp);
    kit.serve({
      ...Object.fromEntries(rows.map(([, , , file, html]) => [driveRoute(file), driveFile(html)])),
      [driveRoute(id('J'))]: { headers: { 'content-type': 'text/html' }, chunks: [Buffer.from('<title>Sign in</title>')] },
      [driveRoute(id('K'))]: { headers: { 'content-disposition': 'attachment' }, chunks: [await makePng(10, 10)] },
    });
    const run = async () => {
      const { runId } = await runSheetSync({ trigger: 'manual', apply: true }, { ctx: { ...testApp.ctx, io: { fetch: sheets, ...kit.io } } });
      return SheetSyncRunModel.findById(runId).lean();
    };

    const first = await run();

    expect(first?.tabs?.outfit).toMatchObject({ create: 4, error: 4 });
    expect(first?.issues.filter((issue) => issue.tab === 'outfit').map(({ key, message }) => [key, message])).toEqual([
      ['#19', expect.stringContaining('Chưa có ảnh đại diện')],
      ['HTML-7', expect.stringContaining('Thiếu mã outfit')],
      ['#21', expect.stringContaining('Không tải được Bản HTML')],
      ['#22', expect.stringContaining('không trỏ tới file HTML')],
    ]);
    const cover = { width: 100, height: 160 };
    const fifteen = await outfitByNumber(15);
    expect(fifteen).toMatchObject({ status: 'published', title: 'Korean Minimal Streetwear', items: [], modelImage: cover });
    expect(await outfitByNumber(16)).toMatchObject({ status: 'published', title: 'Outfit #16', modelImage: cover });
    expect(await outfitByNumber(17)).toMatchObject({ status: 'published', title: 'Korean Casual', modelImage: { width: 400, height: 600 } });
    expect(await outfitByNumber(18)).toMatchObject({ status: 'published', title: 'Vintage Denim', modelImage: cover });
    const request = supertest(testApp.app);
    const page = '/api/public/outfits/' + fifteen!.slug;
    const sized = (await request.get(page).expect(200)).body;
    expect(sized.htmlAspectRatio).toBe(1080 / 1920);
    expect(sized.htmlScrolls).toBeUndefined();
    const seventeen = await outfitByNumber(17);
    expect((await request.get('/api/public/outfits/' + seventeen!.slug).expect(200)).body.htmlScrolls).toBe(true);
    expect((await request.get(page + '/html').expect(200)).text).toBe(scripted);

    kit.serve({ ...Object.fromEntries(rows.map(([, , , file, html]) => [driveRoute(file), driveFile(file === id('D') ? plain + '15' : html)])) });
    expect((await run())?.tabs?.outfit).toMatchObject({ update: 1, unchanged: 3 });
    expect(await outfitByNumber(15)).toMatchObject({ slug: fifteen!.slug, modelImage: fifteen!.modelImage });
    expect((await request.get(page + '/html').expect(200)).text).toBe(plain + '15');
  });
});
