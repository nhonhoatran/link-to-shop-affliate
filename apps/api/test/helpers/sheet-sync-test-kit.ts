import { DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE, DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE, type SheetSyncSettingsInput } from '@under30ss/shared';
import { SettingsModel } from '../../src/models/settings-model';

const SITE = { siteName: 'Under30ss', seoTitle: 'Under30ss', seoDescription: '' };

export const PRODUCT_HEADER = ['Mã SP', 'Tên', 'Link affiliate', 'Ảnh', 'Giá'];
export const GOOD_ROW = ['P1', 'Áo blazer', 'https://shop.example.com/p1', 'https://img.example.com/p1.jpg', '289.000đ'];
/** Duplicate code of GOOD_ROW: reported as an error row. */
export const BAD_ROW = ['P1', 'Áo trùng', 'https://shop.example.com/p1b', '', '100.000đ'];

export const storeSettings = async (sheetSync: SheetSyncSettingsInput | null, configured = true): Promise<void> => {
  await SettingsModel.deleteMany({});
  await SettingsModel.create({
    singleton: 'site',
    ...SITE,
    ...(sheetSync ? { sheetSync } : {}),
    ...(configured ? { googleSheet: { spreadsheetId: 'sheet-id-123', apiKey: 'AIza-test-key' } } : {}),
  });
};

export interface FakeGoogle {
  fn: typeof fetch;
  calls: number;
  /** Status answered for every request. */
  status: number;
  grid: string[][];
}

/** Tab ids the fake answers to the spreadsheet metadata request. */
export const FAKE_TAB_IDS = { [DEFAULT_GOOGLE_SHEET_PRODUCT_RANGE]: 0, [DEFAULT_GOOGLE_SHEET_OUTFIT_RANGE]: 1_234_567 };

/** Answers both Sheets reads with the same grid (no formulas needed for these tests), and the metadata request with FAKE_TAB_IDS. */
export const createFakeGoogle = (grid: string[][]): FakeGoogle => {
  const state: FakeGoogle = {
    calls: 0,
    status: 200,
    grid,
    fn: (async (url: string | URL | Request) => {
      state.calls += 1;
      const metadata = !String(url).includes('/values/');
      const sheets = Object.entries(FAKE_TAB_IDS).map(([title, sheetId]) => ({ properties: { sheetId, title } }));
      const body = state.status !== 200 ? { error: { message: 'nope' } } : metadata ? { sheets } : { values: state.grid };
      return new Response(JSON.stringify(body), { status: state.status, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch,
  };
  return state;
};
