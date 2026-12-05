import { createHash } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import { SheetImageFailureModel } from '../src/models/sheet-image-failure-model';
import { createOutfitKit, DRIVE_A, DRIVE_B, driveRoute, outfitByNumber, resetOutfitData, sampleGrids, seedProducts } from './helpers/sheet-outfit-test-kit';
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
});

const DEAD = { 'p16-oec-va.ibyteimg.com/p01.jpg': { status: 404 } };
const HOUR = 3_600_000;
const ageFailures = (hours: number) => SheetImageFailureModel.updateMany({}, { $set: { lastFailedAt: new Date(Date.now() - hours * HOUR) } });

describe('failed image sources are not retried every run', () => {
  it('remembers a dead product image per URL, skips it until imageRetryHours passed, then retries once', async () => {
    kit.serve(DEAD);
    const first = await kit.run(sampleGrids());
    expect(first.issues.filter((issue) => issue.message.includes('Không lấy được ảnh món P01')).map((issue) => issue.key)).toEqual(['#14', '#15']);
    expect(await SheetImageFailureModel.countDocuments()).toBe(1);
    expect(kit.downloads.filter((download) => download.endsWith('/p01.jpg'))).toHaveLength(2);
    expect((await outfitByNumber(14))!.items.map((item) => item.productCode)).toEqual(['P02', 'P03']);

    kit.serve(DEAD);
    const second = await kit.run(sampleGrids());
    expect(kit.downloads.filter((download) => download.endsWith('/p01.jpg'))).toEqual([]);
    const cooling = second.issues.find((issue) => issue.key === '#14' && issue.message.includes('Chưa tải lại ảnh món P01'));
    expect(cooling?.severity).toBe('info');

    await ageFailures(7);
    kit.serve();
    await kit.run(sampleGrids());
    expect(kit.downloads.filter((download) => download.endsWith('/p01.jpg'))).toHaveLength(2);
    expect((await outfitByNumber(14))!.items.map((item) => item.productCode)).toEqual(['P02', 'P03', 'P01']);
    expect(await SheetImageFailureModel.countDocuments()).toBe(0);
  });

  it('honours imageRetryHours from settings', async () => {
    kit.serve(DEAD);
    await kit.run(sampleGrids());
    await ageFailures(2);
    kit.serve(DEAD);
    await kit.run(sampleGrids(), { settings: { imageRetryHours: 1 } });
    expect(kit.downloads.filter((download) => download.endsWith('/p01.jpg'))).toHaveLength(2);
  });

  it('spends the budget on never-tried sources before retries of failed ones', async () => {
    await SheetImageFailureModel.create({ _id: createHash('sha256').update(`https://${driveRoute(DRIVE_A)}`).digest('hex'), lastFailedAt: new Date(Date.now() - 7 * HOUR), failCount: 3 });
    const outcome = await kit.run(sampleGrids(), { settings: { maxImageFetchesPerRun: 1 } });
    expect(kit.downloads).toEqual([driveRoute(DRIVE_B)]);
    expect(await outfitByNumber(16)).not.toBeNull();
    expect(await outfitByNumber(14)).toBeNull();
    expect(outcome.images).toMatchObject({ fetched: 1 });
  });

  it('a new outfit whose model image failed is not retried during the cooldown and counts as an error each run', async () => {
    kit.serve({ [driveRoute(DRIVE_B)]: { status: 404 } });
    const first = await kit.run(sampleGrids());
    expect(first.counts.error).toBe(1);
    kit.serve({ [driveRoute(DRIVE_B)]: { status: 404 } });
    const second = await kit.run(sampleGrids());
    expect(kit.downloads).not.toContain(driveRoute(DRIVE_B));
    expect(second.counts).toMatchObject({ error: 1, unchanged: 2 });
    expect(second.issues.find((issue) => issue.key === '#16')).toMatchObject({ code: 'sheet-row-error' });
  });

  it('dry run leaves no memory, and counts an outfit whose model image would be postponed as skipped with an info issue', async () => {
    kit.serve(DEAD);
    const outcome = await kit.run(sampleGrids(), { apply: false, settings: { maxImageFetchesPerRun: 1 } });
    expect(outcome.counts).toMatchObject({ create: 1, skip: 2, error: 0 });
    expect(outcome.issues.filter((issue) => issue.message.includes('Ảnh chờ lượt sau: ảnh mẫu')).map((issue) => [issue.key, issue.severity])).toEqual([['#15', 'info'], ['#16', 'info']]);
    expect(await SheetImageFailureModel.countDocuments()).toBe(0);
    expect(kit.downloads).toEqual([]);
  });
});
