import { tabTitleOfRange } from '@under30ss/shared';
import { describe, expect, it } from 'vitest';
import { createGoogleSheetsClient } from '../src/services/google-sheets/google-sheets-client';

const CONFIG = { spreadsheetId: 'sheet-id-1234567890abc', apiKey: 'AIzaSyTestKey1234567890' };

describe('google sheets tab ids', () => {
  it('reads tab ids by title with the key in a header, skipping malformed entries', async () => {
    const calls: { url: string; key: string | null }[] = [];
    const fetchFake = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: String(url), key: new Headers(init?.headers).get('x-goog-api-key') });
      const sheets = [{ properties: { sheetId: 0, title: '0. product' } }, { properties: { sheetId: 77, title: "Tab 'q'" } }, { properties: { sheetId: -1, title: 'bad' } }, { properties: { title: 'no id' } }];
      return new Response(JSON.stringify({ sheets }), { status: 200 });
    }) as typeof fetch;
    const ids = await createGoogleSheetsClient(CONFIG, { fetch: fetchFake }).readTabIds();
    expect([...ids]).toEqual([['0. product', 0], ["Tab 'q'", 77]]);
    expect(calls).toEqual([{ url: `https://sheets.googleapis.com/v4/spreadsheets/${CONFIG.spreadsheetId}?fields=sheets.properties(sheetId%2Ctitle)`, key: CONFIG.apiKey }]);
  });

  it('fails on an error answer so the caller can drop the links', async () => {
    const client = createGoogleSheetsClient(CONFIG, { fetch: (async () => new Response('{}', { status: 403 })) as typeof fetch });
    await expect(client.readTabIds()).rejects.toMatchObject({ status: 502 });
  });

  it('takes the tab title out of a configured range', () => {
    expect(tabTitleOfRange('0. product')).toBe('0. product');
    expect(tabTitleOfRange("'1. outfit'!A1:Z")).toBe('1. outfit');
    expect(tabTitleOfRange("'Tab ''q'''!A:B")).toBe("Tab 'q'");
    expect(tabTitleOfRange('Sheet1!A:Z')).toBe('Sheet1');
  });
});
