import { describe, expect, it } from 'vitest';
import {
  MAX_RESPONSE_BYTES,
  MAX_SHEET_COLUMNS,
  MAX_SHEET_ROWS,
  createGoogleSheetsClient,
  mergeSheetValues,
  toSheetRange,
} from '../src/services/google-sheets/google-sheets-client';

const CONFIG = { spreadsheetId: 'sheet-id', apiKey: 'test-key' };

/** `sheets(url)` answers each Sheets request. */
const fakeGoogle = (sheets: (url: string) => Response) => {
  const calls: string[] = [];
  const fn = (async (input: string | URL) => {
    const url = String(input);
    calls.push(url);
    return sheets(url);
  }) as typeof fetch;
  return { fn, calls };
};
const values = (rows: unknown[][]) => new Response(JSON.stringify({ values: rows }), { status: 200 });
const clientFor = (fn: typeof fetch) => createGoogleSheetsClient(CONFIG, { fetch: fn });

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
    expect(google.calls.map((url) => url.split('?')[0])).toEqual(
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
