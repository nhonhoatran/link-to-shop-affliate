import {
  DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
  DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
  DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
  DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
  buildCollectionSearchText,
  resolveSheetSyncSettings,
  type SheetSyncSettingsInput,
} from '@under30ss/shared';
import { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CollectionModel } from '../src/models/collection-model';
import { RunAbortedError } from '../src/services/automation/job-lease-service';
import { OutfitModel } from '../src/models/outfit-model';
import { collectionSyncStep } from '../src/services/sheet-sync/sheet-sync-collection-step';
import { SHEET_SYNC_STEPS, type SyncStepOutcome } from '../src/services/sheet-sync/sheet-sync-steps';
import { createUnpublishBudget, type UnpublishBudget } from '../src/services/sheet-sync/sheet-unpublish-budget';
import { SHEET_COLLECTION_OUTFIT_TAB, SHEET_COLLECTION_TAB, type SheetGrid } from './fixtures/real-sheet-sample';
import { createOutfitKit, outfitByNumber, resetOutfitData, sampleGrids, seedProducts } from './helpers/sheet-outfit-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

interface CollectionGrids {
  collection: SheetGrid;
  collectionOutfit: SheetGrid;
}

const grids = (): CollectionGrids => ({
  collection: SHEET_COLLECTION_TAB.map((row) => [...row]),
  collectionOutfit: SHEET_COLLECTION_OUTFIT_TAB.map((row) => [...row]),
});
// Column 4 of the collection tab is the status.
const setStatus = (value: CollectionGrids, status: string): void => {
  value.collection[1]![4] = status;
};

let testApp: TestApp;

const run = (value: CollectionGrids, options: { apply?: boolean; settings?: SheetSyncSettingsInput; unpublishBudget?: UnpublishBudget; renew?: () => Promise<void> } = {}): Promise<SyncStepOutcome> => {
  // Most cases exercise the status column, so publishing every collection is switched off unless a case asks for it.
  const settings = resolveSheetSyncSettings({ publishStatusWords: ['Đã đăng'], publishCollectionsOnSync: false, ...options.settings });
  return collectionSyncStep.run({
    ctx: testApp.ctx,
    settings,
    unpublishBudget: options.unpublishBudget ?? createUnpublishBudget(settings.maxUnpublishPerRun),
    sheet: {
      config: null,
      productRange: DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE,
      mappingRange: DEFAULT_GOOGLE_SHEET_MAPPING_RANGE,
      outfitRange: DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE,
      collectionRange: DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE,
      collectionOutfitRange: DEFAULT_GOOGLE_SHEET_COLLECTION_OUTFIT_RANGE,
    },
    client: { readRange: async (range) => (range === DEFAULT_GOOGLE_SHEET_COLLECTION_RANGE ? value.collection : value.collectionOutfit) },
    apply: options.apply ?? true,
    ...(options.renew ? { renew: options.renew } : {}),
  });
};

const collection = () => CollectionModel.findOne({ 'sheetSource.key': 'sheet:collection:C01' }).select('+searchText').lean();
const attached = async (id: Types.ObjectId) => (await OutfitModel.find({ collectionIds: id }).sort({ number: 1 }).lean()).map((outfit) => outfit.number);
const hitPaths = () => testApp.revalidateHits.flatMap((hit) => hit.paths);

beforeAll(async () => {
  testApp = await startTestApp();
  await Promise.all([OutfitModel.init(), CollectionModel.init()]);
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await Promise.all([resetOutfitData(), CollectionModel.deleteMany({})]);
  await seedProducts();
  // Outfits #14 (published), #15 and #16 (drafts) exist before any collection is read.
  await (await createOutfitKit(testApp)).run(sampleGrids());
  testApp.revalidateHits.length = 0;
});

describe('collection sync', () => {
  it('registers exactly one collection step, after the outfit step it depends on', () => {
    expect(SHEET_SYNC_STEPS.filter((step) => step.tab === 'collection')).toEqual([collectionSyncStep]);
    expect(collectionSyncStep.dependsOn).toEqual(['outfit']);
  });

  it('creates C01 as a draft with the first outfit image as cover; a second run writes nothing', async () => {
    const outfitsBefore = await OutfitModel.find().sort({ number: 1 }).lean();
    const outcome = await run(grids());
    expect(outcome.counts).toEqual({ read: 1, create: 1, update: 0, unchanged: 0, skip: 0, error: 0 });
    const created = (await collection())!;
    const first = (await outfitByNumber(14))!;
    expect(created).toMatchObject({ slug: 'mua-dong', name: 'Mùa đông', status: 'draft', order: 0 });
    expect(created.description).toBe('Outfit ấm áp cho ngày lạnh');
    expect(created.coverImage?.key).toBe(first.modelImage.key);
    expect(created.sheetSource).toMatchObject({ key: 'sheet:collection:C01', pagePath: 'under30ss.vn/mua-dong', cover: { outfitKey: 'sheet:outfit:14', imageKey: first.modelImage.key } });
    expect(created.sheetSource!.memberOutfitIds.map(String).sort()).toEqual([String(first._id), String((await outfitByNumber(16))!._id)].sort());
    expect(created.searchText).toBe(buildCollectionSearchText({ name: 'Mùa đông', slug: 'mua-dong' }));
    expect(await attached(created._id)).toEqual([14, 16]);
    // Membership writes leave the outfit feed order alone.
    expect((await OutfitModel.find().sort({ number: 1 }).lean()).map((outfit) => outfit.updatedAt)).toEqual(outfitsBefore.map((outfit) => outfit.updatedAt));
    expect(hitPaths()).toHaveLength(0);

    const again = await run(grids());
    expect(again.counts).toEqual({ read: 1, create: 0, update: 0, unchanged: 1, skip: 0, error: 0 });
    const after = (await collection())!;
    expect(after.updatedAt).toEqual(created.updatedAt);
    expect(after.sheetSource!.lastSeenAt.getTime()).toBeGreaterThanOrEqual(created.sheetSource!.lastSeenAt.getTime());
    expect(testApp.revalidateHits).toHaveLength(0);
  });

  it('publishes on a publish word when it has a cover and a published outfit, and revalidates', async () => {
    const value = grids();
    setStatus(value, 'đã đăng');
    const outcome = await run(value);
    expect(outcome.issues.filter((issue) => issue.severity !== 'info')).toEqual([]);
    expect((await collection())!.status).toBe('published');
    expect(hitPaths().some((path) => path.includes('mua-dong'))).toBe(true);
  });

  it('publishes whatever the status cell says when every collection is published on sync', async () => {
    const outcome = await run(grids(), { settings: { publishCollectionsOnSync: true } });
    expect(outcome.statusValues).toEqual([{ tab: 'collection', value: 'Đang làm', count: 1, published: true }]);
    expect((await collection())!.status).toBe('published');
    expect(hitPaths().some((path) => path.includes('mua-dong'))).toBe(true);

    const blank = grids();
    setStatus(blank, '');
    expect((await run(blank, { settings: { publishCollectionsOnSync: true } })).counts).toMatchObject({ unchanged: 1, error: 0 });
    expect((await collection())!.status).toBe('published');
  });

  it('still keeps a collection without a published outfit as a draft when every collection is published on sync', async () => {
    const value = grids();
    value.collectionOutfit.splice(1, 1);
    const outcome = await run(value, { settings: { publishCollectionsOnSync: true } });
    expect((await collection())!.status).toBe('draft');
    expect(outcome.issues.find((issue) => issue.key === 'C01')?.message).toContain('chưa có outfit nào đã đăng');
  });

  it('stays a draft with a warning that names what is missing', async () => {
    const value = grids();
    setStatus(value, 'Đã đăng');
    value.collectionOutfit.splice(1, 1);
    const outcome = await run(value);
    expect((await collection())!.status).toBe('draft');
    expect(outcome.issues.find((issue) => issue.key === 'C01')?.message).toContain('chưa có outfit nào đã đăng');
  });

  it('removing a row from the membership tab detaches only that outfit; hand-added outfits stay', async () => {
    await run(grids());
    const id = (await collection())!._id;
    await OutfitModel.updateOne({ number: 15 }, { $addToSet: { collectionIds: id } });
    const value = grids();
    value.collectionOutfit.splice(2, 1);
    const outcome = await run(value);
    expect(outcome.counts).toMatchObject({ update: 1, error: 0 });
    expect(await attached(id)).toEqual([14, 15]);
    expect((await collection())!.sheetSource!.memberOutfitIds).toHaveLength(1);
  });

  it('an empty membership tab never detaches anything', async () => {
    await run(grids());
    const value = grids();
    value.collectionOutfit.splice(1);
    await run(value);
    expect(await attached((await collection())!._id)).toEqual([14, 16]);
  });

  it('follows the order for the cover, but never overwrites a cover changed by hand', async () => {
    await run(grids());
    const value = grids();
    value.collectionOutfit[1]![2] = '2';
    value.collectionOutfit[2]![2] = '1';
    await run(value);
    expect((await collection())!.coverImage?.key).toBe((await outfitByNumber(16))!.modelImage.key);

    const handCover = { key: 'public/model/hand.webp', width: 5, height: 5 };
    await CollectionModel.updateOne({ 'sheetSource.key': 'sheet:collection:C01' }, { $set: { coverImage: handCover } });
    await run(grids());
    expect((await collection())!.coverImage).toMatchObject(handCover);
  });

  it('keeps the slug when "Link trang" changes later, and says so', async () => {
    await run(grids());
    const value = grids();
    value.collection[1]![3] = 'under30ss.vn/mua-dong-2027';
    const outcome = await run(value);
    expect((await collection())!.slug).toBe('mua-dong');
    expect(outcome.issues.find((issue) => issue.key === 'C01')?.message).toContain('slug giữ nguyên');
    // The warning stays while the mismatch does, so its alert is not closed by the next run.
    const again = await run(value);
    expect(again.issues.find((issue) => issue.key === 'C01')?.message).toContain('slug giữ nguyên');
    expect((await run(grids())).issues.find((issue) => issue.key === 'C01')).toBeUndefined();
  });

  it('adds a suffix when the slug is taken by a hand-made collection, and says so', async () => {
    await CollectionModel.create({ slug: 'mua-dong', name: 'Tay', status: 'draft', order: 0 });
    const outcome = await run(grids());
    expect((await collection())!.slug).toBe('mua-dong-2');
    expect(outcome.issues.find((issue) => issue.key === 'C01')?.message).toContain('"mua-dong-2"');
  });

  it('counts a published outfit attached by hand as a published member', async () => {
    const value = grids();
    value.collectionOutfit.splice(1, 1);
    await run(value);
    const id = (await collection())!._id;
    // #14 (published) becomes a hand-made outfit attached by hand; the Sheet lists only the draft #16.
    await OutfitModel.updateOne({ number: 14 }, { $unset: { sheetSource: 1 }, $addToSet: { collectionIds: id } });
    setStatus(value, 'Đã đăng');
    const outcome = await run(value);
    expect((await collection())!.status).toBe('published');
    expect(outcome.issues.find((issue) => issue.message.includes('outfit nào đã đăng'))).toBeUndefined();
    expect(await attached(id)).toEqual([14, 16]);
  });

  it('never plans an outfit past its collection limit across collections in one run', async () => {
    await OutfitModel.updateOne({ number: 16 }, { $set: { collectionIds: Array.from({ length: 23 }, () => new Types.ObjectId()) } });
    const value = grids();
    value.collection.push(['C02', 'Hè', '', '', 'Nháp', '', '']);
    value.collectionOutfit.push(['C02', '#16', '1']);
    const outcome = await run(value);
    expect((await outfitByNumber(16))!.collectionIds).toHaveLength(24);
    expect(outcome.issues.find((issue) => issue.key === 'C02')?.message).toContain('tối đa');
    expect(outcome.issues.find((issue) => issue.message.includes('vừa đạt giới hạn'))).toBeUndefined();
  });

  it('reports bad rows and still creates the good collection', async () => {
    const value = grids();
    value.collectionOutfit.push(['C09', '#14', '1'], ['C01', '#99', '3'], ['C01', '#14', '4']);
    value.collection.push(['C02', '', '', '', 'Đã đăng', '', '']);
    const outcome = await run(value);
    expect(outcome.counts).toMatchObject({ read: 2, create: 1, error: 4 });
    const messages = outcome.issues.filter((issue) => issue.code === 'sheet-row-error').map((issue) => issue.message);
    expect(messages).toEqual(expect.arrayContaining([expect.stringContaining('C09'), expect.stringContaining('#99'), expect.stringContaining('Thiếu tên')]));
    expect(await CollectionModel.countDocuments()).toBe(1);
  });

  it('skips adding an outfit that already belongs to the maximum number of collections', async () => {
    await OutfitModel.updateOne({ number: 16 }, { $set: { collectionIds: Array.from({ length: 24 }, () => new Types.ObjectId()) } });
    const outcome = await run(grids());
    expect(await attached((await collection())!._id)).toEqual([14]);
    expect(outcome.issues.find((issue) => issue.message.includes('tối đa'))).toBeDefined();
  });

  it('still revalidates a published page when a lost lease stops the run midway', async () => {
    const value = grids();
    setStatus(value, 'Đã đăng');
    value.collection.push(['C02', 'Hè', '', '', 'Nháp', '', '']);
    let calls = 0;
    const renew = async (): Promise<void> => {
      calls += 1;
      if (calls > 1) throw new RunAbortedError('lease lost');
    };
    await expect(run(value, { renew })).rejects.toBeInstanceOf(RunAbortedError);
    expect((await collection())!.status).toBe('published');
    expect(hitPaths().some((path) => path.includes('mua-dong'))).toBe(true);
  });

  it('keeps an outfit attached by hand before the Sheet listed it, when the Sheet drops it again', async () => {
    await run(grids());
    const id = (await collection())!._id;
    const handMade = (await outfitByNumber(15))!._id;
    await OutfitModel.updateOne({ _id: handMade }, { $addToSet: { collectionIds: id } });
    const listed = grids();
    listed.collectionOutfit.push(['C01', '#15', '3']);
    await run(listed);
    expect((await collection())!.sheetSource!.memberOutfitIds.map(String)).not.toContain(String(handMade));
    await run(grids());
    expect(await attached(id)).toEqual([14, 15, 16]);
  });

  it('stays a draft when the only published outfit cannot be added at write time', async () => {
    const value = grids();
    setStatus(value, 'Đã đăng');
    // Fills #14 after planning, the way an admin edit racing the run would.
    const renew = async (): Promise<void> => {
      await OutfitModel.updateOne({ number: 14 }, { $set: { collectionIds: Array.from({ length: 24 }, () => new Types.ObjectId()) } });
    };
    const outcome = await run(value, { renew });
    expect((await collection())!.status).toBe('draft');
    expect(outcome.issues.find((issue) => issue.key === 'C01')?.message).toContain('chưa có outfit nào đã đăng');
    expect(hitPaths().some((path) => path.includes('mua-dong'))).toBe(false);
  });

  it('a "Link trang" differing only in case or accents is stored without a warning or an updatedAt bump', async () => {
    await run(grids());
    const before = (await collection())!;
    const value = grids();
    value.collection[1]![3] = 'https://under30ss.vn/Mùa-Đông';
    const outcome = await run(value);
    expect(outcome.counts).toMatchObject({ unchanged: 1, update: 0 });
    expect(outcome.issues.find((issue) => issue.key === 'C01')).toBeUndefined();
    const after = (await collection())!;
    expect(after.updatedAt).toEqual(before.updatedAt);
    expect(after.sheetSource!.pagePath).toBe('https://under30ss.vn/Mùa-Đông');
  });

  it('dry run plans without writing', async () => {
    const outcome = await run(grids(), { apply: false });
    expect(outcome.counts.create).toBe(1);
    expect(await CollectionModel.countDocuments()).toBe(0);
  });

  it('fails the tab when a column is missing or the whole status column is blank', async () => {
    const noName = grids();
    noName.collection[0] = noName.collection[0]!.map((cell) => (cell === 'Tên collection' ? 'Khác' : cell));
    await expect(run(noName)).rejects.toThrow(/thiếu cột Tên collection/);
    const blank = grids();
    setStatus(blank, '');
    await expect(run(blank)).rejects.toThrow(/Trạng thái trống/);
  });
});

describe('collection sync: unpublish and removed rows', () => {
  const publishC01 = async (): Promise<void> => {
    const value = grids();
    setStatus(value, 'Đã đăng');
    await run(value);
    testApp.revalidateHits.length = 0;
  };

  it('unpublishes through the shared budget, and refuses everything when the budget is short', async () => {
    await publishC01();
    const blocked = await run(grids(), { unpublishBudget: createUnpublishBudget(0) });
    expect((await collection())!.status).toBe('published');
    const issue = blocked.issues.find((candidate) => candidate.code === 'sheet-unpublish-blocked');
    expect(issue).toMatchObject({ severity: 'critical', tab: 'collection' });

    const budget = createUnpublishBudget(2);
    budget.reserve(1);
    await run(grids(), { unpublishBudget: budget });
    expect((await collection())!.status).toBe('draft');
    expect(budget.remaining).toBe(0);
    expect(hitPaths().some((path) => path.includes('mua-dong'))).toBe(true);
  });

  it('a removed row goes to draft with a warning; "keep" leaves it published; a header-only tab removes nothing', async () => {
    await publishC01();
    const keep = grids();
    keep.collection.splice(1, 1);
    keep.collection.push(['C02', 'Hè', '', '', 'Đã đăng', '', '']);
    const kept = await run(keep, { settings: { removedRowAction: 'keep' } });
    expect((await collection())!.status).toBe('published');
    expect(kept.issues.find((issue) => issue.code === 'sheet-row-removed')?.message).toContain('vẫn giữ đang đăng');
    expect((await collection())!.sheetSource!.missingSince).toBeInstanceOf(Date);

    const drafted = await run(keep);
    expect((await collection())!.status).toBe('draft');
    expect(drafted.issues.find((issue) => issue.code === 'sheet-row-removed')?.message).toContain('đã gỡ đăng');

    const empty = grids();
    empty.collection.splice(1);
    await publishC01();
    await run(empty);
    expect((await collection())!.status).toBe('published');
  });

  it('an unreadable code blocks unpublishing a removed row', async () => {
    await publishC01();
    const value = grids();
    value.collection.splice(1, 1);
    value.collection.push(['???', 'Lạ', '', '', 'Đã đăng', '', '']);
    await run(value);
    expect((await collection())!.status).toBe('published');
  });
});
