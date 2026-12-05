import { DEFAULT_SHEET_SYNC_SETTINGS, type AdminSettingsDto } from '@under30ss/shared';
import supertest from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CollectionModel } from '../src/models/collection-model';
import { OutfitModel } from '../src/models/outfit-model';
import { SettingsModel } from '../src/models/settings-model';
import { loadGoogleSheetSettings } from '../src/services/google-sheets/google-sheet-settings-service';
import { loadSheetSyncSettings } from '../src/services/sheet-sync/sheet-sync-settings-service';
import { adminApi, createCollectionVia, createOutfitVia, type Agent } from './helpers/content-api';
import { REAL_SHEET_SAMPLE } from './fixtures/real-sheet-sample';
import { loggedInAgent, startTestApp, type TestApp } from './helpers/test-app';

let testApp: TestApp;
let agent: Agent;
let api: ReturnType<typeof adminApi>;

beforeAll(async () => {
  testApp = await startTestApp();
  agent = await loggedInAgent(testApp);
  api = adminApi(agent);
});

afterAll(async () => {
  await testApp.stop();
});

beforeEach(async () => {
  await Promise.all([SettingsModel.deleteMany({}), OutfitModel.deleteMany({}), CollectionModel.deleteMany({})]);
});

const SITE = { siteName: 'Shop', seoTitle: 'Shop', seoDescription: '' };
const save = (body: object) => api.put('/api/admin/settings', { ...SITE, ...body });
const readAdmin = async () => (await api.get('/api/admin/settings')).body as AdminSettingsDto;

describe('sheetSync settings', () => {
  it('returns every default when nothing is stored', async () => {
    expect((await readAdmin()).sheetSync).toEqual(DEFAULT_SHEET_SYNC_SETTINGS);
    expect(await loadSheetSyncSettings()).toEqual(DEFAULT_SHEET_SYNC_SETTINGS);
  });

  it('saves the given fields, defaults the rest and reads them back', async () => {
    const saved = await save({ sheetSync: { autoSyncEnabled: true, syncIntervalMinutes: 15, publishStatusWords: ['Đã đăng', 'Live'] } });
    expect(saved.status).toBe(200);
    const expected = { ...DEFAULT_SHEET_SYNC_SETTINGS, autoSyncEnabled: true, syncIntervalMinutes: 15, publishStatusWords: ['Đã đăng', 'Live'] };
    expect(saved.body.sheetSync).toEqual(expected);
    expect((await readAdmin()).sheetSync).toEqual(expected);
    expect(await loadSheetSyncSettings()).toEqual(expected);
  });

  it('keeps the saved values when a later save leaves sheetSync out', async () => {
    await save({ sheetSync: { autoSyncEnabled: true, dailyReportHour: 9 } });
    const untouched = await save({});
    expect(untouched.status).toBe(200);
    expect(untouched.body.sheetSync).toMatchObject({ autoSyncEnabled: true, dailyReportHour: 9 });
  });

  it('resets a field left out of a save that does include sheetSync', async () => {
    await save({ sheetSync: { autoSyncEnabled: true, dailyReportHour: 9 } });
    const second = await save({ sheetSync: { dailyReportHour: 10 } });
    expect(second.body.sheetSync).toEqual({ ...DEFAULT_SHEET_SYNC_SETTINGS, dailyReportHour: 10 });
  });

  it.each([
    ['syncIntervalMinutes', 4],
    ['maxUnpublishPerRun', 101],
    ['dailyReportHour', 24],
    ['publishStatusWords', []],
    ['publishStatusWords', ['Đã đăng', ' đa DANG ']],
    ['removedRowAction', 'delete'],
  ])('rejects %s = %j with the field key', async (field, value) => {
    const response = await save({ sheetSync: { [field]: value } });
    expect(response.status).toBe(400);
    expect(Object.keys(response.body.error.fields)).toContain(`sheetSync.${field}`);
  });

  it('falls back to defaults for stored values that went bad, without throwing', async () => {
    await save({ sheetSync: { autoSyncEnabled: true } });
    await SettingsModel.collection.updateOne({ singleton: 'site' }, { $set: { 'sheetSync.syncIntervalMinutes': 1, 'sheetSync.publishStatusWords': 'x' } });
    const read = await readAdmin();
    expect(read.sheetSync).toEqual({ ...DEFAULT_SHEET_SYNC_SETTINGS, autoSyncEnabled: true });
    expect(await loadSheetSyncSettings()).toEqual(read.sheetSync);
  });

  it('is never exposed by the public settings', async () => {
    await save({ sheetSync: { autoSyncEnabled: true } });
    const body = (await supertest(testApp.app).get('/api/public/settings')).body;
    expect(JSON.stringify(body)).not.toMatch(/sheetSync|googleSheet/);
  });
});

describe('Google Sheet tab names', () => {
  const SHEET_ID = 'A'.repeat(30);

  it('defaults the three new tabs and keeps the saved names', async () => {
    expect(await loadGoogleSheetSettings()).toMatchObject({
      productRange: '0. product',
      mappingRange: '2. outfit_product',
      outfitRange: '1. outfit',
      collectionRange: '3. collection',
      collectionOutfitRange: '4. collection_outfit',
    });
    const saved = await save({ googleSheet: { spreadsheetId: SHEET_ID, outfitRange: 'Outfits', collectionOutfitRange: 'BST-outfit' } });
    expect(saved.body.googleSheet).toMatchObject({ outfitRange: 'Outfits', collectionOutfitRange: 'BST-outfit', apiKeyHint: null });
    expect(saved.body.googleSheet).not.toHaveProperty('collectionRange');
    expect(await loadGoogleSheetSettings()).toMatchObject({ outfitRange: 'Outfits', collectionRange: '3. collection', collectionOutfitRange: 'BST-outfit' });
  });

  it('clears a tab name that is left out of the next save', async () => {
    await save({ googleSheet: { spreadsheetId: SHEET_ID, collectionRange: 'BST' } });
    await save({ googleSheet: { spreadsheetId: SHEET_ID } });
    expect((await loadGoogleSheetSettings()).collectionRange).toBe('3. collection');
  });
});

describe('sheetSource bookkeeping', () => {
  const sourceFor = (key: string) => ({
    key,
    lastSeenAt: new Date(),
    items: [{ productCode: 'P01', itemId: 'item-1', imageUrl: 'https://drive.google.com/uc?id=secret-drive-id', imageKey: 'public/x.webp' }],
    memberOutfitIds: [],
  });

  it('shows sheetKey to admin only; public DTOs never carry sheetSource', async () => {
    const outfit = await createOutfitVia(agent, 'sheet-outfit');
    const collection = await createCollectionVia(agent, { slug: 'sheet-collection' });
    await OutfitModel.updateOne({ _id: outfit.id }, { $set: { sheetSource: sourceFor('sheet:outfit:14') } });
    await CollectionModel.updateOne({ _id: collection.id }, { $set: { sheetSource: sourceFor('sheet:collection:C01') } });

    expect((await api.get(`/api/admin/outfits/${outfit.id}`)).body.sheetKey).toBe('sheet:outfit:14');
    expect((await api.get(`/api/admin/collections/${collection.id}`)).body.sheetKey).toBe('sheet:collection:C01');
    const plain = await createOutfitVia(agent, 'plain-outfit');
    expect((await api.get(`/api/admin/outfits/${plain.id}`)).body).not.toHaveProperty('sheetKey');

    const publicResponses = await Promise.all(
      [
        '/api/public/outfits/sheet-outfit',
        '/api/public/outfits',
        '/api/public/outfits/feed',
        '/api/public/collections',
        '/api/public/collections/sheet-collection',
      ].map((url) => supertest(testApp.app).get(url)),
    );
    for (const response of publicResponses) {
      expect(response.status).toBe(200);
      expect(JSON.stringify(response.body)).not.toMatch(/sheetSource|sheetKey|sheet:|secret-drive-id/);
    }
    expect(JSON.stringify(publicResponses[0]!.body)).toContain('sheet-outfit');
  });

  it('keeps sheet keys unique per outfit and collection but ignores records without one', async () => {
    await Promise.all([OutfitModel.createIndexes(), CollectionModel.createIndexes()]);
    const a = await createOutfitVia(agent, 'owned-a');
    const b = await createOutfitVia(agent, 'owned-b');
    await createOutfitVia(agent, 'plain-c');
    await createOutfitVia(agent, 'plain-d');
    await OutfitModel.updateOne({ _id: a.id }, { $set: { sheetSource: sourceFor('sheet:outfit:1') } });
    await expect(OutfitModel.updateOne({ _id: b.id }, { $set: { sheetSource: sourceFor('sheet:outfit:1') } })).rejects.toMatchObject({ code: 11000 });
  });
});

describe('real sheet sample fixture', () => {
  it('keeps the quirks later phases must handle', () => {
    expect(Object.keys(REAL_SHEET_SAMPLE)).toEqual(['product', 'outfit', 'outfitProduct', 'collection', 'collectionOutfit']);
    expect(REAL_SHEET_SAMPLE.product.map((row) => row[0]).slice(1)).toEqual(['P01', 'P02', 'P03', 'P04', 'P05']);
    expect(REAL_SHEET_SAMPLE.product[1]![3]).toMatch(/^=IMAGE\("https:/);
    expect(REAL_SHEET_SAMPLE.outfit.slice(1).map((row) => row[0])).toEqual(['#14', '#15', '#16']);
    expect(REAL_SHEET_SAMPLE.outfit[1]![2]).toContain('/file/d/');
    expect(REAL_SHEET_SAMPLE.outfitProduct[1]![7]).toBe('50.3%');
    expect(REAL_SHEET_SAMPLE.collection[1]![0]).toBe('C01');
  });
});
