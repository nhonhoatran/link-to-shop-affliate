import type { SyncRunIssueDto } from '@under30ss/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { OutfitModel } from '../src/models/outfit-model';
import type { OutfitPathRef } from '../src/services/revalidate-web-service';
import { syncOutfitPosters } from '../src/services/sheet-sync/sheet-outfit-posters';
import type { SyncStepEnv } from '../src/services/sheet-sync/sheet-sync-steps';
import { createFakeNetwork, type FakeResponse } from './helpers/fake-https';
import { resetOutfitData } from './helpers/sheet-outfit-test-kit';
import { makePng, startTestApp, type TestApp } from './helpers/test-app';

const ROOT = 'rootFolder0123456789';
const OUTFIT = 'outfitFolder0123456789';
const TIKTOK = 'tiktokFolder0123456789';
const MASTER = 'masterFolder0123456789';
const FILE = 'posterFile0123456789';

let testApp: TestApp;
let png: Buffer;

const folder = (id: string, name: string) => `<div class="flip-entry"><a href="https://drive.google.com/drive/folders/${id}"><div class="flip-entry-title">${name}</div></a></div>`;
const file = (id: string, name: string) => `<div class="flip-entry"><a href="https://drive.google.com/file/d/${id}/view?usp=drive_web"><div class="flip-entry-title">${name}</div></a></div>`;
const listing = (...entries: string[]): FakeResponse => ({ headers: { 'content-type': 'text/html' }, chunks: [Buffer.from(`<html><body>${entries.join('')}</body></html>`)] });
const listRoute = (id: string) => `drive.google.com/embeddedfolderview?id=${id}`;
const fileRoute = `drive.google.com/uc?export=download&id=${FILE}`;

const driveRoutes = (): Record<string, FakeResponse> => ({
  [listRoute(ROOT)]: listing(folder(OUTFIT, '#18')),
  [listRoute(OUTFIT)]: listing(folder(MASTER, '0. png master'), folder(TIKTOK, '2.TikTok')),
  [listRoute(TIKTOK)]: listing(file('notesFile0123456789', 'notes.txt'), file(FILE, 'outfit18-tiktok.png')),
  [fileRoute]: { headers: { 'content-type': 'image/png' }, chunks: [png] },
});

const run = async (routes: Record<string, FakeResponse>, options: { apply?: boolean; folderId?: string } = {}) => {
  const network = createFakeNetwork({ 'drive.google.com': ['93.184.216.34'] }, routes);
  const issues: SyncRunIssueDto[] = [];
  const refs: OutfitPathRef[] = [];
  const env = {
    ctx: { ...testApp.ctx, io: { request: network.request, lookup: network.lookup } },
    apply: options.apply ?? true,
    sheet: options.folderId === '' ? {} : { posters: { folderId: ROOT, subfolderName: 'tiktok' } },
  } as unknown as SyncStepEnv;
  const stored = await syncOutfitPosters(env, [18, 19], 10 * 1024 * 1024, issues, refs);
  return { stored, issues, refs, connects: network.connects };
};

const readOutfit = () => OutfitModel.findOne({ number: 18 }).lean();

beforeAll(async () => {
  testApp = await startTestApp();
  png = await makePng(90, 160);
});
afterAll(async () => {
  await testApp.stop();
});
beforeEach(async () => {
  await resetOutfitData();
  await OutfitModel.create({
    slug: 'denim-18', number: 18, title: 'Denim', status: 'published', items: [],
    modelImage: { key: 'public/model/m.webp', width: 1, height: 1 },
    sheetSource: { key: 'sheet:outfit:18', lastSeenAt: new Date(), hasHtml: true, htmlHash: 'h1', items: [] },
  });
});

describe('outfit posters from the Drive folder', () => {
  it('stores the picture of the tiktok subfolder without moving the outfit in the feed', async () => {
    const before = await readOutfit();
    const { stored, issues, refs } = await run(driveRoutes());
    const after = await readOutfit();
    expect(stored).toBe(1);
    expect(issues).toEqual([]);
    expect(refs).toEqual([{ slug: 'denim-18', number: 18 }]);
    expect(after?.posterImage).toMatchObject({ width: 90, height: 160, source: `${FILE}:h1` });
    expect(after?.modelImage).toEqual(before?.modelImage);
    expect(after?.updatedAt).toEqual(before?.updatedAt);
  });

  it('downloads it again only when the file or the HTML changed', async () => {
    await run(driveRoutes());
    const again = await run(driveRoutes());
    expect(again.stored).toBe(0);
    expect(again.refs).toEqual([]);
    expect(again.connects).not.toContain(fileRoute);
    await OutfitModel.updateOne({ number: 18 }, { $set: { 'sheetSource.htmlHash': 'h2' } });
    expect((await run(driveRoutes())).stored).toBe(1);
  });

  it('keeps the stored poster and warns when the image or the whole folder cannot be read', async () => {
    await run(driveRoutes());
    await OutfitModel.updateOne({ number: 18 }, { $set: { 'sheetSource.htmlHash': 'h2' } });
    const before = (await readOutfit())?.posterImage;
    const badImage = await run({ ...driveRoutes(), [fileRoute]: { status: 403 } });
    expect(badImage.issues).toMatchObject([{ key: '#18', severity: 'warning' }]);
    const badFolder = await run({ [listRoute(ROOT)]: { status: 404 } });
    expect(badFolder.issues).toMatchObject([{ key: 'poster-folder', severity: 'warning' }]);
    expect((await readOutfit())?.posterImage).toEqual(before);
  });

  it('touches nothing on a dry run or without a configured folder', async () => {
    expect((await run(driveRoutes(), { apply: false })).connects).toEqual([]);
    expect((await run(driveRoutes(), { folderId: '' })).connects).toEqual([]);
    expect((await readOutfit())?.posterImage).toBeUndefined();
  });
});
