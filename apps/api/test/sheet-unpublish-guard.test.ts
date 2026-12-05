import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { createUnpublishBudget } from '../src/services/sheet-sync/sheet-unpublish-budget';
import { createOutfitKit, outfitByNumber, resetOutfitData, sampleGrids, seedProducts, setOutfitCells, type OutfitGrids } from './helpers/sheet-outfit-test-kit';
import { startTestApp, type TestApp } from './helpers/test-app';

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

/** #14, #15, #16 plus #17 (a copy of #16), all marked published. */
const publishedGrids = (): OutfitGrids => {
  const grids = sampleGrids();
  grids.outfit.push(['#17', 'Outfit thứ tư', grids.outfit[3]![2]!, 'under30ss.vn/17', '', '', '', '1', 'P04']);
  grids.outfitProduct.push(['#17', 'P04', '36', '1', 'Sneaker', 'x', 'phải', '55%', '88%']);
  for (const code of ['#14', '#15', '#16', '#17']) setOutfitCells(grids, code, { 5: 'Đã đăng' });
  return grids;
};
const draftAll = (grids: OutfitGrids): void => {
  for (const code of ['#14', '#15', '#16', '#17']) setOutfitCells(grids, code, { 5: 'Chưa đăng' });
};

describe('unpublish guard', () => {
  it('drops every unpublish of the run and raises one critical issue when the limit is exceeded', async () => {
    await kit.run(publishedGrids());
    expect(await OutfitModel.countDocuments({ status: 'published' })).toBe(4);
    testApp.revalidateHits.length = 0;
    const grids = publishedGrids();
    draftAll(grids);
    setOutfitCells(grids, '#14', { 1: 'Tên đổi trong lượt bị chặn' });

    const outcome = await kit.run(grids, { settings: { maxUnpublishPerRun: 3 } });
    expect(await OutfitModel.countDocuments({ status: 'published' })).toBe(4);
    const critical = outcome.issues.filter((issue) => issue.code === 'sheet-unpublish-blocked');
    expect(critical).toHaveLength(1);
    expect(critical[0]).toMatchObject({ severity: 'critical', tab: 'outfit' });
    expect(critical[0]!.message).toContain('4 outfit');
    expect(outcome.counts.skip).toBe(4);
    expect(testApp.revalidateHits).toHaveLength(0);
  });

  it('lets the unpublishes through at the limit', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    draftAll(grids);
    setOutfitCells(grids, '#17', { 5: 'Đã đăng' });

    const outcome = await kit.run(grids, { settings: { maxUnpublishPerRun: 3 } });
    expect(await OutfitModel.countDocuments({ status: 'published' })).toBe(1);
    expect(outcome.issues.filter((issue) => issue.code === 'sheet-unpublish-blocked')).toHaveLength(0);
    expect(outcome.counts.update).toBe(3);
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).toContain('/15');
  });

  it('with a limit of 0 nothing is ever unpublished, while other outfits still update', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    setOutfitCells(grids, '#14', { 5: 'Chưa đăng' });
    setOutfitCells(grids, '#16', { 1: 'Tên mới' });
    const outcome = await kit.run(grids, { settings: { maxUnpublishPerRun: 0 } });
    expect((await outfitByNumber(14))!.status).toBe('published');
    expect((await outfitByNumber(16))!.title).toBe('Tên mới');
    expect(outcome.issues.some((issue) => issue.code === 'sheet-unpublish-blocked')).toBe(true);
  });

  it('counts outfits whose row disappeared against the same limit', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    grids.outfit = grids.outfit.filter((row) => !['#16', '#17'].includes(row[0]!));
    setOutfitCells(grids, '#14', { 5: 'Chưa đăng' });
    setOutfitCells(grids, '#15', { 5: 'Chưa đăng' });

    const outcome = await kit.run(grids, { settings: { maxUnpublishPerRun: 3 } });
    expect(await OutfitModel.countDocuments({ status: 'published' })).toBe(4);
    expect(outcome.issues.find((issue) => issue.code === 'sheet-unpublish-blocked')?.message).toContain('4 outfit');
  });
});

describe('rows that disappear from the Sheet', () => {
  it('moves the outfit to draft, remembers since when and warns (removedRowAction=draft)', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    grids.outfit = grids.outfit.filter((row) => row[0] !== '#17');
    testApp.revalidateHits.length = 0;

    const outcome = await kit.run(grids);
    const gone = (await outfitByNumber(17))!;
    expect(gone.status).toBe('draft');
    expect(gone.sheetSource?.missingSince).toBeInstanceOf(Date);
    expect(outcome.issues.find((issue) => issue.code === 'sheet-row-removed')).toMatchObject({ key: '#17', severity: 'warning' });
    expect(testApp.revalidateHits.flatMap((hit) => hit.paths)).toContain('/17');

    const again = await kit.run(grids);
    expect(again.issues.some((issue) => issue.code === 'sheet-row-removed')).toBe(true);

    const back = await kit.run(publishedGrids());
    expect((await outfitByNumber(17))!.sheetSource?.missingSince).toBeUndefined();
    expect(back.issues.some((issue) => issue.code === 'sheet-row-removed')).toBe(false);
  });

  it('keeps the outfit published with removedRowAction=keep, still warning', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    grids.outfit = grids.outfit.filter((row) => row[0] !== '#17');
    const outcome = await kit.run(grids, { settings: { removedRowAction: 'keep' } });
    const kept = (await outfitByNumber(17))!;
    expect(kept.status).toBe('published');
    expect(kept.sheetSource?.missingSince).toBeInstanceOf(Date);
    expect(outcome.issues.some((issue) => issue.code === 'sheet-row-removed')).toBe(true);
  });

  it('does not treat a row dropped by a rule, or a tab with no usable row, as removed', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    grids.outfit.push(['#14', 'Duplicate code', '', '', '', '', '', '', '']);
    const duplicated = await kit.run(grids);
    expect(duplicated.issues.some((issue) => issue.code === 'sheet-row-removed')).toBe(false);
    expect(await OutfitModel.countDocuments({ status: 'published' })).toBe(4);

    const empty = publishedGrids();
    empty.outfit = [empty.outfit[0]!];
    const outcome = await kit.run(empty);
    expect(outcome.issues.some((issue) => issue.code === 'sheet-row-removed')).toBe(false);
    expect(await OutfitModel.countDocuments({ status: 'published' })).toBe(4);
    expect(await OutfitModel.countDocuments({ 'sheetSource.missingSince': { $exists: true } })).toBe(0);
  });

  it('does not unpublish a "missing" outfit while some row has an unreadable code', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    setOutfitCells(grids, '#17', { 0: '#17a' });
    const outcome = await kit.run(grids);
    expect((await outfitByNumber(17))!.status).toBe('published');
    expect(outcome.issues.find((issue) => issue.code === 'sheet-row-removed')?.message).toContain('vẫn giữ đang đăng');
  });

  it('leaves sync-created items alone while the item tab has no usable row', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    grids.outfitProduct = [grids.outfitProduct[0]!];
    await kit.run(grids);
    expect((await outfitByNumber(14))!.items).toHaveLength(3);
  });
});

describe('unpublish budget shared across steps', () => {
  it('refuses all unpublishes of this step when an earlier step already used the budget', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    setOutfitCells(grids, '#14', { 5: 'Chưa đăng' });
    setOutfitCells(grids, '#15', { 5: 'Chưa đăng' });
    const budget = createUnpublishBudget(3);
    expect(budget.reserve(2)).toBe(true);

    const outcome = await kit.run(grids, { unpublishBudget: budget });
    expect(await OutfitModel.countDocuments({ status: 'published' })).toBe(4);
    expect(budget.remaining).toBe(1);
    expect(outcome.issues.find((issue) => issue.code === 'sheet-unpublish-blocked')?.message).toContain('còn lại 1/3');
  });

  it('takes what it needs from the budget when it fits, leaving the rest to later steps', async () => {
    await kit.run(publishedGrids());
    const grids = publishedGrids();
    setOutfitCells(grids, '#14', { 5: 'Chưa đăng' });
    setOutfitCells(grids, '#15', { 5: 'Chưa đăng' });
    const budget = createUnpublishBudget(3);
    await kit.run(grids, { unpublishBudget: budget });
    expect(await OutfitModel.countDocuments({ status: 'published' })).toBe(2);
    expect(budget.remaining).toBe(1);
    expect(budget.reserve(2)).toBe(false);
    expect(budget.reserve(1)).toBe(true);
  });

  it('labels a removed outfit by its Sheet key even when its number was cleared in the admin', async () => {
    await kit.run(publishedGrids());
    await OutfitModel.updateOne({ 'sheetSource.key': 'sheet:outfit:17' }, { $unset: { number: 1 } });
    const grids = publishedGrids();
    grids.outfit = grids.outfit.filter((row) => row[0] !== '#17');
    const outcome = await kit.run(grids);
    expect(outcome.issues.find((issue) => issue.code === 'sheet-row-removed')?.key).toBe('#17');
  });
});
