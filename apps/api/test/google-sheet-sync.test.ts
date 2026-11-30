import { createPublicKey, createVerify, generateKeyPairSync } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env-config';
import { OutfitModel } from '../src/models/outfit-model';
import { ProductModel } from '../src/models/product-model';
import { createGoogleSheetsClient, mergeSheetValues } from '../src/services/google-sheets/google-sheets-client';
import { adminApiWithIo } from './helpers/app-with-io';
import { seedOutfit } from './helpers/product-fixtures';
import { startTestApp, type TestApp } from './helpers/test-app';
import supertest from 'supertest';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' },
});
const SERVICE_EMAIL = 'sync@project.iam.gserviceaccount.com';
const SHEET_ID = 'sheet-id-123';
const GOOGLE_ENV = {
  GOOGLE_SHEETS_SPREADSHEET_ID: SHEET_ID,
  GOOGLE_SERVICE_ACCOUNT_EMAIL: SERVICE_EMAIL,
  // "\n" escapes, as kept in a one-line env file
  GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: privateKey.replace(/\n/g, '\\n'),
};

interface FakeGoogle {
  fn: typeof fetch;
  calls: { url: string; auth?: string; body?: string }[];
  /** Overrides by exact status for the sheets host. */
  sheetsStatus: number;
}

const HEADER = ['Mã SP', 'Tên', 'Link affiliate', 'Ảnh', 'Giá'];
const FORMATTED = [HEADER, ['P1', 'Áo blazer', 'https://shop.example.com/p1', '', '289.000đ']];
const FORMULAS = [HEADER, ['P1', 'Áo blazer', 'https://shop.example.com/p1', '=IMAGE("https://img.example.com/p1.jpg")', 289000]];

const createFakeGoogle = (formatted: unknown[][] = FORMATTED, formulas: unknown[][] = FORMULAS): FakeGoogle => {
  const state: FakeGoogle = {
    calls: [],
    sheetsStatus: 200,
    fn: (async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      state.calls.push({ url, auth: headers.authorization, body: init?.body ? String(init.body) : undefined });
      const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
      if (url.startsWith('https://oauth2.googleapis.com/token')) return json(200, { access_token: 'access-token-1', expires_in: 3600 });
      if (state.sheetsStatus !== 200) return json(state.sheetsStatus, { error: { message: 'nope' } });
      return json(200, { values: url.includes('valueRenderOption=FORMULA') ? formulas : formatted });
    }) as typeof fetch,
  };
  return state;
};

describe('google sheets client', () => {
  it('signs a verifiable RS256 JWT with the readonly scope and merges only IMAGE formulas', async () => {
    const google = createFakeGoogle();
    const client = createGoogleSheetsClient(
      { spreadsheetId: SHEET_ID, serviceAccountEmail: SERVICE_EMAIL, privateKey },
      { fetch: google.fn, now: () => 1_700_000_000_000 },
    );
    const rows = await client.readRange('0. product');
    expect(rows[1]).toEqual(['P1', 'Áo blazer', 'https://shop.example.com/p1', '=IMAGE("https://img.example.com/p1.jpg")', '289.000đ']);

    const [tokenCall, ...sheetCalls] = google.calls;
    expect(tokenCall!.url).toBe('https://oauth2.googleapis.com/token');
    const params = new URLSearchParams(tokenCall!.body);
    expect(params.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');
    const [head, claims, signature] = params.get('assertion')!.split('.');
    expect(JSON.parse(Buffer.from(head!, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(claims!, 'base64url').toString())).toEqual({
      iss: SERVICE_EMAIL,
      scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_700_000_000,
      exp: 1_700_003_600,
    });
    expect(createVerify('RSA-SHA256').update(`${head}.${claims}`).verify(createPublicKey(publicKey), Buffer.from(signature!, 'base64url'))).toBe(true);

    expect(sheetCalls.map((call) => call.url).sort()).toEqual([
      `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/'0.%20product'?valueRenderOption=FORMATTED_VALUE&majorDimension=ROWS`,
      `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/'0.%20product'?valueRenderOption=FORMULA&majorDimension=ROWS`,
    ]);
    expect(sheetCalls.every((call) => call.auth === 'Bearer access-token-1')).toBe(true);
  });

  it('caches the token until expiry minus 60 s, then asks again', async () => {
    const google = createFakeGoogle();
    let now = 0;
    const client = createGoogleSheetsClient({ spreadsheetId: SHEET_ID, serviceAccountEmail: SERVICE_EMAIL, privateKey }, { fetch: google.fn, now: () => now });
    const tokenCalls = () => google.calls.filter((call) => call.url.includes('oauth2')).length;
    await client.readRange('t');
    now = 3_539_000;
    await client.readRange('t');
    expect(tokenCalls()).toBe(1);
    now = 3_541_000;
    await client.readRange('t');
    expect(tokenCalls()).toBe(2);
  });

  it('merges ragged grids and keeps non-IMAGE/HYPERLINK formulas out', () => {
    expect(mergeSheetValues([['a', 'b'], ['c']], [['a', '=SUM(1,2)'], ['=image("https://x.test/i.png")', 5]])).toEqual([
      ['a', 'b'],
      ['=image("https://x.test/i.png")', ''],
    ]);
  });

  it.each([
    [403, /chưa được chia sẻ/],
    [404, /Không tìm thấy Sheet hoặc tab "0\. product"/],
    [429, /giới hạn/],
  ])('explains Google status %i in Vietnamese', async (status, message) => {
    const google = createFakeGoogle();
    google.sheetsStatus = status;
    const client = createGoogleSheetsClient({ spreadsheetId: SHEET_ID, serviceAccountEmail: SERVICE_EMAIL, privateKey }, { fetch: google.fn });
    await expect(client.readRange('0. product')).rejects.toMatchObject({ status: 502, message: expect.stringMatching(message) });
  });

  it('reports an unreadable key and network failures without leaking secrets', async () => {
    const bad = createGoogleSheetsClient({ spreadsheetId: SHEET_ID, serviceAccountEmail: SERVICE_EMAIL, privateKey: 'not a key' }, { fetch: createFakeGoogle().fn });
    await expect(bad.readRange('t')).rejects.toMatchObject({ message: expect.stringMatching(/Khoá riêng/) });
    const offline = createGoogleSheetsClient(
      { spreadsheetId: SHEET_ID, serviceAccountEmail: SERVICE_EMAIL, privateKey },
      { fetch: (async () => { throw new Error('ECONNREFUSED'); }) as typeof fetch },
    );
    await expect(offline.readRange('t')).rejects.toMatchObject({ message: expect.stringMatching(/Không kết nối được Google/) });
  });
});

describe('google env validation', () => {
  const base = {
    NODE_ENV: 'test', MONGODB_URI: 'mongodb://x/y', SESSION_SECRET: 'test-session-secret-at-least-32-characters',
    S3_ENDPOINT: 'http://127.0.0.1:9000', S3_BUCKET: 'b', S3_ACCESS_KEY: 'a', S3_SECRET_KEY: 's', MEDIA_PUBLIC_BASE_URL: 'http://cdn.test',
    WEB_REVALIDATE_URL: 'http://web:3000/api/revalidate', REVALIDATE_SECRET: 'revalidate-secret-1234', ALLOWED_ORIGIN: 'http://localhost',
  };

  it('accepts none (empty strings count as unset) or all three, with defaults and unescaped key', () => {
    const none = parseEnv({ ...base, GOOGLE_SHEETS_SPREADSHEET_ID: '', GOOGLE_SERVICE_ACCOUNT_EMAIL: '', GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: '', GOOGLE_SHEETS_PRODUCT_RANGE: '' });
    expect(none.GOOGLE_SHEETS_SPREADSHEET_ID).toBeUndefined();
    expect(none.GOOGLE_SHEETS_PRODUCT_RANGE).toBe('0. product');
    expect(none.GOOGLE_SHEETS_MAPPING_RANGE).toBe('2. outfit_product');
    const all = parseEnv({ ...base, ...GOOGLE_ENV });
    expect(all.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY).toBe(privateKey.trim());
  });

  it('rejects a partial setup and a non-PEM key with a clear message', () => {
    expect(() => parseEnv({ ...base, GOOGLE_SHEETS_SPREADSHEET_ID: 'x' })).toThrow(/GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.*together/);
    expect(() => parseEnv({ ...base, ...GOOGLE_ENV, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: 'abc' })).toThrow(/PEM/);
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
  });

  it('answers 409 for every Google route when not configured, and old routes keep working', async () => {
    const api = await adminApiWithIo(configured, { fetch: createFakeGoogle().fn }, { GOOGLE_SHEETS_SPREADSHEET_ID: undefined, GOOGLE_SERVICE_ACCOUNT_EMAIL: undefined, GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: undefined }, 'plain-admin@example.com');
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
    expect(denied.body.error.message).toMatch(/chưa được chia sẻ/);

    google.sheetsStatus = 200;
    expect((await api.post('/api/admin/sheet-import/google/mapping/preview', { outfitNumber: 99 })).status).toBe(404);
    await seedOutfit('look-7', [{ productCode: 'P1', name: 'Áo' }], { number: 7 });
    const mapping = await api.post('/api/admin/sheet-import/google/mapping/preview', { outfitNumber: 7 });
    expect(mapping.status).toBe(200);
    expect(google.calls.some((call) => call.url.includes('2.%20outfit_product'))).toBe(true);
  });
});
