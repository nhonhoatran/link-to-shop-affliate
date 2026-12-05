import { buildOutfitSearchText } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { runSheetSync } from '../src/services/sheet-sync/sheet-sync-run-service';
import { SHEET_SYNC_STEPS, type SyncStep } from '../src/services/sheet-sync/sheet-sync-steps';
import { createFakeGoogle, storeSettings } from './helpers/sheet-sync-test-kit';
import { createOutfitKit, DRIVE_A, DRIVE_C, driveRoute, outfitByNumber, resetOutfitData, sampleGrids, seedProducts, setOutfitCells } from './helpers/sheet-outfit-test-kit';
import { makePng, startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let kit: Awaited<ReturnType<typeof createOutfitKit>>;

beforeAll(async () => {
  testApp = await startTestApp();
  await OutfitModel.init();
  kit = await createOutfitKit(testApp);
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await resetOutfitData();
  await seedProducts();
  kit.serve();
  testApp.revalidateHits.length = 0;
  testApp.s3Puts.length = 0;
});

describe('outfit sync: create and update', () => {
  it('creates outfits and items from the real sample, publishing only the one marked "Đã đăng"', async () => {
    const outcome = await kit.run(sampleGrids());
    expect(outcome.counts).toEqual({ read: 3, create: 3, update: 0, unchanged: 0, skip: 0, error: 0 });
    // 3 model images + 7 item images, downloaded one by one.
    expect(outcome.images).toEqual({ fetched: 10, pending: 0 });
    expect(testApp.s3Puts).toHaveLength(10);

    const published = (await outfitByNumber(14))!;
    expect(published).toMatchObject({ title: 'Outfit đi làm công sở', status: 'published', featured: false, slug: 'outfit-di-lam-cong-so-14' });
    expect(published.sheetSource?.key).toBe('sheet:outfit:14');
    expect(published.sheetSource?.modelImage?.url).toBe(`https://drive.google.com/file/d/${DRIVE_A}/view`);
    expect(published.items.map((item) => [item.productCode, item.name, item.anchor, item.side])).toEqual([
      ['P01', 'Blazer', { x: 50.3, y: 22.5 }, 'left'],
      ['P02', 'Quần suông', { x: 48, y: 61 }, 'right'],
      ['P03', 'Túi mini', { x: 35.9, y: 70 }, 'left'],
    ]);
    expect(published.sheetSource?.items.map((item) => item.imageKey)).toEqual(published.items.map((item) => item.image.key));
    expect(published.searchText).toBe(buildOutfitSearchText({ title: published.title, items: published.items }));
    expect(published.items[0]!.price).toBe(100_000);

    expect((await outfitByNumber(15))!.status).toBe('draft');
    expect((await outfitByNumber(16))!.status).toBe('draft');
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).toEqual(expect.arrayContaining(['/look/outfit-di-lam-cong-so-14', '/14']));
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).not.toContain('/look/outfit-di-lam-cong-so-15');
    expect(outcome.issues.filter((issue) => issue.code === 'sheet-duplicate-content').map((issue) => issue.key)).toEqual(['#14', '#15']);
  });

  it('second run on the same data: no write, no download, updatedAt untouched, only bookkeeping moves', async () => {
    await kit.run(sampleGrids());
    const before = await OutfitModel.find().sort({ number: 1 }).lean();
    testApp.s3Puts.length = 0;
    testApp.revalidateHits.length = 0;
    kit.serve();

    const outcome = await kit.run(sampleGrids());
    expect(outcome.counts).toEqual({ read: 3, create: 0, update: 0, unchanged: 3, skip: 0, error: 0 });
    expect(outcome.images).toEqual({ fetched: 0, pending: 0 });
    expect(kit.downloads).toEqual([]);
    expect(testApp.s3Puts).toHaveLength(0);
    expect(testApp.revalidateHits).toHaveLength(0);
    const after = await OutfitModel.find().sort({ number: 1 }).lean();
    expect(after.map((record) => record.updatedAt)).toEqual(before.map((record) => record.updatedAt));
    expect(after[0]!.sheetSource!.lastSeenAt.getTime()).toBeGreaterThan(before[0]!.sheetSource!.lastSeenAt.getTime() - 1);
  });

  it('a changed Drive link downloads exactly one image and updates only that outfit', async () => {
    await kit.run(sampleGrids());
    const before = (await outfitByNumber(16))!;
    const grids = sampleGrids();
    setOutfitCells(grids, '#16', { 2: `https://drive.google.com/file/d/${DRIVE_C}/view` });
    kit.serve({ [driveRoute(DRIVE_C)]: { headers: { 'content-type': 'image/png' }, chunks: [await makePng(300, 300)] } });

    const outcome = await kit.run(grids);
    expect(kit.downloads).toEqual([driveRoute(DRIVE_C)]);
    expect(outcome.counts).toMatchObject({ update: 1, unchanged: 2 });
    const after = (await outfitByNumber(16))!;
    expect(after.modelImage.key).not.toBe(before.modelImage.key);
    expect(after.sheetSource?.modelImage).toEqual({ url: `https://drive.google.com/file/d/${DRIVE_C}/view`, key: after.modelImage.key });
    expect(after.slug).toBe(before.slug);
  });

  it('status words decide publish: "Đã đăng" publishes, a draft word unpublishes, blank means draft with a warning', async () => {
    const grids = sampleGrids();
    setOutfitCells(grids, '#15', { 5: 'đã  ĐĂNG ' });
    setOutfitCells(grids, '#16', { 5: '' });
    await kit.run(grids);
    expect((await outfitByNumber(15))!.status).toBe('published');
    expect((await outfitByNumber(16))!.status).toBe('draft');
    testApp.revalidateHits.length = 0;

    setOutfitCells(grids, '#15', { 5: 'Chưa làm HTML, chưa đăng' });
    const outcome = await kit.run(grids);
    expect((await outfitByNumber(15))!.status).toBe('draft');
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).toContain('/look/outfit-di-lam-cong-so-15');
    expect(outcome.issues.find((issue) => issue.key === '#16' && issue.message.includes('Trạng thái trống'))).toBeDefined();
  });

  it('wants to publish but an item has no anchor: stays draft and names the item', async () => {
    const grids = sampleGrids();
    grids.outfitProduct[1] = ['#14', 'P01', 'Đen', '1', 'Blazer', 'x', 'trái', '', ''];
    const outcome = await kit.run(grids);
    expect((await outfitByNumber(14))!.status).toBe('draft');
    const issue = outcome.issues.find((candidate) => candidate.key === '#14' && candidate.message.includes('chưa đăng được'));
    expect(issue?.message).toContain('Món "Blazer": thiếu điểm neo');
    expect(issue?.severity).toBe('warning');
  });

  it('rejects new outfits with no name or no usable image, and creates the others', async () => {
    const grids = sampleGrids();
    setOutfitCells(grids, '#15', { 1: '' });
    setOutfitCells(grids, '#16', { 2: 'sẽ có sau' });
    const outcome = await kit.run(grids);
    expect(outcome.counts).toMatchObject({ create: 1, error: 2 });
    expect(await OutfitModel.countDocuments()).toBe(1);
    const errors = outcome.issues.filter((issue) => issue.code === 'sheet-row-error');
    expect(errors.map((issue) => issue.key).sort()).toEqual(['#15', '#16']);
  });

  it('a Drive file that is not shared (HTML answer) fails that outfit with a sharing hint', async () => {
    kit.serve({ [driveRoute(DRIVE_A)]: { headers: { 'content-type': 'text/html' }, chunks: [Buffer.from('<html>')] } });
    const outcome = await kit.run(sampleGrids());
    expect(outcome.counts).toMatchObject({ create: 1, error: 2 });
    expect(await outfitByNumber(14)).toBeNull();
    const failed = outcome.issues.find((issue) => issue.key === '#14' && issue.code === 'sheet-row-error');
    expect(failed?.message).toMatch(/Bất kỳ ai có đường liên kết/);
    // Item images of an outfit whose model image failed are not downloaded: two model tries, then #16's two images.
    expect(kit.downloads).toHaveLength(4);
  });

  it('never publishes an outfit without a visible item, also when its item images wait for the next run', async () => {
    const outcome = await kit.run(sampleGrids(), { settings: { maxImageFetchesPerRun: 1 } });
    expect(await outfitByNumber(14)).toMatchObject({ status: 'draft', items: [] });
    expect(outcome.issues.some((issue) => issue.key === '#14' && issue.message.includes('chưa có món'))).toBe(true);
    await kit.run(sampleGrids(), { settings: { maxImageFetchesPerRun: 10 } });
    expect((await outfitByNumber(14))!.status).toBe('published');
  });

  it('dry run plans everything but writes and downloads nothing', async () => {
    const outcome = await kit.run(sampleGrids(), { apply: false });
    expect(outcome.counts).toMatchObject({ create: 3, error: 0 });
    expect(await OutfitModel.countDocuments()).toBe(0);
    expect(kit.downloads).toEqual([]);
    expect(outcome.images?.fetched).toBe(0);
  });

  it('an unreadable tab fails the step instead of looking empty', async () => {
    const grids = sampleGrids();
    grids.outfit = [['foo', 'bar'], ['1', '2']];
    await expect(kit.run(grids)).rejects.toThrow(/không đọc được/);
    grids.outfit = [['Mã outfit', 'Tên outfit', 'Ảnh mẫu']];
    await expect(kit.run(grids)).rejects.toThrow(/thiếu cột Trạng thái/);
  });
});

describe('outfit sync: image budget', () => {
  it('downloads at most maxImageFetchesPerRun per run and finishes on the following runs', async () => {
    const first = await kit.run(sampleGrids(), { settings: { maxImageFetchesPerRun: 4 } });
    expect(first.images).toEqual({ fetched: 4, pending: 6 });
    expect(kit.downloads).toHaveLength(4);
    expect(first.counts.create).toBe(1);
    expect(first.issues.some((issue) => issue.message.includes('Ảnh chờ lượt sau'))).toBe(true);

    let guard = 0;
    while ((await OutfitModel.countDocuments()) < 3 || (await OutfitModel.countDocuments({ 'items.0': { $exists: true } })) < 3) {
      expect(guard++).toBeLessThan(6);
      await kit.run(sampleGrids(), { settings: { maxImageFetchesPerRun: 4 } });
    }
    const final = await kit.run(sampleGrids(), { settings: { maxImageFetchesPerRun: 4 } });
    expect(final.counts).toMatchObject({ create: 0, update: 0, unchanged: 3 });
    expect((await outfitByNumber(14))!.items).toHaveLength(3);
  });
});

describe('outfit step registration', () => {
  it('runs after the product step, and the run hands its lease renewal to the steps', async () => {
    expect(SHEET_SYNC_STEPS.map((step) => step.tab).slice(0, 2)).toEqual(['product', 'outfit']);
    await storeSettings(null);
    let received: unknown;
    const probe: SyncStep = {
      tab: 'outfit',
      run: async (env) => {
        received = env.renew;
        return { counts: { read: 0, create: 0, update: 0, unchanged: 0, skip: 0, error: 0 }, issues: [] };
      },
    };
    const renew = async () => undefined;
    await runSheetSync({ trigger: 'manual', apply: false }, { ctx: { ...testApp.ctx, io: { fetch: createFakeGoogle([]).fn } }, renew, steps: [probe] });
    expect(received).toBe(renew);
  });
});

describe('outfit sync: rules shared with the admin form', () => {
  const longVariant = (grids: ReturnType<typeof sampleGrids>) => {
    grids.outfitProduct[7] = ['#16', 'P04', 'x'.repeat(81), '1', 'Sneaker', 'x', 'phải', '55%', '88%'];
  };

  it('does not create a new outfit whose data the admin form would reject (even as a draft)', async () => {
    const grids = sampleGrids();
    longVariant(grids);
    const outcome = await kit.run(grids);
    expect(await outfitByNumber(16)).toBeNull();
    expect(outcome.counts).toMatchObject({ create: 2, error: 1 });
    const issue = outcome.issues.find((candidate) => candidate.key === '#16');
    expect(issue).toMatchObject({ code: 'sheet-row-error', severity: 'warning' });
    expect(issue?.message).toMatch(/variant/);
  });

  it('leaves an existing outfit untouched while its Sheet data is invalid, and writes again once fixed', async () => {
    await kit.run(sampleGrids());
    const before = (await outfitByNumber(16))!;
    const grids = sampleGrids();
    longVariant(grids);
    setOutfitCells(grids, '#16', { 1: 'Tên mới' });
    const outcome = await kit.run(grids);
    expect(outcome.counts).toMatchObject({ error: 1, unchanged: 2 });
    expect(await outfitByNumber(16)).toMatchObject({ title: before.title, updatedAt: before.updatedAt });

    setOutfitCells(sampleGrids(), '#16', {});
    const fixed = sampleGrids();
    setOutfitCells(fixed, '#16', { 1: 'Tên mới' });
    await kit.run(fixed);
    expect((await outfitByNumber(16))!.title).toBe('Tên mới');
  });

  it('treats a whole blank Trạng thái column as an unreadable tab', async () => {
    await kit.run(sampleGrids());
    const grids = sampleGrids();
    for (const code of ['#14', '#15', '#16']) setOutfitCells(grids, code, { 5: '' });
    await expect(kit.run(grids)).rejects.toThrow(/Trạng thái trống ở mọi dòng/);
    expect((await outfitByNumber(14))!.status).toBe('published');
  });
});

describe('outfit sync: number already taken', () => {
  it('reports an outfit number held by an outfit the sync cannot adopt as a permanent error', async () => {
    await OutfitModel.create({
      slug: 'someone-elses', number: 14, title: 'Other', modelImage: { key: 'public/model/x.webp', width: 5, height: 5 }, status: 'draft', featured: false, items: [],
      sheetSource: { key: 'sheet:outfit:99', lastSeenAt: new Date(), items: [] },
    });
    const outcome = await kit.run(sampleGrids());
    const issue = outcome.issues.find((candidate) => candidate.key === '#14' && candidate.code === 'sheet-row-error');
    expect(issue?.message).toMatch(/Sheet không quản lý/);
    expect(issue?.message).not.toMatch(/thử lại lượt sau/);
    expect(outcome.counts.error).toBeGreaterThanOrEqual(1);
  });
});
