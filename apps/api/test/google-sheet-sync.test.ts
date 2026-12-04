import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { API_PATHS } from '@under30ss/shared';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { SettingsModel } from '../src/models/settings-model';
import { createGoogleSheetsClient, mergeSheetValues } from '../src/services/google-sheets/google-sheets-client';
import { adminApiWithIo } from './helpers/app-with-io';
import { seedOutfit } from './helpers/product-fixtures';
import { startTestApp, type TestApp } from './helpers/test-app';
import supertest from 'supertest';

const API_KEY = 'AIza-test-key';
const SHEET_ID = 'sheet-id-123';
const CONFIG = { spreadsheetId: SHEET_ID, apiKey: API_KEY };

interface FakeGoogle {
  fn: typeof fetch;
  calls: { url: string; apiKey?: string }[];
  /** Status (and optional error body) answered for every Sheets request. */
  sheetsStatus: number;
  errorBody: unknown;
}

const HEADER = ['Mã SP', 'Tên', 'Link affiliate', 'Ảnh', 'Giá'];
const FORMATTED = [HEADER, ['P1', 'Áo blazer', 'https://shop.example.com/p1', '', '289.000đ']];
const FORMULAS = [HEADER, ['P1', 'Áo blazer', 'https://shop.example.com/p1', '=IMAGE("https://img.example.com/p1.jpg")', 289000]];

const createFakeGoogle = (formatted: unknown[][] = FORMATTED, formulas: unknown[][] = FORMULAS): FakeGoogle => {
  const state: FakeGoogle = {
    calls: [],
    sheetsStatus: 200,
    errorBody: { error: { message: 'nope' } },
    fn: (async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      state.calls.push({ url, apiKey: headers['x-goog-api-key'] });
      const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
      if (state.sheetsStatus !== 200) return json(state.sheetsStatus, state.errorBody);
      return json(200, { values: url.includes('valueRenderOption=FORMULA') ? formulas : formatted });
    }) as typeof fetch,
  };
  return state;
};

describe('google sheets client', () => {
  it('sends the API key as a header (never in the URL) and merges only IMAGE formulas', async () => {
    const google = createFakeGoogle();
    const rows = await createGoogleSheetsClient(CONFIG, { fetch: google.fn }).readRange('0. product');
    expect(rows[1]).toEqual(['P1', 'Áo blazer', 'https://shop.example.com/p1', '=IMAGE("https://img.example.com/p1.jpg")', '289.000đ']);

    expect(google.calls.map((call) => call.url).sort()).toEqual([
      `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/'0.%20product'?valueRenderOption=FORMATTED_VALUE&majorDimension=ROWS`,
      `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/'0.%20product'?valueRenderOption=FORMULA&majorDimension=ROWS`,
    ]);
    expect(google.calls.every((call) => call.apiKey === API_KEY && !call.url.includes(API_KEY))).toBe(true);
  });

  it('merges ragged grids and keeps non-IMAGE/HYPERLINK formulas out', () => {
    expect(mergeSheetValues([['a', 'b'], ['c']], [['a', '=SUM(1,2)'], ['=image("https://x.test/i.png")', 5]])).toEqual([
      ['a', 'b'],
      ['=image("https://x.test/i.png")', ''],
    ]);
  });

  const invalidKey = { error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } };
  it.each([
    [403, undefined, /Bất kỳ ai có đường liên kết/],
    [404, undefined, /Không tìm thấy Sheet hoặc tab "0\. product"/],
    [400, undefined, /Không tìm thấy Sheet hoặc tab "0\. product"/],
    [400, invalidKey, /Google từ chối API key/],
    [429, undefined, /giới hạn/],
  ])('explains Google status %i in Vietnamese', async (status, body, message) => {
    const google = createFakeGoogle();
    google.sheetsStatus = status;
    if (body) google.errorBody = body;
    const client = createGoogleSheetsClient(CONFIG, { fetch: google.fn });
    await expect(client.readRange('0. product')).rejects.toMatchObject({ status: 502, message: expect.stringMatching(message) });
  });

  it('reports network failures without leaking the key', async () => {
    const offline = createGoogleSheetsClient(CONFIG, { fetch: (async () => { throw new Error('ECONNREFUSED'); }) as typeof fetch });
    const error = (await offline.readRange('t').catch((caught: unknown) => caught)) as Error;
    expect(error.message).toMatch(/Không kết nối được Google/);
    expect(error.message).not.toContain(API_KEY);
  });
});

const SITE = { siteName: 'Under30ss', seoTitle: 'Under30ss', seoDescription: '' };
const SHEET_URL_ID = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-abcd';
const REAL_LOOKING_KEY = 'AIzaSyD-test-key-0123456789abcdefWXYZ';

/** Writes the Google Sheet settings straight to the database (null clears them). */
const storeSheetSettings = async (googleSheet: Record<string, string> | null) => {
  await SettingsModel.findOneAndUpdate(
    { singleton: 'site' },
    { $setOnInsert: SITE, ...(googleSheet ? { $set: { googleSheet } } : { $unset: { googleSheet: 1 } }) },
    { upsert: true },
  );
};

describe('google sheet settings', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await startTestApp();
  });
  afterAll(async () => {
    await app.stop();
  });
  beforeEach(async () => {
    await SettingsModel.deleteMany({});
  });

  it('takes the ID out of a pasted link and never sends the key back', async () => {
    const api = await adminApiWithIo(app, {});
    const saved = await api.put(API_PATHS.admin.settings, {
      ...SITE,
      googleSheet: { spreadsheetId: `https://docs.google.com/spreadsheets/d/${SHEET_URL_ID}/edit#gid=0`, apiKey: REAL_LOOKING_KEY },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.googleSheet).toEqual({ spreadsheetId: SHEET_URL_ID, apiKeyHint: 'WXYZ' });
    for (const body of [saved.body, (await api.get(API_PATHS.admin.settings)).body, (await supertest(app.app).get(API_PATHS.public.settings)).body]) {
      expect(JSON.stringify(body)).not.toContain(REAL_LOOKING_KEY);
    }
    expect((await SettingsModel.findOne().lean())?.googleSheet?.apiKey).toBe(REAL_LOOKING_KEY);
  });

  it('keeps the key when the field is left out, clears it on null, and keeps everything when googleSheet is absent', async () => {
    const api = await adminApiWithIo(app, {});
    await api.put(API_PATHS.admin.settings, { ...SITE, googleSheet: { spreadsheetId: SHEET_URL_ID, apiKey: REAL_LOOKING_KEY, productRange: 'SP' } });

    const kept = await api.put(API_PATHS.admin.settings, { ...SITE, googleSheet: { spreadsheetId: SHEET_URL_ID } });
    expect(kept.body.googleSheet).toEqual({ spreadsheetId: SHEET_URL_ID, apiKeyHint: 'WXYZ' });

    const untouched = await api.put(API_PATHS.admin.settings, SITE);
    expect(untouched.body.googleSheet).toEqual({ spreadsheetId: SHEET_URL_ID, apiKeyHint: 'WXYZ' });

    const cleared = await api.put(API_PATHS.admin.settings, { ...SITE, googleSheet: { spreadsheetId: SHEET_URL_ID, apiKey: null } });
    expect(cleared.body.googleSheet).toEqual({ spreadsheetId: SHEET_URL_ID, apiKeyHint: null });
    expect((await api.get('/api/admin/sheet-import/google')).body).toMatchObject({ configured: false });
  });

  it('rejects text that is neither a Sheet link nor an ID, and a malformed key', async () => {
    const api = await adminApiWithIo(app, {});
    const badId = await api.put(API_PATHS.admin.settings, { ...SITE, googleSheet: { spreadsheetId: 'not a sheet' } });
    expect(badId.status).toBe(400);
    const badKey = await api.put(API_PATHS.admin.settings, { ...SITE, googleSheet: { apiKey: 'short' } });
    expect(badKey.status).toBe(400);
  });
});

describe('google sheet sync routes', () => {
  let configured: TestApp;

  beforeAll(async () => {
    configured = await startTestApp();
  });
  afterAll(async () => {
    await configured.stop();
  });
  beforeEach(async () => {
    await Promise.all([ProductModel.deleteMany({}), OutfitModel.deleteMany({})]);
    await storeSheetSettings({ spreadsheetId: SHEET_ID, apiKey: API_KEY });
  });

  it('requires a session and reports status (with default tabs) without ids or keys', async () => {
    expect((await supertest(configured.app).get('/api/admin/sheet-import/google')).status).toBe(401);
    const api = await adminApiWithIo(configured, { fetch: createFakeGoogle().fn });
    const status = await api.get('/api/admin/sheet-import/google');
    expect(status.body).toEqual({ configured: true, productRange: '0. product', mappingRange: '2. outfit_product' });
    expect(JSON.stringify(status.body)).not.toContain(SHEET_ID);
    expect(JSON.stringify(status.body)).not.toContain(API_KEY);
  });

  it('answers 409 for every Google route when not configured, and old routes keep working', async () => {
    await storeSheetSettings(null);
    const api = await adminApiWithIo(configured, { fetch: createFakeGoogle().fn }, {}, 'plain-admin@example.com');
    expect((await api.get('/api/admin/sheet-import/google')).body).toMatchObject({ configured: false });
    for (const [path, body] of [['products/preview', {}], ['products/apply', {}], ['mapping/preview', { outfitNumber: 1 }], ['mapping/apply', { outfitNumber: 1 }]] as const) {
      const response = await api.post(`/api/admin/sheet-import/google/${path}`, body);
      expect(response.status).toBe(409);
      expect(response.body.error.message).toMatch(/Chưa cấu hình.*Cài đặt/);
    }
    expect((await api.post('/api/admin/sheet-import/products/preview', { text: 'Mã SP\tTên\nP1\tÁo' })).status).toBe(200);
  });

  it('applies a settings change without a restart (tab name read on every call)', async () => {
    const google = createFakeGoogle();
    const api = await adminApiWithIo(configured, { fetch: google.fn });
    await storeSheetSettings({ spreadsheetId: SHEET_ID, apiKey: API_KEY, productRange: 'Danh mục' });
    await api.post('/api/admin/sheet-import/google/products/preview', {});
    expect(google.calls.some((call) => call.url.includes(encodeURIComponent("'Danh mục'")))).toBe(true);
  });

  it('previews without writing, then applies the product tab like a paste (IMAGE link kept)', async () => {
    const google = createFakeGoogle();
    const api = await adminApiWithIo(configured, { fetch: google.fn });
    const preview = await api.post('/api/admin/sheet-import/google/products/preview', {});
    expect(preview.status).toBe(200);
    expect(preview.body).toMatchObject({ applied: false, summary: { create: 1, error: 0 } });
    expect(await ProductModel.countDocuments()).toBe(0);

    const applied = await api.post('/api/admin/sheet-import/google/products/apply', {});
    expect(applied.body).toMatchObject({ applied: true, summary: { create: 1 } });
    const product = await ProductModel.findOne({ code: 'P1' }).lean();
    expect(product).toMatchObject({ name: 'Áo blazer', price: 289000, imageUrl: 'https://img.example.com/p1.jpg' });
    expect((await api.post('/api/admin/sheet-import/google/products/apply', { extra: 1 })).status).toBe(400);
  });

  it('maps a Google failure to a clear 502 and reads the mapping tab for an outfit', async () => {
    const google = createFakeGoogle();
    const api = await adminApiWithIo(configured, { fetch: google.fn });
    google.sheetsStatus = 403;
    const denied = await api.post('/api/admin/sheet-import/google/products/preview', {});
    expect(denied.status).toBe(502);
    expect(denied.body.error.message).toMatch(/Bất kỳ ai có đường liên kết/);

    google.sheetsStatus = 200;
    expect((await api.post('/api/admin/sheet-import/google/mapping/preview', { outfitNumber: 99 })).status).toBe(404);
    await seedOutfit('look-7', [{ productCode: 'P1', name: 'Áo' }], { number: 7 });
    const mapping = await api.post('/api/admin/sheet-import/google/mapping/preview', { outfitNumber: 7 });
    expect(mapping.status).toBe(200);
    expect(google.calls.some((call) => call.url.includes('2.%20outfit_product'))).toBe(true);
  });
});
