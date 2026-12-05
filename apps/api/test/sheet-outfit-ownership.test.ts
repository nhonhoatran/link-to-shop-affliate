import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { createOutfitKit, DRIVE_A, driveRoute, outfitByNumber, resetOutfitData, sampleGrids, seedProducts, setOutfitCells } from './helpers/sheet-outfit-test-kit';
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
});

const OTHER_IMAGE = { key: 'public/model/2026/12/hand-picked.webp', width: 500, height: 800 };

describe('outfit sync: what the Sheet owns and what it leaves alone', () => {
  it('keeps manual fields and hand-added items across a sync that changes the title', async () => {
    await kit.run(sampleGrids());
    const created = (await outfitByNumber(14))!;
    await OutfitModel.updateOne(
      { _id: created._id },
      {
        $set: { seoDescription: 'Mô tả viết tay', featured: true, 'ops.stage': 'published' },
        $push: { items: { id: 'hand-1', name: 'Nón tay', image: { key: 'public/item/2026/12/hat.webp', width: 10, height: 10 }, side: 'left', order: 9, anchor: { x: 5, y: 5 }, affiliateUrl: '' } },
      },
    );
    const grids = sampleGrids();
    setOutfitCells(grids, '#14', { 1: 'Outfit công sở mới' });

    const outcome = await kit.run(grids);
    expect(outcome.counts).toMatchObject({ update: 1 });
    const after = (await outfitByNumber(14))!;
    expect(after).toMatchObject({ title: 'Outfit công sở mới', seoDescription: 'Mô tả viết tay', featured: true, slug: created.slug, status: 'published' });
    expect(after.ops?.stage).toBe('published');
    expect(after.items.map((item) => item.id)).toContain('hand-1');
    expect(after.items).toHaveLength(4);
    expect(after.searchText).toContain('non tay');
    expect(after.searchText).toContain('cong so moi');
  });

  it('removes only items the sync created when their code leaves the Sheet', async () => {
    await kit.run(sampleGrids());
    const created = (await outfitByNumber(14))!;
    await OutfitModel.updateOne({ _id: created._id }, { $push: { items: { id: 'hand-1', name: 'Nón tay', productCode: 'P04', image: { key: 'public/item/2026/12/hat.webp', width: 10, height: 10 }, side: 'left', order: 9, anchor: { x: 5, y: 5 }, affiliateUrl: '' } } });
    const grids = sampleGrids();
    grids.outfitProduct = grids.outfitProduct.filter((row) => !(row[0] === '#14' && row[1] === 'P03'));

    await kit.run(grids);
    const after = (await outfitByNumber(14))!;
    expect(after.items.map((item) => item.productCode)).toEqual(['P01', 'P02', 'P04']);
    expect(after.sheetSource?.items.map((item) => item.productCode)).toEqual(['P01', 'P02']);
  });

  it('keeps an item whose row is still listed but invalid', async () => {
    await kit.run(sampleGrids());
    const grids = sampleGrids();
    grids.outfitProduct[3] = ['#14', 'P03', '', '', '', 'x', '', '150%', '70%'];
    const outcome = await kit.run(grids);
    expect((await outfitByNumber(14))!.items).toHaveLength(3);
    expect(outcome.issues.find((issue) => issue.key === '#14/P03')?.code).toBe('sheet-row-error');
    expect(outcome.counts.error).toBe(1);
  });

  it('does not touch a model image that was replaced by hand, even when the Sheet link changes', async () => {
    await kit.run(sampleGrids());
    await OutfitModel.updateOne({ number: 16 }, { $set: { modelImage: OTHER_IMAGE } });
    const grids = sampleGrids();
    setOutfitCells(grids, '#16', { 2: 'https://cdn.shop.test/new-model.png' });
    kit.serve();

    const outcome = await kit.run(grids);
    expect(kit.downloads).toEqual([]);
    expect((await outfitByNumber(16))!.modelImage).toMatchObject(OTHER_IMAGE);
    expect(outcome.counts).toMatchObject({ update: 0, unchanged: 3 });
  });

  it('does not refetch a hand-replaced item image when the product image changes, but does when it was not touched', async () => {
    await kit.run(sampleGrids());
    const created = (await outfitByNumber(14))!;
    const handKey = 'public/item/2026/12/hand-blazer.webp';
    await OutfitModel.updateOne({ _id: created._id }, { $set: { 'items.0.image': { key: handKey, width: 20, height: 20 } } });
    await ProductModel.updateMany({ code: { $in: ['P01', 'P02'] } }, { $set: { imageUrl: 'https://cdn.shop.test/new.jpg' } });
    kit.serve({ 'cdn.shop.test/new.jpg': { headers: { 'content-type': 'image/png' }, chunks: [await makePng(200, 300)] } });

    await kit.run(sampleGrids());
    const after = (await outfitByNumber(14))!;
    expect(kit.downloads.filter((download) => download.startsWith('cdn.shop.test'))).toHaveLength(2 + 1);
    expect(after.items[0]!.image.key).toBe(handKey);
    expect(after.items[1]!.image.key).not.toBe(created.items[1]!.image.key);
  });

  it('adopts an existing outfit with the same number: keeps its image and slug, takes over title, status and items', async () => {
    const existing = await OutfitModel.create({
      slug: 'hong-kong-90s',
      number: 14,
      title: 'Hong Kong 90s',
      modelImage: OTHER_IMAGE,
      status: 'draft',
      featured: false,
      items: [],
      seoDescription: 'Giữ lại',
    });
    const outcome = await kit.run(sampleGrids());
    const adopted = (await outfitByNumber(14))!;
    expect(String(adopted._id)).toBe(String(existing._id));
    expect(adopted).toMatchObject({ slug: 'hong-kong-90s', title: 'Outfit đi làm công sở', status: 'published', seoDescription: 'Giữ lại' });
    expect(adopted.modelImage).toMatchObject(OTHER_IMAGE);
    expect(adopted.sheetSource?.modelImage).toEqual({ url: `https://drive.google.com/file/d/${DRIVE_A}/view`, key: OTHER_IMAGE.key });
    expect(kit.downloads.filter((download) => download === driveRoute(DRIVE_A))).toHaveLength(1);
    expect(await OutfitModel.countDocuments({ number: 14 })).toBe(1);
    expect(outcome.issues.find((issue) => issue.key === '#14' && issue.message.includes('Đã liên kết'))?.severity).toBe('info');
  });

  it('an outfit held back before adoption gets no partial bookkeeping and is adopted on a later run', async () => {
    const base = { slug: 'hong-kong-90s', number: 14, title: 'Hong Kong 90s', modelImage: OTHER_IMAGE, featured: false, items: [] };
    await OutfitModel.create({ ...base, status: 'published' });
    const grids = sampleGrids();
    setOutfitCells(grids, '#14', { 5: 'Chưa đăng' });
    await kit.run(grids, { settings: { maxUnpublishPerRun: 0 } });
    expect((await outfitByNumber(14))!.sheetSource).toBeUndefined();

    const outcome = await kit.run(sampleGrids());
    expect((await outfitByNumber(14))!.sheetSource?.key).toBe('sheet:outfit:14');
    expect(outcome.issues.some((issue) => issue.key === '#14' && issue.message.includes('Không tạo được'))).toBe(false);
  });

  it('does not overwrite an outfit that was edited while the run was downloading', async () => {
    await kit.run(sampleGrids());
    const grids = sampleGrids();
    setOutfitCells(grids, '#16', { 1: 'Tên mới từ Sheet', 2: 'https://cdn.shop.test/new-model.png' });
    kit.serve({ 'cdn.shop.test/new-model.png': { headers: { 'content-type': 'image/png' }, chunks: [await makePng(200, 300)] } });
    const record = (await outfitByNumber(16))!;

    const outcome = await kit.run(grids, {
      renew: async () => {
        await OutfitModel.updateOne({ _id: record._id }, { $set: { title: 'Admin vừa sửa' } });
      },
    });
    expect((await outfitByNumber(16))!.title).toBe('Admin vừa sửa');
    expect(outcome.counts.skip).toBe(1);
    expect(outcome.issues.find((issue) => issue.key === '#16')?.message).toMatch(/đang được sửa/);
  });
});
