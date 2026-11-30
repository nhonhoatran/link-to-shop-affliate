import { generateKeyPairSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  MAX_RESPONSE_BYTES,
  MAX_SHEET_COLUMNS,
  MAX_SHEET_ROWS,
  createGoogleSheetsClient,
  mergeSheetValues,
  toSheetRange,
} from '../src/services/google-sheets/google-sheets-client';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const CONFIG = { spreadsheetId: 'sheet-id', serviceAccountEmail: 'sync@project.iam.gserviceaccount.com', privateKey };

interface Call {
  url: string;
  auth?: string;
}

/** `sheets(call)` answers each Sheets request; tokens are numbered access-1, access-2, ... */
const fakeGoogle = (sheets: (call: Call) => Response) => {
  const calls: Call[] = [];
  let tokens = 0;
  const fn = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const call: Call = { url, auth: (init?.headers as Record<string, string> | undefined)?.authorization };
    calls.push(call);
    if (url.startsWith('https://oauth2.googleapis.com/token')) {
      tokens += 1;
      return new Response(JSON.stringify({ access_token: `access-${tokens}`, expires_in: 3600 }), { status: 200 });
    }
    return sheets(call);
  }) as typeof fetch;
  return {
    fn,
    calls,
    tokenCalls: () => calls.filter((call) => call.url.includes('oauth2')).length,
    sheetCalls: () => calls.filter((call) => call.url.includes('/values/')),
  };
};
const values = (rows: unknown[][]) => new Response(JSON.stringify({ values: rows }), { status: 200 });
const clientFor = (fn: typeof fetch) => createGoogleSheetsClient(CONFIG, { fetch: fn, now: () => 1_700_000_000_000 });

describe('google sheets range quoting', () => {
  it.each([
    ['0. product', "'0. product'"],
    ['2. outfit_product', "'2. outfit_product'"],
    ["Bob's tab", "'Bob''s tab'"],
    ["'0. product'!A1:Z", "'0. product'!A1:Z"],
    ['Sheet1!A:F', 'Sheet1!A:F'],
    ["'0. product'", "'0. product'"],
  ])('sends %s as %s', (range, expected) => {
    expect(toSheetRange(range)).toBe(expected);
  });

  it('requests the quoted range, URL-encoded', async () => {
    const google = fakeGoogle(() => values([]));
    await clientFor(google.fn).readRange('0. product');
    expect(google.sheetCalls().map((call) => call.url.split('?')[0])).toEqual(
      Array(2).fill("https://sheets.googleapis.com/v4/spreadsheets/sheet-id/values/'0.%20product'"),
    );
  });
});

describe('google sheets HYPERLINK cells', () => {
  it('keeps =HYPERLINK( formulas (any case) and shows everything else', () => {
    const formulas = [['=HYPERLINK("https://shop.test/a?aff=1","Mua")', '=hyperlink("https://shop.test/b","x")', '=SUM(1,2)', 5]];
    const shown = [['Mua', 'x', '3', '5']];
    expect(mergeSheetValues(shown, formulas)).toEqual([['=HYPERLINK("https://shop.test/a?aff=1","Mua")', '=hyperlink("https://shop.test/b","x")', '3', '5']]);
  });
});

describe('google sheets read caps', () => {
  it('refuses more than the row cap and more than the column cap with a clear 502', async () => {
    const tooTall = fakeGoogle(() => values(Array.from({ length: MAX_SHEET_ROWS + 1 }, () => ['a'])));
    await expect(clientFor(tooTall.fn).readRange('t')).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/quá lớn/) });
    const atLimit = fakeGoogle(() => values(Array.from({ length: MAX_SHEET_ROWS }, () => ['a'])));
    expect(await clientFor(atLimit.fn).readRange('t')).toHaveLength(MAX_SHEET_ROWS);

    const tooWide = fakeGoogle(() => values([Array.from({ length: MAX_SHEET_COLUMNS + 1 }, () => 'a')]));
    await expect(clientFor(tooWide.fn).readRange('t')).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/60 cột/) });
  });

  it('stops reading a body that is over the byte cap (declared or streamed)', async () => {
    const streamed = fakeGoogle(() => values([['x'.repeat(MAX_RESPONSE_BYTES + 1)]]));
    await expect(clientFor(streamed.fn).readRange('t')).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/quá lớn/) });
    const declared = fakeGoogle(() => new Response('{"values":[]}', { status: 200, headers: { 'content-length': String(MAX_RESPONSE_BYTES + 1) } }));
    await expect(clientFor(declared.fn).readRange('t')).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/quá lớn/) });
  });
});

describe('google sheets token refresh on 401', () => {
  it('drops the cached token on a 401 and retries once with a fresh one', async () => {
    const google = fakeGoogle((call) => (call.auth === 'Bearer access-1' ? new Response('{}', { status: 401 }) : values([['ok']])));
    const client = clientFor(google.fn);
    expect(await client.readRange('t')).toEqual([['ok']]);
    expect(google.sheetCalls().some((call) => call.auth === 'Bearer access-2')).toBe(true);
    expect(google.tokenCalls()).toBeGreaterThanOrEqual(2);
    // The refreshed token is cached from now on.
    const before = google.tokenCalls();
    await client.readRange('t');
    expect(google.tokenCalls()).toBe(before);
  });

  it('gives up with a clear 502 when the fresh token is refused too (no endless retry)', async () => {
    const google = fakeGoogle(() => new Response('{}', { status: 401 }));
    await expect(clientFor(google.fn).readRange('t')).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/từ chối phiên đăng nhập/) });
    expect(google.sheetCalls()).toHaveLength(4); // 2 grids x (first try + one retry)
  });
});
