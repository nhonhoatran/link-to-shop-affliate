import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env-config';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { createGoogleSheetsClient, mergeSheetValues } from '../src/services/google-sheets/google-sheets-client';
import { adminApiWithIo } from './helpers/app-with-io';
import { seedOutfit } from './helpers/product-fixtures';
import { startTestApp, type TestApp } from './helpers/test-app';
import supertest from 'supertest';

const API_KEY = 'AIza-test-key';
const SHEET_ID = 'sheet-id-123';
const CONFIG = { spreadsheetId: SHEET_ID, apiKey: API_KEY };
const GOOGLE_ENV = { GOOGLE_SHEETS_SPREADSHEET_ID: SHEET_ID, GOOGLE_API_KEY: API_KEY };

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

describe('google env validation', () => {
  const base = {
    NODE_ENV: 'test', MONGODB_URI: 'mongodb://x/y', SESSION_SECRET: 'test-session-secret-at-least-32-characters',
    S3_ENDPOINT: 'http://127.0.0.1:9000', S3_BUCKET: 'b', S3_ACCESS_KEY: 'a', S3_SECRET_KEY: 's', MEDIA_PUBLIC_BASE_URL: 'http://cdn.test',
    WEB_REVALIDATE_URL: 'http://web:3000/api/revalidate', REVALIDATE_SECRET: 'revalidate-secret-1234', ALLOWED_ORIGIN: 'http://localhost',
  };

  it('accepts neither (empty strings count as unset) or both, with default tab names', () => {
    const none = parseEnv({ ...base, GOOGLE_SHEETS_SPREADSHEET_ID: '', GOOGLE_API_KEY: '', GOOGLE_SHEETS_PRODUCT_RANGE: '' });
    expect(none.GOOGLE_SHEETS_SPREADSHEET_ID).toBeUndefined();
    expect(none.GOOGLE_SHEETS_PRODUCT_RANGE).toBe('0. product');
    expect(none.GOOGLE_SHEETS_MAPPING_RANGE).toBe('2. outfit_product');
    const both = parseEnv({ ...base, ...GOOGLE_ENV });
    expect(both.GOOGLE_API_KEY).toBe(API_KEY);
  });

  it('rejects a partial setup with a clear message', () => {
    expect(() => parseEnv({ ...base, GOOGLE_SHEETS_SPREADSHEET_ID: 'x' })).toThrow(/GOOGLE_API_KEY: .*together/);
    expect(() => parseEnv({ ...base, GOOGLE_API_KEY: 'k' })).toThrow(/GOOGLE_SHEETS_SPREADSHEET_ID: .*together/);
  });
});

describe('google sheet sync routes', () => {
  let configured: TestApp;

  beforeAll(async () => {
    configured = await startTestApp(GOOGLE_ENV);
  });
  afterAll(async () => {
    await configured.stop();
  });
  beforeEach(async () => {
    await Promise.all([ProductModel.deleteMany({}), OutfitModel.deleteMany({})]);
  });

  it('requires a session and reports status without ids or keys', async () => {
    expect((await supertest(configured.app).get('/api/admin/sheet-import/google')).status).toBe(401);
    const api = await adminApiWithIo(configured, { fetch: createFakeGoogle().fn });
    const status = await api.get('/api/admin/sheet-import/google');
    expect(status.body).toEqual({ configured: true, productRange: '0. product', mappingRange: '2. outfit_product' });
    expect(JSON.stringify(status.body)).not.toContain(SHEET_ID);
    expect(JSON.stringify(status.body)).not.toContain(API_KEY);
  });

  it('answers 409 for every Google route when not configured, and old routes keep working', async () => {
    const api = await adminApiWithIo(configured, { fetch: createFakeGoogle().fn }, { GOOGLE_SHEETS_SPREADSHEET_ID: undefined, GOOGLE_API_KEY: undefined }, 'plain-admin@example.com');
    expect((await api.get('/api/admin/sheet-import/google')).body).toMatchObject({ configured: false });
    for (const [path, body] of [['products/preview', {}], ['products/apply', {}], ['mapping/preview', { outfitNumber: 1 }], ['mapping/apply', { outfitNumber: 1 }]] as const) {
      const response = await api.post(`/api/admin/sheet-import/google/${path}`, body);
      expect(response.status).toBe(409);
      expect(response.body.error.message).toMatch(/Chưa cấu hình/);
    }
    expect((await api.post('/api/admin/sheet-import/products/preview', { text: 'Mã SP\tTên\nP1\tÁo' })).status).toBe(200);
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
