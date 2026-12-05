import { buildCollectionSearchText, buildOutfitSearchText, resolveSheetSyncSettings, type OutfitInput } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CollectionModel } from '../src/models/collection-model';
import { OutfitModel } from '../src/models/outfit-model';
import { applyFeatured, createOutfit, findOutfitById, upsertOutfitBySlug } from '../src/services/outfit-service';
import { replaceOutfitOpsContent } from '../src/services/outfit-ops-service';
import { collectionSyncStep } from '../src/services/sheet-sync/sheet-sync-collection-step';
import { createUnpublishBudget } from '../src/services/sheet-sync/sheet-unpublish-budget';
import { collectProductPropagation } from '../src/services/product-propagation-service';
import { writeOutfitItemsIfUnchanged } from '../src/services/sheet-import/mapping-outfit-write';
import { ProductModel } from '../src/models/product-model';
import { SHEET_COLLECTION_OUTFIT_TAB, SHEET_COLLECTION_TAB } from './fixtures/real-sheet-sample';
import { adminApi, buildCollectionPayload } from './helpers/content-api';
import { createOutfitKit, sampleGrids, seedProducts, setOutfitCells } from './helpers/sheet-outfit-test-kit';
import { buildOutfitPayload } from './helpers/outfit-payloads';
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
  await Promise.all([CollectionModel.deleteMany({}), OutfitModel.deleteMany({})]);
});

const outfitSearchText = async (id: string) =>
  (await OutfitModel.findById(id).select('+searchText').lean())?.searchText;
const collectionSearchText = async (id: string) =>
  (await CollectionModel.findById(id).select('+searchText').lean())?.searchText;

const vietnameseOutfit = (overrides: Partial<OutfitInput> = {}): OutfitInput => {
  // Draft, because a published outfit may not keep an unanchored visible item.
  const base = buildOutfitPayload({ slug: 'ao-so-mi', title: 'Áo sơ mi trắng', status: 'draft' });
  const [first, second, third] = base.items;
  return {
    ...base,
    items: [
      { ...first!, name: 'Đầm đen', subtitle: 'Dáng suông', productCode: 'P23' },
      { ...second!, name: 'Túi ẩn', hidden: true },
      { ...third!, name: 'Giày không neo', anchor: undefined },
    ],
    ...overrides,
  };
};

describe('outfit write paths store searchText', () => {
  it('admin create and PUT store the builder value from the request', async () => {
    const payload = vietnameseOutfit();
    const created = await api.post('/api/admin/outfits', payload);
    expect(created.status).toBe(201);
    expect(await outfitSearchText(created.body.id)).toBe(buildOutfitSearchText(payload));
    expect(await outfitSearchText(created.body.id)).toBe('ao so mi trang a sample outfit dam den dang suong');
    expect(created.body).not.toHaveProperty('searchText');

    const edited = vietnameseOutfit({ title: 'Quần jean', seoDescription: undefined });
    const updated = await api.put(`/api/admin/outfits/${created.body.id}`, edited);
    expect(updated.status).toBe(200);
    expect(await outfitSearchText(created.body.id)).toBe(buildOutfitSearchText(edited));
    expect(updated.body).not.toHaveProperty('searchText');
  });

  it('seed upsert stores it on insert and on update', async () => {
    const first = await upsertOutfitBySlug(vietnameseOutfit());
    expect(await outfitSearchText(first.id)).toBe(buildOutfitSearchText(vietnameseOutfit()));
    const renamed = vietnameseOutfit({ title: 'Đổi tên' });
    await upsertOutfitBySlug(renamed);
    expect(await outfitSearchText(first.id)).toBe(buildOutfitSearchText(renamed));
  });

  it('sheet mapping write recomputes from the stored title and the new items', async () => {
    const created = await createOutfit(vietnameseOutfit());
    const items = created.items.map((item, index) => (index === 0 ? { ...item, name: 'Áo khoác mới' } : item));
    await writeOutfitItemsIfUnchanged(created, items);
    const stored = await outfitSearchText(created.id);
    expect(stored).toBe(buildOutfitSearchText({ title: created.title, seoDescription: created.seoDescription, items }));
    expect(stored).toContain('ao khoac moi');
    expect(stored).not.toContain('dam den');
  });

  it('sheet auto-sync create and update store the builder value, keeping the manual seoDescription', async () => {
    await ProductModel.deleteMany({});
    await seedProducts();
    const kit = await createOutfitKit(testApp);
    const grids = sampleGrids();
    await kit.run(grids);
    const created = (await OutfitModel.findOne({ number: 14 }).lean())!;
    const createdText = await outfitSearchText(String(created._id));
    expect(createdText).toBe(buildOutfitSearchText({ title: 'Outfit đi làm công sở', items: created.items }));
    expect(createdText).toContain('blazer');

    await OutfitModel.updateOne({ _id: created._id }, { $set: { seoDescription: 'Mô tả tay' } });
    setOutfitCells(grids, '#14', { 1: 'Đầm dạo phố' });
    await kit.run(grids);
    const updated = (await OutfitModel.findOne({ number: 14 }).lean())!;
    expect(await outfitSearchText(String(updated._id))).toBe(buildOutfitSearchText({ title: 'Đầm dạo phố', seoDescription: 'Mô tả tay', items: updated.items }));
    expect(await outfitSearchText(String(updated._id))).toContain('dam dao pho');
    await ProductModel.deleteMany({});
  });

  it('featured, ops and catalogue propagation leave searchText alone', async () => {
    const created = await createOutfit(vietnameseOutfit({ status: 'published' }));
    const before = await outfitSearchText(created.id);
    await applyFeatured(created.id, true);
    await replaceOutfitOpsContent(created.id, { caption: 'Caption nội bộ' }, testApp.env);
    await collectProductPropagation({ code: 'P23', price: 1000, isFlashSale: true, affiliateUrl: 'https://shop.example.com/new' });
    expect((await findOutfitById(created.id))?.featured).toBe(true);
    expect(await outfitSearchText(created.id)).toBe(before);
  });
});

describe('collection write paths store searchText', () => {
  it('admin create and PUT store the builder value', async () => {
    const payload = buildCollectionPayload({ slug: 'he-ruc-ro', name: 'Hè rực rỡ' });
    const created = await api.post('/api/admin/collections', payload);
    expect(created.status).toBe(201);
    expect(await collectionSearchText(created.body.id)).toBe('he ruc ro he-ruc-ro');
    expect(created.body).not.toHaveProperty('searchText');

    const renamed = buildCollectionPayload({ slug: 'dong-am', name: 'Đông ấm' });
    const updated = await api.put(`/api/admin/collections/${created.body.id}`, renamed);
    expect(updated.status).toBe(200);
    expect(await collectionSearchText(created.body.id)).toBe(buildCollectionSearchText(renamed));
  });

  it('sheet auto-sync create and rename store the builder value', async () => {
    await ProductModel.deleteMany({});
    await seedProducts();
    await (await createOutfitKit(testApp)).run(sampleGrids());
    const collectionGrids = { collection: SHEET_COLLECTION_TAB.map((row) => [...row]), collectionOutfit: SHEET_COLLECTION_OUTFIT_TAB.map((row) => [...row]) };
    const settings = resolveSheetSyncSettings({ publishStatusWords: ['Đã đăng'] });
    const syncCollections = () =>
      collectionSyncStep.run({
        ctx: testApp.ctx,
        settings,
        unpublishBudget: createUnpublishBudget(settings.maxUnpublishPerRun),
        sheet: { config: null, productRange: '', mappingRange: '', outfitRange: '', collectionRange: 'c', collectionOutfitRange: 'm' },
        client: { readRange: async (range) => (range === 'c' ? collectionGrids.collection : collectionGrids.collectionOutfit) },
        apply: true,
      });
    await syncCollections();
    const created = (await CollectionModel.findOne({ 'sheetSource.key': 'sheet:collection:C01' }).lean())!;
    expect(await collectionSearchText(String(created._id))).toBe(buildCollectionSearchText({ name: 'Mùa đông', slug: 'mua-dong' }));

    collectionGrids.collection[1]![1] = 'Đông ấm áp';
    await syncCollections();
    expect(await collectionSearchText(String(created._id))).toBe(buildCollectionSearchText({ name: 'Đông ấm áp', slug: 'mua-dong' }));
    expect(await collectionSearchText(String(created._id))).toContain('dong am ap');
    await ProductModel.deleteMany({});
  });
});
